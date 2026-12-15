import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import crypto from 'node:crypto';
import request from 'supertest';
import app from '../app.js';
import {messagingService,__resetLocalMessagingForTests,__seedLocalMessagingProfileForTests} from '../services/messaging.service.js';
import {deleteConversationSchema} from '../schemas/messaging.schema.js';
import {createTestPostgres} from './helpers/postgres.js';

test('Chats: eliminar solo para mí y anular únicamente mensajes propios; permisos y confirmación',async()=>{
 __resetLocalMessagingForTests();const [alice,bob,intruder]=[1,2,3].map(()=>({id:crypto.randomUUID()}));
 for(const person of [alice,bob,intruder])__seedLocalMessagingProfileForTests({...person,display_name:'Cuenta aislada'});
 const conv=await messagingService.createOrOpenConversation(alice,'test',{recipient_id:bob.id});
 const first=await messagingService.sendMessage(alice,'test',conv.id,'Mensaje anterior');
 await messagingService.sendMessage(bob,'test',conv.id,'Respuesta anterior');
 await assert.rejects(messagingService.deleteConversation(intruder,'test',conv.id),{status:403});
 await assert.rejects(messagingService.unsendMessage(bob,'test',conv.id,first.id),{status:403});
 await messagingService.deleteConversation(alice,'test',conv.id);
 assert.equal((await messagingService.listConversations(alice,'test')).length,0);
 assert.equal((await messagingService.getMessages(alice,'test',conv.id)).length,0);
 assert.equal((await messagingService.getMessages(bob,'test',conv.id)).length,2);
 assert.equal((await messagingService.getUnreadCount(alice,'test')).unreadCount,0);
 await new Promise(resolve=>setTimeout(resolve,5));
 const fresh=await messagingService.sendMessage(bob,'test',conv.id,'Mensaje nuevo');
 assert.deepEqual((await messagingService.getMessages(alice,'test',conv.id)).map(m=>m.body),['Mensaje nuevo']);
 assert.equal((await messagingService.listConversations(alice,'test')).length,1);
 await messagingService.unsendMessage(bob,'test',conv.id,fresh.id);
 assert.equal((await messagingService.getMessages(alice,'test',conv.id)).length,0);
 assert.equal((await messagingService.getMessages(bob,'test',conv.id)).length,2);
 assert.equal(deleteConversationSchema.safeParse({confirmed:true}).success,true);
 assert.equal(deleteConversationSchema.safeParse({confirmed:false}).success,false);
 assert.equal(deleteConversationSchema.safeParse({confirmed:true,user_id:alice.id}).success,false);
 assert.equal((await request(app).delete('/api/messages/conversations/'+conv.id).send({confirmed:true})).status,401);
 assert.equal((await request(app).delete('/api/messages/conversations/'+conv.id+'/messages/'+first.id).send({confirmed:true})).status,401);
});

test('SQL 044: privacidad, historial separado, reaparición, anulación propia y repetición segura',async()=>{
 const db=await createTestPostgres(),ids=[1,2,3].map(n=>'00000000-0000-4000-8000-'+String(8000+n).padStart(12,'0'));
 const as=async(id:string)=>{await db.exec('RESET ROLE');await db.query("SELECT set_config('request.jwt.claim.sub',$1,false),set_config('request.jwt.claim.role','authenticated',false)",[id]);await db.exec('SET ROLE authenticated');};
 try{
  await db.exec(`CREATE TABLE public.profiles(id uuid PRIMARY KEY REFERENCES auth.users(id));
   CREATE TABLE public.direct_conversations(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),last_message_at timestamptz DEFAULT now(),last_message_preview text DEFAULT '',created_at timestamptz DEFAULT now(),updated_at timestamptz DEFAULT now());
   CREATE TABLE public.direct_conversation_participants(conversation_id uuid REFERENCES public.direct_conversations(id),user_id uuid REFERENCES public.profiles(id),created_at timestamptz DEFAULT now(),PRIMARY KEY(conversation_id,user_id));
   CREATE TABLE public.direct_messages(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),conversation_id uuid REFERENCES public.direct_conversations(id),sender_id uuid REFERENCES public.profiles(id),body text NOT NULL,read_at timestamptz,created_at timestamptz DEFAULT now());
   CREATE FUNCTION public.is_direct_conversation_participant(p_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT EXISTS(SELECT 1 FROM direct_conversation_participants WHERE conversation_id=p_id AND user_id=auth.uid()) $$;
   ALTER TABLE public.direct_messages ENABLE ROW LEVEL SECURITY;
   ALTER TABLE public.direct_conversation_participants ENABLE ROW LEVEL SECURITY;
   CREATE POLICY direct_messages_select_participants ON public.direct_messages FOR SELECT TO authenticated USING(public.is_direct_conversation_participant(conversation_id));
   CREATE POLICY dm_insert ON public.direct_messages FOR INSERT TO authenticated WITH CHECK(sender_id=auth.uid() AND public.is_direct_conversation_participant(conversation_id));
   GRANT SELECT,INSERT,UPDATE ON public.direct_messages TO authenticated;`);
  const migration=await fs.readFile(new URL('../../../supabase/migrations/044_direct_chat_deletion.sql',import.meta.url),'utf8');
  await db.exec(migration);await db.exec(migration);
  await db.exec(`CREATE TRIGGER chat_preview AFTER INSERT ON public.direct_messages FOR EACH ROW EXECUTE FUNCTION public.sync_direct_conversation_last_message();
   CREATE TRIGGER protect_participant BEFORE UPDATE ON public.direct_conversation_participants FOR EACH ROW EXECUTE FUNCTION public.enforce_direct_message_integrity();`);
  for(const id of ids){await db.query('INSERT INTO auth.users(id,email) VALUES($1,$2)',[id,id+'@isolated.example.test']);await db.query('INSERT INTO profiles(id) VALUES($1)',[id]);}
  const conv=(await db.query<any>('INSERT INTO direct_conversations DEFAULT VALUES RETURNING id')).rows[0].id;
  for(const id of ids.slice(0,2))await db.query('INSERT INTO direct_conversation_participants(conversation_id,user_id) VALUES($1,$2)',[conv,id]);
  await as(ids[0]);
  const old=(await db.query<any>("INSERT INTO direct_messages(conversation_id,sender_id,body,created_at) VALUES($1,$2,'Anterior',now()-interval '1 minute') RETURNING id",[conv,ids[0]])).rows[0].id;
  await db.query('SELECT delete_my_direct_conversation($1)',[conv]);
  assert.equal((await db.query('SELECT id FROM direct_messages WHERE conversation_id=$1',[conv])).rows.length,0);
  await assert.rejects(db.query('UPDATE direct_conversation_participants SET cleared_before=NULL WHERE user_id=$1',[ids[0]]));
  await as(ids[1]);assert.equal((await db.query('SELECT id FROM direct_messages WHERE conversation_id=$1',[conv])).rows.length,1);
  assert.equal((await db.query('SELECT cleared_before FROM direct_conversation_participants WHERE user_id=$1',[ids[0]])).rows.length,0);
  await assert.rejects(db.query('SELECT unsend_my_direct_message($1,$2)',[conv,old]));
  const fresh=(await db.query<any>("INSERT INTO direct_messages(conversation_id,sender_id,body) VALUES($1,$2,'Nuevo') RETURNING id",[conv,ids[1]])).rows[0].id;
  await as(ids[0]);assert.equal((await db.query('SELECT id FROM direct_messages WHERE conversation_id=$1',[conv])).rows.length,1);
  await db.query('SELECT reopen_my_direct_conversation($1)',[conv]);
  assert.equal((await db.query('SELECT id FROM direct_messages WHERE conversation_id=$1',[conv])).rows.length,1);
  await as(ids[2]);await assert.rejects(db.query('SELECT delete_my_direct_conversation($1)',[conv]));await assert.rejects(db.query('SELECT unsend_my_direct_message($1,$2)',[conv,fresh]));
  await as(ids[1]);await db.query('SELECT unsend_my_direct_message($1,$2)',[conv,fresh]);
  await as(ids[0]);assert.equal((await db.query('SELECT id FROM direct_messages WHERE conversation_id=$1',[conv])).rows.length,0);
  await db.exec('RESET ROLE');
  assert.equal((await db.query<any>('SELECT hidden_at FROM direct_conversation_participants WHERE conversation_id=$1 AND user_id=$2',[conv,ids[0]])).rows[0].hidden_at,null);
  assert.equal((await db.query<any>('SELECT last_message_preview FROM direct_conversations WHERE id=$1',[conv])).rows[0].last_message_preview,'Anterior');
  assert.equal((await db.query('SELECT id FROM direct_messages')).rows.length,1);
 }finally{await db.close();}
});
