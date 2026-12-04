import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {createTestPostgres} from './helpers/postgres.js';
test('Migraciones 037–038: una autoridad, compatibilidad, conservación, moderación y limpieza repetible',async t=>{
 const db=await createTestPostgres(),dir=path.resolve(import.meta.dirname,'../../../supabase/migrations');
 const ids=[1,2,3,4].map(n=>'00000000-0000-4000-8000-'+String(97000+n).padStart(12,'0'));
 const [admin,teacher,user,second]=ids;
 const value=async(sql:string,args:any[]=[])=> (await db.query<any>(sql,args)).rows[0]?.value;
 const as=async(role:string,who='')=>{await db.exec('RESET ROLE');await db.query("SELECT set_config('request.jwt.claim.sub',$1,false),set_config('request.jwt.claim.role',$2,false)",[who,role]);await db.exec('SET ROLE '+role);};
 try{
  for(const file of(await fs.readdir(dir)).filter(f=>f.endsWith('.sql')&&Number(f.slice(0,3))<=36).sort())await db.exec(await fs.readFile(path.join(dir,file),'utf8'));
  for(const who of ids)await db.query('INSERT INTO auth.users(id,email,email_confirmed_at,raw_app_meta_data) VALUES($1,$2,now(),$3)',[who,who+'@isolated.example.test',JSON.stringify(who===admin?{interaula_permissions:['catalog_admin']}:{})]);
  await db.query("INSERT INTO public.academic_validators(profile_id,role_title,department) VALUES($1,'Profesor de prueba','Departamento original')",[teacher]);
  const migration=await fs.readFile(path.join(dir,'037_centralized_account_roles.sql'),'utf8');
  await db.query('INSERT INTO public.community_reviewers(profile_id) VALUES($1)',[teacher]);
  await assert.rejects(db.exec(migration),/revisores delegados/);await db.exec('ROLLBACK');
  assert.equal(await value('SELECT count(*)::int AS value FROM public.community_reviewers'),1);
  await db.query('DELETE FROM public.community_reviewers WHERE profile_id=$1',[teacher]);
  await db.exec(migration);await db.exec(migration);await db.exec('GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role');
  await t.test('Migra roles y conserva datos docentes con vistas sin tablas duplicadas',async()=>{
   assert.equal(await value('SELECT role AS value FROM public.user_access WHERE user_id=$1',[admin]),'admin');
   assert.equal(await value("SELECT coalesce(raw_app_meta_data->'interaula_permissions','[]'::jsonb)?'catalog_admin' AS value FROM auth.users WHERE id=$1",[admin]),false);
   assert.equal(await value('SELECT department AS value FROM public.academic_validators WHERE profile_id=$1',[teacher]),'Departamento original');
   assert.equal(await value("SELECT relkind::text AS value FROM pg_class WHERE oid='public.academic_validators'::regclass"),'v');
   assert.equal(await value("SELECT relkind::text AS value FROM pg_class WHERE oid='public.community_reviewers'::regclass"),'v');
  });
  await as('service_role');
  await t.test('Permiso central ignora metadatos de roles posteriores',async()=>{
   assert.equal((await value('SELECT public.resolve_account_access($1) AS value',[admin])).role,'admin');
   await db.exec('RESET ROLE');await db.query("UPDATE auth.users SET raw_app_meta_data='{}' WHERE id=$1",[admin]);
   await db.query("UPDATE auth.users SET raw_app_meta_data='{\"interaula_permissions\":[\"catalog_admin\"]}' WHERE id=$1",[user]);
   await db.exec(migration);await as('service_role');
   assert.equal((await value('SELECT public.resolve_account_access($1) AS value',[admin])).role,'admin');
   assert.equal((await value('SELECT public.resolve_account_access($1) AS value',[user])).role,'user');
  });
  await t.test('Un administrador puede revisar reportes; el profesor mantiene su área',async()=>{
   await as('authenticated',admin);assert.equal(await value('SELECT public.can_review_incidents() AS value'),true);assert.equal(await value('SELECT public.can_apply_measures() AS value'),true);
   await as('authenticated',teacher);assert.equal(await value('SELECT public.can_review_incidents() AS value'),false);assert.equal(await value('SELECT public.is_academic_validator($1) AS value',[teacher]),true);
   await assert.rejects(db.query("UPDATE public.user_access SET role='admin' WHERE user_id=$1",[teacher]),/permission denied/);
   await assert.rejects(value('SELECT public.resolve_account_access($1) AS value',[admin]),/permission denied/);
  });
  const assign=(who:string,email:string,role:string,expected:string)=>value('SELECT public.admin_set_account_role($1,$2,$3,$4,$5) AS value',[who,email,role,expected,'Cambio autorizado de una cuenta aislada para comprobar su rol y su historial.']);
  await as('service_role');
  await t.test('Cambio de rol auditado, sin autoasignación, sin versión antigua ni acreditaciones automáticas',async()=>{
   await assert.rejects(assign(admin,admin+'@isolated.example.test','user','admin'),/propia/);
   await assert.rejects(assign(user,second+'@isolated.example.test','admin','user'),/administración/);
   await assign(admin,second+'@isolated.example.test','admin','user');
   await assert.rejects(assign(admin,second+'@isolated.example.test','user','user'),/cambió/);
   await assign(admin,user+'@isolated.example.test','professor','user');
   assert.equal(await value('SELECT count(*)::int AS value FROM public.profile_offered_subjects WHERE profile_id=$1 AND is_verified',[user]),0);
   await value('SELECT public.admin_set_academic_validator($1,$2,false,$3) AS value',[admin,user+'@isolated.example.test','Se retira el permiso docente de la cuenta aislada tras completar la comprobación.']);
   assert.equal(await value('SELECT role AS value FROM public.user_access WHERE user_id=$1',[user]),'user');
  });
  await t.test('Las políticas académicas conservan revisión y evidencias del tutor',async()=>{
   await as('authenticated',user);
   const subject=await value('SELECT id AS value FROM public.subjects LIMIT 1');
   await db.query("INSERT INTO public.profile_offered_subjects(profile_id,subject_id,level) VALUES($1,$2,'basic')",[user,subject]);
   const request=await value('INSERT INTO public.tutor_verification_requests(tutor_id,subject_id) VALUES($1,$2) RETURNING id AS value',[user,subject]);
   await as('authenticated',teacher);
   await db.query("UPDATE public.tutor_verification_requests SET status='approved',reviewer_feedback='Se revisaron las evidencias del ejemplo y su solución en el proceso aislado.' WHERE id=$1",[request]);
   assert.equal(await value('SELECT is_verified AS value FROM public.profile_offered_subjects WHERE profile_id=$1 AND subject_id=$2',[user,subject]),true);
  });
  await t.test('Suspensiones usan el rol central y conservan apelación independiente',async()=>{
   await as('service_role');
   const measure=await value('SELECT public.admin_restrict_account($1,$2,7,$3) AS value',[admin,user,'Se registra una medida aislada para comprobar permisos y apelación independiente.']);
   await as('authenticated',user);
   const detail=await value('SELECT public.get_incident($1) AS value',[measure.caseId]);
   await value("SELECT public.act_on_incident($1,'appeal',$2,$3) AS value",[measure.caseId,'Solicito la revisión independiente de la medida aislada.',detail.revision]);
   await as('service_role');
   await assert.rejects(value('SELECT public.admin_revoke_account_restriction($1,$2,$3) AS value',[admin,measure.id,'La misma persona no puede retirar una medida que ya fue apelada.']),/otro responsable/);
   await value('SELECT public.admin_revoke_account_restriction($1,$2,$3) AS value',[second,measure.id,'Otra persona administradora revisó los antecedentes y retira la medida aislada.']);
   await as('authenticated',second);
   const queue=await value("SELECT public.list_incidents('review') AS value");
   assert.equal(queue.canReview,true);
   await as('authenticated',user);
   assert.equal((await value('SELECT public.get_my_moderation_summary() AS value')).account,false);
  });
  await t.test('Limpieza elimina estructuras vacías, preserva recibos y admite repetición',async()=>{
   await db.exec('RESET ROLE');await db.exec("CREATE TABLE public.learning_adaptive_quizzes(id uuid);ALTER TABLE public.profiles ADD COLUMN interest_themes text[] DEFAULT '{}',ADD COLUMN calm_mode_enabled boolean DEFAULT false");
   const cleanup=await fs.readFile(path.join(dir,'038_retire_legacy_storage.sql'),'utf8');
   await db.query('INSERT INTO public.learning_adaptive_quizzes(id) VALUES($1)',[user]);
   await assert.rejects(db.exec(cleanup),/cuestionarios antiguos/);await db.exec('ROLLBACK');
   assert.equal(await value('SELECT count(*)::int AS value FROM public.learning_adaptive_quizzes'),1);
   await db.exec('DELETE FROM public.learning_adaptive_quizzes');
   await as('authenticated',user);
   const conversation=await value('SELECT public.create_or_open_direct_conversation($1) AS value',[second]);
   const message=await value("INSERT INTO public.direct_messages(conversation_id,sender_id,body) VALUES($1,$2,'Mensaje privado preservado') RETURNING id AS value",[conversation,user]);
   await db.exec('RESET ROLE');
   await db.exec(cleanup);await db.exec(cleanup);
   assert.equal(await value("SELECT to_regclass('public.learning_adaptive_quizzes') AS value"),null);
   assert.equal(await value("SELECT count(*)::int AS value FROM information_schema.columns WHERE table_schema='public' AND table_name='direct_conversation_participants' AND column_name='last_read_at'"),0);
   await as('authenticated',second);await db.query('UPDATE public.direct_messages SET read_at=now() WHERE id=$1',[message]);
   assert.ok(await value('SELECT read_at AS value FROM public.direct_messages WHERE id=$1',[message]));
   await assert.rejects(db.query('UPDATE public.direct_messages SET read_at=NULL WHERE id=$1',[message]),/ya está registrado/);
   const reopened=await value('SELECT public.create_or_open_direct_conversation($1) AS value',[user]);
   assert.equal(reopened,conversation);
   await db.query("INSERT INTO public.direct_messages(conversation_id,sender_id,body) VALUES($1,$2,'Segundo mensaje después de la limpieza')",[conversation,second]);
   await assert.rejects(db.query('UPDATE public.direct_conversation_participants SET user_id=$1 WHERE conversation_id=$2',[teacher,conversation]),/permission denied/);
   await db.exec('RESET ROLE');
   const delivered=await fs.readFile(path.join(dir,'../ACTIVAR_ROLES_Y_LIMPIEZA.sql'),'utf8');await db.exec(delivered);await db.exec(delivered);
   assert.equal(await value('SELECT role AS value FROM public.user_access WHERE user_id=$1',[admin]),'admin');
   assert.equal(await value('SELECT count(*)::int AS value FROM public.direct_messages WHERE conversation_id=$1',[conversation]),2);
   assert.equal(await value("SELECT count(*)::int AS value FROM pg_tables WHERE schemaname='public'"),51);
  });
 }catch(error:any){console.error('Central access SQL:',error.query);throw error;}finally{await db.close();}
});

