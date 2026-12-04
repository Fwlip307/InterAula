// Pre-037 installation contracts; accountRoles.test.ts exercises the migrated authority.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import request from 'supertest';
import {createTestPostgres} from './helpers/postgres.js';
import {app} from '../app.js';
import {supabasePublic} from '../lib/supabase.js';
import {governanceService} from '../services/governance.service.js';
import {adminService} from '../services/admin.service.js';
import {moderationService} from '../services/moderation.service.js';
import {requireDatabaseResult,HttpError} from '../lib/httpError.js';

const id=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
async function fixture(){
 const db=await createTestPostgres(),dir=path.resolve(import.meta.dirname,'../../../supabase/migrations');
 for(const file of(await fs.readdir(dir)).filter(file=>file.endsWith('.sql')&&Number(file.slice(0,3))<=36).sort())await db.exec(await fs.readFile(path.join(dir,file),'utf8'));
 await db.exec('GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role');
 const [admin,otherAdmin,teacher,member,student]=[88001,88002,88003,88004,88005].map(id);
 for(const who of [admin,otherAdmin,teacher,member,student])await db.query('INSERT INTO auth.users(id,email,email_confirmed_at,raw_app_meta_data) VALUES($1,$2,now(),$3)',[who,who+'@isolated.example.test',JSON.stringify([admin,otherAdmin].includes(who)?{interaula_permissions:['catalog_admin']}:{})]);
 await db.query("INSERT INTO public.academic_validators(profile_id,role_title) VALUES($1,'Profesor de prueba')",[teacher]);
 const as=async(role:string,who='')=>{await db.exec('RESET ROLE');await db.query("SELECT set_config('request.jwt.claim.sub',$1,false),set_config('request.jwt.claim.role',$2,false)",[who,role]);await db.exec('SET ROLE '+role);};
 const value=async(sql:string,args:any[]=[])=> (await db.query<any>(sql,args)).rows[0]?.value;
 const subject=await value('SELECT id AS value FROM public.subjects ORDER BY name LIMIT 1');
 await as('authenticated',member);
 await db.query("INSERT INTO public.profile_offered_subjects(profile_id,subject_id,level) VALUES($1,$2,'basic')",[member,subject]);
 const verification=await value('INSERT INTO public.tutor_verification_requests(tutor_id,subject_id) VALUES($1,$2) RETURNING id AS value',[member,subject]);
 await as('authenticated',teacher);
 await db.query("UPDATE public.tutor_verification_requests SET status='approved',reviewer_feedback='Validación académica sintética para comprobar el gobierno de la plataforma' WHERE id=$1",[verification]);
 await as('service_role');
 return {db,dir,admin,otherAdmin,teacher,member,student,subject,as,value};
}

test('Gobierno SQL: suspensión auditada, expiración, reservas, protección de administradores y revisión independiente',async()=>{
 const f=await fixture(),{db,admin,otherAdmin,member,student,subject}=f;
 try{
  const activation=await fs.readFile(path.join(f.dir,'../ACTIVAR_GESTION_DE_PLATAFORMA.sql'),'utf8');
  assert.equal(activation,await fs.readFile(path.join(f.dir,'035_platform_governance.sql'),'utf8'));
  await db.exec('RESET ROLE');await db.exec(activation);await db.exec(activation);await f.as('service_role');
  await assert.rejects(f.value('SELECT public.admin_restrict_account($1,$2,7,$3) AS value',[student,member,'Motivo suficientemente detallado de una suspensión de prueba.']),/administración/);
  await assert.rejects(f.value('SELECT public.admin_restrict_account($1,$2,7,$3) AS value',[admin,admin,'Motivo suficientemente detallado de una suspensión de prueba.']),/administradora/);
  await assert.rejects(f.value('SELECT public.admin_restrict_account($1,$2,7,$3) AS value',[admin,otherAdmin,'Motivo suficientemente detallado de una suspensión de prueba.']),/administradora/);
  await f.as('authenticated',student);
  const session=await f.value("INSERT INTO public.tutoring_sessions(student_id,tutor_id,subject_id,scheduled_at) VALUES($1,$2,$3,now()+interval '2 days') RETURNING id AS value",[student,member,subject]);
  await assert.rejects(f.value('SELECT public.admin_restrict_account($1,$2,7,$3) AS value',[admin,member,'Motivo suficientemente detallado de una suspensión de prueba.']),/permission denied/);
  await f.as('service_role');
  const decision=await f.value('SELECT public.admin_restrict_account($1,$2,7,$3) AS value',[admin,member,'Se confirmó una conducta que requiere suspender temporalmente la cuenta de prueba.']);
  assert.ok(decision.id);assert.ok(decision.endsAt);
  assert.equal(await f.value('SELECT status AS value FROM public.tutoring_sessions WHERE id=$1',[session]),'cancelled');
  const state=await f.value('SELECT public.admin_governance_state($1,$2) AS value',[admin,[member,admin]]);
  assert.equal(state.accounts.find((row:any)=>row.id===admin).isAdmin,true);
  assert.equal(state.accounts.find((row:any)=>row.id===member).restrictions.length,1);
  await assert.rejects(f.value('SELECT public.admin_restrict_account($1,$2,7,$3) AS value',[admin,member,'No se puede duplicar una restricción que sigue activa en esta cuenta.']),/suspensión activa/);
  await f.as('authenticated',member);
  assert.equal((await f.value('SELECT public.get_my_moderation_summary() AS value')).account,true);
  await assert.rejects(db.query("UPDATE public.profiles SET bio='Intento de escritura durante suspensión' WHERE id=$1",[member]),/restringida/);
  const detail=await f.value('SELECT public.get_incident($1) AS value',[decision.caseId]);assert.equal(detail.canAppeal,true);
  await f.value("SELECT public.act_on_incident($1,'appeal',$2,$3) AS value",[decision.caseId,'Solicito una revisión independiente de la suspensión de prueba.',detail.revision]);
  await f.as('service_role');
  await assert.rejects(f.value('SELECT public.admin_revoke_account_restriction($1,$2,$3) AS value',[admin,decision.id,'La apelación debe ser revisada por otra persona responsable autorizada.']),/otro responsable/);
  await f.value('SELECT public.admin_revoke_account_restriction($1,$2,$3) AS value',[otherAdmin,decision.id,'Se revisaron los antecedentes y corresponde retirar la suspensión de prueba.']);
  await f.as('authenticated',member);assert.equal((await f.value('SELECT public.get_my_moderation_summary() AS value')).account,false);
  await db.query("UPDATE public.profiles SET bio='Cuenta recuperada' WHERE id=$1",[member]);
  await f.as('service_role');
  assert.equal(await f.value("SELECT count(*)::int AS value FROM public.catalog_admin_audit WHERE entity_kind='account_restriction'"),2);
  const next=await f.value('SELECT public.admin_restrict_account($1,$2,1,$3) AS value',[admin,member,'Segunda decisión independiente para comprobar que la suspensión vence correctamente.']);
  await db.query("UPDATE public.moderation_measures SET starts_at=now()-interval '2 days',ends_at=now()-interval '1 day' WHERE id=$1",[next.id]);
  await f.as('authenticated',member);assert.equal((await f.value('SELECT public.get_my_moderation_summary() AS value')).account,false);
 }catch(error:any){console.error('Isolated governance SQL:',error.query);throw error;}finally{await db.close();}
});

test('Filtro SQL: solo publicaciones públicas, palabras completas, HTML, tildes, versiones y acceso privado',async()=>{
 const f=await fixture(),{db,admin,member,student,subject}=f;
 const save=(document:any)=>f.value('SELECT public.admin_save_word_rule($1,$2) AS value',[admin,JSON.stringify(document)]);
 const doc={term:'término prohibido',enabled:true,reason:'Expresión sintética para comprobar el filtro de publicaciones.'};
 try{
  const rule=await save(doc);assert.equal(rule.version,1);
  await assert.rejects(save({...doc,term:'TERMINO PROHIBIDO'}),/duplicate key/);
  await assert.rejects(save({...doc,id:rule.id,expected_version:4}),/regla cambió/);
  await f.as('authenticated',student);
  await assert.rejects(db.query('SELECT * FROM public.platform_word_rules'),/permission denied/);
  const post=(text:string)=>db.query("INSERT INTO public.forum_posts(author_id,title,description,category) VALUES($1,'Pregunta de comprobación',$2,'general')",[student,text]);
  await assert.rejects(post('Contiene TÉRMINO PROHIBIDO dentro de una frase.'),/expresión restringida/);
  await post('La palabra pretermino prohibidox no coincide con la expresión completa.');
  const note=(visibility:string,html:string,draft=false)=>f.value("INSERT INTO public.academic_notes(author_id,title,content_html,visibility,is_draft) VALUES($1,'Apunte de comprobación',$2,$3,$4) RETURNING id AS value",[student,html,visibility,draft]);
  await assert.rejects(note('public','<p>término&nbsp;prohibido</p>'),/expresión restringida/);
  await assert.rejects(note('public','<p>t&#233;rmino prohibido</p>'),/expresión restringida/);
  await assert.rejects(note('public','<p>t&eacute;rmino&Tab;prohibido</p>'),/expresión restringida/);
  await assert.rejects(note('public','<p>te\u0301rmino prohibido</p>'),/expresión restringida/);
  await assert.rejects(note('public','<p>tér<em>mino</em> prohibido</p>'),/expresión restringida/);
  await note('private','<p>término prohibido</p>');
  const draft=await note('public','<p>término prohibido</p>',true);
  await assert.rejects(db.query('UPDATE public.academic_notes SET is_draft=false WHERE id=$1',[draft]),/expresión restringida/);
  const conv=await f.value('SELECT public.create_or_open_direct_conversation($1) AS value',[member]);
  await db.query("INSERT INTO public.direct_messages(conversation_id,sender_id,body) VALUES($1,$2,'Este mensaje privado contiene término prohibido y queda fuera del filtro público.')",[conv,student]);
  const project=await f.value("SELECT public.save_collaborative_project(NULL,$1::jsonb) AS value",[JSON.stringify({title:'Proyecto término prohibido',visibility:'private',positions:[]})]);
  await assert.rejects(db.query("UPDATE public.projects SET visibility='public',status='open' WHERE id=$1",[project]),/expresión restringida/);
  await db.query("UPDATE public.projects SET title='Proyecto privado de prueba' WHERE id=$1",[project]);
  await db.query("INSERT INTO public.project_positions(project_id,title) VALUES($1,'Vacante término prohibido')",[project]);
  await assert.rejects(db.query("UPDATE public.projects SET visibility='public',status='open' WHERE id=$1",[project]),/expresión restringida/);
  await f.as('authenticated',member);
  await assert.rejects(db.query("INSERT INTO public.tutoring_workshops(tutor_id,subject_id,title,room_id,scheduled_at) VALUES($1,$2,'Taller término prohibido','governance-test-room',now()+interval '5 days')",[member,subject]),/expresión restringida/);
  await f.as('service_role');
  const disabled=await save({...doc,id:rule.id,expected_version:1,enabled:false});assert.equal(disabled.version,2);
  await f.as('authenticated',student);await post('Ahora se permite término prohibido porque la regla se desactivó.');
  await f.as('service_role');
  await db.query("INSERT INTO public.academic_validators(profile_id,role_title) VALUES($1,'Permiso antiguo de prueba')",[admin]);
  assert.equal(await f.value('SELECT public.is_academic_validator($1) AS value',[admin]),false);
  await f.as('anon');
  const staff=await db.query<any>('SELECT * FROM public.tutor_availability_limits WHERE profile_id IN($1,$2)',[admin,f.teacher]);
  assert.equal(staff.rows.length,2);assert.ok(staff.rows.every(row=>row.tutoring_unavailable&&row.community_unavailable));
 }catch(error:any){console.error('Isolated filter SQL:',error.query);throw error;}finally{await db.close();}
});

test('Gobierno HTTP: cuenta normal no administra, cuerpos estrictos y error de filtro recuperable',async t=>{
 const normal={id:id(89001),email:'normal@isolated.example.test',app_metadata:{},user_metadata:{role:'admin',interaula_permissions:['catalog_admin']}};
 for(const url of ['/api/admin/governance','/api/admin/word-rules'])assert.equal((await request(app).get(url)).status,401);
 t.mock.method(supabasePublic.auth,'getUser',async()=>({data:{user:normal},error:null}));
 assert.equal((await request(app).get('/api/admin/governance').set('Authorization','Bearer test')).status,403);
 assert.equal((await request(app).get('/api/admin/word-rules').set('Authorization','Bearer test')).status,403);
 assert.equal((await request(app).post('/api/admin/users/'+id(89002)+'/restrictions').set('Authorization','Bearer test').send({days:7,reason:'Motivo suficientemente extenso para una decisión de prueba.',confirmed:true})).status,403);
 assert.equal((await request(app).post('/api/admin/word-rules').set('Authorization','Bearer test').send({term:'palabra',enabled:true,reason:'Motivo de una prueba aislada.',role:'admin'})).status,400);
 await assert.rejects(governanceService.restrict(normal,id(89002),{days:7,reason:'Motivo suficientemente extenso para una decisión de prueba.',confirmed:true}),HttpError);
 assert.throws(()=>requireDatabaseResult({data:null,error:{code:'P0001',details:'CONTENT_FILTERED'}}),(error:any)=>error.status===422&&error.code==='CONTENT_FILTERED');
 t.mock.method(supabasePublic.auth,'getUser',async()=>({data:{user:{...normal,app_metadata:{interaula_permissions:['catalog_admin']}}},error:null}));
 assert.equal((await request(app).get('/api/verification/for-validator').set('Authorization','Bearer test')).status,403);
 t.mock.method(moderationService,'summary',async()=>({enabled:true,account:true,tutoring:true,community:true}));
 t.mock.method(adminService,'context',async()=>({canManageCatalog:true,canReviewTutors:false,schemaReady:true,accountRestricted:true}));
 assert.equal((await request(app).get('/api/admin/context').set('Authorization','Bearer test')).status,200);
 assert.equal((await request(app).get('/api/profiles/me').set('Authorization','Bearer test')).status,403);
});
