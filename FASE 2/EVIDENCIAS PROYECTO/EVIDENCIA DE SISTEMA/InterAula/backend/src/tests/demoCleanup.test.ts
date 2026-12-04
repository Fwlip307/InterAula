// Pre-037 installation contracts; accountRoles.test.ts exercises the migrated authority.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createTestPostgres} from './helpers/postgres.js';

test('Retirada conjunta: dos conjuntos, historial real conservado y protección de conversaciones mixtas',async()=>{
 const db=await createTestPostgres();
 const dir=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../../../supabase');
 const real='00000000-0000-4000-8000-000000000701';
 try{
  const files=(await fs.readdir(path.join(dir,'migrations'))).filter(f=>f.endsWith('.sql')&&Number(f.slice(0,3))<=36).sort();
  for(const file of files){
   await db.exec(await fs.readFile(path.join(dir,'migrations',file),'utf8'));
   if(file.startsWith('018_'))await db.exec(await fs.readFile(path.join(dir,'DATOS_PRUEBA_INTERESES.sql'),'utf8'));
  }
  const roles=['camila','diego','valentina','historia2','historia3','historia4','historia5'];
  for(let i=0;i<roles.length;i++)await db.query('INSERT INTO auth.users(id,email,email_confirmed_at,raw_app_meta_data) VALUES($1,$2,now(),$3)',[
   '00000000-0000-4000-8000-'+String(1000+i).padStart(12,'0'),
   'presentacion.'+roles[i]+'@interaula.example.invalid',JSON.stringify({interaula_demo_set:'interaula-demo-presentacion-v1',demo_role:roles[i]})]);
  await db.exec(await fs.readFile(path.join(dir,'PREPARAR_DEMO_PRESENTACION.sql'),'utf8'));
  await db.query('INSERT INTO auth.users(id,email) VALUES($1,$2)',[real,'real@example.test']);
  const fake='00000000-0000-4000-8000-000000001000';
  const conv=(await db.query<{id:string}>("INSERT INTO public.direct_conversations(participant_key) VALUES('mixed') RETURNING id")).rows[0].id;
  await db.query('INSERT INTO public.direct_conversation_participants(conversation_id,user_id) VALUES($1,$2),($1,$3)',[conv,fake,real]);
  const cleanup=await fs.readFile(path.join(dir,'RETIRAR_TODOS_LOS_DATOS_DEMO.sql'),'utf8');
  const activation=await fs.readFile(path.join(dir,'ACTIVAR_AUDITORIA_Y_RETIRAR_DEMO.sql'),'utf8');
  const approvedId=activation.match(/v_approved_applications uuid\[\]:=ARRAY\['([0-9a-f-]{36})'\]::uuid\[\];/)?.[1];
  assert.ok(approvedId,'El activador debe conservar la autorización exacta de una sola postulación');
  await assert.rejects(db.exec(cleanup),/personas reales/);await db.exec('ROLLBACK');
  assert.equal((await db.query<any>('SELECT count(*)::int AS n FROM auth.users')).rows[0].n,76);
  await db.query('DELETE FROM public.direct_conversations WHERE id=$1',[conv]);
  const position=(await db.query<any>('SELECT id,project_id FROM public.project_positions LIMIT 1')).rows[0];
  await db.query('INSERT INTO public.project_applications(id,project_id,position_id,applicant_id) VALUES($1,$2,$3,$4)',[approvedId,position.project_id,position.id,real]);
  await assert.rejects(db.exec(cleanup),/personas reales/);await db.exec('ROLLBACK');
  // Execute the exact file delivered to the user, including the messaging migration.
  const results=await db.exec(activation);
  const summary=results.flatMap(r=>r.rows as any[]).find(r=>r.estado==='Datos DEMO retirados');
  assert.equal(Number(summary?.perfiles_demo_restantes),0);
  assert.equal(summary?.proteccion_activada,true);
  assert.equal((await db.query<any>('SELECT count(*)::int AS n FROM auth.users')).rows[0].n,1);
  assert.equal((await db.query<any>('SELECT count(*)::int AS n FROM public.profiles WHERE id=$1',[real])).rows[0].n,1);
  for(const table of ['academic_notes','forum_posts','projects','tutoring_sessions','tutoring_workshops'])assert.equal((await db.query<any>('SELECT count(*)::int AS n FROM public.'+table)).rows[0].n,0);
  assert.equal((await db.query<any>("SELECT count(*)::int AS n FROM public.subjects WHERE name LIKE '[DEMO%'")).rows[0].n,0);
  await db.exec(cleanup);
  await db.exec(activation);
  // Also support a client that sends migration, cleanup and result as separate requests.
  const start=activation.indexOf('DO $cleanup$');
  const end=activation.indexOf('END $cleanup$;',start)+'END $cleanup$;'.length;
  assert.ok(start>=0&&end>start);
  assert.doesNotMatch(activation,/CREATE TEMP|demo_cleanup_approved_applications/);
  await db.exec(activation.slice(0,start));
  await db.exec(activation.slice(start,end));
  const summaryOnly=await db.exec(activation.slice(end));
  assert.equal(Number((summaryOnly[0].rows[0] as any).perfiles_demo_restantes),0);
  assert.equal((await db.query<any>('SELECT count(*)::int AS n FROM auth.users')).rows[0].n,1);
 }finally{await db.close();}
});
