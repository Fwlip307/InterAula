import {test} from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import {app} from '../app.js';
import {supabasePublic} from '../lib/supabase.js';
import {accountAccessService} from '../lib/accountAccess.js';
import {moderationService} from '../services/moderation.service.js';
import {governanceService,accountRestrictionSchema,adminRestoreAccountSchema,restoreAccountSchema} from '../services/governance.service.js';
import {accountDeletionSchema} from '../services/adminDeletion.service.js';
import {env} from '../config/env.js';

const actor='00000000-0000-4000-8000-000000045001',target='00000000-0000-4000-8000-000000045002';
test('Usuarios: duración y confirmación bastan; motivos no se aceptan en las acciones simplificadas',()=>{
 for(const days of [0,1,7,30])assert.equal(accountRestrictionSchema.safeParse({days,confirmed:true}).success,true);
 for(const body of [{days:7,confirmed:false},{days:7},{days:15,confirmed:true},{days:7,confirmed:true,reason:'No se pide este campo.'}])assert.equal(accountRestrictionSchema.safeParse(body).success,false);
 assert.equal(adminRestoreAccountSchema.safeParse({confirmed:true}).success,true);
 assert.equal(adminRestoreAccountSchema.safeParse({confirmed:false}).success,false);
 assert.equal(adminRestoreAccountSchema.safeParse({confirmed:true,reason:'Revisión de los antecedentes de la apelación realizada desde el expediente.'}).success,true);
 assert.equal(accountDeletionSchema.safeParse({email:'selected@example.test',expected_role:'user',confirmed:true}).success,true);
 assert.equal(accountDeletionSchema.safeParse({email:'selected@example.test',expected_role:'user',confirmed:true,reason:'Campo retirado'}).success,false);
 // Professor appeals/reviews retain their existing input contract.
 assert.equal(restoreAccountSchema.safeParse({confirmed:true}).success,false);
});

test('Usuarios API: confirma antes de ejecutar y conserva actor, duración e historial automático',async t=>{
 const old=env.supabaseServiceRoleKey;env.supabaseServiceRoleKey='isolated-fixture';t.after(()=>{env.supabaseServiceRoleKey=old;});
 let role:'admin'|'professor'='admin';
 const calls:{name:string;args:any}[]=[];
 t.mock.method(supabasePublic.auth,'getUser',async()=>({data:{user:{id:actor,user_metadata:{},app_metadata:{}}},error:null}));
 t.mock.method(accountAccessService,'resolve',async()=>({role,source:'centralized' as const}));
 t.mock.method(moderationService,'summary',async()=>({account:false} as any));
 t.mock.method(Object.getPrototypeOf(supabasePublic),'rpc',async(name:string,args:any)=>{calls.push({name,args});return {data:{id:target,deleted:true},error:null};});
 const ban=(id=target,body:any={days:7,confirmed:true},auth=true)=>{const operation=request(app).post('/api/admin/users/'+id+'/restrictions');if(auth)operation.set('Authorization','Bearer isolated');return operation.send(body);};
 const restore=(body:any={confirmed:true})=>request(app).post('/api/admin/restrictions/'+target+'/revoke').set('Authorization','Bearer isolated').send(body);
 const deletion={email:'selected@example.test',expected_role:'user',confirmed:true};
 const remove=(id=target,body:any=deletion)=>request(app).delete('/api/admin/users/'+id).set('Authorization','Bearer isolated').send(body);
 assert.equal((await ban(target,{days:7,confirmed:true},false)).status,401);
 for(const body of [{days:7,confirmed:false},{days:7},{days:7,confirmed:true,p_actor:target},{days:15,confirmed:true}])assert.equal((await ban(target,body)).status,400);
 assert.equal((await restore({confirmed:false})).status,400);
 assert.equal((await remove(target,{...deletion,confirmed:false})).status,400);
 assert.equal(calls.length,0);
 for(const days of [1,7,30,0]){
  assert.equal((await ban(target,{days,confirmed:true})).status,200);
  const saved=calls.at(-1)!;assert.equal(saved.name,'admin_restrict_account');assert.equal(saved.args.p_actor,actor);assert.equal(saved.args.p_target,target);assert.equal(saved.args.p_days,days);
  assert.ok(saved.args.p_reason.length>=40);assert.match(saved.args.p_reason,/confirmada por un administrador/);
  if(days)assert.match(saved.args.p_reason,new RegExp(days+' días'));else assert.match(saved.args.p_reason,/sin vencimiento/);
 }
 assert.equal((await restore()).status,200);assert.equal(calls.at(-1)!.name,'admin_revoke_account_restriction');assert.ok(calls.at(-1)!.args.p_reason.length>=40);
 const caseReason='La apelación se revisó desde su expediente y corresponde levantar esta suspensión.';
 assert.equal((await restore({reason:caseReason,confirmed:true})).status,200);assert.equal(calls.at(-1)!.args.p_reason,caseReason);
 assert.equal((await remove()).status,200);assert.equal(calls.at(-1)!.name,'admin_delete_account');assert.equal(calls.at(-1)!.args.p_expected_role,'user');assert.match(calls.at(-1)!.args.p_reason,/Eliminación permanente/);
 const before=calls.length;
 assert.equal((await ban(actor)).status,403);assert.equal((await remove(actor)).status,403);
 role='professor';assert.equal((await ban()).status,403);assert.equal((await restore()).status,403);assert.equal((await remove()).status,403);
 assert.equal(calls.length,before);
});

test('Integración: conserva el mensaje de apelación en el directorio junto al formulario simplificado',async t=>{
 const old=env.supabaseServiceRoleKey;env.supabaseServiceRoleKey='isolated-fixture';t.after(()=>{env.supabaseServiceRoleKey=old;});
 const caseId='00000000-0000-4000-8000-000000045003';
 t.mock.method(Object.getPrototypeOf(supabasePublic),'rpc',async(name:string)=>{
  assert.equal(name,'admin_governance_state');
  return {data:{accounts:[{id:target,restrictions:[{caseId,canRevoke:false,appealed:true}]}]},error:null};
 });
 const query:any={
  select:()=>query,
  in:(column:string,ids:string[])=>{assert.equal(column,'incident_id');assert.deepEqual(ids,[caseId]);return query;},
  eq:(column:string,value:string)=>{assert.equal(column,'kind');assert.equal(value,'appeal');return query;},
  order:async(column:string,options:{ascending:boolean})=>{assert.equal(column,'created_at');assert.equal(options.ascending,false);return {data:[{incident_id:caseId,body:'Mi apelación más reciente'},{incident_id:caseId,body:'Mensaje anterior'}],error:null};},
 };
 t.mock.method(Object.getPrototypeOf(supabasePublic),'from',(table:string)=>{assert.equal(table,'community_incident_events');return query;});
 const state=await governanceService.state({id:actor,platformAccess:{role:'admin',source:'centralized'}},[target]);
 assert.equal(state.ready,true);assert.equal(state.accounts[0].restrictions[0].appealMessage,'Mi apelación más reciente');
 assert.equal(state.accounts[0].restrictions[0].canRevoke,true);
});
