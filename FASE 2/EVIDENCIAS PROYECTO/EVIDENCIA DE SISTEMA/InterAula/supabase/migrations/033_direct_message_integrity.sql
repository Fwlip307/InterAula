-- Protege identidades de membresía y contenido de mensajes; solo admite actualizar lectura.
BEGIN;
REVOKE UPDATE ON public.direct_conversation_participants FROM PUBLIC,anon,authenticated;
REVOKE UPDATE ON public.direct_messages FROM PUBLIC,anon,authenticated;
GRANT UPDATE(last_read_at) ON public.direct_conversation_participants TO authenticated;
GRANT UPDATE(read_at) ON public.direct_messages TO authenticated;

CREATE OR REPLACE FUNCTION public.enforce_direct_message_integrity()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN
 IF auth.uid() IS NOT NULL AND coalesce(auth.role(),'')<>'service_role' THEN
  IF TG_TABLE_NAME='direct_conversation_participants' THEN
   IF (to_jsonb(NEW)-'last_read_at') IS DISTINCT FROM (to_jsonb(OLD)-'last_read_at') THEN
    RAISE EXCEPTION 'La membresía de una conversación no se puede trasladar ni modificar' USING ERRCODE='42501';
   END IF;
  ELSIF (to_jsonb(NEW)-'read_at') IS DISTINCT FROM (to_jsonb(OLD)-'read_at') THEN
   RAISE EXCEPTION 'El contenido y la identidad de un mensaje son inmutables' USING ERRCODE='42501';
  END IF;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.enforce_direct_message_integrity() FROM PUBLIC,anon,authenticated;

DROP TRIGGER IF EXISTS protect_direct_message_integrity ON public.direct_messages;
CREATE TRIGGER protect_direct_message_integrity BEFORE UPDATE ON public.direct_messages
 FOR EACH ROW EXECUTE FUNCTION public.enforce_direct_message_integrity();
DROP TRIGGER IF EXISTS protect_direct_participant_integrity ON public.direct_conversation_participants;
CREATE TRIGGER protect_direct_participant_integrity BEFORE UPDATE ON public.direct_conversation_participants
 FOR EACH ROW EXECUTE FUNCTION public.enforce_direct_message_integrity();

-- Estas tablas se crearon después de la migración 028: requieren su guarda de restricciones.
DO $$ DECLARE table_name text; BEGIN
 FOREACH table_name IN ARRAY ARRAY['direct_conversations','direct_conversation_participants','direct_messages'] LOOP
  EXECUTE format('DROP TRIGGER IF EXISTS aa_member_measures ON public.%I',table_name);
  EXECUTE format('CREATE TRIGGER aa_member_measures BEFORE INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.enforce_member_measures()',table_name);
 END LOOP;
END $$;
NOTIFY pgrst,'reload schema';
COMMIT;
