import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createTestPostgres} from './helpers/postgres.js';

test('Mensajería SQL: no reescribir mensajes ni trasladar membresías; lectura y reapertura siguen funcionando',async()=>{
 const db=await createTestPostgres();
 const dir=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../../../supabase/migrations');
 const ids=[1,2,3,4].map(n=>'00000000-0000-4000-8000-'+String(600+n).padStart(12,'0'));
 const as=async(id:string)=>{await db.exec('RESET ROLE');await db.query("SELECT set_config('request.jwt.claim.sub',$1,false),set_config('request.jwt.claim.role','authenticated',false)",[id]);await db.exec('SET ROLE authenticated');};
 try{
  for(const file of(await fs.readdir(dir)).filter(n=>n.endsWith('.sql')).sort())await db.exec(await fs.readFile(path.join(dir,file),'utf8'));
  for(const id of ids)await db.query('INSERT INTO auth.users(id,email) VALUES($1,$2)',[id,id+'@isolated.example.test']);
  await as(ids[0]);
  const conv=(await db.query<any>('SELECT public.create_or_open_direct_conversation($1) AS id',[ids[1]])).rows[0].id;
  const msg=(await db.query<any>("INSERT INTO public.direct_messages(conversation_id,sender_id,body) VALUES($1,$2,'Texto original') RETURNING id",[conv,ids[0]])).rows[0].id;
  await as(ids[1]);
  await assert.rejects(db.query("UPDATE public.direct_messages SET body='Texto falsificado' WHERE id=$1",[msg]));
  await assert.rejects(db.query('UPDATE public.direct_messages SET sender_id=$1 WHERE id=$2',[ids[2],msg]));
  await db.query('UPDATE public.direct_messages SET read_at=now() WHERE id=$1',[msg]);
  assert.ok((await db.query<any>('SELECT read_at FROM public.direct_messages WHERE id=$1',[msg])).rows[0].read_at);
  await db.query('UPDATE public.direct_conversation_participants SET last_read_at=now() WHERE conversation_id=$1 AND user_id=$2',[conv,ids[1]]);
  assert.equal((await db.query<any>('SELECT public.create_or_open_direct_conversation($1) AS id',[ids[0]])).rows[0].id,conv);
  await as(ids[2]);
  const own=(await db.query<any>('SELECT public.create_or_open_direct_conversation($1) AS id',[ids[3]])).rows[0].id;
  await assert.rejects(db.query('UPDATE public.direct_conversation_participants SET conversation_id=$1 WHERE conversation_id=$2 AND user_id=$3',[conv,own,ids[2]]));
  assert.equal((await db.query('SELECT id FROM public.direct_messages WHERE id=$1',[msg])).rows.length,0);
  await db.exec('RESET ROLE');
  await db.query("SELECT set_config('request.jwt.claim.sub','',false),set_config('request.jwt.claim.role','service_role',false)");
  await db.exec(await fs.readFile(path.join(dir,'033_direct_message_integrity.sql'),'utf8'));
  const guarded=await db.query<any>("SELECT count(*)::int AS n FROM pg_trigger WHERE tgname='aa_member_measures' AND tgrelid IN('public.direct_messages'::regclass,'public.direct_conversations'::regclass,'public.direct_conversation_participants'::regclass)");
  assert.equal(guarded.rows[0].n,3);
 }finally{await db.close();}
});
