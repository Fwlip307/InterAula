import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import {getAdminSupabase} from '../lib/supabase.js';
import {env} from '../config/env.js';
import {createClient,type SupabaseClient} from '@supabase/supabase-js';
import {verificationBackendService} from '../services/verification.service.js';
import {tutoringBackendService} from '../services/tutoring.service.js';
import {workshopBackendService} from '../services/workshop.service.js';
import {adaptiveLearningService} from '../services/adaptiveLearning.service.js';
import type {AuthenticatedUser} from '../types/index.js';
import {buildModuleQa,MODULE_QA_SET,type QaAccounts} from './moduleQaData.js';

const root=path.resolve(import.meta.dirname,'../../..'),dir=path.join(root,'docs/datos-simulados-3-materias-2026-12-15.local');
const db=getAdminSupabase(),command=process.argv[2]||'plan';
const accountsFile=path.join(root,'docs/pruebas-modulos-2026-12-15.local/CUENTAS_PRIVADAS.local');
const qa=JSON.parse(await fs.readFile(accountsFile,'utf8')),before=JSON.parse(await fs.readFile(path.join(dir,'database-before.local'),'utf8'));
const ids=Object.fromEntries(qa.accounts.map((a:any)=>[a.kind,a.id])) as QaAccounts;
function check(response:any,label:string):any{if(response.error)throw Error(label+':'+response.error.code+':'+response.error.message);return response.data;}
for(const account of qa.accounts){
 const live=check(await db.auth.admin.getUserById(account.id),'CHECK_ACCOUNT').user;
 if(live.email!==account.email||live.app_metadata?.qa_batch!==qa.batch)throw Error('QA_IDENTITY_CHANGED');
 const access=check(await db.rpc('resolve_account_access',{p_user:account.id}),'CHECK_ROLE');
 if(access.role!==account.role)throw Error('QA_ROLE_CHANGED');
}
const admin=(before.snapshots.user_access||[]).find((a:any)=>a.role==='admin')?.user_id;if(!admin)throw Error('NO_ADMIN');
const planFile=path.join(dir,'plan.local');
if(process.argv.includes('--refresh-plan')){try{await fs.access(path.join(dir,'checkpoint.local'));throw Error('No se puede regenerar un conjunto ya aplicado.');}catch(error:any){if(error.code!=='ENOENT')throw error;}await fs.writeFile(planFile,JSON.stringify(buildModuleQa(ids,admin,new Date().toISOString()),null,2));}
let plan:ReturnType<typeof buildModuleQa>;
try{plan=JSON.parse(await fs.readFile(planFile,'utf8'));if(plan.dataset!==MODULE_QA_SET)throw Error('WRONG_DATASET');}
catch(error:any){if(error.code!=='ENOENT')throw error;plan=buildModuleQa(ids,admin,new Date().toISOString());await fs.writeFile(planFile,JSON.stringify(plan,null,2));}
const summary={dataset:plan.dataset,subjects:plan.subjects.map(s=>({id:s.id,name:s.name})),records:plan.records.length,byTable:Object.fromEntries([...new Set(plan.records.map(r=>r.table))].map(t=>[t,plan.records.filter(r=>r.table===t).length])),files:plan.files.length,workflows:plan.workflows.length};
if(command==='plan'){console.log(JSON.stringify({dryRun:true,...summary},null,2));}
else if(command==='apply'){
 const digest=crypto.createHash('sha256').update(await fs.readFile(planFile)).digest('hex'),checkpointFile=path.join(dir,'checkpoint.local');
 let state:{digest:string;done:string[];created:Record<string,any>}={digest,done:[],created:{}};
 try{state=JSON.parse(await fs.readFile(checkpointFile,'utf8'));if(state.digest!==digest)throw Error('PLAN_CHANGED');}catch(e:any){if(e.code!=='ENOENT')throw e;}
 const validation=JSON.parse(await fs.readFile(path.join(dir,'validation.local'),'utf8'));if(validation.digest!==digest||!validation.workflowsAccepted)throw Error('VALIDATE_PLAN_FIRST');
 const done=new Set(state.done),save=async()=>{state.done=[...done];await fs.writeFile(checkpointFile,JSON.stringify(state,null,2));};
 const clients=new Map<string,SupabaseClient>(),tokens=new Map<string,string>(),users=new Map<string,AuthenticatedUser>();
 for(const account of qa.accounts){
  const client=createClient(env.supabaseUrl,env.supabaseAnonKey,{auth:{persistSession:false,autoRefreshToken:false}});
  const signed=check(await client.auth.signInWithPassword({email:account.email,password:account.password}),'LOGIN');
  clients.set(account.id,client);tokens.set(account.id,signed.session.access_token);users.set(account.id,{...signed.user,platformAccess:{role:account.role,source:'centralized'}});
 }
 const rpc=async(owner:string,name:string,args:Record<string,any>)=>check(await clients.get(owner)!.rpc(name,args),'RPC_'+name);
 const step=async(label:string,action:()=>Promise<any>)=>{if(done.has(label))return state.created[label];const result=await action();state.created[label]=result??true;done.add(label);await save();return result;};
 const pdf=(label:string)=>{
  const text=('PRUEBA SIMULADA DE INTERAULA. '+label).replace(/²/g,'^2').replace(/³/g,'^3').replace(/′/g,"'").normalize('NFD').replace(/[\\u0300-\\u036f]/g,'').replace(/[^\\x20-\\x7e]/g,' ');
  const lines=text.match(/.{1,74}(?:\\s|$)/g)||[text];
  const stream='BT /F1 11 Tf 48 790 Td '+lines.map((line,index)=>(index?'0 -18 Td ':'')+'('+line.replace(/([\\\\()])/g,'\\\\$1')+') Tj').join(' ')+' ET';
  const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>','<< /Length '+Buffer.byteLength(stream)+' >>\\nstream\\n'+stream+'\\nendstream'];
  let output='%PDF-1.4\\n';const offsets=[0];for(const [index,obj]of objects.entries()){offsets.push(Buffer.byteLength(output));output+=(index+1)+' 0 obj\\n'+obj+'\\nendobj\\n';}
  const xref=Buffer.byteLength(output);output+='xref\\n0 6\\n0000000000 65535 f \\n'+offsets.slice(1).map(offset=>String(offset).padStart(10,'0')+' 00000 n \\n').join('')+'trailer\\n<< /Size 6 /Root 1 0 R >>\\nstartxref\\n'+xref+'\\n%%EOF\\n';return Buffer.from(output);
 };
 const originalRows=before.snapshots as Record<string,any[]>;
 try{
  for(const account of qa.accounts)await step('setup:'+account.id,async()=>{
   const profile=check(await db.from('profiles').select('career').eq('id',account.id).single(),'PROFILE');
   if(!profile.career)check(await clients.get(account.id)!.from('profiles').update({career:'Ingeniería en Informática'}).eq('id',account.id),'CAREER');
   if(account.kind==='tutor')check(await clients.get(account.id)!.from('profiles').update({available_for_tutoring:true,available_for_projects:true}).eq('id',account.id),'AVAILABLE');
   const current=await rpc(account.id,'get_recommendation_preferences',{});
   const merge=(values:string[])=>[...new Set([...values,...plan.subjects.map(s=>s.topic)])].slice(0,12);
   await rpc(account.id,'save_recommendation_preferences',{p_document:{...current,personalization_enabled:true,discoverable:true,interest:merge(current.interest),learn:account.kind.startsWith('alumno')?merge(current.learn):current.learn,teach:['tutor','profesor'].includes(account.kind)?merge(current.teach):current.teach}});
   return {configured:true};
  });
  for(const flow of plan.workflows.filter(w=>w.kind==='accreditation'))await step('credential:'+flow.profile+':'+flow.subjectId,async()=>{
   check(await clients.get(flow.profile)!.from('profile_offered_subjects').upsert({profile_id:flow.profile,subject_id:flow.subjectId,level:'basic',is_verified:false},{onConflict:'profile_id,subject_id',ignoreDuplicates:true}),'OFFER');
   let requests=check(await db.from('tutor_verification_requests').select('*').eq('tutor_id',flow.profile).eq('subject_id',flow.subjectId).order('created_at',{ascending:false}),'REQUESTS');
   let request=requests.find((r:any)=>r.status==='approved')||requests.find((r:any)=>!['approved','rejected'].includes(r.status));
   if(!request){const result=await rpc(flow.profile,'request_teacher_endorsement',{p_subject_id:flow.subjectId,p_name:'Profesor de pruebas',p_email:qa.accounts.find((a:any)=>a.kind==='profesor').email,p_message:'Simulación autorizada '+plan.dataset+': validar el flujo de acreditación, sin certificar a una persona real.'});request=check(await db.from('tutor_verification_requests').select('*').eq('id',result.id).single(),'NEW_REQUEST');}
   if(flow.approve&&request.status!=='approved'){
    if(request.assigned_validator_id!==ids.profesor)throw Error('ANOTHER_REVIEWER_ASSIGNED');
    const subject=plan.subjects.find(s=>s.id===flow.subjectId)!;
    await verificationBackendService.assignPracticalExercise(users.get(ids.profesor)!,tokens.get(ids.profesor)!,request.id,'[PRUEBA] '+subject.practice,request.updated_at);
    await verificationBackendService.submitPracticalEvaluation(users.get(flow.profile)!,tokens.get(flow.profile)!,request.id,{practical_submission:'Simulación autorizada. '+subject.example+' Se comprueba con un ejemplo y se explica el resultado.',defense_notes:'Defensa simulada para comprobar los estados del flujo. Identifico entradas, aplico el procedimiento, justifico cada paso y reviso un caso límite. No es una certificación real.'});
    const latest=check(await db.from('tutor_verification_requests').select('updated_at').eq('id',request.id).single(),'REQUEST_VERSION');
    await verificationBackendService.reviewVerificationRequest(users.get(ids.profesor)!,tokens.get(ids.profesor)!,request.id,{status:'approved',expected_updated_at:latest.updated_at,reviewer_feedback:'[PRUEBA] Dictamen simulado entre cuentas de prueba. Se comprueban entrega, defensa y referencias; habilita únicamente el recorrido funcional solicitado.'});
   }
   return {id:request.id,status:flow.approve?'approved':request.status};
  });
  for(const file of plan.files){
   const bytes=pdf(file.label),hash=crypto.createHash('sha256').update(bytes).digest('hex');
   await step('file:'+file.path,async()=>{
    const result=await db.storage.from(file.bucket).upload(file.path,bytes,{contentType:'application/pdf',upsert:false});
    if(result.error){
     const existing=await db.storage.from(file.bucket).download(file.path);
     if(existing.error||crypto.createHash('sha256').update(new Uint8Array(await existing.data.arrayBuffer())).digest('hex')!==hash)throw Error('FILE_COLLISION');
    }
    return {...file,bytes:bytes.length,sha256:hash};
   });
   plan.records.find(r=>r.table==='academic_notes'&&r.row.id===file.noteId)!.row.file_size=bytes.length;
  }
  let applied=0;
  for(const record of plan.records){
   const identity=record.table+':'+JSON.stringify(record.key);
   await step(identity,async()=>{
    let find=db.from(record.table).select('*');for(const [column,value]of Object.entries(record.key))find=find.eq(column,value);
    const existing=check(await find.maybeSingle(),'CHECK_'+record.table);
    if(existing){
     if(record.key.id&&(originalRows[record.table]||[]).some(r=>r.id===record.key.id))throw Error('EXISTING_RECORD_COLLISION_'+record.table);
     return {id:existing.id||null,key:record.key,existing:true};
    }
    const actor=['forum_posts','forum_replies'].includes(record.table)?record.row.author_id:record.table==='direct_messages'?record.row.sender_id:record.table==='workshop_enrollments'?record.row.student_id:null;
    const writer=actor?clients.get(actor)!:db;
    const inserted=check(await writer.from(record.table).insert(record.row).select('*').single(),'INSERT_'+record.table);
    return {id:inserted.id||null,key:record.key};
   });
   applied++;if(applied%40===0)console.log(JSON.stringify({insertedOrConfirmed:applied,total:plan.records.length}));
  }
  for(const flow of plan.workflows.filter(w=>w.kind!=='accreditation')){
   const identity='flow:'+flow.kind+':'+(flow.id||flow.postId||flow.applicationId||flow.topic||flow.projectId);
   await step(identity,async()=>{
    if(flow.kind==='acceptSession')return tutoringBackendService.updateSessionStatus(users.get(ids.tutor)!,tokens.get(ids.tutor)!,flow.id,'accepted');
    if(flow.kind==='cancelSession')return tutoringBackendService.updateSessionStatus(users.get(flow.student)!,tokens.get(flow.student)!,flow.id,'cancelled','[PRUEBA] Cancelación simulada para comprobar el historial.');
    if(flow.kind==='workshop'){
     let row=check(await db.from('tutoring_workshops').select('status').eq('id',flow.id).single(),'WORKSHOP');
     if(row.status==='scheduled'){
      check(await db.from('tutoring_workshops').update({scheduled_at:flow.scheduledAt}).eq('id',flow.id).eq('status','scheduled'),'HISTORICAL_TEST_WORKSHOP');
      await workshopBackendService.updateStatus(users.get(ids.tutor)!,tokens.get(ids.tutor)!,flow.id,'in_progress');
     }
     if(flow.complete){
      row=check(await db.from('tutoring_workshops').select('status').eq('id',flow.id).single(),'WORKSHOP');
      if(row.status!=='completed')await workshopBackendService.updateStatus(users.get(ids.tutor)!,tokens.get(ids.tutor)!,flow.id,'completed');
      check(await clients.get(ids.tutor)!.from('workshop_enrollments').update({attended:true,attended_at:flow.scheduledAt}).eq('workshop_id',flow.id),'SIMULATED_WORKSHOP_ATTENDANCE');
     }
     return {prepared:true};
    }
    if(flow.kind==='forum'){
     const vote=check(await clients.get(ids.tutor)!.from('forum_post_votes').select('id').eq('post_id',flow.postId).eq('user_id',ids.tutor),'VOTE_CHECK');
     if(!vote.length)await rpc(ids.tutor,'toggle_forum_vote',{p_post_id:flow.postId});
     if(flow.type==='pregunta')await rpc(flow.owner,'resolve_forum_post',{p_post_id:flow.postId,p_reply_id:flow.replyId,p_solved:true});
     if(flow.type==='desafio'){
      if(flow.subjectIndex===0){const reply=check(await db.from('forum_replies').select('reply_version,is_featured').eq('id',flow.replyId).single(),'SOLUTION_VERSION');if(!reply.is_featured)await rpc(ids.profesor,'review_forum_solution',{p_reply:flow.replyId,p_version:reply.reply_version,p_featured:true,p_feedback:'[PRUEBA] Propuesta destacada por explicar el procedimiento y comprobar el resultado con ejemplos.'});}
      if(flow.subjectIndex!==1){const post=check(await db.from('forum_posts').select('challenge_version,challenge_state').eq('id',flow.postId).single(),'CHALLENGE_VERSION');const target=flow.subjectIndex===0?'resolved':'under_review';if(post.challenge_state!==target)await rpc(ids.profesor,'set_forum_challenge_state',{p_post:flow.postId,p_version:post.challenge_version,p_state:target,p_feedback:'[PRUEBA] Seguimiento simulado del desafío para comprobar estados, propuestas y retroalimentación.'});}
     }
     return {prepared:true};
    }
    if(flow.kind==='application'){
     if(flow.status==='pending')return {pending:true};
     const current=check(await db.from('project_applications').select('status').eq('id',flow.applicationId).single(),'APPLICATION');
     if(current.status==='pending')return rpc(flow.owner,'review_project_application',{p_application_id:flow.applicationId,p_status:flow.status,p_feedback:'[PRUEBA] Resolución simulada para probar los cupos y la incorporación al equipo.'});
     return {alreadyReviewed:true};
    }
    if(flow.kind==='deliverable')return rpc(flow.owner,'append_deliverable_comment',{p_project_id:flow.projectId,p_id:flow.id,p_content:'[PRUEBA] Comentario de seguimiento: agrega un ejemplo verificable antes de cerrar este entregable.'});
    if(flow.kind==='assessment')return rpc(flow.owner,'record_learning_assessment',{p_payload:{subject_name:flow.subject,topic_name:flow.topic,score:flow.score,total_questions:flow.total,recurring_errors:flow.score<3?['[PRUEBA] Revisar un caso borde antes de responder.']:[]}});
    throw Error('UNKNOWN_WORKFLOW');
   });
  }
  for(const owner of [ids.alumno1,ids.alumno2,ids.tutor]){
   for(let index=0;index<3;index++)await step('adaptive:'+owner+':'+index,async()=>{
    const exercise=await adaptiveLearningService.start(owner);
    const source=check(await db.from('adaptive_practice_attempts').select('exercise').eq('id',exercise!.attemptId).single(),'EXERCISE');
    if(index===1)await adaptiveLearningService.hint(owner,exercise!.attemptId);
    const answer=index===0?'skip':source.exercise.correctOptionId;
    await adaptiveLearningService.answer(owner,tokens.get(owner)!,exercise!.attemptId,answer);
    return {id:exercise!.attemptId,simulated:true};
   });
  }
  console.log(JSON.stringify({applied:true,...summary,checkpointReady:true}));
 }finally{for(const client of clients.values())await client.auth.signOut();}
}
else if(command==='verify'){
 const schema=JSON.parse(await fs.readFile(path.join(dir,'schema.local'),'utf8')),snapshots:Record<string,any[]>={};
 for(const table of Object.keys(schema.definitions).filter(t=>schema.paths['/'+t]?.post)){
  const rows:any[]=[];for(let offset=0;;offset+=1000){const chunk=check(await db.from(table).select('*').range(offset,offset+999),'VERIFY_'+table);rows.push(...chunk);if(chunk.length<1000)break;}
  snapshots[table]=rows;
 }
 const checkpoint=JSON.parse(await fs.readFile(path.join(dir,'checkpoint.local'),'utf8'));
 for(const record of plan.records){
  const actual=snapshots[record.table].find(r=>Object.entries(record.key).every(([column,value])=>r[column]===value));
  if(!actual)throw Error('MISSING_PLANNED_RECORD_'+record.table);
  const scope=actual.subject_id;if(scope&&['academic_notes','forum_posts','tutoring_sessions','tutoring_workshops','profile_offered_subjects','profile_needed_subjects','learning_paths'].includes(record.table)&&!plan.subjects.some(s=>s.id===scope))throw Error('UNEXPECTED_SUBJECT');
 }
 const canonical=(value:any):string=>JSON.stringify(value,(_key,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.entries(v).sort(([a],[b])=>a.localeCompare(b))):v);
 let preserved=0;const qaIds=new Set(qa.accounts.map((a:any)=>a.id));
 for(const [table,rows]of Object.entries(before.snapshots) as [string,any[]][]){
  if(['public_profiles','workshop_summary','inclusive_tutor_public_credentials'].includes(table))continue;
  const after=new Set((snapshots[table]||[]).map(canonical));
  for(const old of rows){
   if(table==='profiles'&&qaIds.has(old.id)||table==='recommendation_preferences'&&qaIds.has(old.user_id))continue;
   if(!after.has(canonical(old)))throw Error('PREEXISTING_RECORD_CHANGED_'+table);
   preserved++;
  }
 }
 const selected=(table:string)=>snapshots[table].filter(r=>plan.records.some(p=>p.table===table&&Object.entries(p.key).every(([key,value])=>r[key]===value)));
 const counts=(table:string,column:string)=>Object.fromEntries([...new Set(selected(table).map(r=>r[column]))].map(value=>[value,selected(table).filter(r=>r[column]===value).length]));
 for(const subject of plan.subjects)if(!snapshots.profile_offered_subjects.some(r=>r.profile_id===ids.tutor&&r.subject_id===subject.id&&r.is_verified))throw Error('CREDENTIAL_MISSING');
 const checks:{name:string;passed:boolean}[]=[];
 const clients:SupabaseClient[]=[];
 const sessions=new Map<string,string>();
 const expect=(condition:boolean,label:string)=>{if(!condition)throw Error(label);checks.push({name:label,passed:true});};
 try{
  for(const account of qa.accounts){
   const client=createClient(env.supabaseUrl,env.supabaseAnonKey,{auth:{persistSession:false,autoRefreshToken:false}});clients.push(client);
   const signed=check(await client.auth.signInWithPassword({email:account.email,password:account.password}),'VERIFY_LOGIN');sessions.set(account.kind,signed.session.access_token);
  }
  const api=async(kind:string,url:string,expected:number[]= [200])=>{
   const response=await fetch('http://localhost:3001/api'+url,{headers:{Authorization:'Bearer '+sessions.get(kind)}});
   const body=await response.json();if(!expected.includes(response.status))throw Error('API_'+url+':'+response.status+':'+String(body.error||body.message||''));
   return {status:response.status,body:body.data};
  };
  const includes=(data:any,id:string)=>JSON.stringify(data).includes(id);
  const rowId=(table:string,index=0)=>plan.records.filter(r=>r.table===table)[index].row.id;
  for(const [url,expectedId,label]of [
   ['/notes',rowId('academic_notes'),'Apuntes visibles'],
   ['/forum/posts',rowId('forum_posts'),'Foro visible'],
   ['/projects',rowId('projects'),'Proyectos visibles'],
   ['/tutoring/tutors',ids.tutor,'Tutor disponible con materias acreditadas'],
   ['/tutoring/my-sessions?role=student',rowId('tutoring_sessions'),'Tutorías visibles para el alumno'],
   ['/workshops',rowId('tutoring_workshops'),'Talleres disponibles'],
   ['/workshops/me/as-student',rowId('tutoring_workshops',2),'Historial de talleres del alumno'],
   ['/learning-space/overview',rowId('learning_paths'),'Rutas y tareas visibles'],
   ['/messages/conversations',rowId('direct_conversations'),'Chats visibles'],
   ['/support/inbox',rowId('user_notifications'),'Notificaciones visibles'],
   ['/support/cases?queue=mine',plan.records.find(r=>r.table==='community_incidents'&&r.row.reporter_id===ids.alumno1)!.row.id,'Reportes propios visibles'],
  ]){
   const data=await api('alumno1',url);expect(includes(data.body,expectedId),label);
  }
  const messages=await api('alumno1','/messages/conversations/'+rowId('direct_conversations')+'/messages');expect(Array.isArray(messages.body)&&messages.body.length===3,'Conversación con tres mensajes');
  const invalid=await api('alumno2','/tutoring/sessions/'+rowId('tutoring_sessions'),[403,404]);expect([403,404].includes(invalid.status),'Otro alumno no accede a una tutoría privada');
  const requests=await api('profesor','/verification/for-validator');expect(includes(requests.body,ids.alumno2),'Profesor ve las postulaciones de prueba');
  const room=await api('profesor','/workshops/'+rowId('tutoring_workshops')+'/professor-room');expect(room.body.professor_observer===true,'Profesor accede como colaborador al taller');
  const adaptive=await api('alumno1','/learning-space/adaptive/overview');expect(adaptive.body.answeredCount>=3,'Aprendizaje adaptativo con tres respuestas simuladas');
  const recommendations=await api('alumno1','/recommendations/feed?limit=9');expect(recommendations.body.mode==='personalized'&&recommendations.body.items.length>0,'Recomendaciones personalizadas con coincidencias');
  const denied=await api('alumno1','/admin/users',[403]);expect(denied.status===403,'Alumno sin acceso administrativo');
  for(const file of plan.files){
   const note=await api('alumno2','/notes/'+file.noteId);
   const download=await fetch(note.body.fileUrl);const bytes=new Uint8Array(await download.arrayBuffer());
   expect(download.ok&&Buffer.from(bytes.subarray(0,5)).toString()==='%PDF-','PDF autorizado de '+file.label.split(']')[0]+']');
  }
  const version=await clients[0].rpc('direct_chat_deletion_version');
  const result={
   dataset:plan.dataset,verifiedAt:new Date().toISOString(),subjects:plan.subjects.map(s=>s.name),examplesPerSubject:3,
   plannedRecords:plan.records.length,byTable:summary.byTable,
   sessionStates:counts('tutoring_sessions','status'),workshopStates:counts('tutoring_workshops','status'),
   applicationStates:counts('project_applications','status'),challengeStates:counts('forum_posts','challenge_state'),
   existingRecordsPreserved:preserved,qaOnly:true,filesChecked:plan.files.length,
   workflowsCompleted:checkpoint.done.filter((s:string)=>s.startsWith('flow:')).length,
   adaptiveAnswers:checkpoint.done.filter((s:string)=>s.startsWith('adaptive:')).length,
   chatDeletionReady:!version.error&&Number(version.data)>=44,
   matching:recommendations.body.matching?.status||null,
   checks,limitations:['Cierres y valoraciones de tutorías requieren el tiempo y las confirmaciones del flujo real; no se precargaron reseñas.','El piloto adaptativo corresponde únicamente a Cálculo.','La formación inclusiva contiene una solicitud pendiente, no una acreditación real.']
  };
  await fs.writeFile(path.join(dir,'database-after.local'),JSON.stringify({createdAt:new Date().toISOString(),snapshots}));
  await fs.writeFile(path.join(dir,'verification.local'),JSON.stringify(result,null,2));
  const reportDir=path.join(root,'docs/datos-simulados-3-materias-2026-12-15');await fs.mkdir(reportDir,{recursive:true});await fs.writeFile(path.join(reportDir,'verification.json'),JSON.stringify(result,null,2));
  console.log(JSON.stringify(result,null,2));
 }finally{for(const client of clients)await client.auth.signOut();}
}
else throw Error('Usa plan, apply o verify.');
