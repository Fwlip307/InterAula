-- Per-person deletion: preserve the other participant's messages and membership.
BEGIN;
ALTER TABLE public.direct_conversation_participants
 ADD COLUMN IF NOT EXISTS cleared_before timestamptz,
 ADD COLUMN IF NOT EXISTS hidden_at timestamptz;
REVOKE UPDATE ON public.direct_conversation_participants FROM PUBLIC,anon,authenticated;
-- Deletion cursors belong to one person; peers do not see each other's deletion state.
DROP POLICY IF EXISTS direct_participants_select_own_conversations ON public.direct_conversation_participants;
CREATE POLICY direct_participants_select_own_conversations ON public.direct_conversation_participants
 FOR SELECT TO authenticated USING(user_id=auth.uid());

CREATE OR REPLACE FUNCTION public.enforce_direct_message_integrity() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN
 IF auth.uid() IS NOT NULL AND coalesce(auth.role(),'')<>'service_role' THEN
  IF TG_TABLE_NAME='direct_conversation_participants' THEN
   IF (to_jsonb(NEW)-'cleared_before'-'hidden_at') IS DISTINCT FROM (to_jsonb(OLD)-'cleared_before'-'hidden_at')
   THEN RAISE EXCEPTION 'La membresía es inmutable' USING ERRCODE='42501';END IF;
  ELSIF NEW.sender_id=auth.uid() THEN RAISE EXCEPTION 'Solo el destinatario confirma lectura' USING ERRCODE='42501';
  ELSIF OLD.read_at IS NOT NULL AND NEW.read_at IS DISTINCT FROM OLD.read_at THEN RAISE EXCEPTION 'Lectura ya registrada' USING ERRCODE='42501';
  ELSIF (to_jsonb(NEW)-'read_at') IS DISTINCT FROM (to_jsonb(OLD)-'read_at') THEN RAISE EXCEPTION 'Mensaje inmutable' USING ERRCODE='42501';
  END IF;
 END IF;RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.delete_my_direct_conversation(p_id uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE cutoff timestamptz;
BEGIN
 IF auth.uid() IS NULL OR NOT public.is_direct_conversation_participant(p_id)
 THEN RAISE EXCEPTION 'Conversación privada' USING ERRCODE='42501';END IF;
 PERFORM 1 FROM public.direct_conversations WHERE id=p_id FOR UPDATE;
 cutoff:=clock_timestamp();
 UPDATE public.direct_conversation_participants SET cleared_before=cutoff,hidden_at=cutoff
 WHERE conversation_id=p_id AND user_id=auth.uid();
 RETURN jsonb_build_object('deleted',true,'id',p_id);
END $$;
CREATE OR REPLACE FUNCTION public.reopen_my_direct_conversation(p_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN
 IF auth.uid() IS NULL OR NOT public.is_direct_conversation_participant(p_id)
 THEN RAISE EXCEPTION 'Conversación privada' USING ERRCODE='42501';END IF;
 UPDATE public.direct_conversation_participants SET hidden_at=NULL WHERE conversation_id=p_id AND user_id=auth.uid();
END $$;
REVOKE ALL ON FUNCTION public.delete_my_direct_conversation(uuid),public.reopen_my_direct_conversation(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.delete_my_direct_conversation(uuid),public.reopen_my_direct_conversation(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.sync_direct_conversation_last_message() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN
 UPDATE public.direct_conversations SET last_message_at=NEW.created_at,last_message_preview=left(trim(NEW.body),160),updated_at=now() WHERE id=NEW.conversation_id;
 UPDATE public.direct_conversation_participants SET hidden_at=NULL WHERE conversation_id=NEW.conversation_id AND hidden_at IS NOT NULL;
 RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.can_read_direct_message(p_conversation uuid,p_created timestamptz) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
 SELECT EXISTS(SELECT 1 FROM public.direct_conversation_participants WHERE conversation_id=p_conversation AND user_id=auth.uid() AND (cleared_before IS NULL OR p_created>cleared_before))
$$;
REVOKE ALL ON FUNCTION public.can_read_direct_message(uuid,timestamptz) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.can_read_direct_message(uuid,timestamptz) TO authenticated;
DROP POLICY IF EXISTS direct_messages_select_participants ON public.direct_messages;
CREATE POLICY direct_messages_select_participants ON public.direct_messages FOR SELECT TO authenticated
 USING(public.can_read_direct_message(conversation_id,created_at));
DROP POLICY IF EXISTS direct_messages_update_mark_read ON public.direct_messages;
CREATE POLICY direct_messages_update_mark_read ON public.direct_messages FOR UPDATE TO authenticated
 USING(sender_id<>auth.uid() AND public.can_read_direct_message(conversation_id,created_at))
 WITH CHECK(sender_id<>auth.uid() AND public.can_read_direct_message(conversation_id,created_at));
-- Only the sender may withdraw a visible message; the peer keeps all other messages.
CREATE OR REPLACE FUNCTION public.unsend_my_direct_message(p_conversation uuid,p_message uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE message public.direct_messages;
BEGIN
 IF auth.uid() IS NULL OR NOT public.is_direct_conversation_participant(p_conversation)
 THEN RAISE EXCEPTION 'Conversación privada' USING ERRCODE='42501';END IF;
 PERFORM 1 FROM public.direct_conversations WHERE id=p_conversation FOR UPDATE;
 SELECT * INTO message FROM public.direct_messages WHERE id=p_message AND conversation_id=p_conversation AND sender_id=auth.uid() FOR UPDATE;
 IF NOT FOUND OR NOT public.can_read_direct_message(p_conversation,message.created_at)
 THEN RAISE EXCEPTION 'Solo puedes anular tus propios mensajes visibles' USING ERRCODE='42501';END IF;
 DELETE FROM public.direct_messages WHERE id=p_message;
 RETURN jsonb_build_object('deleted',true,'id',p_message);
END $$;
REVOKE ALL ON FUNCTION public.unsend_my_direct_message(uuid,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.unsend_my_direct_message(uuid,uuid) TO authenticated;
REVOKE DELETE ON public.direct_messages FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION public.sync_direct_conversation_after_delete() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE latest public.direct_messages;
BEGIN
 SELECT * INTO latest FROM public.direct_messages WHERE conversation_id=OLD.conversation_id ORDER BY created_at DESC,id DESC LIMIT 1;
 UPDATE public.direct_conversations SET last_message_preview=coalesce(left(latest.body,160),''),
 last_message_at=coalesce(latest.created_at,created_at),updated_at=now() WHERE id=OLD.conversation_id;
 RETURN OLD;
END $$;
DROP TRIGGER IF EXISTS direct_message_deleted_preview ON public.direct_messages;
CREATE TRIGGER direct_message_deleted_preview AFTER DELETE ON public.direct_messages FOR EACH ROW EXECUTE FUNCTION public.sync_direct_conversation_after_delete();

CREATE OR REPLACE FUNCTION public.direct_chat_deletion_version() RETURNS integer LANGUAGE sql STABLE AS $$ SELECT 44 $$;
REVOKE ALL ON FUNCTION public.direct_chat_deletion_version() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.direct_chat_deletion_version() TO authenticated,service_role;
NOTIFY pgrst,'reload schema';
COMMIT;
