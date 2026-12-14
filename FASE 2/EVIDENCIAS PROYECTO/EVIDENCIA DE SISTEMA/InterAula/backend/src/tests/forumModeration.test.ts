import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {createTestPostgres} from './helpers/postgres.js';
import {forumModerationService,forumRemovalSchema} from '../services/forumModeration.service.js';
import {assertForumParticipation} from '../lib/forumPermissions.js';

test('Moderación: permiso de administrador exclusivo, confirmación, motivo y versión obligatorios',async()=>{
 const teacher={id:'teacher',platformAccess:{role:'professor' as const,source:'centralized' as const}};
 const admin={id:'admin',platformAccess:{role:'admin' as const,source:'centralized' as const}};
 await assert.rejects(assertForumParticipation(admin),(error:any)=>error.status===403);
 await assertForumParticipation(teacher);
 await assert.rejects(forumModerationService.context(teacher),(error:any)=>error.status===403);
 const valid={id:'00000000-0000-4000-8000-000000042001',kind:'post',reason:'Se revisó el contenido y se justifica su retirada de la comunidad.',expected_updated_at:'2026-12-14T12:00:00.123456+00:00',confirmed:true};
 assert.equal(forumRemovalSchema.safeParse(valid).success,true);
 for(const invalid of [{...valid,confirmed:false},{...valid,reason:'Corto'},{...valid,expected_updated_at:null},{...valid,actor:'admin'},{...valid,kind:'account'}])assert.equal(forumRemovalSchema.safeParse(invalid).success,false);
});
test('SQL 042: profesor publica y evalúa; administrador solo retira con auditoría y protección de versiones',async t=>{
 const db=await createTestPostgres(),dir=path.resolve(import.meta.dirname,'../../../supabase/migrations');
 const ids=[1,2,3,4].map(n=>'00000000-0000-4000-8000-'+String(42000+n).padStart(12,'0'));
 const [admin,teacher,student,peer]=ids;
 const value=async(sql:string,args:any[]=[])=> (await db.query<any>(sql,args)).rows[0]?.value;
 const as=async(role:string,actor='')=>{await db.exec('RESET ROLE');await db.query("SELECT set_config('request.jwt.claim.sub',$1,false),set_config('request.jwt.claim.role',$2,false)",[actor,role]);await db.exec('SET ROLE '+role);};
 try{
  for(const file of(await fs.readdir(dir)).filter(file=>file.endsWith('.sql')).sort())await db.exec(await fs.readFile(path.join(dir,file),'utf8'));
  await db.exec('GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role');
  for(const actor of ids)await db.query('INSERT INTO auth.users(id,email,email_confirmed_at) VALUES($1,$2,now())',[actor,actor+'@isolated.example.test']);
  await db.query("UPDATE public.user_access SET role='admin',can_publish_challenges=true WHERE user_id=$1",[admin]);
  await db.query("UPDATE public.user_access SET role='professor' WHERE user_id=$1",[teacher]);
  const subject=await value('SELECT id AS value FROM public.subjects LIMIT 1');
  await as('authenticated',teacher);
  const challenge=await value("INSERT INTO public.forum_posts(author_id,title,description,post_type,subject_id,challenge_difficulty,challenge_state) VALUES($1,'Desafío docente de prueba','Resuelve el problema y explica cada paso de tu propuesta.','desafio',$2,'basic','open') RETURNING id AS value",[teacher,subject]);
  await t.test('Instalación repetible conserva los contenidos y el profesor mantiene permisos',async()=>{
   await db.exec('RESET ROLE');await db.exec(await fs.readFile(path.join(dir,'042_forum_professors_and_admin_moderation.sql'),'utf8'));
   assert.equal(await value('SELECT count(*)::int AS value FROM public.forum_posts WHERE id=$1',[challenge]),1);
   await as('authenticated',teacher);const context=await value('SELECT public.forum_access_context() AS value');
   assert.equal(context.canParticipate,true);assert.equal(context.canPublishChallenges,true);
  });
  await t.test('Admin no publica, comenta, vota, cambia estados ni destaca, incluso con permiso antiguo',async()=>{
   await as('authenticated',admin);const context=await value('SELECT public.forum_access_context() AS value');
   assert.equal(context.canParticipate,false);assert.equal(context.canPublishChallenges,false);
   await assert.rejects(db.query("INSERT INTO public.forum_posts(author_id,title,description) VALUES($1,'Consulta de gestión','Una publicación administrativa no corresponde al foro.')",[admin]),/solo modera/);
   await assert.rejects(db.query("INSERT INTO public.forum_replies(post_id,author_id,content) VALUES($1,$2,'Comentario administrativo')",[challenge,admin]),/solo modera/);
   await assert.rejects(value('SELECT public.toggle_forum_vote($1) AS value',[challenge]),/solo modera/);
   await assert.rejects(value("SELECT public.set_forum_challenge_state($1,1,'closed',$2) AS value",[challenge,'Un administrador no decide el seguimiento académico del desafío.']),/solo modera/);
   await assert.rejects(value('SELECT public.resolve_forum_post($1,NULL,true) AS value',[challenge]),/solo modera/);
  });
  await as('authenticated',student);
  const solution=await value("INSERT INTO public.forum_replies(post_id,author_id,content,reply_kind,reasoning) VALUES($1,$2,'Propuesta razonada','solution','Se explica cada paso y se contrasta con entradas pequeñas y grandes.') RETURNING id AS value",[challenge,student]);
  await as('authenticated',peer);const comment=await value("INSERT INTO public.forum_replies(post_id,author_id,content,parent_reply_id) VALUES($1,$2,'Mejora de la propuesta',$3) RETURNING id AS value",[challenge,peer,solution]);
  await as('authenticated',teacher);await value('SELECT public.review_forum_solution($1,1,true,$2) AS value',[solution,'La propuesta es correcta y justifica los pasos principales del algoritmo.']);
  const version=await value('SELECT challenge_version AS value FROM public.forum_posts WHERE id=$1',[challenge]);
  await value("SELECT public.set_forum_challenge_state($1,$2,'resolved',$3) AS value",[challenge,version,'La solución destacada permite resolver el problema y conserva su razonamiento.']);
  const remove=(actor:string,kind:string,id:string,stamp:string)=>value('SELECT public.admin_remove_forum_content($1,$2,$3,$4,$5) AS value',[actor,kind,id,stamp,'Contenido revisado y retirado con justificación en la prueba aislada de convivencia.']);
  const stamp=await value('SELECT updated_at::text AS value FROM public.forum_replies WHERE id=$1',[solution]);
  await t.test('RPC requiere servidor, admin real y contenido vigente; ajustes del cliente no eluden protecciones',async()=>{
   await as('authenticated',admin);await assert.rejects(remove(admin,'reply',solution,stamp),/permission denied/);
   await assert.rejects(value('SELECT public.review_forum_solution($1,2,false,$2) AS value',[solution,'La evaluación sigue reservada al responsable académico del desafío.']),/solo modera/);
   await as('authenticated',student);await db.exec("SELECT set_config('interaula.forum_moderation','on',true)");
   await assert.rejects(db.query('DELETE FROM public.forum_replies WHERE id=$1',[solution]),/destacada/);
   await as('service_role');await assert.rejects(remove(teacher,'reply',solution,stamp),/administración/);
   await assert.rejects(remove(admin,'reply',solution,'2000-01-01T00:00:00Z'),/cambió/);
   assert.equal(await value('SELECT count(*)::int AS value FROM public.forum_replies WHERE id=$1',[solution]),1);
  });
  await t.test('Retirada de solución conserva copia y motivo, quita comentarios y deja seguimiento para el profesor',async()=>{
   await as('service_role');const result=await remove(admin,'reply',solution,stamp);assert.equal(result.removed,true);assert.equal(result.affectedReplies,1);
   assert.equal(await value('SELECT count(*)::int AS value FROM public.forum_replies WHERE id IN($1,$2)',[solution,comment]),0);
   const post=(await db.query<any>('SELECT challenge_state,is_solved,replies_count FROM public.forum_posts WHERE id=$1',[challenge])).rows[0];
   assert.equal(post.challenge_state,'under_review');assert.equal(post.is_solved,false);assert.equal(post.replies_count,0);
   const audit=(await db.query<any>("SELECT actor_id,reason,before_value FROM public.catalog_admin_audit WHERE entity_kind='forum_reply' AND entity_id=$1",[solution])).rows[0];
   assert.equal(audit.actor_id,admin);assert.equal(audit.before_value.reply.content,'Propuesta razonada');assert.equal(audit.before_value.comments.length,1);
  });
  await t.test('Admin retira un desafío cerrado con aportes, sin romper los borrados normales del autor',async()=>{
   await as('authenticated',teacher);let version=await value('SELECT challenge_version AS value FROM public.forum_posts WHERE id=$1',[challenge]);
   await value("SELECT public.set_forum_challenge_state($1,$2,'open',$3) AS value",[challenge,version,'Se abre otra ronda para comprobar la retirada de un desafío cerrado.']);
   await as('authenticated',student);await db.query("INSERT INTO public.forum_replies(post_id,author_id,content) VALUES($1,$2,'Aporte conservado en auditoría')",[challenge,student]);
   await value('SELECT public.toggle_forum_vote($1) AS value',[challenge]);
   const closedSolution=await value("INSERT INTO public.forum_replies(post_id,author_id,content,reply_kind,reasoning) VALUES($1,$2,'Otra solución','solution','Una explicación completa permite verificar esta segunda propuesta.') RETURNING id AS value",[challenge,student]);
   await db.query("INSERT INTO public.forum_replies(post_id,author_id,content,parent_reply_id) VALUES($1,$2,'Comentario sobre la segunda propuesta',$3)",[challenge,student,closedSolution]);
   await as('authenticated',teacher);await value('SELECT public.review_forum_solution($1,1,true,$2) AS value',[closedSolution,'La propuesta queda destacada para comprobar su conservación en el historial de moderación.']);version=await value('SELECT challenge_version AS value FROM public.forum_posts WHERE id=$1',[challenge]);
   await value("SELECT public.set_forum_challenge_state($1,$2,'closed',$3) AS value",[challenge,version,'Se cierra la ronda de participación para conservar los aportes recibidos.']);
   await assert.rejects(db.query('DELETE FROM public.forum_posts WHERE id=$1',[challenge]),/Conserva/);
   const stamp=await value('SELECT updated_at::text AS value FROM public.forum_posts WHERE id=$1',[challenge]);
   await as('service_role');await remove(admin,'post',challenge,stamp);
   assert.equal(await value('SELECT count(*)::int AS value FROM public.forum_posts WHERE id=$1',[challenge]),0);
   assert.equal(await value('SELECT count(*)::int AS value FROM public.forum_replies WHERE post_id=$1',[challenge]),0);
   assert.equal(await value("SELECT jsonb_array_length(before_value->'replies') AS value FROM public.catalog_admin_audit WHERE entity_kind='forum_post' AND entity_id=$1",[challenge]),3);
   assert.equal(await value('SELECT count(*)::int AS value FROM public.forum_post_votes WHERE post_id=$1',[challenge]),0);
  });
  await t.test('Retirar la respuesta aceptada de una pregunta elimina la referencia y conserva una consulta coherente',async()=>{
   await as('authenticated',student);const question=await value("INSERT INTO public.forum_posts(author_id,title,description) VALUES($1,'Consulta de prueba','Una consulta general de la comunidad para verificar la moderación.') RETURNING id AS value",[student]);
   await as('authenticated',peer);const reply=await value("INSERT INTO public.forum_replies(post_id,author_id,content) VALUES($1,$2,'Respuesta aceptada de prueba') RETURNING id AS value",[question,peer]);
   await as('authenticated',student);await value('SELECT public.resolve_forum_post($1,$2,true) AS value',[question,reply]);
   const stamp=await value('SELECT updated_at::text AS value FROM public.forum_replies WHERE id=$1',[reply]);
   await as('service_role');await remove(admin,'reply',reply,stamp);
   const row=(await db.query<any>('SELECT is_solved,accepted_reply_id,replies_count FROM public.forum_posts WHERE id=$1',[question])).rows[0];
   assert.equal(row.is_solved,false);assert.equal(row.accepted_reply_id,null);assert.equal(row.replies_count,0);
  });
 }catch(error:any){console.error('Forum moderation SQL:',error.query);throw error;}finally{await db.close();}
});
