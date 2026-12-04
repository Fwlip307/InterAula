import {test} from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import {app} from '../app.js';
import {supabasePublic} from '../lib/supabase.js';
import {forumChallengeService} from '../services/forumChallenge.service.js';
const id='00000000-0000-4000-8000-000000099101';
test('Desafíos API: sesión, permisos, validación estricta y campos de revisión protegidos',async t=>{
 assert.equal((await request(app).get('/api/forum/context')).status,401);
 assert.equal((await request(app).patch('/api/forum/posts/'+id+'/challenge/state').send({})).status,401);
 assert.equal((await request(app).patch('/api/forum/replies/'+id+'/review').send({})).status,401);
 t.mock.method(supabasePublic.auth,'getUser',async()=>({data:{user:{id,user_metadata:{role:'admin'},app_metadata:{}}},error:null}));
 t.mock.method(forumChallengeService,'context',async()=>({ready:true,canPublishChallenges:false,canParticipate:true}));
 const document={title:'Problema académico',description:'Resuelve y explica esta problemática para la comunidad.',post_type:'desafio',subject_id:id,challenge_difficulty:'intermediate',tags:[]};
 assert.equal((await request(app).post('/api/forum/posts').set('Authorization','Bearer isolated').send(document)).status,403);
 assert.equal((await request(app).post('/api/forum/posts').set('Authorization','Bearer isolated').send({...document,author_id:id})).status,400);
 assert.equal((await request(app).post('/api/forum/posts').set('Authorization','Bearer isolated').send({...document,subject_id:null})).status,400);
 assert.equal((await request(app).post('/api/forum/posts').set('Authorization','Bearer isolated').send({...document,challenge_resources:[{title:'Archivo',url:'javascript:alert(1)'}]})).status,400);
 assert.equal((await request(app).patch('/api/forum/replies/'+id+'/review').set('Authorization','Bearer isolated').send({expected_version:1,featured:true,feedback:'Retroalimentación suficientemente detallada',reviewed_by:id})).status,400);
 assert.equal((await request(app).patch('/api/forum/posts/'+id+'/challenge/state').set('Authorization','Bearer isolated').send({expected_version:1,state:'resolved',feedback:'Bien'})).status,400);
});

