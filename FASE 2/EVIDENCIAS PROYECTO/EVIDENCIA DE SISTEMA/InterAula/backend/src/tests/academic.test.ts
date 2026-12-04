// Pre-037 installation contracts; accountRoles.test.ts exercises the migrated authority.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import request from 'supertest';
import {createTestPostgres} from './helpers/postgres.js';
import {app} from '../app.js';
import {supabasePublic} from '../lib/supabase.js';
import {academicService} from '../services/academic.service.js';

const id=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
test('Área académica SQL: catálogo del profesor, propuestas privadas, correcciones, aprobación atómica y acreditación independiente',async t=>{
 const db=await createTestPostgres(),dir=path.resolve(import.meta.dirname,'../../../supabase');
 const [admin,teacher,tutor,student]=[91001,91002,91003,91004].map(id);
 const value=async(sql:string,args:any[]=[])=> (await db.query<any>(sql,args)).rows[0]?.value;
 const as=async(role:string,who='')=>{await db.exec('RESET ROLE');await db.query("SELECT set_config('request.jwt.claim.sub',$1,false),set_config('request.jwt.claim.role',$2,false)",[who,role]);await db.exec('SET ROLE '+role);};
 try{
  for(const file of(await fs.readdir(path.join(dir,'migrations'))).filter(f=>f.endsWith('.sql')&&Number(f.slice(0,3))<=36).sort())await db.exec(await fs.readFile(path.join(dir,'migrations',file),'utf8'));
  const activation=await fs.readFile(path.join(dir,'ACTIVAR_AREA_ACADEMICA.sql'),'utf8');await db.exec(activation);await db.exec(activation);
  await db.exec('GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role');
  for(const who of [admin,teacher,tutor,student])await db.query('INSERT INTO auth.users(id,email,email_confirmed_at,raw_app_meta_data) VALUES($1,$2,now(),$3)',[who,who+'@isolated.example.test',JSON.stringify(who===admin?{interaula_permissions:['catalog_admin']}:{})]);
  await db.query("INSERT INTO public.academic_validators(profile_id,role_title) VALUES($1,'Profesor de prueba')",[teacher]);
  await as('service_role');
  const save=(who:string,kind:string,doc:any)=>value('SELECT public.academic_save_catalog_entry($1,$2,$3::jsonb) AS value',[who,kind,JSON.stringify(doc)]);
  const doc={name:'Materia académica aislada',category:'Ciencias',reason:'La comunidad necesita esta materia para las prácticas de prueba.'};
  await t.test('Solo profesor autorizado; administrador y accesos directos rechazados',async()=>{
   await assert.rejects(save(admin,'subjects',doc),/profesor autorizado/);
   await assert.rejects(save(student,'subjects',doc),/profesor autorizado/);
   assert.equal(await value("SELECT has_function_privilege('service_role','public.admin_save_catalog_entry(uuid,text,jsonb)','EXECUTE') AS value"),false);
   assert.equal(await value("SELECT has_function_privilege('authenticated','public.academic_save_catalog_entry(uuid,text,jsonb)','EXECUTE') AS value"),false);
   assert.equal(await value("SELECT has_table_privilege('authenticated','public.academic_catalog_proposals','UPDATE') AS value"),false);
  });
  const subject=await save(teacher,'subjects',doc);
  await t.test('Catálogo conserva duplicados, versiones y auditoría',async()=>{
   assert.equal(subject.catalog_version,1);
   await assert.rejects(save(teacher,'subjects',{...doc,name:doc.name.toUpperCase()}),/Ya existe/);
   const edited=await save(teacher,'subjects',{...doc,id:subject.id,expected_version:1,category:'Tecnología'});assert.equal(edited.catalog_version,2);
   await assert.rejects(save(teacher,'subjects',{...doc,id:subject.id,expected_version:1}),/cambió/);
   assert.equal(await value("SELECT count(*)::int AS value FROM public.catalog_admin_audit WHERE actor_id=$1 AND entity_kind='subjects'",[teacher]),2);
  });
  await as('authenticated',tutor);
  await db.query("INSERT INTO public.profile_offered_subjects(profile_id,subject_id,level) VALUES($1,$2,'basic')",[tutor,subject.id]);
  const verification=await value('INSERT INTO public.tutor_verification_requests(tutor_id,subject_id) VALUES($1,$2) RETURNING id AS value',[tutor,subject.id]);
  await as('authenticated',teacher);
  await db.query("UPDATE public.tutor_verification_requests SET status='approved',reviewer_feedback='Se revisaron las evidencias de la prueba aislada de acompañamiento académico.' WHERE id=$1",[verification]);
  const submit=(document:any)=>value('SELECT public.submit_academic_catalog_proposal($1::jsonb) AS value',[JSON.stringify(document)]);
  const proposalDoc={kind:'subjects',name:'Nueva materia propuesta',category:'Ciencias',aliases:[],reason:'Esta propuesta permite practicar y enseñar un contenido adicional.'};
  await t.test('Solo tutores acreditados proponen y no pueden alterar el catálogo',async()=>{
   await as('authenticated',student);assert.equal(await value('SELECT public.can_propose_academic_catalog() AS value'),false);
   await assert.rejects(submit(proposalDoc),/Acredita una materia/);
   await as('authenticated',tutor);assert.equal(await value('SELECT public.can_propose_academic_catalog() AS value'),true);
   await assert.rejects(db.query("UPDATE public.subjects SET name='Intento directo' WHERE id=$1",[subject.id]),/permission denied/);
   await assert.rejects(submit({...proposalDoc,owner_id:student}),/Revisa la propuesta/);
  });
  const proposal=await submit(proposalDoc);
  await t.test('Propuestas privadas, autor inmutable, sin autoacreditación ni duplicados abiertos',async()=>{
   assert.equal(proposal.owner_id,tutor);assert.equal(proposal.status,'pending');
   await assert.rejects(submit(proposalDoc),/propuesta abierta/);
   assert.equal(await value('SELECT count(*)::int AS value FROM public.academic_catalog_proposals'),1);
   await as('authenticated',student);assert.equal(await value('SELECT count(*)::int AS value FROM public.academic_catalog_proposals'),0);
   await as('authenticated',admin);assert.equal(await value('SELECT count(*)::int AS value FROM public.academic_catalog_proposals'),0);
   await as('authenticated',teacher);assert.equal(await value('SELECT count(*)::int AS value FROM public.academic_catalog_proposals'),1);
   await assert.rejects(db.query("UPDATE public.academic_catalog_proposals SET status='approved' WHERE id=$1",[proposal.id]),/permission denied/);
  });
  const review=(who:string,version:number,decision:string,feedback='Explica un objetivo observable y aporta un ejemplo resuelto para orientar el aprendizaje.')=>value('SELECT public.review_academic_catalog_proposal($1,$2,$3,$4,$5) AS value',[who,proposal.id,version,decision,feedback]);
  await as('service_role');
  await t.test('Revisión exige profesor, motivo y versión vigente',async()=>{
   await assert.rejects(review(admin,1,'approved'),/profesor autorizado/);
   await assert.rejects(review(teacher,1,'approved','Muy bien'),/orientación concreta/);
   const correction=await review(teacher,1,'changes_requested');assert.equal(correction.version,2);assert.ok(correction.reviewer_feedback);
   await assert.rejects(review(teacher,1,'approved'),/cambió/);
  });
  await as('authenticated',tutor);
  await assert.rejects(submit({...proposalDoc,id:proposal.id,expected_version:1}),/cambió/);
  const revised=await submit({...proposalDoc,id:proposal.id,expected_version:2,name:'Materia propuesta mejorada'});assert.equal(revised.version,3);assert.equal(revised.status,'pending');
  await as('service_role');
  await t.test('Aprobación incorpora catálogo, conserva devolución e historial y no acredita',async()=>{
   const approved=await review(teacher,3,'approved');assert.equal(approved.version,4);assert.ok(approved.catalog_entry_id);
   assert.equal(await value('SELECT name AS value FROM public.subjects WHERE id=$1',[approved.catalog_entry_id]),'Materia propuesta mejorada');
   assert.equal(await value('SELECT count(*)::int AS value FROM public.profile_offered_subjects WHERE profile_id=$1 AND subject_id=$2',[tutor,approved.catalog_entry_id]),0);
   assert.equal(await value("SELECT count(*)::int AS value FROM public.catalog_admin_audit WHERE entity_kind='catalog_proposal' AND entity_id=$1",[proposal.id]),4);
   await assert.rejects(review(teacher,4,'approved'),/orientación concreta/);
  });
  await t.test('Conflicto de catálogo revierte toda la aprobación',async()=>{
   await as('authenticated',tutor);const duplicate=await submit({...proposalDoc,name:doc.name});
   await as('service_role');await assert.rejects(value("SELECT public.review_academic_catalog_proposal($1,$2,1,'approved',$3) AS value",[teacher,duplicate.id,'Se revisó esta propuesta antes de intentar incorporarla al catálogo.']),/Ya existe/);
   assert.equal(await value('SELECT status AS value FROM public.academic_catalog_proposals WHERE id=$1',[duplicate.id]),'pending');
   assert.equal(await value('SELECT version AS value FROM public.academic_catalog_proposals WHERE id=$1',[duplicate.id]),1);
  });
  await t.test('Temas se incorporan con identificador seguro y palabras relacionadas',async()=>{
   await as('authenticated',tutor);const topic=await submit({...proposalDoc,kind:'topics',name:'Álgebra y práctica avanzada',aliases:['álgebra aplicada']});
   await as('service_role');const approved=await value("SELECT public.review_academic_catalog_proposal($1,$2,1,'approved',$3) AS value",[teacher,topic.id,'El tema aporta una práctica complementaria y un objetivo académico claro.']);
   assert.match(approved.catalog_entry_id,/^[a-z][a-z0-9-]{1,49}$/);
   assert.deepEqual(await value('SELECT to_jsonb(aliases) AS value FROM public.recommendation_topics WHERE id=$1',[approved.catalog_entry_id]),['álgebra aplicada']);
  });
  await t.test('Tutor promovido a profesor necesita revisión independiente',async()=>{
   await as('authenticated',tutor);const own=await submit({...proposalDoc,name:'Una propuesta antes de ser profesor'});
   await db.exec('RESET ROLE');await db.query("INSERT INTO public.academic_validators(profile_id,role_title) VALUES($1,'Profesor de prueba')",[tutor]);await as('service_role');
   await assert.rejects(value("SELECT public.review_academic_catalog_proposal($1,$2,1,'approved',$3) AS value",[tutor,own.id,'La propia propuesta no puede ser aprobada por quien la presentó.']),/propia propuesta/);
  });
 }catch(error:any){console.error('Academic isolated SQL:',error.query);throw error;}finally{await db.close();}
});
test('API académica: autenticación, separación de roles y validación estricta',async t=>{
 for(const url of ['/api/academic/context','/api/academic/catalog','/api/academic/proposals','/api/academic/proposals/mine','/api/academic/history'])assert.equal((await request(app).get(url)).status,401);
 const user={id:id(92001),app_metadata:{interaula_permissions:['catalog_admin']},user_metadata:{role:'professor'}};
 t.mock.method(supabasePublic.auth,'getUser',async()=>({data:{user},error:null}));
 for(const url of ['/api/academic/context','/api/academic/catalog','/api/academic/proposals','/api/academic/history'])assert.equal((await request(app).get(url).set('Authorization','Bearer isolated')).status,403);
 await assert.rejects(academicService.catalog(user,'isolated',{kind:'subjects',search:'',page:1}),(error:any)=>error.status===403);
 assert.equal((await request(app).post('/api/academic/proposals').set('Authorization','Bearer isolated').send({kind:'subjects',name:'Materia',category:null,reason:'Motivo suficientemente largo',owner_id:id(92002)})).status,400);
});

