// Historical 039–041 contract; forumModeration.test.ts validates the current administrator boundary.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {createTestPostgres} from './helpers/postgres.js';
test('Foro y desafíos SQL: participación por rol, plazos, propuestas, debate, reconocimiento y moderación',async t=>{
 const db=await createTestPostgres(),dir=path.resolve(import.meta.dirname,'../../../supabase/migrations');
 const [student,peer,professor,otherProfessor,admin]=[1,2,3,4,5].map(n=>'00000000-0000-4000-8000-'+String(99000+n).padStart(12,'0'));
 const value=async(sql:string,args:any[]=[])=> (await db.query<any>(sql,args)).rows[0]?.value;
 const as=async(role:string,who='')=>{await db.exec('RESET ROLE');await db.query("SELECT set_config('request.jwt.claim.sub',$1,false),set_config('request.jwt.claim.role',$2,false)",[who,role]);await db.exec('SET ROLE '+role);};
 try{
  for(const file of(await fs.readdir(dir)).filter(f=>f.endsWith('.sql')&&Number(f.slice(0,3))<=41).sort())await db.exec(await fs.readFile(path.join(dir,file),'utf8'));
  const activation=await fs.readFile(path.join(dir,'../ACTIVAR_FORO_Y_DESAFIOS.sql'),'utf8');
  assert.equal(activation,await fs.readFile(path.join(dir,'039_forum_academic_challenges.sql'),'utf8'));
  await db.exec(activation);await db.exec(activation);
  await db.exec('GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role');
  for(const who of [student,peer,professor,otherProfessor,admin])await db.query('INSERT INTO auth.users(id,email,email_confirmed_at) VALUES($1,$2,now())',[who,who+'@isolated.example.test']);
  await db.query("UPDATE public.user_access SET role=CASE WHEN user_id=$1 THEN 'admin' ELSE 'professor' END WHERE user_id IN($1,$2,$3)",[admin,professor,otherProfessor]);
  const subject=await value('SELECT id AS value FROM public.subjects ORDER BY name LIMIT 1');
  const createPost=(who:string,type='pregunta')=>value("INSERT INTO public.forum_posts(author_id,title,description,post_type,subject_id,challenge_difficulty,challenge_state) VALUES($1,'Problema académico de prueba','Analiza los datos y construye una solución explicada.',$2,$3,CASE WHEN $2='desafio' THEN 'intermediate' END,CASE WHEN $2='desafio' THEN 'open' END) RETURNING id AS value",[who,type,subject]);
  let question:string,challenge:string,solution:string;
  await t.test('Profesor y administrador publican, responden y votan sin habilitar otras áreas',async()=>{
   await as('authenticated',professor);question=await createPost(professor);
   await as('authenticated',admin);await db.query("INSERT INTO public.forum_replies(post_id,author_id,content) VALUES($1,$2,'Aporte del administrador al debate')",[question,admin]);
   assert.equal((await value('SELECT public.toggle_forum_vote($1) AS value',[question])).votesCount,1);
   await as('service_role');
   assert.equal(await value("SELECT public.user_capability_blocked($1,'tutoring') AS value",[professor]),true);
   assert.equal(await value("SELECT public.user_capability_blocked($1,'community') AS value",[professor]),true);
   assert.equal(await value("SELECT public.user_capability_blocked($1,'forum') AS value",[professor]),false);
  });
  await t.test('Crear desafíos requiere permiso; la comunidad conserva la creación de preguntas',async()=>{
   await as('authenticated',student);await assert.rejects(createPost(student,'desafio'),/autorización/);await createPost(student);
   await as('authenticated',professor);challenge=await createPost(professor,'desafio');
   assert.equal((await value('SELECT public.forum_access_context() AS value')).canPublishChallenges,true);
   await assert.rejects(db.query("UPDATE public.forum_posts SET challenge_state='resolved' WHERE id=$1",[challenge]),/seguimiento/);
  });
  await t.test('Propuestas requieren razonamiento y los comentarios se vinculan al mismo desafío',async()=>{
   await as('authenticated',student);
   await assert.rejects(db.query("INSERT INTO public.forum_replies(post_id,author_id,content,reply_kind) VALUES($1,$2,'Solución sin explicar','solution')",[challenge,student]),/forum_solution_shape/);
   solution=await value("INSERT INTO public.forum_replies(post_id,author_id,content,reply_kind,reasoning) VALUES($1,$2,'Implementación del algoritmo','solution','Comparé las alternativas y descompuse el problema en pasos verificables.') RETURNING id AS value",[challenge,student]);
   await as('authenticated',peer);await db.query("INSERT INTO public.forum_replies(post_id,author_id,content,parent_reply_id) VALUES($1,$2,'Propongo comprobar también el caso sin elementos.',$3)",[challenge,peer,solution]);
   await assert.rejects(db.query("INSERT INTO public.forum_replies(post_id,author_id,content,parent_reply_id) VALUES($1,$2,'Comentario cruzado entre temas',$3)",[question,peer,solution]),/mismo|desafío/);
  });
  const review=(version:number,featured=true)=>value('SELECT public.review_forum_solution($1,$2,$3,$4) AS value',[solution,version,featured,'La propuesta explica su razonamiento y comprueba los casos relevantes del problema.']);
  const state=(version:number,next:string)=>value('SELECT public.set_forum_challenge_state($1,$2,$3,$4) AS value',[challenge,version,next,'Se revisaron los aportes y se explica el siguiente paso del desafío académico.']);
  await t.test('Destacar exige revisión autorizada e independiente y rechaza versiones antiguas',async()=>{
   await as('authenticated',student);await assert.rejects(review(1),/independiente/);
   await assert.rejects(db.query('UPDATE public.forum_replies SET is_featured=true WHERE id=$1',[solution]),/reservados/);
   await as('authenticated',otherProfessor);await assert.rejects(review(1),/independiente/);
   await as('authenticated',professor);const reviewed=await review(1);assert.equal(reviewed.is_featured,true);assert.equal(reviewed.reply_version,2);
   await assert.rejects(review(1),/cambió/);
   await as('authenticated',student);await assert.rejects(db.query("UPDATE public.forum_replies SET content='Contenido cambiado después de destacar' WHERE id=$1",[solution]),/destacada/);
  });
  await t.test('Estados, cierre y retirada de reconocimiento mantienen coherencia',async()=>{
   await as('authenticated',professor);
   const resolved=await state(1,'resolved');assert.equal(resolved.is_solved,true);
   await assert.rejects(value('SELECT public.resolve_forum_post($1,NULL,true) AS value',[challenge]),/seguimiento académico/);
   await review(2,false);
   const current=await value('SELECT to_jsonb(p) AS value FROM public.forum_posts p WHERE id=$1',[challenge]);assert.equal(current.challenge_state,'under_review');assert.equal(current.is_solved,false);
   await as('authenticated',peer);await assert.rejects(db.query("INSERT INTO public.forum_replies(post_id,author_id,content,reply_kind,reasoning) VALUES($1,$2,'Nueva propuesta','solution','Una alternativa razonada y verificada para el desafío de prueba.')",[challenge,peer]),/revisión/);
   await as('authenticated',admin);const closed=await state(current.challenge_version,'closed');assert.equal(closed.challenge_state,'closed');
   await as('authenticated',peer);await assert.rejects(db.query("INSERT INTO public.forum_replies(post_id,author_id,content) VALUES($1,$2,'Un nuevo comentario fuera del cierre')",[challenge,peer]),/cerrado/);
   await as('authenticated',professor);await assert.rejects(db.query('DELETE FROM public.forum_posts WHERE id=$1',[challenge]),/Conserva/);
   await assert.rejects(db.query("UPDATE public.forum_posts SET description='Un nuevo planteamiento después del cierre' WHERE id=$1",[challenge]),/Reabre/);
  });
  await t.test('Plazo opcional y filtros públicos cubren razonamiento y retroalimentación',async()=>{
   await as('authenticated',professor);const deadlinePost=await createPost(professor,'desafio');
   await db.query("UPDATE public.forum_posts SET challenge_deadline=now()+interval '1 hour' WHERE id=$1",[deadlinePost]);
   await db.exec('RESET ROLE');await db.query("UPDATE public.forum_posts SET challenge_deadline=now()-interval '1 hour' WHERE id=$1",[deadlinePost]).catch(()=>{});
   // A deadline can expire naturally; move only the stored deadline with the trigger disabled in this isolated fixture.
   await db.exec('ALTER TABLE public.forum_posts DISABLE TRIGGER guard_forum_challenge_post');
   await db.query("UPDATE public.forum_posts SET challenge_deadline=now()-interval '1 hour' WHERE id=$1",[deadlinePost]);
   await db.exec('ALTER TABLE public.forum_posts ENABLE TRIGGER guard_forum_challenge_post');
   await as('authenticated',student);await assert.rejects(db.query("INSERT INTO public.forum_replies(post_id,author_id,content,reply_kind,reasoning) VALUES($1,$2,'Propuesta atrasada','solution','Un razonamiento completo pero enviado después del plazo de entrega.')",[deadlinePost,student]),/plazo/);
   await as('service_role');await value('SELECT public.admin_save_word_rule($1,$2::jsonb) AS value',[admin,JSON.stringify({term:'expresión de prueba',enabled:true,reason:'Regla aislada para comprobar el filtrado del razonamiento público.'})]);
   await as('authenticated',professor);const open=await createPost(professor,'desafio');
   await as('authenticated',student);await assert.rejects(db.query("INSERT INTO public.forum_replies(post_id,author_id,content,reply_kind,reasoning) VALUES($1,$2,'Contenido permitido','solution','Mi expresión de prueba aparece dentro de este razonamiento público.')",[open,student]),/expresión restringida/);
   const valid=await value("INSERT INTO public.forum_replies(post_id,author_id,content,reply_kind,reasoning) VALUES($1,$2,'Una solución verificada','solution','Se comprobó cada paso del algoritmo usando entradas de diferentes tamaños.') RETURNING id AS value",[open,student]);
   await as('authenticated',professor);await assert.rejects(value('SELECT public.review_forum_solution($1,1,true,$2) AS value',[valid,'La expresión de prueba aparece dentro de esta retroalimentación pública.']),/expresión restringida/);
   assert.equal(await value('SELECT is_featured AS value FROM public.forum_replies WHERE id=$1',[valid]),false);
  });
  await t.test('Delegación explícita y restricciones reales se aplican también al personal',async()=>{
   await as('service_role');await value('SELECT public.admin_set_challenge_publisher($1,$2,true,$3) AS value',[admin,peer,'Se autoriza explícitamente la publicación de desafíos a la cuenta aislada.']);
   await as('authenticated',peer);await createPost(peer,'desafio');
   await as('service_role');const restriction=await value('SELECT public.admin_restrict_account($1,$2,1,$3) AS value',[admin,professor,'Restricción aislada para comprobar que el permiso docente no evita las medidas de convivencia.']);
   await as('authenticated',professor);await assert.rejects(createPost(professor),/restringida/);
   await as('service_role');await db.query("UPDATE public.moderation_measures SET starts_at=now()-interval '2 days',ends_at=now()-interval '1 day' WHERE id=$1",[restriction.id]);
   await db.query("INSERT INTO public.moderation_measures(incident_id,subject_id,issued_by,scope,reason,ends_at) VALUES($1,$2,$3,'community','Restricción comunitaria aislada que también limita la participación del personal.',now()+interval '1 day')",[restriction.caseId,professor,admin]);
   await as('authenticated',professor);await assert.rejects(createPost(professor),/restringidas/);
  });
 }catch(error:any){console.error('Forum challenge SQL:',error.query);throw error;}finally{await db.close();}
});

