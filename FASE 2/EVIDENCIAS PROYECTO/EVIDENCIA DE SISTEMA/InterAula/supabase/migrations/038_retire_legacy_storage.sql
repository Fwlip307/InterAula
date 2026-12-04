-- Retire only unused, empty legacy structures. Message read_at is the canonical read receipt.
BEGIN;
DO $$ DECLARE has_data boolean;BEGIN
 IF to_regclass('public.learning_adaptive_quizzes') IS NOT NULL THEN
  EXECUTE 'SELECT EXISTS(SELECT 1 FROM public.learning_adaptive_quizzes)' INTO has_data;
  IF has_data THEN RAISE EXCEPTION 'Conserva y migra los cuestionarios antiguos antes de retirar la tabla';END IF;
  DROP TABLE public.learning_adaptive_quizzes;
 END IF;
 IF EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='profiles' AND column_name='interest_themes') THEN
  EXECUTE 'SELECT EXISTS(SELECT 1 FROM public.profiles WHERE cardinality(interest_themes)>0)' INTO has_data;
  IF has_data THEN RAISE EXCEPTION 'Migra los intereses antiguos antes de retirar el campo';END IF;
  ALTER TABLE public.profiles DROP COLUMN interest_themes;
 END IF;
 IF EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='profiles' AND column_name='calm_mode_enabled') THEN
  EXECUTE 'SELECT EXISTS(SELECT 1 FROM public.profiles WHERE calm_mode_enabled IS TRUE)' INTO has_data;
  IF has_data THEN RAISE EXCEPTION 'Migra las preferencias antiguas de modo calma antes de retirar el campo';END IF;
  ALTER TABLE public.profiles DROP COLUMN calm_mode_enabled;
 END IF;
 IF EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='project_positions' AND column_name='skill_id') THEN
  EXECUTE 'SELECT EXISTS(SELECT 1 FROM public.project_positions WHERE skill_id IS NOT NULL)' INTO has_data;
  IF has_data THEN RAISE EXCEPTION 'Migra las habilidades antiguas antes de retirar el campo';END IF;
  ALTER TABLE public.project_positions DROP COLUMN skill_id;
 END IF;
END $$;

CREATE OR REPLACE FUNCTION public.sync_direct_conversation_last_message() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN
 UPDATE public.direct_conversations SET last_message_at=NEW.created_at,last_message_preview=left(trim(NEW.body),160),updated_at=now() WHERE id=NEW.conversation_id;
 RETURN NEW;
END $$;
DO $$ DECLARE snapshot jsonb;BEGIN
 IF EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='direct_conversation_participants' AND column_name='last_read_at') THEN
  EXECUTE 'SELECT coalesce(jsonb_agg(jsonb_build_object(''conversation_id'',conversation_id,''user_id'',user_id,''last_read_at'',last_read_at)),''[]''::jsonb) FROM public.direct_conversation_participants' INTO snapshot;
  INSERT INTO public.catalog_admin_audit(actor_id,action,entity_kind,entity_id,reason,before_value,after_value)
  VALUES(NULL,'retire_legacy_cursor','schema_cleanup','038','La lectura se conserva por mensaje; se archivan los cursores antiguos sin marcar mensajes como leídos.',snapshot,'{"canonical":"direct_messages.read_at"}');
  REVOKE UPDATE ON public.direct_conversation_participants FROM authenticated;
  ALTER TABLE public.direct_conversation_participants DROP COLUMN last_read_at;
 END IF;
END $$;
CREATE OR REPLACE FUNCTION public.enforce_direct_message_integrity() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN
 IF auth.uid() IS NOT NULL AND coalesce(auth.role(),'')<>'service_role' THEN
  IF TG_TABLE_NAME='direct_conversation_participants' THEN
   RAISE EXCEPTION 'La membresía de una conversación es inmutable' USING ERRCODE='42501';
  ELSIF NEW.sender_id=auth.uid() THEN
   RAISE EXCEPTION 'Solo el destinatario puede confirmar la lectura' USING ERRCODE='42501';
  ELSIF OLD.read_at IS NOT NULL AND NEW.read_at IS DISTINCT FROM OLD.read_at THEN
   RAISE EXCEPTION 'El recibo de lectura ya está registrado' USING ERRCODE='42501';
  ELSIF (to_jsonb(NEW)-'read_at') IS DISTINCT FROM (to_jsonb(OLD)-'read_at') THEN
   RAISE EXCEPTION 'El contenido y la identidad de un mensaje son inmutables' USING ERRCODE='42501';
  END IF;
 END IF;RETURN NEW;
END $$;
NOTIFY pgrst,'reload schema';
COMMIT;

