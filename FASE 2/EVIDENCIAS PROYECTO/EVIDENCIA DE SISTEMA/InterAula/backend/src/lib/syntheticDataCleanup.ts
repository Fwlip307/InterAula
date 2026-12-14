import crypto from 'node:crypto';
export type CleanupRow=Record<string,any>;
export interface CleanupSnapshot {authDemo:CleanupRow[];authIds:string[];snapshots:Record<string,CleanupRow[]>}
export interface CleanupOperation {table:string;key:Record<string,string>;before:CleanupRow;patch?:CleanupRow}
export interface CleanupPlan {updates:CleanupOperation[];deletes:CleanupOperation[];authDeletes:CleanupRow[];deferred:{kind:string;id:string;reason:string}[];subjects:string[]}
const marked=(value:unknown)=>typeof value==='string'&&/^\s*\[(?:DEMO(?:\s+\d+)?|PRUEBA)\]/i.test(value);
const strip=(name:string)=>name.replace(/^\s*\[DEMO(?:\s+\d+)?\]\s*/i,'').trim();
const md5=(text:string)=>{const h=crypto.createHash('md5').update(text).digest('hex');return [h.slice(0,8),h.slice(8,12),h.slice(12,16),h.slice(16,20),h.slice(20)].join('-');};
export function canonicalJson(value:any):string{
 if(Array.isArray(value))return '['+value.map(canonicalJson).join(',')+']';
 if(value&&typeof value==='object')return '{'+Object.keys(value).sort().map(key=>JSON.stringify(key)+':'+canonicalJson(value[key])).join(',')+'}';
 return JSON.stringify(value);
}
export function buildSyntheticCleanup(snapshot:CleanupSnapshot,{allowRealRepliesForPosts=[],nullablePathSubject=true}:{allowRealRepliesForPosts?:string[];nullablePathSubject?:boolean}={}):CleanupPlan{
 const t=snapshot.snapshots,rows=(table:string)=>t[table]||[],plan:CleanupPlan={updates:[],deletes:[],authDeletes:[],deferred:[],subjects:[]};
 const topics=rows('recommendation_topics'),knownSubjectIds=new Set([...topics.map(topic=>md5('interaula-demo-interests-v1:subject:'+topic.id)),md5('interaula-demo-presentacion-v1:subject:calculo'),md5('interaula-demo-presentacion-v1:subject:python')]);
 const subjects=rows('subjects').filter(row=>marked(row.name));
 for(const row of subjects)if(!knownSubjectIds.has(row.id))throw Error('Materia marcada sin identidad de origen reconocida: se conserva para revisión.');
 const subjectIds=new Set(subjects.map(row=>row.id)),names=new Map(subjects.map(row=>[row.name,strip(row.name)]));
 const demoIds=new Set<string>();
 for(const user of snapshot.authDemo){
  const set=user.app_metadata?.interaula_demo_set||user.user_metadata?.interaula_demo_set;
  const small=set==='interaula-muestra-breve-v1'&&['python','biology','mathematics'].some(topic=>user.email==='muestra.'+topic+'@interaula.example.invalid');
  const presentation=set==='interaula-demo-presentacion-v1'&&/^presentacion\.(camila|diego|valentina|historia[2-5])@interaula\.example\.invalid$/.test(user.email||'');
  const legacy=set==='interaula-demo-interests-v1'&&/@interaula\.example\.invalid$/.test(user.email||'')&&topics.some(topic=>['teach','learn','hidden'].some(role=>user.id===md5(set+':'+role+':'+topic.id)));
  if(!small&&!presentation&&!legacy)throw Error('Cuenta ficticia sin doble identificación verificable.');
  const role=rows('user_access').find(row=>row.user_id===user.id)?.role;
  if(role&&role!=='user')throw Error('Una cuenta ficticia tiene responsabilidades: se conserva.');
  if(rows('profile_offered_subjects').some(row=>row.profile_id===user.id&&row.is_verified))throw Error('Una cuenta ficticia tiene acreditaciones: se conserva.');
  demoIds.add(user.id);
 }
 const addDelete=(table:string,row:CleanupRow,key:Record<string,string>={id:row.id})=>plan.deletes.push({table,key,before:row});
 const addUpdate=(table:string,row:CleanupRow,patch:CleanupRow)=>{if(Object.keys(patch).length)plan.updates.push({table,key:{id:row.id},before:row,patch});};
 const normalize=(value:any):any=>{
  if(typeof value==='string')return names.get(value)||value;
  if(Array.isArray(value))return value.map(normalize);
  if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).map(([key,item])=>[key,normalize(item)]));
  return value;
 };
 const attempts=rows('tutor_assessment_attempts').filter(row=>subjectIds.has(row.subject_id));
 for(const attempt of attempts){
  if(attempt.state!=='failed'||Number(attempt.score)!==0||attempt.granted_at||rows('tutor_verification_requests').some(row=>row.assessment_attempt_id===attempt.id))throw Error('Una materia ficticia tiene evidencia académica que debe conservarse.');
  addDelete('tutor_assessment_attempts',attempt);
 }
 for(const offer of rows('profile_offered_subjects').filter(row=>subjectIds.has(row.subject_id))){
  if(offer.is_verified)throw Error('Una materia ficticia está acreditada: no se retira automáticamente.');
  addDelete('profile_offered_subjects',offer,{profile_id:offer.profile_id,subject_id:offer.subject_id});
 }
 for(const table of ['profile_needed_subjects','tutoring_sessions','tutoring_workshops','tutor_verification_requests','academic_notes','forum_posts','moderation_measures']){
  if(rows(table).some(row=>subjectIds.has(row.subject_id)||subjectIds.has(row.subject_course_id)))throw Error('La materia ficticia tiene referencias que requieren una revisión adicional: '+table);
 }
 for(const row of rows('learning_paths')){
  if(!subjectIds.has(row.subject_id)&&!names.has(row.subject_name))continue;
  const name=names.get(row.subject_name)||strip(subjects.find(subject=>subject.id===row.subject_id)!.name);
  const equivalents=rows('subjects').filter(subject=>!subjectIds.has(subject.id)&&subject.name.toLocaleLowerCase('es')===name.toLocaleLowerCase('es'));
  const canonical=equivalents.length===1?equivalents[0]:undefined;
  if(!canonical&&!nullablePathSubject)throw Error('La ruta requiere una referencia académica; se conserva.');
  addUpdate('learning_paths',row,{subject_id:canonical?.id||null,subject_name:canonical?.name||name});
 }
 for(const table of ['topic_assessments','study_tasks']){
  for(const row of rows(table))if(names.has(row.subject_name))addUpdate(table,row,{subject_name:names.get(row.subject_name)});
 }
 for(const row of rows('profiles').filter(row=>!demoIds.has(row.id))){
  const patch:CleanupRow={};
  for(const field of ['learning_space_config','learning_preferences']){
   if(row[field]&&canonicalJson(row[field])!==canonicalJson(normalize(row[field])))patch[field]=normalize(row[field]);
  }
  addUpdate('profiles',row,patch);
 }
 const blockedAccounts=new Set<string>();
 const block=(kind:string,id:string,owner:string,reason:string)=>{plan.deferred.push({kind,id,reason});blockedAccounts.add(owner);};
 for(const table of ['academic_notes','forum_posts','projects']){
  const column=table==='projects'?'owner_id':'author_id';
  for(const row of rows(table).filter(row=>demoIds.has(row[column]))){
   if(!marked(row.title))throw Error('Contenido de cuenta ficticia sin marca reconocida: se conserva.');
   if(table==='forum_posts'){
    const replies=rows('forum_replies').filter(reply=>reply.post_id===row.id);
    if(replies.some(reply=>!demoIds.has(reply.author_id))&&!allowRealRepliesForPosts.includes(row.id)){block(table,row.id,row[column],'El hilo contiene una respuesta real; pendiente de decisión.');continue;}
    for(const reply of replies.filter(reply=>reply.parent_reply_id))addDelete('forum_replies',reply);
    for(const reply of replies.filter(reply=>!reply.parent_reply_id))addDelete('forum_replies',reply);
    for(const vote of rows('forum_post_votes').filter(vote=>vote.post_id===row.id))addDelete('forum_post_votes',vote);
   }
   if(table==='projects'){
    if(['project_members','project_applications','project_deliverables'].some(table=>rows(table).some(item=>item.project_id===row.id&&!demoIds.has(item.profile_id||item.applicant_id||item.created_by)))){
     block(table,row.id,row[column],'El proyecto tiene participación de personas reales.');continue;
    }
    for(const child of ['project_deliverables','project_applications','project_members','project_positions'])for(const item of rows(child).filter(item=>item.project_id===row.id))addDelete(child,item);
   }
   addDelete(table,row);
  }
 }
 for(const user of snapshot.authDemo){
  if(blockedAccounts.has(user.id))continue;
  const mixedSessions=rows('tutoring_sessions').some(row=>(row.student_id===user.id||row.tutor_id===user.id)&&(!demoIds.has(row.student_id)||!demoIds.has(row.tutor_id)));
  const conversations=new Set(rows('direct_conversation_participants').filter(row=>row.user_id===user.id).map(row=>row.conversation_id));
  const mixedChats=rows('direct_conversation_participants').some(row=>conversations.has(row.conversation_id)&&!demoIds.has(row.user_id));
  const mixedIncidents=rows('community_incidents').some(row=>row.reporter_id===user.id||row.respondent_id===user.id);
  if(mixedSessions||mixedChats||mixedIncidents){block('auth',user.id,user.id,'La cuenta tiene conversaciones, sesiones o incidencias que se conservan.');continue;}
  plan.authDeletes.push(user);
 }
 for(const subject of subjects){addDelete('subjects',subject);plan.subjects.push(subject.id);}
 return plan;
}

/** Deleting approved children can update parent counters/timestamps through database triggers. */
export function matchesCleanupState(op:CleanupOperation,current:CleanupRow|null,completed:CleanupOperation[]):boolean{
 if(!current)return false;
 const expected={...op.before};
 if(op.table==='forum_posts'){
  const replies=completed.filter(child=>child.table==='forum_replies'&&child.before.post_id===op.before.id);
  const votes=completed.filter(child=>child.table==='forum_post_votes'&&child.before.post_id===op.before.id);
  if(replies.length||votes.length){
   expected.replies_count=Math.max(0,Number(expected.replies_count||0)-replies.length);
   expected.votes_count=Math.max(0,Number(expected.votes_count||0)-votes.length);
   if(replies.some(reply=>reply.before.id===expected.accepted_reply_id))expected.accepted_reply_id=null;
   expected.updated_at=current.updated_at;
  }
 }
 if(op.table==='projects'&&completed.some(child=>['project_positions','project_members','project_applications','project_deliverables'].includes(child.table)&&child.before.project_id===op.before.id))expected.updated_at=current.updated_at;
 return canonicalJson(current)===canonicalJson(expected);
}
