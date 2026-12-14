import {test,mock} from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import {adminService,usersQuerySchema,auditQuerySchema,accountLookupSchema} from '../services/admin.service.js';
import {env} from '../config/env.js';
import {app} from '../app.js';

const actor={id:'00000000-0000-4000-8000-000000081001',platformAccess:{role:'admin' as const,source:'centralized' as const}};
const target='00000000-0000-4000-8000-000000081002';
const record={id:target,email:'student@example.test',display_name:'Estudiante',created_at:'2026-12-13T12:00:00Z'};
let respondForTest:(url:URL)=>any=()=>{throw Error('No remote access in tests');},callsForTest:URL[]=[];
mock.method(globalThis,'fetch',async(input:any,init:any)=>{
 const url=new URL(typeof input==='string'?input:input.url||String(input));callsForTest.push(url);
 const method=init?.method||'GET';assert.ok(['GET','HEAD'].includes(method)||method==='POST'&&url.pathname.endsWith('/rpc/admin_governance_state'),'Solo lecturas o RPC de estado');
 const response=respondForTest(url);
 return new Response(JSON.stringify(response.body),{status:response.status||200,headers:{'Content-Type':'application/json','Content-Range':response.range||'0-0/1'}});
});
function fixture(t:any,respond:(url:URL)=>any){
 const previous=env.supabaseServiceRoleKey;env.supabaseServiceRoleKey='isolated-private-fixture';t.after(()=>{env.supabaseServiceRoleKey=previous;});
 respondForTest=respond;callsForTest=[];return callsForTest;
}
function accountResponse(url:URL,role='professor'){
 const resource=url.pathname.split('/').at(-1);
 return {body:resource==='profiles'?[record]:resource==='user_access'?[{user_id:target,role}]:resource==='profile_offered_subjects'?[{profile_id:target},{profile_id:target}]:resource==='admin_governance_state'?{accounts:[{id:target,isAdmin:false,restrictions:[]}]}:url.pathname.includes('/auth/v1/admin/users/')?{id:target,email:record.email,email_confirmed_at:'2026-12-01T12:00:00Z'}:[]};
}
test('Administración: rutas nuevas requieren sesión y validadores rechazan roles académicos inventados',async()=>{
 for(const route of ['/api/admin/accounts/lookup?email=student@example.test','/api/admin/history'])assert.equal((await request(app).get(route)).status,401);
 assert.equal(usersQuerySchema.safeParse({role:'tutor'}).success,true);
 assert.equal(usersQuerySchema.safeParse({role:'superadmin'}).success,false);
 assert.equal(accountLookupSchema.safeParse({email:'incorrecto'}).success,false);
 assert.equal(auditQuerySchema.safeParse({kind:'private_messages'}).success,false);
 assert.equal(auditQuerySchema.safeParse({from:'2026-12-14T00:00:00Z',to:'2026-12-13T00:00:00Z'}).success,false);
});
test('Directorio: usa rol central aunque convivencia no esté disponible y filtra relaciones sin ambigüedad',async t=>{
 const calls=fixture(t,url=>url.pathname.endsWith('/admin_governance_state')?{status:404,body:{code:'PGRST202',message:'Missing'}}:accountResponse(url,'admin'));
 const result=await adminService.users(actor,{search:'',page:2,role:'tutor'});
 assert.equal(result.items[0].isAdmin,true);assert.equal(result.items[0].role,'admin');assert.equal(result.items[0].verifiedSubjects,2);assert.equal(result.governanceReady,false);
 const query=calls.find(url=>url.pathname.endsWith('/profiles'))!;
 assert.ok(query.searchParams.get('select')?.includes('user_access!user_access_user_id_fkey!inner'));
 assert.equal(query.searchParams.get('access.role'),'eq.user');assert.equal(query.searchParams.get('verified.is_verified'),'eq.true');
 assert.equal(query.searchParams.get('limit'),'20');assert.equal(query.searchParams.get('offset'),'20');
 assert.equal('access' in result.items[0],false);
});
test('Consulta exacta: confirma identidad en Auth y admite correos con comodines como texto literal',async t=>{
 const email='student_01@example.test';
 const calls=fixture(t,url=>{
  const response=accountResponse(url,'user');
  if(url.pathname.endsWith('/profiles'))response.body=[{...record,email}];
  if(url.pathname.includes('/auth/v1/admin/users/'))response.body={id:target,email,email_confirmed_at:'2026-12-01T12:00:00Z'};
  return response;
 });
 const result=await adminService.lookupAccount(actor,email);
 assert.equal(result.account.emailConfirmed,true);assert.equal(result.rolesReady,true);assert.equal(result.account.role,'user');assert.equal(result.account.verifiedSubjects,2);
 assert.equal(calls.find(url=>url.pathname.endsWith('/profiles'))!.searchParams.get('email'),'ilike.student\\_01@example.test');
});
test('Consulta exacta: un correo desactualizado no permite seleccionar una cuenta equivocada',async t=>{
 fixture(t,url=>url.pathname.includes('/auth/v1/admin/users/')?{body:{id:target,email:'changed@example.test',email_confirmed_at:'2026-12-01T12:00:00Z'}}:accountResponse(url));
 await assert.rejects(adminService.lookupAccount(actor,record.email),(error:any)=>error.status===409);
});
test('Historial: incluye catálogo y roles, pagina y omite instantáneas privadas',async t=>{
 const calls=fixture(t,url=>url.pathname.endsWith('/catalog_admin_audit')?{body:[{id:'bootstrap',actor_id:null,entity_kind:'account_role',entity_id:'schema-037',action:'centralize',reason:'Inicialización de roles',before_value:null,after_value:null},{id:'audit',actor_id:actor.id,entity_kind:'account_role',entity_id:target,action:'assign_role',reason:'Cambio comprobado',created_at:'2026-12-13T12:00:00Z',before_value:{role:'user',private_field:'never exposed'},after_value:{role:'professor'}}],range:'20-20/21'}:{body:[{...record,id:actor.id},{...record,id:target}]});
 const data=await adminService.history(actor,{search:'a%_',kind:'account_role',page:2,from:'2026-12-01T00:00:00Z',to:'2027-01-01T00:00:00Z'});
 assert.equal(data.total,21);assert.equal(data.items[1].beforeRole,'user');assert.equal(data.items[1].afterRole,'professor');assert.equal(data.items[1].target?.email,record.email);assert.equal('before_value' in data.items[0],false);assert.equal(calls[1].searchParams.get('id')?.includes('schema-037'),false);
 const query=calls[0].searchParams;assert.equal(query.get('reason'),'ilike.%a\\%\\_%');assert.equal(query.get('limit'),'20');assert.equal(query.get('offset'),'20');assert.ok(query.getAll('entity_kind').includes('eq.account_role'));
});
test('Resumen: cuenta solo medidas vigentes y no convierte módulos ausentes en cero pendientes',async t=>{
 const calls=fixture(t,url=>url.pathname.endsWith('/platform_word_rules')?{status:404,body:{code:'PGRST205',message:'Missing'}}:{body:[],range:'0-0/3'});
 const data=await adminService.overview(actor);assert.equal(data.users,3);assert.equal(data.wordRules,null);assert.equal(calls.some(url=>/recommendation_topics|academic_catalog_proposals/.test(url.pathname)),false);assert.equal(data.rolesReady,true);
 const restrictions=calls.filter(url=>url.pathname.endsWith('/moderation_measures'));assert.equal(restrictions.length,2);
 assert.ok(restrictions.every(url=>url.searchParams.get('scope')==='eq.account'&&url.searchParams.get('revoked_at')==='is.null'&&url.searchParams.has('starts_at')));
 assert.ok(restrictions.some(url=>url.searchParams.getAll('ends_at').length===2));
});
test('Directorio: pagina acreditaciones y cuenta más de mil sin ocultar tutores',async t=>{
 const calls=fixture(t,url=>{
  if(url.pathname.endsWith('/profile_offered_subjects'))return {body:Array.from({length:Number(url.searchParams.get('offset')||0)<1000?500:1},()=>({profile_id:target}))};
  return accountResponse(url,'user');
 });
 const result=await adminService.users(actor,{search:'',page:1});
 assert.equal(result.items[0].verifiedSubjects,1001);assert.equal(result.items[0].isTutor,true);
 assert.equal(calls.filter(url=>url.pathname.endsWith('/profile_offered_subjects')).length,3);
});
test('Permisos: profesor no consulta administración y un rol sin cambios no crea auditoría',async()=>{
 const professor={...actor,platformAccess:{role:'professor' as const,source:'centralized' as const}};
 for(const operation of [()=>adminService.overview(professor),()=>adminService.lookupAccount(professor,'student@example.test'),()=>adminService.history(professor,{search:'',kind:'all',page:1})])await assert.rejects(operation,(error:any)=>error.status===403);
 await assert.rejects(adminService.assignRole(actor,{email:'student@example.test',role:'user',expected_role:'user',identity_checked:true,reason:'Motivo suficientemente descriptivo para verificar la operación.'}),(error:any)=>error.status===400);
});
