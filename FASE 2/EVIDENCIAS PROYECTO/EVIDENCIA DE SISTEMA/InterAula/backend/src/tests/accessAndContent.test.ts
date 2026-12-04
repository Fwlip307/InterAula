import {test} from 'node:test';
import assert from 'node:assert/strict';
import {resolveAccountAccess} from '../lib/accountAccess.js';
import {supabasePublic} from '../lib/supabase.js';
import {env} from '../config/env.js';
import {mapNoteToDto} from '../services/notes.service.js';
import {remoteNotesService} from '../services/remote/notes.service.js';

test('Acceso: la autoridad central gana a los metadatos y los fallos no habilitan el respaldo antiguo',async t=>{
 const previous=env.supabaseServiceRoleKey;env.supabaseServiceRoleKey='isolated-role-key';
 const user={id:'00000000-0000-4000-8000-000000098001',app_metadata:{interaula_permissions:['catalog_admin']}};
 let response:any={data:{role:'user'},error:null},legacyReads=0;
 t.mock.method(Object.getPrototypeOf(supabasePublic),'rpc',async()=>response);
 t.mock.method(Object.getPrototypeOf(supabasePublic),'from',()=>{legacyReads++;const query:any=Promise.resolve({data:{profile_id:user.id},error:null});for(const method of ['select','eq','maybeSingle'])query[method]=()=>query;return query;});
 try{
  assert.deepEqual(await resolveAccountAccess(user),{role:'user',source:'centralized'});assert.equal(legacyReads,0);
  response={data:{role:'admin'},error:null};assert.deepEqual(await resolveAccountAccess({...user,app_metadata:{}}),{role:'admin',source:'centralized'});
  response={data:null,error:{code:'42501'}};await assert.rejects(resolveAccountAccess(user),(error:any)=>error.status===503);assert.equal(legacyReads,0);
  response={data:null,error:{code:'PGRST202'}};assert.deepEqual(await resolveAccountAccess(user),{role:'admin',source:'legacy'});
  assert.deepEqual(await resolveAccountAccess({...user,app_metadata:{}}),{role:'professor',source:'legacy'});
  response={data:{role:'invented'},error:null};await assert.rejects(resolveAccountAccess(user),(error:any)=>error.status===503);
 }finally{env.supabaseServiceRoleKey=previous;}
});
test('Apuntes: HTML canónico, Markdown derivado y presentación conservada sin duplicar el texto escrito',async t=>{
 const user={id:'00000000-0000-4000-8000-000000098002'};let inserted:any;
 t.mock.method(Object.getPrototypeOf(supabasePublic),'from',()=>{
  const query:any={insert:(row:any)=>{inserted=row;return query;},select:()=>query,single:async()=>({data:{...inserted,id:'note',author:{display_name:'Autor de prueba'}},error:null})};return query;
 });
 const metadata={documentFormat:'presentation',slides:[{id:'slide',htmlContent:'<p>Diapositiva preservada</p>'}]};
 const note=await remoteNotesService.createNote(user,'isolated',{title:'Ejemplo',content_html:'<h1>Título</h1><p><strong>Contenido correcto</strong></p>',content_markdown:'Versión desactualizada',content_json:metadata});
 assert.equal(inserted.content_markdown,'');assert.ok(note.contentMarkdown.includes('# Título'));assert.ok(note.contentMarkdown.includes('**Contenido correcto**'));assert.ok(!note.contentMarkdown.includes('desactualizada'));assert.deepEqual(note.contentJson,metadata);
 assert.equal(mapNoteToDto({content_html:'',content_markdown:'Apunte histórico solo Markdown'}).contentMarkdown,'Apunte histórico solo Markdown');
});

