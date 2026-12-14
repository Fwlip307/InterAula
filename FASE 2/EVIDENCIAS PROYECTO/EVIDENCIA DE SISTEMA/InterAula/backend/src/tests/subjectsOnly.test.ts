import {test} from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import {app} from '../app.js';
import {academicService} from '../services/academic.service.js';
import {accountAccessService} from '../lib/accountAccess.js';
import {supabasePublic} from '../lib/supabase.js';
test('Catálogo simplificado: intereses se conservan y las propuestas y la edición de temas quedan retiradas',async()=>{
 assert.deepEqual(await academicService.contributionStatus('isolated'),{ready:true,canPropose:false});
 await assert.rejects(academicService.submit('isolated',{} as any),(error:any)=>error.status===410&&error.code==='CATALOG_PROPOSALS_RETIRED');
 await assert.rejects(academicService.save({id:'admin',platformAccess:{role:'admin',source:'centralized'}},'isolated','topics',{} as any),(error:any)=>error.status===410&&error.code==='SUBJECTS_ONLY');
});
test('API de catálogo: sesiones antiguas no pueden enviar propuestas ni editar temas',async t=>{
 const id='00000000-0000-4000-8000-000000044001';
 t.mock.method(supabasePublic.auth,'getUser',async()=>({data:{user:{id,user_metadata:{},app_metadata:{}}},error:null}));
 t.mock.method(accountAccessService,'resolve',async()=>({role:'admin' as const,source:'centralized' as const}));
 t.mock.method(Object.getPrototypeOf(supabasePublic),'rpc',()=>{throw Error('El flujo retirado no debe escribir en la base de datos.');});
 const auth=(operation:any)=>operation.set('Authorization','Bearer isolated');
 const status=await auth(request(app).get('/api/academic/contribution-status'));assert.equal(status.status,200);assert.equal(status.body.data.canPropose,false);
 const topic={name:'Tema nuevo',category:'Informática',aliases:[],reason:'Motivo descriptivo para validar el cambio de alcance.'};
 assert.equal((await auth(request(app).post('/api/academic/proposals')).send({...topic,kind:'subjects'})).status,410);
 assert.equal((await auth(request(app).post('/api/academic/catalog/topics')).send(topic)).status,410);
 assert.equal((await auth(request(app).post('/api/admin/catalog/topics')).send(topic)).status,410);
});
