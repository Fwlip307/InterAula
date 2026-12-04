// Pre-037 installation contracts; accountRoles.test.ts exercises the migrated authority.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import request from 'supertest';
import {app} from '../app.js';
import {supabasePublic} from '../lib/supabase.js';
import {env} from '../config/env.js';
import {canManageCatalog,adminService} from '../services/admin.service.js';
import {verificationBackendService} from '../services/verification.service.js';
import {createTestPostgres} from './helpers/postgres.js';
const id=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');

test('Administración SQL: autoridad de servidor, versiones, auditoría, roles separados y sin autoaprobación',async()=>{
 const db=await createTestPostgres(),dir=path.resolve(import.meta.dirname,'../../../supabase');
 const actor=id(3001),teacher=id(3002),student=id(3003);
 const scalar=async(sql:string,args:any[]=[])=> (await db.query<any>(sql,args)).rows[0].value;
 try{
  for(const file of(await fs.readdir(path.join(dir,'migrations'))).filter(f=>f.endsWith('.sql')&&Number(f.slice(0,3))<=36).sort())await db.exec(await fs.readFile(path.join(dir,'migrations',file),'utf8'));
  for(const who of [actor,teacher,student])await db.query('INSERT INTO auth.users(id,email,email_confirmed_at,raw_app_meta_data) VALUES($1,$2,now(),$3)',[who,who+'@example.test',JSON.stringify(who===actor?{interaula_permissions:['catalog_admin']}:{})]);
  const activate=await fs.readFile(path.join(dir,'ACTIVAR_ADMINISTRACION.sql'),'utf8');await db.exec(activate);await db.exec(activate);
  assert.equal(await scalar("SELECT has_function_privilege('authenticated','public.admin_save_catalog_entry(uuid,text,jsonb)','EXECUTE') AS value"),false);
  assert.equal(await scalar("SELECT has_table_privilege('authenticated','public.catalog_admin_audit','INSERT') AS value"),false);
  assert.equal(await scalar("SELECT has_table_privilege('authenticated','public.subjects','UPDATE') AS value"),false);
  const before=await scalar('SELECT count(*)::int AS value FROM public.subjects');
  const save=async(who:string,kind:string,doc:any)=>scalar('SELECT public.admin_save_catalog_entry($1,$2,$3::jsonb) AS value',[who,kind,JSON.stringify(doc)]);
  const doc={name:'Materia de revisión',category:'Ciencias',reason:'Se incorpora una materia para la validación aislada.'};
  await assert.rejects(save(student,'subjects',doc),/administración/);
  const subject=await save(actor,'subjects',doc);assert.equal(subject.catalog_version,1);
  assert.equal(await scalar('SELECT count(*)::int AS value FROM public.subjects'),before+1);
  await assert.rejects(save(actor,'subjects',{...doc,name:'MATERIA DE REVISIÓN'}),/Ya existe/);
  await db.query("UPDATE public.subjects SET category='Humanidades' WHERE id=$1",[subject.id]);
  await assert.rejects(save(actor,'subjects',{...doc,id:subject.id,expected_version:1}),/cambió/);
  const refreshed=await save(actor,'subjects',{...doc,id:subject.id,expected_version:2});assert.equal(refreshed.catalog_version,3);
  const topic=await save(actor,'topics',{id:'new-topic',name:'Tema de revisión',category:'Ciencias',aliases:['ejemplo'],reason:'Se incorpora un nuevo tema para la prueba aislada.'});
  assert.equal(topic.catalog_version,1);
  await assert.rejects(save(actor,'topics',{id:'duplicate-topic',name:'TEMA DE REVISIÓN',category:'Ciencias',aliases:[],reason:doc.reason}),/Ya existe/);
  await db.query("INSERT INTO public.user_topic_interests(user_id,topic_id,intent) VALUES($1,'new-topic','interest')",[student]);
  await assert.rejects(save(actor,'topics',{...topic,name:'Un significado distinto',expected_version:1,reason:doc.reason,catalog_version:undefined}),/conserva su identidad/);
  const designate=async(email:string,enabled:boolean)=>scalar('SELECT public.admin_set_academic_validator($1,$2,$3,$4) AS value',[actor,email,enabled,'Se comprobó la identidad y responsabilidad docente de la cuenta de prueba.']);
  await assert.rejects(designate(actor+'@example.test',true),/designación propia/);
  await designate(teacher+'@example.test',true);
  assert.equal(await scalar('SELECT count(*)::int AS value FROM public.profile_offered_subjects WHERE is_verified'),0);
  assert.equal(await scalar('SELECT public.is_academic_validator($1) AS value',[actor]),false);
  await db.query("SELECT set_config('request.jwt.claim.sub',$1,false),set_config('request.jwt.claim.role','authenticated',false)",[student]);
  await db.query("INSERT INTO public.profile_offered_subjects(profile_id,subject_id,level) VALUES($1,$2,'basic')",[student,subject.id]);
  const application=await scalar("INSERT INTO public.tutor_verification_requests(tutor_id,subject_id) VALUES($1,$2) RETURNING to_jsonb(id) AS value",[student,subject.id]);
  await assert.rejects(db.query("UPDATE public.tutor_verification_requests SET status='approved' WHERE id=$1",[application]),/propia postulación/);
  await db.query("SELECT set_config('request.jwt.claim.sub',$1,false)",[teacher]);
  await db.query("UPDATE public.tutor_verification_requests SET status='approved',reviewer_feedback='Dictamen de una prueba aislada, sin cuentas reales' WHERE id=$1",[application]);
  assert.equal(await scalar('SELECT is_verified AS value FROM public.profile_offered_subjects WHERE profile_id=$1 AND subject_id=$2',[student,subject.id]),true);
  assert.equal(await scalar("SELECT count(*)::int AS value FROM public.catalog_admin_audit WHERE action='review' AND actor_id=$1",[teacher]),1);
  await assert.rejects(save(actor,'subjects',{...doc,id:subject.id,name:'Otra materia distinta',expected_version:3}),/materia acreditada/);
  await designate(teacher+'@example.test',false);
  assert.equal(await scalar('SELECT public.is_academic_validator($1) AS value',[teacher]),false);
  assert.ok((await scalar('SELECT count(*)::int AS value FROM public.catalog_admin_audit'))>=5);
 }finally{await db.close();}
});

test('API administrativa: no acepta roles del perfil, metadatos editables ni cuerpos con privilegios',async t=>{
 const user={id:id(4000),user_metadata:{interaula_permissions:['catalog_admin'],role:'admin'},app_metadata:{}};
 assert.equal(canManageCatalog(user),false);
 assert.equal(canManageCatalog({...user,app_metadata:{interaula_permissions:['catalog_admin']}}),false);
 assert.equal(canManageCatalog({...user,platformAccess:{role:'admin',source:'centralized'}}),true);
 assert.equal(canManageCatalog({...user,app_metadata:{interaula_permissions:['catalog_admin'],interaula_demo_set:'fictitious'}}),false);
 for(const url of ['/api/admin/context','/api/admin/catalog','/api/admin/overview','/api/admin/audit','/api/admin/users'])assert.equal((await request(app).get(url)).status,401);
 t.mock.method(supabasePublic.auth,'getUser',async()=>({data:{user},error:null}));
 assert.equal((await request(app).get('/api/admin/catalog').set('Authorization','Bearer isolated')).status,403);
 assert.equal((await request(app).get('/api/admin/users').set('Authorization','Bearer isolated')).status,403);
 assert.equal((await request(app).get('/api/admin/users?page=0').set('Authorization','Bearer isolated')).status,400);
 assert.equal((await request(app).post('/api/admin/catalog/subjects').set('Authorization','Bearer isolated').send({name:'Materia',category:null,reason:'Motivo suficientemente largo',role:'admin'})).status,400);
 // An old audit table alone does not mean the new catalog migration is ready.
 const previousKey=env.supabaseServiceRoleKey;
 env.supabaseServiceRoleKey='isolated-admin-test-key';
 try{
  let complete=false;
  t.mock.method(Object.getPrototypeOf(supabasePublic),'rpc',async(name:string)=>({data:name==='is_academic_validator'?false:null,error:name==='assert_catalog_administrator'&&!complete?{code:'PGRST202'}:null}));
  t.mock.method(Object.getPrototypeOf(supabasePublic),'from',()=>({select:(columns:string)=>({limit:async()=>({data:[],error:columns==='catalog_version'&&!complete?{code:'42703'}:null})})}));
  const admin={...user,app_metadata:{interaula_permissions:['catalog_admin']}};
  assert.deepEqual(await adminService.context(admin,'isolated'),{canManageCatalog:true,canReviewTutors:false,schemaReady:false,role:'admin',roleSource:'legacy',canReviewIncidents:false});
  complete=true;
  assert.deepEqual(await adminService.context(admin,'isolated'),{canManageCatalog:true,canReviewTutors:false,schemaReady:true,role:'admin',roleSource:'legacy',canReviewIncidents:false});
 }finally{env.supabaseServiceRoleKey=previousKey;}
 const calls:any[]=[];t.mock.method(adminService,'context',async(...args:any[])=>{calls.push(args);return {canManageCatalog:false,canReviewTutors:false,schemaReady:false};});
 assert.equal((await request(app).get('/api/admin/context').set('Authorization','Bearer isolated')).status,200);
 assert.equal(calls[0][0].id,user.id);
});

test('Directorio administrativo: pagina cuentas, limita campos y escapa la búsqueda sin exponer preferencias privadas',async t=>{
 const previousKey=env.supabaseServiceRoleKey;env.supabaseServiceRoleKey='isolated-directory-key';
 const calls:URL[]=[];const account=id(4501);
 t.mock.method(globalThis,'fetch',async(input:any,init:any)=>{
  const url=new URL(typeof input==='string'?input:input.url);calls.push(url);
  const table=url.pathname.split('/').at(-1);
  const rows=table==='profiles'?[{id:account,display_name:'Cuenta aislada',email:'account@example.test',institution:null,career:null,created_at:'2026-11-30T12:00:00Z'}]:table==='academic_validators'?[{profile_id:account}]:table==='admin_governance_state'?{accounts:[{id:account,isAdmin:false,restrictions:[]}]}:[];
  assert.ok(!String(init?.headers).includes('password'));
  return new Response(JSON.stringify(rows),{status:200,headers:{'Content-Type':'application/json','Content-Range':table==='profiles'?'20-20/41':'0-0/1'}});
 });
 try{
  const result=await adminService.users({id:id(4500),app_metadata:{interaula_permissions:['catalog_admin']}},{search:'a,b%_"',page:2});
  assert.equal(result.total,41);assert.equal(result.pageSize,20);assert.equal(result.items[0].isProfessor,true);assert.equal(result.items[0].isTutor,false);
  assert.equal('learning_preferences' in result.items[0],false);
  const profiles=calls.find(url=>url.pathname.endsWith('/profiles'))!;
  assert.equal(profiles.searchParams.get('limit'),'20');assert.equal(profiles.searchParams.get('offset'),'20');
  assert.ok(!profiles.searchParams.get('select')!.includes('*'));
  assert.ok(!profiles.searchParams.get('select')!.includes('learning_preferences'));
  assert.ok(profiles.searchParams.get('or')!.includes('a,b\\%\\_\\"'));
  assert.equal(calls.length,4);assert.equal(result.governanceReady,true);
 }finally{env.supabaseServiceRoleKey=previousKey;}
});

test('Revisión manual: rechaza autoevaluación, respuesta antigua y aprobación sin respaldo',async t=>{
 const reviewer=id(5001),student=id(5002),timestamp='2026-11-28T10:00:00.000Z';
 let row:any={tutor_id:student,subject_id:id(5003),document_path:null,practical_submission:'Solución',defense_notes:'Explicación',assigned_validator_id:null,updated_at:timestamp};
 let writes=0;
 t.mock.method(Object.getPrototypeOf(supabasePublic),'from',(table:string)=>{
  const data=table==='academic_validators'?{profile_id:reviewer}:row;
  const query:any=Promise.resolve({data,error:null});
  for(const method of ['select','eq','in','neq','maybeSingle','single'])query[method]=()=>query;
  query.update=()=>{writes++;return query;};return query;
 });
 const dto={status:'approved' as const,reviewer_feedback:'Respaldo y solución revisados con una justificación suficiente.',expected_updated_at:timestamp};
 await assert.rejects(verificationBackendService.reviewVerificationRequest({id:student},'isolated',id(5004),dto),/propia postulación/);
 await assert.rejects(verificationBackendService.reviewVerificationRequest({id:reviewer},'isolated',id(5004),{...dto,expected_updated_at:'2026-11-28T09:00:00.000Z'}),(e:any)=>e.status===409);
 await assert.rejects(verificationBackendService.reviewVerificationRequest({id:reviewer},'isolated',id(5004),dto),(e:any)=>e.status===400);
 assert.equal(writes,0);
});
