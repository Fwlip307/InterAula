import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import request from 'supertest';
import {createTestPostgres} from './helpers/postgres.js';
import {adminDeletionService,accountDeletionSchema,subjectDeletionSchema} from '../services/adminDeletion.service.js';
import {app} from '../app.js';
import {supabasePublic} from '../lib/supabase.js';
import {accountAccessService} from '../lib/accountAccess.js';
import {env} from '../config/env.js';

const ids=[1,2,3,4,5].map(n=>'00000000-0000-4000-8000-'+String(43000+n).padStart(12,'0'));
const [admin,teacher,student,peer,empty]=ids;
const reason='La cuenta y sus dependencias se revisaron antes de confirmar esta eliminación.';

test('Borrado API: sesión, rol real, confirmación y actor del servidor obligatorios',async t=>{
 const body={email:'student@isolated.example.test',expected_role:'user',reason,confirmed:true};
 assert.equal(accountDeletionSchema.safeParse(body).success,true);
 assert.equal(subjectDeletionSchema.safeParse({expected_version:1,reason,confirmed:true}).success,true);
 for(const invalid of [{...body,confirmed:false},{...body,p_actor:peer},{...body,reason:'Corto'},{...body,name:'Cambio personal'}])assert.equal(accountDeletionSchema.safeParse(invalid).success,false);
 for(const url of ['/api/admin/users/'+student,'/api/admin/catalog/subjects/'+student])assert.equal((await request(app).delete(url).send(body)).status,401);
 const old=env.supabaseServiceRoleKey;env.supabaseServiceRoleKey='isolated-fixture';t.after(()=>{env.supabaseServiceRoleKey=old;});
 let role:'admin'|'professor'='professor',rpcCalls:any[]=[];
 t.mock.method(supabasePublic.auth,'getUser',async()=>({data:{user:{id:admin,user_metadata:{},app_metadata:{}}},error:null}));
 t.mock.method(accountAccessService,'resolve',async()=>({role,source:'centralized' as const}));
 t.mock.method(Object.getPrototypeOf(supabasePublic),'rpc',async(name:string,args:any)=>{rpcCalls.push({name,args});return {data:name==='admin_deletion_policy_version'?43:{deleted:true,id:student},error:null};});
 const remove=(id=student,doc:any=body)=>request(app).delete('/api/admin/users/'+id).set('Authorization','Bearer isolated').send(doc);
 assert.equal((await remove()).status,403);assert.equal(rpcCalls.length,0);
 role='admin';assert.equal((await remove(admin)).status,403);
 assert.equal((await remove(student,{...body,confirmed:false})).status,400);
 assert.equal((await remove(student,{...body,actor:peer})).status,400);
 assert.equal((await remove()).status,200);
 assert.equal(rpcCalls[0].name,'admin_delete_account');assert.equal(rpcCalls[0].args.p_actor,admin);assert.equal(rpcCalls[0].args.p_target,student);
 const subject=await request(app).delete('/api/admin/catalog/subjects/'+student).set('Authorization','Bearer isolated').send({expected_version:7,reason,confirmed:true});
 assert.equal(subject.status,200);assert.equal(rpcCalls[1].args.p_expected_version,7);
});

test('Borrado API: instalación pendiente, dependencias y conflictos no se presentan como éxito',async t=>{
 const old=env.supabaseServiceRoleKey;env.supabaseServiceRoleKey='isolated-fixture';t.after(()=>{env.supabaseServiceRoleKey=old;});
 let code='PGRST202';
 t.mock.method(Object.getPrototypeOf(supabasePublic),'rpc',async()=>({data:null,error:{code,message:'isolated'}}));
 const actor={id:admin,platformAccess:{role:'admin' as const,source:'centralized' as const}};
 assert.equal((await adminDeletionService.context(actor)).ready,false);
 await assert.rejects(adminDeletionService.subject(actor,student,{expected_version:1,reason,confirmed:true}),(error:any)=>error.status===503);
 code='23503';await assert.rejects(adminDeletionService.account(actor,student,{email:'student@isolated.example.test',expected_role:'user',reason,confirmed:true}),(error:any)=>error.status===409);
 code='40001';await assert.rejects(adminDeletionService.subject(actor,student,{expected_version:1,reason,confirmed:true}),(error:any)=>error.status===409);
});

test('SQL 043: borrado atómico con permisos, versiones, historial y protección de contribuciones',async t=>{
 const db=await createTestPostgres(),dir=path.resolve(import.meta.dirname,'../../../supabase/migrations');
 const sql=await fs.readFile(path.resolve(import.meta.dirname,'../../sql/043_admin_deletions.sql'),'utf8');
 const value=async(query:string,args:any[]=[])=> (await db.query<any>(query,args)).rows[0]?.value;
 const as=async(role:string,actor='')=>{await db.exec('RESET ROLE');await db.query("SELECT set_config('request.jwt.claim.sub',$1,false),set_config('request.jwt.claim.role',$2,false)",[actor,role]);await db.exec('SET ROLE '+role);};
 const removeAccount=(actor:string,target=student,email='student@isolated.example.test',role='user')=>value('SELECT public.admin_delete_account($1,$2,$3,$4,$5) AS value',[actor,target,email,role,reason]);
 const removeSubject=(id:string,version=1)=>value('SELECT public.admin_delete_subject($1,$2,$3,$4) AS value',[admin,id,version,reason]);
 try{
  for(const file of(await fs.readdir(dir)).filter(file=>file.endsWith('.sql')).sort())await db.exec(await fs.readFile(path.join(dir,file),'utf8'));
  await db.exec(sql);await db.exec(sql);
  await db.exec('GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role; GRANT SELECT ON auth.identities TO service_role');
  for(let i=0;i<ids.length;i++)await db.query('INSERT INTO auth.users(id,email,email_confirmed_at) VALUES($1,$2,now())',[ids[i],['admin','teacher','student','peer','empty'][i]+'@isolated.example.test']);
  await db.query("UPDATE public.user_access SET role='admin' WHERE user_id=$1",[admin]);
  await db.query("UPDATE public.user_access SET role='professor' WHERE user_id=$1",[teacher]);
  await t.test('Solo el servidor y un administrador vigente; no hay eliminación propia',async()=>{
   await as('authenticated',admin);await assert.rejects(removeAccount(admin),/permission denied/);
   await as('service_role');await assert.rejects(removeAccount(teacher),/administración|administraci|gesti|autorizad/);
   await assert.rejects(removeAccount(admin,admin,'admin@isolated.example.test','admin'),/propia cuenta/);
   await assert.rejects(removeAccount(admin,student,'wrong@isolated.example.test'),/cambió/);
   await assert.rejects(removeAccount(admin,student,'student@isolated.example.test','professor'),/cambió/);
   assert.equal(await value("SELECT count(*)::int AS value FROM public.catalog_admin_audit WHERE action='delete'"),0);
  });
  await t.test('Materia sin uso se elimina con versión y auditoría; versiones viejas se rechazan',async()=>{
   const subject=await value("INSERT INTO public.subjects(name) VALUES('Materia eliminable aislada') RETURNING id AS value");
   await assert.rejects(removeSubject(subject,2),/cambió/);
   assert.equal((await removeSubject(subject)).deleted,true);
   assert.equal(await value('SELECT count(*)::int AS value FROM public.subjects WHERE id=$1',[subject]),0);
   assert.equal(await value("SELECT before_value->>'name' AS value FROM public.catalog_admin_audit WHERE entity_id=$1",[subject]),'Materia eliminable aislada');
  });
  await t.test('Materia con acreditación o cualquier nueva relación conserva sus registros',async()=>{
   const subject=await value("INSERT INTO public.subjects(name) VALUES('Materia relacionada aislada') RETURNING id AS value");
   await db.query('INSERT INTO public.profile_offered_subjects(profile_id,subject_id,level) VALUES($1,$2,\'intermediate\')',[student,subject]);
   await assert.rejects(removeSubject(subject),/en uso/);
   assert.equal(await value('SELECT count(*)::int AS value FROM public.profile_offered_subjects WHERE subject_id=$1',[subject]),1);
   await db.exec('RESET ROLE');await db.exec('CREATE TABLE public.future_subject_usage(subject_id uuid REFERENCES public.subjects(id) ON DELETE CASCADE); GRANT SELECT ON public.future_subject_usage TO service_role');
   const future=await value("INSERT INTO public.subjects(name) VALUES('Materia con relación futura') RETURNING id AS value");
   await db.query('INSERT INTO public.future_subject_usage VALUES($1)',[future]);await as('service_role');
   await assert.rejects(removeSubject(future),/en uso/);
   assert.equal(await value('SELECT count(*)::int AS value FROM public.future_subject_usage WHERE subject_id=$1',[future]),1);
  });
  await t.test('Aportes ajenos impiden que el borrado de autor borre una conversación compartida',async()=>{
   const post=await value("INSERT INTO public.forum_posts(author_id,title,description) VALUES($1,'Consulta aislada para conservar','Descripción de la consulta para verificar dependencias.') RETURNING id AS value",[student]);
   await db.query("INSERT INTO public.forum_replies(post_id,author_id,content) VALUES($1,$2,'Respuesta que pertenece a otra persona')",[post,peer]);
   await assert.rejects(removeAccount(admin),/compartidas/);
   assert.equal(await value('SELECT count(*)::int AS value FROM auth.users WHERE id=$1',[student]),1);
   assert.equal(await value('SELECT count(*)::int AS value FROM public.forum_replies WHERE post_id=$1',[post]),1);
  });
  await t.test('Una cuenta eliminable pierde Auth, perfil y rol; se conserva una sola decisión auditada',async()=>{
   await db.exec('RESET ROLE');await db.query('INSERT INTO auth.identities(user_id) VALUES($1)',[empty]);await as('service_role');
   assert.equal((await removeAccount(admin,empty,'empty@isolated.example.test')).deleted,true);
   for(const [table,column] of [['auth.users','id'],['auth.identities','user_id'],['public.profiles','id'],['public.user_access','user_id']])assert.equal(await value('SELECT count(*)::int AS value FROM '+table+' WHERE '+column+'=$1',[empty]),0);
   assert.equal(await value("SELECT count(*)::int AS value FROM public.catalog_admin_audit WHERE entity_kind='account' AND entity_id=$1",[empty]),1);
   await assert.rejects(removeAccount(admin,empty,'empty@isolated.example.test'),/no encontrada/);
  });
  await t.test('Si falla la auditoría, la eliminación de Auth y perfil se revierte',async()=>{
   await db.exec('RESET ROLE');await db.exec("CREATE FUNCTION public.reject_account_audit_fixture() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.entity_kind='account' THEN RAISE EXCEPTION 'fixture audit failure';END IF;RETURN NEW;END $$; CREATE TRIGGER reject_account_audit_fixture BEFORE INSERT ON public.catalog_admin_audit FOR EACH ROW EXECUTE FUNCTION public.reject_account_audit_fixture()");
   await as('service_role');await assert.rejects(removeAccount(admin,peer,'peer@isolated.example.test'),/fixture audit failure/);
   assert.equal(await value('SELECT count(*)::int AS value FROM auth.users WHERE id=$1',[peer]),1);
   assert.equal(await value('SELECT count(*)::int AS value FROM public.profiles WHERE id=$1',[peer]),1);
  });
 }finally{await db.close();}
});
