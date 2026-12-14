import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import request from 'supertest';
import {createTestPostgres} from './helpers/postgres.js';
import {accountRoleSchema} from '../services/admin.service.js';
import {app} from '../app.js';
import {supabasePublic} from '../lib/supabase.js';
import {accountAccessService} from '../lib/accountAccess.js';
import {moderationService} from '../services/moderation.service.js';
import {env} from '../config/env.js';

test('Rol simple: solo correo, selección y rol anterior; rechaza datos personales o permisos inventados',async()=>{
 const document={email:'student@isolated.example.test',role:'professor',expected_role:'user'};
 assert.equal(accountRoleSchema.safeParse(document).success,true);
 for(const invalid of [{...document,role:'tutor'},{...document,role:'superadmin'},{...document,actor:'chosen-by-client'},{...document,display_name:'Nuevo nombre'},{...document,reason:'Dato que el cliente ya no debe enviar'},{...document,identity_checked:true}])assert.equal(accountRoleSchema.safeParse(invalid).success,false);
 assert.equal((await request(app).post('/api/admin/roles').send(document)).status,401);
 assert.equal((await request(app).get('/api/session/access')).status,401);
});

test('API → SQL: selección inmediata persiste roles y auditoría sin motivo ni casillas del cliente',async t=>{
 const db=await createTestPostgres(),dir=path.resolve(import.meta.dirname,'../../../supabase/migrations');
 const ids=[1,2,3,4].map(n=>'00000000-0000-4000-8000-'+String(44000+n).padStart(12,'0'));
 const [admin,student,teacher]=ids;
 let actor=admin,rpcCalls=0;
 const value=async(query:string,args:any[]=[])=> (await db.query<any>(query,args)).rows[0]?.value;
 const previous=env.supabaseServiceRoleKey;env.supabaseServiceRoleKey='isolated-fixture';
 t.after(()=>{env.supabaseServiceRoleKey=previous;});
 try{
  for(const file of(await fs.readdir(dir)).filter(file=>file.endsWith('.sql')&&Number(file.slice(0,3))<=41).sort())await db.exec(await fs.readFile(path.join(dir,file),'utf8'));
  await db.exec('GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role');
  for(let i=0;i<ids.length;i++)await db.query('INSERT INTO auth.users(id,email,email_confirmed_at) VALUES($1,$2,$3)',[ids[i],['admin','student','teacher','unconfirmed'][i]+'@isolated.example.test',i===3?null:'2026-12-14T12:00:00Z']);
  await db.query("UPDATE public.user_access SET role='admin' WHERE user_id=$1",[admin]);
  await db.query("UPDATE public.user_access SET role='professor' WHERE user_id=$1",[teacher]);
  await db.exec("SELECT set_config('request.jwt.claim.role','service_role',false); SET ROLE service_role");
  t.mock.method(supabasePublic.auth,'getUser',async()=>({data:{user:{id:actor,user_metadata:{},app_metadata:{}}},error:null}));
  t.mock.method(accountAccessService,'resolve',async()=>({role:await value('SELECT role AS value FROM public.user_access WHERE user_id=$1',[actor]),source:'centralized' as const}));
  t.mock.method(moderationService,'summary',async()=>({account:false} as any));
  t.mock.method(Object.getPrototypeOf(supabasePublic),'rpc',async(name:string,args:any)=>{
   assert.equal(name,'admin_set_account_role');rpcCalls++;
   assert.ok(args.p_reason.length>=30);assert.match(args.p_reason,/administrador autenticado/);
   try{return {data:await value('SELECT public.admin_set_account_role($1,$2,$3,$4,$5) AS value',[args.p_actor,args.p_email,args.p_role,args.p_expected_role,args.p_reason]),error:null};}
   catch(error:any){return {data:null,error:{code:error.code,message:error.message}};}
  });
  const assign=(email:string,role:string,expected_role:string)=>request(app).post('/api/admin/roles').set('Authorization','Bearer isolated').send({email,role,expected_role});
  await t.test('Asigna y retira profesor y administrador; conserva las cuentas y escribe historial automático',async()=>{
   for(const [before,after] of [['user','professor'],['professor','admin'],['admin','user']]){
    const response=await assign('student@isolated.example.test',after,before);
    assert.equal(response.status,200,JSON.stringify(response.body));assert.equal(response.body.data.role,after);
    assert.equal(await value('SELECT role AS value FROM public.user_access WHERE user_id=$1',[student]),after);
    actor=student;const session=await request(app).get('/api/session/access?user_id='+admin).set('Authorization','Bearer isolated');actor=admin;
    assert.equal(session.status,200);assert.deepEqual(session.body.data,{role:after});assert.match(session.headers['cache-control'],/no-store/);
   }
   assert.equal((await assign('teacher@isolated.example.test','user','professor')).status,200);
   assert.equal(await value('SELECT count(*)::int AS value FROM public.profiles WHERE id IN($1,$2)',[student,teacher]),2);
   assert.equal(await value("SELECT count(*)::int AS value FROM public.catalog_admin_audit WHERE entity_kind='account_role' AND action='assign_role'"),4);
  });
  await t.test('Rol antiguo no sobrescribe el actual, cuenta propia y correo no confirmado siguen protegidos',async()=>{
   assert.equal((await assign('student@isolated.example.test','admin','professor')).status,409);
   assert.equal(await value('SELECT role AS value FROM public.user_access WHERE user_id=$1',[student]),'user');
   assert.equal((await assign('admin@isolated.example.test','user','admin')).status,403);
   const response=await assign('unconfirmed@isolated.example.test','professor','user');
   assert.equal(response.status,400);assert.match(response.body.error,/correo confirmado/);
   assert.equal(await value("SELECT count(*)::int AS value FROM public.catalog_admin_audit WHERE entity_kind='account_role' AND action='assign_role'"),4);
  });
  await t.test('Usuario no administra roles y el servidor no ejecuta SQL para una solicitud sin permisos',async()=>{
   actor=student;const before=rpcCalls;
   assert.equal((await assign('teacher@isolated.example.test','professor','user')).status,403);assert.equal(rpcCalls,before);
  });
 }finally{await db.close();}
});
