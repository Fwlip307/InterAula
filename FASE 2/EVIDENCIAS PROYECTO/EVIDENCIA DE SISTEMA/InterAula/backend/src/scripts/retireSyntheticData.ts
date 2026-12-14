import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import {getAdminSupabase} from '../lib/supabase.js';
import {buildSyntheticCleanup,canonicalJson,matchesCleanupState,type CleanupSnapshot,type CleanupOperation} from '../lib/syntheticDataCleanup.js';
const root=path.resolve(import.meta.dirname,'../../..'),dir=path.join(root,'docs/cleanup-2026-12-14');
const file=path.join(dir,'database-before.local'),bytes=await fs.readFile(file),snapshot:CleanupSnapshot=JSON.parse(bytes.toString('utf8'));
const schema=JSON.parse(await fs.readFile(path.join(dir,'schema.local'),'utf8'));
const approved=process.argv.filter(arg=>arg.startsWith('--allow-thread=')).map(arg=>arg.slice('--allow-thread='.length));
const plan=buildSyntheticCleanup(snapshot,{allowRealRepliesForPosts:approved,nullablePathSubject:!schema.definitions.learning_paths.required?.includes('subject_id')});
const summary={updates:Object.fromEntries([...new Set(plan.updates.map(op=>op.table))].map(table=>[table,plan.updates.filter(op=>op.table===table).length])),deletes:Object.fromEntries([...new Set(plan.deletes.map(op=>op.table))].map(table=>[table,plan.deletes.filter(op=>op.table===table).length])),accountsToDelete:plan.authDeletes.length,deferred:plan.deferred,protectedLearningPaths:(snapshot.snapshots.learning_paths||[]).length,protectedStages:(snapshot.snapshots.learning_path_stages||[]).length};
await fs.writeFile(path.join(dir,'plan.local'),JSON.stringify({createdAt:new Date().toISOString(),approved,plan,summary},null,2));
if(!process.argv.includes('--apply')){console.log(JSON.stringify({dryRun:true,...summary},null,2));process.exit(0);}
const db=getAdminSupabase(),digest=crypto.createHash('sha256').update(bytes).digest('hex'),checkpointFile=path.join(dir,'checkpoint.local');
let checkpoint:{digest:string;done:string[];audit?:boolean}={digest,done:[]};
try{checkpoint=JSON.parse(await fs.readFile(checkpointFile,'utf8'));}catch(error:any){if(error.code!=='ENOENT')throw error;}
if(checkpoint.digest!==digest)throw Error('El respaldo cambió: se requiere revisión antes de continuar.');
const done=new Set(checkpoint.done),key=(op:CleanupOperation)=>op.table+':'+canonicalJson(op.key)+(op.patch?':update':':delete');
async function save(){checkpoint.done=[...done];await fs.writeFile(checkpointFile,JSON.stringify(checkpoint,null,2));}
function check(error:any,step:string){if(error)throw Error(step+':'+String(error.code||'UNAVAILABLE'));}
async function current(op:CleanupOperation){let query=db.from(op.table).select('*');for(const [column,value]of Object.entries(op.key))query=query.eq(column,value);const r=await query.maybeSingle();check(r.error,'READ_'+op.table);return r.data;}
const operations=[...plan.updates,...plan.deletes];
const completedDeletes=()=>plan.deletes.filter(op=>done.has(key(op)));
for(const op of operations){if(done.has(key(op)))continue;const row=await current(op);if(!matchesCleanupState(op,row,completedDeletes()))throw Error('El registro cambió desde el respaldo; no se inicia la limpieza: '+op.table);}
for(const account of plan.authDeletes){
 if(done.has('auth:'+account.id))continue;
 const r=await db.auth.admin.getUserById(account.id);check(r.error,'AUTH_RECHECK');
 const live=r.data.user;
 if(!live||live.email!==account.email||(live.app_metadata?.interaula_demo_set||live.user_metadata?.interaula_demo_set)!==(account.app_metadata?.interaula_demo_set||account.user_metadata?.interaula_demo_set))throw Error('La identidad ficticia cambió; limpieza detenida.');
}
const buckets=await db.storage.listBuckets();check(buckets.error,'STORAGE_BUCKETS');
const files:{bucket:string;name:string}[]=[];
async function storage(bucket:string,prefix:string,depth=0){
 if(depth>8)throw Error('STORAGE_DEPTH');
 for(let offset=0;;offset+=100){const r=await db.storage.from(bucket).list(prefix,{limit:100,offset});check(r.error,'STORAGE_LIST');
  for(const item of r.data||[]){if(item.name.includes('/')||item.name==='..')throw Error('STORAGE_PATH');const name=prefix+'/'+item.name;if(item.id)files.push({bucket,name});else await storage(bucket,name,depth+1);}
  if((r.data||[]).length<100)break;
 }
}
for(const account of plan.authDeletes.filter(account=>!done.has('auth:'+account.id)))for(const bucket of buckets.data||[])await storage(bucket.id,account.id);
for(const item of files){
 const r=await db.storage.from(item.bucket).download(item.name);check(r.error,'STORAGE_BACKUP');
 const output=crypto.createHash('sha256').update(item.bucket+'/'+item.name).digest('hex')+'.local';
 await fs.writeFile(path.join(dir,output),new Uint8Array(await r.data!.arrayBuffer()));
}
await fs.writeFile(path.join(dir,'storage-manifest.local'),JSON.stringify(files,null,2));
for(const op of operations){
 const identity=key(op);if(done.has(identity))continue;
 const row=await current(op);if(!matchesCleanupState(op,row,completedDeletes()))throw Error('El registro cambió durante la limpieza: '+op.table);
 if(!op.patch&&(op.table==='forum_posts'||op.table==='projects')){
  const relations=op.table==='forum_posts'?[['forum_replies','post_id'],['forum_post_votes','post_id']]:[['project_positions','project_id'],['project_members','project_id'],['project_applications','project_id'],['project_deliverables','project_id']];
  for(const [table,column]of relations){const related=await db.from(table).select('id').eq(column,op.before.id).limit(1);check(related.error,'RECHECK_'+table);if(related.data?.length)throw Error('Hay nuevos aportes asociados: se conserva el contenido para revisión.');}
 }
 let query=op.patch?db.from(op.table).update(op.patch):db.from(op.table).delete();
 for(const [column,value]of Object.entries(op.key))query=query.eq(column,value);
 if(row?.updated_at)query=query.eq('updated_at',row.updated_at);
 if(op.table==='subjects')query=query.eq('name',op.before.name).eq('catalog_version',op.before.catalog_version);
 if(op.table==='profile_offered_subjects')query=query.eq('is_verified',false);
 if(op.table==='tutor_assessment_attempts')query=query.eq('state','failed').eq('score',0).is('granted_at',null);
 const r=await query.select(Object.keys(op.key).join(','));check(r.error,'WRITE_'+op.table);
 if(r.data?.length!==1)throw Error('La operación no confirmó un único registro: '+op.table);
 done.add(identity);await save();
}
for(const item of files){const r=await db.storage.from(item.bucket).remove([item.name]);check(r.error,'STORAGE_REMOVE');}
for(const account of plan.authDeletes){
 if(done.has('auth:'+account.id))continue;
 const r=await db.auth.admin.deleteUser(account.id);check(r.error,'AUTH_DELETE');
 done.add('auth:'+account.id);await save();
}
if(!checkpoint.audit){const r=await db.from('catalog_admin_audit').insert({actor_id:null,action:'retire_synthetic_data',entity_kind:'data_cleanup',entity_id:digest,reason:'Retirada de datos ficticios con respaldo privado, identidades comprobadas y conservación del progreso de aprendizaje.',before_value:{counts:summary},after_value:{applied:true,approvedThreads:approved}});check(r.error,'AUDIT');checkpoint.audit=true;await save();}
console.log(JSON.stringify({applied:true,backupCreated:true,privateBackup:'docs/cleanup-2026-12-14/database-before.local',...summary},null,2));
