import {test} from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import {app} from '../app.js';
import {supabasePublic} from '../lib/supabase.js';
import {accountAccessService} from '../lib/accountAccess.js';
const id='00000000-0000-4000-8000-000000042001';
test('Foro API: administrador puede consultar, pero no crear, editar, votar, responder ni evaluar con SQL anterior',async t=>{
 let role:'admin'|'professor'='admin';
 t.mock.method(supabasePublic.auth,'getUser',async()=>({data:{user:{id,user_metadata:{},app_metadata:{}}},error:null}));
 t.mock.method(accountAccessService,'resolve',async()=>({role,source:'centralized' as const}));
 t.mock.method(Object.getPrototypeOf(supabasePublic),'rpc',async()=>({data:{ready:true,canPublishChallenges:true,canParticipate:true},error:null}));
 const auth=(operation:any)=>operation.set('Authorization','Bearer isolated');
 const context=await auth(request(app).get('/api/forum/context'));assert.equal(context.status,200);assert.equal(context.body.data.canParticipate,false);assert.equal(context.body.data.canPublishChallenges,false);
 const operations=[
  ()=>request(app).post('/api/forum/posts'),()=>request(app).put('/api/forum/posts/'+id),()=>request(app).delete('/api/forum/posts/'+id),
  ()=>request(app).post('/api/forum/posts/'+id+'/upvote'),()=>request(app).patch('/api/forum/posts/'+id+'/solved'),
  ()=>request(app).post('/api/forum/posts/'+id+'/replies'),()=>request(app).put('/api/forum/replies/'+id),()=>request(app).delete('/api/forum/replies/'+id),
  ()=>request(app).patch('/api/forum/posts/'+id+'/replies/'+id+'/solution'),()=>request(app).patch('/api/forum/posts/'+id+'/challenge/state'),()=>request(app).patch('/api/forum/replies/'+id+'/review'),
 ];
 for(const operation of operations){const response=await auth(operation()).send({});assert.equal(response.status,403);assert.equal(response.body.details?.code,'FORUM_MODERATION_ONLY');}
 role='professor';const teacher=await auth(request(app).get('/api/forum/context'));assert.equal(teacher.body.data.canPublishChallenges,true);assert.equal(teacher.body.data.canParticipate,true);
 assert.equal((await auth(request(app).get('/api/admin/forum/context'))).status,403);
 assert.equal((await auth(request(app).post('/api/admin/forum/remove')).send({kind:'post',id,reason:'Motivo suficientemente descriptivo para comprobar la autorización.',expected_updated_at:'2026-12-14T12:00:00Z',confirmed:true})).status,403);
});
test('Moderación API: requiere sesión, confirmación y no acepta un actor elegido por el cliente',async t=>{
 assert.equal((await request(app).get('/api/admin/forum/context')).status,401);
 assert.equal((await request(app).post('/api/admin/forum/remove')).status,401);
 t.mock.method(supabasePublic.auth,'getUser',async()=>({data:{user:{id,user_metadata:{},app_metadata:{}}},error:null}));
 t.mock.method(accountAccessService,'resolve',async()=>({role:'admin' as const,source:'centralized' as const}));
 const body={kind:'post',id,reason:'Motivo suficientemente descriptivo para comprobar la autorización.',expected_updated_at:'2026-12-14T12:00:00Z',confirmed:true};
 for(const invalid of [{...body,confirmed:false},{...body,p_actor:id},{...body,reason:'Corto'}])assert.equal((await request(app).post('/api/admin/forum/remove').set('Authorization','Bearer isolated').send(invalid)).status,400);
});
