-- Roles y limpieza: aplicar sobre una base con 036 ya instalada. Respaldar los datos afectados primero.
-- Una transacción; aborta si encuentra datos antiguos pendientes o revisores que requieren decisión.
BEGIN;
-- Single application-role authority. Run after 036. Repeating does not re-import Auth metadata.
CREATE TABLE IF NOT EXISTS public.user_access(
 user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
 role text NOT NULL DEFAULT 'user' CHECK(role IN('user','professor','admin')),
 academic_title text,department text,created_at timestamptz NOT NULL DEFAULT now(),
 assigned_by uuid REFERENCES public.profiles(id),assigned_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.user_access ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.user_access FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON public.user_access TO service_role;
DROP POLICY IF EXISTS user_access_own ON public.user_access;
CREATE POLICY user_access_own ON public.user_access FOR SELECT TO authenticated USING(user_id=auth.uid());
GRANT SELECT(user_id,role) ON public.user_access TO authenticated;

-- Capture dependencies before renaming. No CASCADE and no deleted histories.
DO $migration$
DECLARE item record;definition text;legacy boolean;
BEGIN
 SELECT relkind='r' INTO legacy FROM pg_class WHERE oid=to_regclass('public.academic_validators');
 IF coalesce(legacy,false) THEN
  IF EXISTS(SELECT 1 FROM public.community_reviewers r JOIN auth.users u ON u.id=r.profile_id
   WHERE r.active AND NOT(coalesce(u.raw_app_meta_data->'interaula_permissions','[]'::jsonb)?'catalog_admin')) THEN
   RAISE EXCEPTION 'Hay revisores delegados: revisa su acceso antes de migrar; no se convertirán automáticamente en administradores';END IF;
  INSERT INTO public.user_access(user_id,role,academic_title,department,created_at)
  SELECT p.id,CASE WHEN u.email_confirmed_at IS NOT NULL AND coalesce(u.raw_app_meta_data->>'interaula_demo_set','')=''
    AND coalesce(u.raw_user_meta_data->>'interaula_demo_set','')='' THEN
    CASE WHEN jsonb_typeof(u.raw_app_meta_data->'interaula_permissions')='array' AND coalesce(u.raw_app_meta_data->'interaula_permissions','[]'::jsonb)?'catalog_admin' THEN 'admin'
      WHEN v.profile_id IS NOT NULL THEN 'professor' ELSE 'user' END ELSE 'user' END,v.role_title,v.department,coalesce(v.created_at,p.created_at)
  FROM public.profiles p JOIN auth.users u ON u.id=p.id LEFT JOIN public.academic_validators v ON v.profile_id=p.id
  ON CONFLICT(user_id) DO NOTHING;
  INSERT INTO public.catalog_admin_audit(actor_id,action,entity_kind,entity_id,reason,before_value,after_value)
  VALUES(NULL,'migrate','account_role','schema-037','Se centralizan permisos sin asignar acreditaciones ni modificar contraseñas.',
   jsonb_build_object('professors',(SELECT coalesce(jsonb_agg(to_jsonb(v)),'[]'::jsonb) FROM public.academic_validators v),
    'reviewers',(SELECT coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) FROM public.community_reviewers r),
    'administrators',(SELECT coalesce(jsonb_agg(user_id),'[]'::jsonb) FROM public.user_access WHERE role='admin')),
   jsonb_build_object('roles',(SELECT coalesce(jsonb_agg(jsonb_build_object('user_id',user_id,'role',role)),'[]'::jsonb) FROM public.user_access)));
  WITH cleaned AS (
   SELECT u.id,(SELECT coalesce(jsonb_agg(permission),'[]'::jsonb)
    FROM jsonb_array_elements(u.raw_app_meta_data->'interaula_permissions') permission WHERE permission<>'"catalog_admin"'::jsonb) AS permissions
   FROM auth.users u WHERE jsonb_typeof(u.raw_app_meta_data->'interaula_permissions')='array'
    AND u.raw_app_meta_data->'interaula_permissions'?'catalog_admin')
  UPDATE auth.users u SET raw_app_meta_data=CASE WHEN c.permissions='[]'::jsonb THEN u.raw_app_meta_data-'interaula_permissions'
   ELSE jsonb_set(u.raw_app_meta_data,'{interaula_permissions}',c.permissions) END FROM cleaned c WHERE u.id=c.id;
  CREATE TEMP TABLE access_dependencies(kind text,command text) ON COMMIT DROP;
  INSERT INTO access_dependencies
  SELECT 'policy',format('ALTER POLICY %I ON %I.%I%s%s',policyname,schemaname,tablename,
   CASE WHEN qual IS NULL THEN '' ELSE ' USING ('||qual||')' END,
   CASE WHEN with_check IS NULL THEN '' ELSE ' WITH CHECK ('||with_check||')' END)
  FROM pg_policies WHERE schemaname='public' AND tablename NOT IN('academic_validators','community_reviewers')
   AND (coalesce(qual,'')||coalesce(with_check,'')) ~ '(academic_validators|community_reviewers)';
  INSERT INTO access_dependencies
  SELECT 'view',format('CREATE OR REPLACE VIEW %I.%I AS %s',n.nspname,c.relname,pg_get_viewdef(c.oid,true))
  FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
  WHERE c.relkind='v' AND n.nspname='public' AND pg_get_viewdef(c.oid,true) ~ '(academic_validators|community_reviewers)';
  ALTER TABLE public.academic_validators RENAME TO academic_validators_before_037;
  ALTER TABLE public.community_reviewers RENAME TO community_reviewers_before_037;
  EXECUTE 'CREATE VIEW public.academic_validators WITH(security_barrier=true) AS SELECT user_id AS profile_id,
   coalesce(academic_title,''Profesor validador'') AS role_title,department,created_at FROM public.user_access WHERE role=''professor''';
  EXECUTE 'CREATE VIEW public.community_reviewers WITH(security_barrier=true) AS SELECT a.user_id AS profile_id,
   NOT public.user_capability_blocked(a.user_id,''account'') AS active,a.created_at,true AS can_sanction,true AS can_suspend_accounts
   FROM public.user_access a JOIN auth.users u ON u.id=a.user_id WHERE a.role=''admin'' AND u.email_confirmed_at IS NOT NULL
    AND coalesce(u.raw_app_meta_data->>''interaula_demo_set'','''')='''' AND coalesce(u.raw_user_meta_data->>''interaula_demo_set'','''')=''''';
  FOR item IN SELECT command FROM access_dependencies ORDER BY kind LOOP EXECUTE item.command;END LOOP;
  DROP TABLE public.academic_validators_before_037;
  DROP TABLE public.community_reviewers_before_037;
 END IF;
END $migration$;
REVOKE ALL ON public.academic_validators,public.community_reviewers FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT ON public.academic_validators TO authenticated,service_role;
GRANT SELECT ON public.community_reviewers TO service_role;

CREATE OR REPLACE FUNCTION public.initialize_user_access() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN INSERT INTO public.user_access(user_id) VALUES(NEW.id) ON CONFLICT(user_id) DO NOTHING;RETURN NEW;END $$;
REVOKE ALL ON FUNCTION public.initialize_user_access() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS initialize_user_access ON public.profiles;
CREATE TRIGGER initialize_user_access AFTER INSERT ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.initialize_user_access();

CREATE OR REPLACE FUNCTION public.is_platform_administrator(p_user uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
 SELECT EXISTS(SELECT 1 FROM public.user_access a JOIN auth.users u ON u.id=a.user_id WHERE a.user_id=p_user AND a.role='admin'
  AND u.email_confirmed_at IS NOT NULL AND coalesce(u.raw_app_meta_data->>'interaula_demo_set','')='' AND coalesce(u.raw_user_meta_data->>'interaula_demo_set','')='')
$$;
REVOKE ALL ON FUNCTION public.is_platform_administrator(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.is_platform_administrator(uuid) TO service_role;
CREATE OR REPLACE FUNCTION public.is_academic_validator(p_user_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
 SELECT EXISTS(SELECT 1 FROM public.user_access a JOIN auth.users u ON u.id=a.user_id WHERE a.user_id=p_user_id AND a.role='professor'
  AND u.email_confirmed_at IS NOT NULL AND coalesce(u.raw_app_meta_data->>'interaula_demo_set','')='' AND coalesce(u.raw_user_meta_data->>'interaula_demo_set','')='')
$$;
CREATE OR REPLACE FUNCTION public.is_platform_staff(p_user uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
 SELECT public.is_platform_administrator(p_user) OR public.is_academic_validator(p_user)
$$;
CREATE OR REPLACE VIEW public.tutor_availability_limits WITH(security_barrier=true) AS
 WITH staff AS (SELECT a.user_id AS id FROM public.user_access a JOIN auth.users u ON u.id=a.user_id
  WHERE a.role IN('admin','professor') AND u.email_confirmed_at IS NOT NULL
   AND coalesce(u.raw_app_meta_data->>'interaula_demo_set','')='' AND coalesce(u.raw_user_meta_data->>'interaula_demo_set','')=''),
 limits AS (
  SELECT m.subject_id AS profile_id,bool_or(m.scope IN('account','tutoring')) AS tutoring_unavailable,
   bool_or(m.scope IN('account','community')) AS community_unavailable,
   array_agg(DISTINCT m.subject_course_id) FILTER(WHERE m.scope='subject') AS subject_ids
  FROM public.moderation_measures m WHERE m.revoked_at IS NULL AND m.starts_at<=now() AND (m.ends_at IS NULL OR m.ends_at>now()) GROUP BY m.subject_id),
 people AS (SELECT profile_id FROM limits UNION SELECT id AS profile_id FROM staff)
 SELECT ids.profile_id,coalesce(l.tutoring_unavailable,false) OR s.id IS NOT NULL AS tutoring_unavailable,
  coalesce(l.community_unavailable,false) OR s.id IS NOT NULL AS community_unavailable,coalesce(l.subject_ids,'{}'::uuid[]) AS subject_ids
 FROM people ids JOIN public.public_profiles p ON p.id=ids.profile_id LEFT JOIN limits l ON l.profile_id=p.id LEFT JOIN staff s ON s.id=p.id;
CREATE OR REPLACE FUNCTION public.assert_catalog_administrator(p_actor uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN IF NOT public.is_platform_administrator(p_actor) THEN RAISE EXCEPTION 'Se requiere administración de plataforma autorizada' USING ERRCODE='42501';END IF;END $$;
CREATE OR REPLACE FUNCTION public.resolve_account_access(p_user uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN
 IF coalesce(auth.role(),'')<>'service_role' THEN RAISE EXCEPTION 'Operación reservada al servidor' USING ERRCODE='42501';END IF;
 RETURN jsonb_build_object('role',CASE WHEN public.is_platform_administrator(p_user) THEN 'admin' WHEN public.is_academic_validator(p_user) THEN 'professor' ELSE 'user' END);
END $$;
REVOKE ALL ON FUNCTION public.resolve_account_access(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.resolve_account_access(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.admin_set_account_role(p_actor uuid,p_email text,p_role text,p_expected_role text,p_reason text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE target auth.users;previous public.user_access;next_value public.user_access;
BEGIN
 IF coalesce(auth.role(),'')<>'service_role' THEN RAISE EXCEPTION 'Operación reservada al servidor' USING ERRCODE='42501';END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('account-role-assignments',37));
 PERFORM public.assert_platform_manager(p_actor);
 IF p_role IS NULL OR p_role NOT IN('user','professor','admin') OR coalesce(length(trim(p_reason)),0) NOT BETWEEN 30 AND 2000 THEN RAISE EXCEPTION 'Revisa el rol y su justificación' USING ERRCODE='23514';END IF;
 SELECT * INTO target FROM auth.users WHERE lower(email)=lower(trim(p_email));
 IF NOT FOUND THEN RAISE EXCEPTION 'Cuenta no encontrada' USING ERRCODE='P0002';END IF;
 IF target.id=p_actor THEN RAISE EXCEPTION 'La designación propia requiere otro responsable' USING ERRCODE='42501';END IF;
 IF target.email_confirmed_at IS NULL OR coalesce(target.raw_app_meta_data->>'interaula_demo_set','')<>'' OR coalesce(target.raw_user_meta_data->>'interaula_demo_set','')<>'' THEN RAISE EXCEPTION 'La cuenta debe estar confirmada y no puede ser ficticia' USING ERRCODE='23514';END IF;
 IF public.user_capability_blocked(target.id,'account') THEN RAISE EXCEPTION 'La cuenta está restringida' USING ERRCODE='42501';END IF;
 SELECT * INTO previous FROM public.user_access WHERE user_id=target.id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Perfil no encontrado' USING ERRCODE='P0002';END IF;
 IF previous.role IS DISTINCT FROM p_expected_role THEN RAISE EXCEPTION 'El rol cambió; actualiza antes de continuar' USING ERRCODE='40001';END IF;
 UPDATE public.user_access SET role=p_role,assigned_by=p_actor,assigned_at=clock_timestamp() WHERE user_id=target.id RETURNING * INTO next_value;
 INSERT INTO public.catalog_admin_audit(actor_id,action,entity_kind,entity_id,reason,before_value,after_value)
 VALUES(p_actor,'assign_role','account_role',target.id::text,trim(p_reason),to_jsonb(previous),to_jsonb(next_value));
 RETURN jsonb_build_object('profile_id',target.id,'role',p_role);
END $$;
REVOKE ALL ON FUNCTION public.admin_set_account_role(uuid,text,text,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.admin_set_account_role(uuid,text,text,text,text) TO service_role;
CREATE OR REPLACE FUNCTION public.admin_set_academic_validator(p_actor uuid,p_email text,p_enabled boolean,p_reason text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE target_id uuid;existing_role text;
BEGIN
 PERFORM public.assert_platform_manager(p_actor);
 IF p_enabled IS NULL THEN RAISE EXCEPTION 'Indica la designación' USING ERRCODE='23514';END IF;
 SELECT u.id,a.role INTO target_id,existing_role FROM auth.users u JOIN public.user_access a ON a.user_id=u.id WHERE lower(u.email)=lower(trim(p_email));
 IF NOT FOUND THEN RAISE EXCEPTION 'Cuenta no encontrada' USING ERRCODE='P0002';END IF;
 IF existing_role='admin' THEN RAISE EXCEPTION 'Las cuentas administradoras no se designan como profesor' USING ERRCODE='42501';END IF;
 PERFORM public.admin_set_account_role(p_actor,p_email,CASE WHEN p_enabled THEN 'professor' ELSE 'user' END,existing_role,p_reason);
 RETURN jsonb_build_object('profile_id',target_id,'enabled',p_enabled);
END $$;

-- Rewrite only the two remaining metadata-based administrator checks; unrelated predicates stay intact.
DO $$ DECLARE definition text;BEGIN
 SELECT pg_get_functiondef('public.admin_governance_state(uuid,uuid[])'::regprocedure) INTO definition;
 definition:=replace(definition,'coalesce(u.raw_app_meta_data->''interaula_permissions'',''[]''::jsonb)?''catalog_admin''','public.is_platform_administrator(u.id)');
 EXECUTE definition;
 SELECT pg_get_functiondef('public.admin_restrict_account(uuid,uuid,integer,text)'::regprocedure) INTO definition;
 definition:=replace(definition,'coalesce(raw_app_meta_data->''interaula_permissions'',''[]''::jsonb)?''catalog_admin''','public.is_platform_administrator(id)');
 EXECUTE definition;
END $$;
-- Immutable role history and legacy professor queries are preserved; tutor status remains per subject.
NOTIFY pgrst,'reload schema';


-- Retire only unused, empty legacy structures. Message read_at is the canonical read receipt.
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
