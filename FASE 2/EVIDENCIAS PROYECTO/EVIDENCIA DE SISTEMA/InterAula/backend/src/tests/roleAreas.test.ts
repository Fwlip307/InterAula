import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {createTestPostgres} from './helpers/postgres.js';
import {academicService} from '../services/academic.service.js';
import {tutoringBackendService} from '../services/tutoring.service.js';
import {workshopBackendService} from '../services/workshop.service.js';
import {notesBackendService} from '../services/notes.service.js';
import type {AuthenticatedUser} from '../types/index.js';

test('Áreas: el servidor rechaza acciones fuera del rol antes de acceder a datos',async()=>{
 const professor:AuthenticatedUser={id:'professor',platformAccess:{role:'professor',source:'centralized'}};
 const admin:AuthenticatedUser={id:'admin',platformAccess:{role:'admin',source:'centralized'}};
 const student:AuthenticatedUser={id:'student',platformAccess:{role:'user',source:'centralized'}};
 const denied=(error:any)=>error.status===403;
 await assert.rejects(academicService.save(professor,'fixture','subjects',{name:'Materia',category:'Área',reason:'Un motivo suficientemente descriptivo'}),denied);
 for(const who of [professor,admin]){
  await assert.rejects(tutoringBackendService.requestSession(who,'fixture',{} as any),denied);
  await assert.rejects(tutoringBackendService.getSessionById(who,'fixture','private-session'),denied);
  await assert.rejects(workshopBackendService.enroll(who,'fixture','workshop'),denied);
  await assert.rejects(workshopBackendService.createWorkshop(who,'fixture',{}),denied);
 }
 await assert.rejects(workshopBackendService.professorRoom(student,'fixture','workshop'),denied);
 await assert.rejects(workshopBackendService.professorRoom(admin,'fixture','workshop'),denied);
 await assert.rejects(notesBackendService.createNote(admin,'fixture',{visibility:'public'}),denied);
});

test('Áreas SQL: catálogo admin, propuestas, apuntes docentes y supervisión sin cupos ni acceso privado',async t=>{
 const db=await createTestPostgres(),directory=path.resolve(import.meta.dirname,'../../../supabase/migrations');
 const id=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
 const [admin,professor,tutor,student,secondStudent]=[416001,416002,416003,416004,416005].map(id);
 const value=async(sql:string,args:any[]=[])=> (await db.query<any>(sql,args)).rows[0]?.value;
 const as=async(role:string,actor='')=>{await db.exec('RESET ROLE');await db.query("SELECT set_config('request.jwt.claim.sub',$1,false),set_config('request.jwt.claim.role',$2,false)",[actor,role]);await db.exec('SET ROLE '+role);};
 try{
  for(const file of(await fs.readdir(directory)).filter(file=>file.endsWith('.sql')).sort())await db.exec(await fs.readFile(path.join(directory,file),'utf8'));
  await db.exec(await fs.readFile(path.join(directory,'041_role_areas_catalog_and_professor_participation.sql'),'utf8'));
  await db.exec('GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role');
  for(const actor of [admin,professor,tutor,student,secondStudent])await db.query('INSERT INTO auth.users(id,email,email_confirmed_at) VALUES($1,$2,now())',[actor,actor+'@isolated.example.test']);
  await db.query("UPDATE public.user_access SET role='admin' WHERE user_id=$1",[admin]);
  await db.query("UPDATE public.user_access SET role='professor' WHERE user_id=$1",[professor]);
  const doc={name:'Asignatura de prueba de áreas',category:'Informática',reason:'Esta asignatura permite validar la nueva separación de responsabilidades.'};
  const save=(actor:string)=>value("SELECT public.academic_save_catalog_entry($1,'subjects',$2::jsonb) AS value",[actor,JSON.stringify(doc)]);
  await as('service_role');
  await assert.rejects(save(professor),/administración/);
  const subject=await save(admin);
  assert.equal(subject.name,doc.name);
  assert.equal(await value("SELECT count(*)::int AS value FROM public.catalog_admin_audit WHERE actor_id=$1 AND entity_id=$2",[admin,subject.id]),1);
  await as('authenticated',tutor);
  await db.query("INSERT INTO public.profile_offered_subjects(profile_id,subject_id,level) VALUES($1,$2,'basic')",[tutor,subject.id]);
  const accreditation=await value('INSERT INTO public.tutor_verification_requests(tutor_id,subject_id) VALUES($1,$2) RETURNING id AS value',[tutor,subject.id]);
  await as('authenticated',professor);
  await db.query("UPDATE public.tutor_verification_requests SET status='approved',reviewer_feedback='Se revisaron las evidencias de esta acreditación aislada y la entrega del postulante.' WHERE id=$1",[accreditation]);
  await as('authenticated',tutor);
  const proposal=await value('SELECT public.submit_academic_catalog_proposal($1::jsonb) AS value',[JSON.stringify({kind:'subjects',name:'Propuesta de prueba de áreas',category:'Informática',aliases:[],reason:'La propuesta permite comprobar que el catálogo sigue recibiendo aportes del tutor.'})]);
  await as('authenticated',professor);
  assert.equal(await value('SELECT count(*)::int AS value FROM public.academic_catalog_proposals'),0);
  await as('authenticated',admin);
  assert.equal(await value('SELECT count(*)::int AS value FROM public.academic_catalog_proposals'),1);
  await as('service_role');
  await assert.rejects(value("SELECT public.review_academic_catalog_proposal($1,$2,1,'approved',$3) AS value",[professor,proposal.id,'Se comprueba que el profesor no resuelve las propuestas del catálogo.']),/administración/);
  const accepted=await value("SELECT public.review_academic_catalog_proposal($1,$2,1,'approved',$3) AS value",[admin,proposal.id,'Se revisó el aporte y se incorpora al catálogo para apoyar el aprendizaje.']);
  assert.ok(accepted.catalog_entry_id);
  assert.equal(await value('SELECT count(*)::int AS value FROM public.profile_offered_subjects WHERE profile_id=$1 AND subject_id=$2',[tutor,accepted.catalog_entry_id]),0);
  await as('authenticated',tutor);
  const workshop=(await db.query<any>("INSERT INTO public.tutoring_workshops(tutor_id,subject_id,title,scheduled_at,max_students) VALUES($1,$2,'Taller de prueba de áreas',now()+interval '1 day',2) RETURNING id,room_id",[tutor,subject.id])).rows[0];
  await as('authenticated',professor);
  await assert.rejects(db.query('INSERT INTO public.workshop_enrollments(workshop_id,student_id) VALUES($1,$2)',[workshop.id,professor]),/personal no solicita/);
  await as('authenticated',secondStudent);
  await db.query('INSERT INTO public.workshop_enrollments(workshop_id,student_id) VALUES($1,$2)',[workshop.id,secondStudent]);
  await as('authenticated',student);
  await db.query('INSERT INTO public.workshop_enrollments(workshop_id,student_id) VALUES($1,$2)',[workshop.id,student]);
  const session=await value("INSERT INTO public.tutoring_sessions(student_id,tutor_id,subject_id,scheduled_at) VALUES($1,$2,$3,now()+interval '2 days') RETURNING room_id AS value",[student,tutor,subject.id]);
  await t.test('Profesor entra al taller lleno sin inscripción y no entra a una tutoría privada',async()=>{
   await as('authenticated',professor);
   assert.equal(await value('SELECT public.can_supervise_workshop($1) AS value',[workshop.id]),true);
   assert.equal(await value('SELECT public.can_access_classroom_room($1) AS value',[workshop.room_id]),true);
   assert.equal(await value('SELECT public.can_access_classroom_room($1) AS value',[session]),false);
   await assert.rejects(db.query('INSERT INTO public.workshop_enrollments(workshop_id,student_id) VALUES($1,$2)',[workshop.id,professor]),/personal no solicita|cupos/i);
   await assert.rejects(db.query("INSERT INTO public.tutoring_sessions(student_id,tutor_id,subject_id,scheduled_at) VALUES($1,$2,$3,now()+interval '3 days')",[professor,tutor,subject.id]),/personal no solicita/);
   await as('service_role');
   assert.equal(await value('SELECT count(*)::int AS value FROM public.workshop_enrollments WHERE workshop_id=$1',[workshop.id]),2);
  });
  await t.test('Apuntes docentes públicos conservan propiedad, moderación y separación del admin',async()=>{
   await as('authenticated',professor);
   const note=await value("INSERT INTO public.academic_notes(author_id,title,content_html,visibility,is_draft) VALUES($1,'Apunte de prueba de áreas','<p>Explicación de prueba.</p>','public',false) RETURNING id AS value",[professor]);
   await db.query('UPDATE public.academic_notes SET title=$1 WHERE id=$2',['Apunte docente corregido',note]);
   await as('authenticated',admin);
   await assert.rejects(db.query("INSERT INTO public.academic_notes(author_id,title,visibility,is_draft) VALUES($1,'Apunte de administración','public',false)",[admin]),/comunidad están restringidas/);
   assert.equal((await db.query('UPDATE public.tutor_verification_requests SET status=$1 WHERE id=$2 RETURNING id',['rejected',accreditation])).rows.length,0);
   assert.equal(await value('SELECT public.can_supervise_workshop($1) AS value',[workshop.id]),false);
   await as('service_role');
   await value('SELECT public.admin_restrict_account($1,$2,7,$3) AS value',[admin,professor,'Se verifica que una restricción de cuenta también impide la participación académica.']);
   await as('authenticated',professor);
   assert.equal(await value('SELECT public.can_supervise_workshop($1) AS value',[workshop.id]),false);
   await assert.rejects(db.query('UPDATE public.academic_notes SET title=$1 WHERE id=$2',['No permitido durante la medida',note]),/cuenta está restringida/);
  });
 }catch(error:any){console.error('Role-area isolated SQL:',error.query);throw error;}finally{await db.close();}
});
