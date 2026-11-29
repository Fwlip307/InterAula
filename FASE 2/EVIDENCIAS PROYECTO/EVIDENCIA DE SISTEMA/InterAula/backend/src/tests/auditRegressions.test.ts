import {test} from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import {app} from '../app.js';
import {messagingService,__resetLocalMessagingForTests,__seedLocalMessagingProfileForTests} from '../services/messaging.service.js';
import {env} from '../config/env.js';
import {supabasePublic} from '../lib/supabase.js';
import {remoteNotesService} from '../services/remote/notes.service.js';

test('Peticiones malformadas: IDs inválidos y filtros estructurados devuelven 400 antes de consultar la base',async()=>{
 for(const route of ['/notes/not-a-uuid','/projects/not-a-uuid','/profiles/not-a-uuid','/forum/posts/not-a-uuid',
  '/notes?search[bad]=value','/notes?search=a&search=b','/forum/posts?search[bad]=value','/projects?search[bad]=value']){
  const res=await request(app).get('/api'+route);
  assert.equal(res.status,400,route);
  assert.equal(JSON.stringify(res.body).includes('stack'),false);
 }
});

test('Mensajería: tras 200 mensajes muestra los más recientes en orden cronológico',async()=>{
 __resetLocalMessagingForTests();
 const a={id:'00000000-0000-4000-8000-000000000001'},b={id:'00000000-0000-4000-8000-000000000002'};
 __seedLocalMessagingProfileForTests({...a,display_name:'A'});
 __seedLocalMessagingProfileForTests({...b,display_name:'B'});
 const conv=await messagingService.createOrOpenConversation(a,'test',{recipient_id:b.id});
 for(let i=0;i<205;i++)await messagingService.sendMessage(a,'test',conv.id,'Mensaje '+i);
 const messages=await messagingService.getMessages(b,'test',conv.id);
 assert.equal(messages.length,200);
 assert.equal(messages[0].body,'Mensaje 5');
 assert.equal(messages.at(-1)?.body,'Mensaje 204');
});

test('Un archivo ausente no oculta los demás apuntes ni expone una URL sin permiso',async t=>{
 const uploaded={id:'upload',author_id:'author',title:'Archivo',file_url:'storage://academic-notes/author/missing.pdf',source_type:'upload'};
 const editor={id:'editor',author_id:'author',title:'Apunte',content_html:'<p>Contenido</p>'};
 t.mock.method(Object.getPrototypeOf(supabasePublic),'from',(table:string)=>{
  const query:any={then:(resolve:any)=>Promise.resolve({data:table==='academic_notes'?[uploaded,editor]:[{id:'author',display_name:'Autor'}],error:null}).then(resolve)};
  for(const name of ['select','order','in','eq'])query[name]=()=>query;
  return query;
 });
 t.mock.method(Object.getPrototypeOf(supabasePublic.storage),'from',()=>({createSignedUrl:async()=>({data:null,error:{message:'Object missing'}})}));
 const notes=await remoteNotesService.getNotes();
 assert.equal(notes.length,2);
 assert.equal(notes[0].fileUrl,null);
 assert.equal(notes[0].fileUnavailable,true);
 assert.match(notes[1].contentHtml,/Contenido/);
});

test('Búsqueda de contactos filtra antes del límite y los errores no se disfrazan de lista vacía',async t=>{
 const previous=env.persistenceMode;env.persistenceMode='supabase';t.after(()=>{env.persistenceMode=previous;});
 let search='',failure=false;
 t.mock.method(Object.getPrototypeOf(supabasePublic),'from',()=>{
  const query:any={then:(resolve:any)=>Promise.resolve(failure?{data:null,error:{code:'PGRST205',message:'missing'}}:{data:search?[{id:'last-profile',display_name:'Persona fuera de los primeros 60'}]:[],error:null}).then(resolve)};
  for(const name of ['select','neq','order','limit'])query[name]=()=>query;
  query.or=(filter:string)=>{search=filter;return query;};
  return query;
 });
 const found=await messagingService.searchContacts({id:'owner'},'token','Persona');
 assert.equal(found[0]?.id,'last-profile');
 assert.match(search,/display_name\.ilike/);
 failure=true;
 await assert.rejects(messagingService.searchContacts({id:'owner'},'token','Persona'),{status:503});
});
