import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {createTestPostgres} from './helpers/postgres.js';
import {SMALL_SAMPLE_SET,SMALL_SAMPLE_AUTHORS,smallSampleRows,smallSampleId,type SmallSampleTopic} from '../scripts/smallRecommendationSampleData.js';

test('Muestra breve: tres temas, carga repetible, sin acreditaciones y retirada con protección de actividad real',async()=>{
 const db=await createTestPostgres();const dir=path.resolve(import.meta.dirname,'../../../supabase');
 try{
  for(const file of(await fs.readdir(path.join(dir,'migrations'))).filter(f=>f.endsWith('.sql')).sort())await db.exec(await fs.readFile(path.join(dir,'migrations',file),'utf8'));
  const authors={} as Record<SmallSampleTopic,string>;
  for(const a of SMALL_SAMPLE_AUTHORS){
   authors[a.topic]=smallSampleId('author:'+a.topic);
   await db.query('INSERT INTO auth.users(id,email,raw_app_meta_data) VALUES($1,$2,$3)',[authors[a.topic],a.email,JSON.stringify({interaula_demo_set:SMALL_SAMPLE_SET,sample_topic:a.topic})]);
  }
  await db.exec("SELECT set_config('request.jwt.claim.sub','',false),set_config('request.jwt.claim.role','service_role',false)");
  const data=smallSampleRows(authors);
  for(let repeat=0;repeat<2;repeat++)for(const table of ['recommendation_preferences','user_topic_interests','academic_notes','forum_posts','projects','project_positions'] as const){
   for(const row of data[table]){
    const columns=Object.keys(row).join(',');
    await db.query(`INSERT INTO public.${table} (${columns}) SELECT ${columns} FROM jsonb_populate_record(NULL::public.${table},$1::jsonb) ON CONFLICT DO NOTHING`,[JSON.stringify(row)]);
   }
  }
  for(const [table,n] of [['academic_notes',3],['forum_posts',1],['projects',1],['profile_offered_subjects',0],['user_badges',0],['email_notification_outbox',0]] as const){
   assert.equal((await db.query<any>(`SELECT count(*)::int AS n FROM public.${table}`)).rows[0].n,n);
  }
  assert.equal((await db.query<any>('SELECT count(DISTINCT topic_id)::int AS n FROM public.user_topic_interests')).rows[0].n,3);
  assert.ok(data.academic_notes.every(n=>n.title.startsWith('[PRUEBA]')&&n.subject_name&&!n.is_draft));
  const real=smallSampleId('real-account');await db.query('INSERT INTO auth.users(id,email) VALUES($1,$2)',[real,'real@example.test']);
  await db.query('INSERT INTO public.forum_replies(post_id,author_id,content) VALUES($1,$2,$3)',[data.forum_posts[0].id,real,'Comentario de una persona real: preservar.']);
  const cleanup=await fs.readFile(path.join(dir,'RETIRAR_MUESTRA_BREVE.sql'),'utf8');
  await assert.rejects(db.exec(cleanup),/personas reales/);await db.exec('ROLLBACK');
  assert.equal((await db.query<any>('SELECT count(*)::int AS n FROM auth.users')).rows[0].n,4);
  await db.query('DELETE FROM public.forum_replies WHERE author_id=$1',[real]);
  await db.exec(cleanup);await db.exec(cleanup);
  assert.equal((await db.query<any>('SELECT count(*)::int AS n FROM auth.users')).rows[0].n,1);
  assert.equal((await db.query<any>('SELECT count(*)::int AS n FROM public.academic_notes')).rows[0].n,0);
  assert.equal((await db.query<any>('SELECT count(*)::int AS n FROM public.projects')).rows[0].n,0);
 }finally{await db.close();}
});
