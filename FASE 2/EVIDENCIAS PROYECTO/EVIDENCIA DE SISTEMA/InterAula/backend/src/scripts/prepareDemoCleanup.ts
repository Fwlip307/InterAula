import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import {createClient} from '@supabase/supabase-js';

const root=path.resolve(import.meta.dirname,'../../..');
const dir=path.join(root,'docs/auditoria-2026-11-27');
const client=createClient(process.env.SUPABASE_URL!,process.env.SUPABASE_SECRET_KEY||process.env.SUPABASE_SERVICE_ROLE_KEY!,{auth:{persistSession:false,autoRefreshToken:false}});
const legacy='interaula-demo-interests-v1',presentation='interaula-demo-presentacion-v1';
const uuid=(label:string)=>{const hash=crypto.createHash('md5').update(label).digest('hex');return [hash.slice(0,8),hash.slice(8,12),hash.slice(12,16),hash.slice(16,20),hash.slice(20)].join('-');};
async function rows(table:string,column?:string,values:string[]=[]){
 if(column&&!values.length)return [];
 const result:any[]=[];
 for(let offset=0;;offset+=1000){
  let q=client.from(table).select('*').range(offset,offset+999);if(column)q=q.in(column,values);
  const {data,error}=await q;if(error)throw Error('INVENTORY_FAILED:'+table+':'+error.code);
  result.push(...data);if(data.length<1000)break;
 }
 return result;
}
const topics=await rows('recommendation_topics');
const expected=new Map<string,string>();
for(const topic of topics)for(const role of ['teach','learn','hidden'])expected.set(uuid(legacy+':'+role+':'+topic.id),'demo-'+topic.id+'-'+role+'@interaula.example.invalid');
for(const seat of ['a','b'])expected.set(uuid(legacy+':seat:'+seat),'demo-seat-'+seat+'@interaula.example.invalid');
const allProfiles=await rows('profiles');
const authUsers:any[]=[];
for(let page=1;;page++){
 const {data,error}=await client.auth.admin.listUsers({page,perPage:100});if(error)throw Error('AUTH_INVENTORY_FAILED');
 authUsers.push(...data.users);if(data.users.length<100)break;if(page>=100)throw Error('AUTH_PAGE_LIMIT');
}
const presentationUsers=authUsers.filter(u=>u.app_metadata?.interaula_demo_set===presentation&&/^presentacion\.[a-z0-9]+@interaula\.example\.invalid$/.test(u.email||''));
const ids=new Set<string>([...allProfiles.filter(p=>expected.get(p.id)===p.email).map(p=>p.id),...presentationUsers.map(u=>u.id)]);
const list=[...ids];
const snapshots:Record<string,any[]>={profiles:allProfiles.filter(p=>ids.has(p.id))};
const ownerTables:Record<string,string>={academic_notes:'author_id',forum_posts:'author_id',projects:'owner_id',tutoring_workshops:'tutor_id',study_tasks:'user_id',quick_ideas:'user_id',topic_assessments:'user_id',learning_paths:'user_id',adaptive_learning_goals:'user_id',adaptive_skill_mastery:'user_id',adaptive_practice_attempts:'user_id',tutor_assessment_attempts:'user_id',tutor_verification_requests:'tutor_id',profile_offered_subjects:'profile_id',profile_needed_subjects:'profile_id',user_badges:'profile_id',recommendation_preferences:'user_id',user_topic_interests:'user_id',user_notifications:'recipient_id'};
for(const [table,column] of Object.entries(ownerTables))snapshots[table]=await rows(table,column,list);
const blocked:string[]=[];
const approvedApplication=process.argv.find(arg=>arg.startsWith('--allow-application='))?.split('=')[1];
if(approvedApplication&&!/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(approvedApplication))throw Error('INVALID_APPROVED_APPLICATION');
for(const [table,column] of [['community_reviewers','profile_id'],['academic_validators','profile_id'],['moderation_measures','subject_id']])if((await rows(table,column,list)).length)blocked.push('Privilegios o medidas: '+table);
const sessions=[...await rows('tutoring_sessions','student_id',list),...await rows('tutoring_sessions','tutor_id',list)];
snapshots.tutoring_sessions=[...new Map(sessions.map(s=>[s.id,s])).values()];
if(sessions.some(s=>ids.has(s.student_id)!==ids.has(s.tutor_id)))blocked.push('Sesiones con personas reales');
const workshops=await rows('tutoring_workshops');
const enrollments=await rows('workshop_enrollments');
const tutorByWorkshop=new Map(workshops.map(w=>[w.id,w.tutor_id]));
if(enrollments.some(e=>ids.has(e.student_id)!==ids.has(tutorByWorkshop.get(e.workshop_id))))blocked.push('Talleres con personas reales');
snapshots.workshop_enrollments=enrollments.filter(e=>ids.has(e.student_id));
for(const [table,column,parents,actor] of [
 ['forum_replies','post_id','forum_posts','author_id'],
 ['project_members','project_id','projects','profile_id'],
 ['project_applications','project_id','projects','applicant_id'],
 ['project_deliverables','project_id','projects','created_by'],
] as const){
 const related=await rows(table,column,snapshots[parents].map(p=>p.id));snapshots[table]=related;
 if(related.some(r=>r[actor]&&!ids.has(r[actor])&&!(table==='project_applications'&&r.id===approvedApplication)))blocked.push('Contribuciones reales: '+table);
}
const incidents=await rows('community_incidents');
snapshots.community_incidents=incidents.filter(c=>ids.has(c.reporter_id)||ids.has(c.respondent_id));
if(snapshots.community_incidents.some(c=>!ids.has(c.reporter_id)||!ids.has(c.respondent_id)||c.assigned_reviewer))blocked.push('Incidencias con personas reales o asignadas');
const participants=await rows('direct_conversation_participants');
const convIds=new Set(participants.filter(p=>ids.has(p.user_id)).map(p=>p.conversation_id));
if(participants.some(p=>convIds.has(p.conversation_id)&&!ids.has(p.user_id)))blocked.push('Conversaciones con personas reales');
snapshots.direct_conversation_participants=participants.filter(p=>convIds.has(p.conversation_id));
snapshots.direct_messages=await rows('direct_messages','conversation_id',[...convIds]);
const buckets=await client.storage.listBuckets();if(buckets.error)throw Error('STORAGE_BUCKETS_FAILED');
const files:{bucket:string;name:string}[]=[];
async function listFiles(bucket:string,prefix:string,depth=0){
 if(depth>8)throw Error('STORAGE_DEPTH_LIMIT');
 for(let offset=0;;offset+=100){
  const {data,error}=await client.storage.from(bucket).list(prefix,{limit:100,offset});if(error)throw Error('STORAGE_LIST_FAILED');
  for(const item of data){
   if(item.name.includes('/')||item.name.includes('..'))throw Error('STORAGE_PATH_INVALID');
   const name=prefix+'/'+item.name;
   if(item.id)files.push({bucket,name});else await listFiles(bucket,name,depth+1);
  }
  if(data.length<100)break;
 }
}
const work=(buckets.data||[]).flatMap(bucket=>list.map(id=>({bucket:bucket.id,id})));
for(let offset=0;offset<work.length;offset+=8)await Promise.all(work.slice(offset,offset+8).map(item=>listFiles(item.bucket,item.id)));
await fs.mkdir(dir,{recursive:true});
await fs.writeFile(path.join(dir,'demo-backup.local'),JSON.stringify({createdAt:new Date().toISOString(),auth:presentationUsers,snapshots,files},null,2));
const report={checkedAt:new Date().toISOString(),demoAccounts:ids.size,legacyProfiles:snapshots.profiles.filter(p=>expected.has(p.id)).length,presentationAccounts:presentationUsers.length,counts:Object.fromEntries(Object.entries(snapshots).map(([name,data])=>[name,data.length])),files:files.length,blocked,filesRemoved:0};
if(process.argv.includes('--remove-files')){
 if(blocked.length)throw Error('CLEANUP_BLOCKED: '+blocked.join('; '));
 for(const file of files){
  if(!ids.has(file.name.split('/')[0]))throw Error('STORAGE_OWNER_INVALID');
  const downloaded=await client.storage.from(file.bucket).download(file.name);if(downloaded.error)throw Error('STORAGE_BACKUP_FAILED');
  const filename=crypto.createHash('sha256').update(file.bucket+'/'+file.name).digest('hex')+'.local';
  await fs.writeFile(path.join(dir,filename),new Uint8Array(await downloaded.data.arrayBuffer()));
  const removed=await client.storage.from(file.bucket).remove([file.name]);if(removed.error)throw Error('STORAGE_REMOVE_FAILED');
  report.filesRemoved++;
 }
}
await fs.writeFile(path.join(dir,'demo-cleanup-preflight.json'),JSON.stringify(report,null,2));
console.log(JSON.stringify(report));
