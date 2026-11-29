import fs from 'node:fs/promises';
import path from 'node:path';
import {createTestPostgres} from '../../backend/src/tests/helpers/postgres.ts';
const root=path.resolve(import.meta.dirname,'../..'),db=await createTestPostgres();
const ids=[1,2,3,4].map(n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0'));
const owner=async()=>{await db.exec('RESET ROLE');await db.query("SELECT set_config('request.jwt.claim.sub','',false),set_config('request.jwt.claim.role','service_role',false)");};
const as=async(id:string)=>{await owner();await db.query("SELECT set_config('request.jwt.claim.sub',$1,false),set_config('request.jwt.claim.role','authenticated',false)",[id]);await db.exec('SET ROLE authenticated');};
const report={recipientCouldRewriteMessage:false,outsiderCouldJoinAnotherChat:false};
try{
 const dir=path.join(root,'supabase/migrations');
 for(const name of(await fs.readdir(dir)).filter(n=>n.endsWith('.sql')).sort())await db.exec(await fs.readFile(path.join(dir,name),'utf8'));
 for(const id of ids)await db.query('INSERT INTO auth.users(id,email) VALUES($1,$2)',[id,id+'@audit.example.test']);
 await as(ids[0]);
 const conv=(await db.query<any>("SELECT public.create_or_open_direct_conversation($1) AS id",[ids[1]])).rows[0].id;
 const message=(await db.query<any>("INSERT INTO public.direct_messages(conversation_id,sender_id,body) VALUES($1,$2,'Mensaje original') RETURNING id",[conv,ids[0]])).rows[0].id;
 await as(ids[1]);
 try{await db.query("UPDATE public.direct_messages SET body='Texto alterado' WHERE id=$1",[message]);report.recipientCouldRewriteMessage=true;}catch{}
 await as(ids[2]);
 const other=(await db.query<any>("SELECT public.create_or_open_direct_conversation($1) AS id",[ids[3]])).rows[0].id;
 try{
  await db.query('UPDATE public.direct_conversation_participants SET conversation_id=$1 WHERE conversation_id=$2 AND user_id=$3',[conv,other,ids[2]]);
  report.outsiderCouldJoinAnotherChat=(await db.query('SELECT id FROM public.direct_messages WHERE id=$1',[message])).rows.length>0;
 }catch{}
 const file=process.argv[2]||'messaging-security.json';
 await fs.writeFile(path.join(import.meta.dirname,file),JSON.stringify({...report,scope:'PostgreSQL temporal; sin acceso a mensajes reales.'},null,2));
 console.log(JSON.stringify(report));
}finally{await db.close();}
