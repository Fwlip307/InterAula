-- Activa convivencia y área académica en una sola transacción. No designa profesores ni concede acreditaciones.
BEGIN;
-- Platform administration: audited account restrictions and public-content word rules.
-- No account is suspended, no role is assigned and no word is blocked by installation.

-- The project RPC must preserve the requested privacy on its first INSERT, before publication guards run.
DO $$ DECLARE definition text;old_insert text:='INSERT INTO public.projects(owner_id,title) VALUES(auth.uid(),p_payload->>''title'')';
 new_insert text:='INSERT INTO public.projects(owner_id,title,visibility,status) VALUES(auth.uid(),p_payload->>''title'',coalesce(p_payload->>''visibility'',''public''),coalesce(p_payload->>''status'',''open''))';
BEGIN
 SELECT pg_get_functiondef('public.save_collaborative_project(uuid,jsonb)'::regprocedure) INTO definition;
 IF strpos(definition,old_insert)>0 THEN EXECUTE replace(definition,old_insert,new_insert);
 ELSIF strpos(definition,new_insert)=0 THEN RAISE EXCEPTION 'Revisa la versión de la operación de proyectos antes de activar el filtro';END IF;
END $$;

CREATE OR REPLACE FUNCTION public.is_academic_validator(p_user_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
 SELECT EXISTS(SELECT 1 FROM public.academic_validators v JOIN auth.users u ON u.id=v.profile_id
  WHERE v.profile_id=p_user_id AND NOT(coalesce(u.raw_app_meta_data->'interaula_permissions','[]'::jsonb)?'catalog_admin'))
$$;

CREATE OR REPLACE FUNCTION public.is_platform_staff(p_user uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
 SELECT EXISTS(SELECT 1 FROM auth.users u WHERE u.id=p_user AND
  (coalesce(u.raw_app_meta_data->'interaula_permissions','[]'::jsonb)?'catalog_admin' OR EXISTS(SELECT 1 FROM public.academic_validators v WHERE v.profile_id=u.id)))
$$;
REVOKE ALL ON FUNCTION public.is_platform_staff(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.is_platform_staff(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.user_capability_blocked(p_user uuid,p_cap text,p_subject uuid DEFAULT NULL) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
 SELECT (p_cap IN('tutoring','community') AND public.is_platform_staff(p_user))
 OR EXISTS(SELECT 1 FROM public.moderation_measures m WHERE m.subject_id=p_user AND m.revoked_at IS NULL
  AND m.starts_at<=now() AND (m.ends_at IS NULL OR m.ends_at>now())
  AND (m.scope='account' OR m.scope=p_cap OR (p_cap='tutoring' AND p_subject IS NOT NULL AND m.scope='subject' AND m.subject_course_id=p_subject)))
$$;
GRANT EXECUTE ON FUNCTION public.user_capability_blocked(uuid,text,uuid) TO service_role;

CREATE OR REPLACE VIEW public.tutor_availability_limits WITH(security_barrier=true) AS
 WITH staff AS (SELECT u.id FROM auth.users u WHERE coalesce(u.raw_app_meta_data->'interaula_permissions','[]'::jsonb)?'catalog_admin'
  OR EXISTS(SELECT 1 FROM public.academic_validators v WHERE v.profile_id=u.id)),limits AS (
  SELECT m.subject_id AS profile_id,bool_or(m.scope IN('account','tutoring')) AS tutoring_unavailable,
   bool_or(m.scope IN('account','community')) AS community_unavailable,
   coalesce(array_agg(DISTINCT m.subject_course_id) FILTER(WHERE m.scope='subject'),'{}'::uuid[]) AS subject_ids
  FROM public.moderation_measures m WHERE m.scope<>'warning' AND m.revoked_at IS NULL AND m.starts_at<=now() AND (m.ends_at IS NULL OR m.ends_at>now()) GROUP BY m.subject_id
 ), people AS (SELECT profile_id FROM limits UNION SELECT id FROM staff)
 SELECT p.id AS profile_id,coalesce(l.tutoring_unavailable,false) OR s.id IS NOT NULL AS tutoring_unavailable,
  coalesce(l.community_unavailable,false) OR s.id IS NOT NULL AS community_unavailable,coalesce(l.subject_ids,'{}'::uuid[]) AS subject_ids
 FROM people ids JOIN public.public_profiles p ON p.id=ids.profile_id LEFT JOIN limits l ON l.profile_id=p.id LEFT JOIN staff s ON s.id=p.id;

CREATE OR REPLACE FUNCTION public.admin_set_academic_validator(p_actor uuid,p_email text,p_enabled boolean,p_reason text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE target auth.users;before_value jsonb;after_value jsonb;
BEGIN
 PERFORM public.assert_catalog_administrator(p_actor);
 IF p_enabled IS NULL OR coalesce(length(trim(p_reason)),0) NOT BETWEEN 30 AND 2000 THEN RAISE EXCEPTION 'Registra la comprobación de identidad y responsabilidad docente' USING ERRCODE='23514';END IF;
 SELECT * INTO target FROM auth.users WHERE lower(email)=lower(trim(p_email));
 IF NOT FOUND THEN RAISE EXCEPTION 'Cuenta no encontrada' USING ERRCODE='P0002';END IF;
 IF target.id=p_actor OR (p_enabled AND coalesce(target.raw_app_meta_data->'interaula_permissions','[]'::jsonb)?'catalog_admin') THEN
  RAISE EXCEPTION 'Las cuentas administradoras gestionan su propia área y no se designan como profesor' USING ERRCODE='42501';END IF;
 IF target.email_confirmed_at IS NULL OR coalesce(target.raw_app_meta_data->>'interaula_demo_set','')<>'' OR coalesce(target.raw_user_meta_data->>'interaula_demo_set','')<>'' THEN
  RAISE EXCEPTION 'La cuenta debe estar confirmada y no puede ser ficticia' USING ERRCODE='23514';END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(target.id::text,34));
 SELECT to_jsonb(v.*) INTO before_value FROM public.academic_validators v WHERE profile_id=target.id;
 IF p_enabled THEN INSERT INTO public.academic_validators(profile_id,role_title,department) VALUES(target.id,'Profesor validador designado',NULL) ON CONFLICT(profile_id) DO NOTHING;
 ELSE DELETE FROM public.academic_validators WHERE profile_id=target.id;END IF;
 SELECT to_jsonb(v.*) INTO after_value FROM public.academic_validators v WHERE profile_id=target.id;
 INSERT INTO public.catalog_admin_audit(actor_id,action,entity_kind,entity_id,reason,before_value,after_value)
 VALUES(p_actor,CASE WHEN p_enabled THEN 'grant' ELSE 'revoke' END,'academic_validator',target.id::text,trim(p_reason),before_value,after_value);
 RETURN jsonb_build_object('profile_id',target.id,'enabled',p_enabled);
END $$;

CREATE OR REPLACE FUNCTION public.assert_platform_manager(p_actor uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN
 IF coalesce(auth.role(),'')<>'service_role' THEN RAISE EXCEPTION 'Operación reservada al servidor' USING ERRCODE='42501';END IF;
 PERFORM public.assert_catalog_administrator(p_actor);
 IF public.user_capability_blocked(p_actor,'account') THEN RAISE EXCEPTION 'La cuenta está restringida' USING ERRCODE='42501';END IF;
END $$;
REVOKE ALL ON FUNCTION public.assert_platform_manager(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.assert_platform_manager(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.normalize_public_text(p_text text) RETURNS text
LANGUAGE plpgsql IMMUTABLE SET search_path=public,pg_temp AS $$
DECLARE value text:=coalesce(p_text,''); entity text[]; n integer;i integer;
 names text[]:=ARRAY['aacute','eacute','iacute','oacute','uacute','uuml','ntilde','Aacute','Eacute','Iacute','Oacute','Uacute','Uuml','Ntilde','Tab','NewLine','apos'];
 letters text[]:=ARRAY['á','é','í','ó','ú','ü','ñ','Á','É','Í','Ó','Ú','Ü','Ñ',' ',' ',''''];
BEGIN
 -- Decode numeric entities before removing markup; never execute or render submitted HTML.
 FOR entity IN SELECT DISTINCT regexp_matches(value,'&#(x[0-9a-fA-F]{1,6}|[0-9]{1,7});','g') LOOP
  BEGIN
   n:=CASE WHEN left(entity[1],1)='x' THEN ('x'||lpad(substr(entity[1],2),8,'0'))::bit(32)::int ELSE entity[1]::int END;
   IF n BETWEEN 1 AND 1114111 AND n NOT BETWEEN 55296 AND 57343 THEN value:=replace(value,'&#'||entity[1]||';',chr(n));END IF;
  EXCEPTION WHEN OTHERS THEN NULL;END;
 END LOOP;
 FOR i IN 1..array_length(names,1) LOOP value:=replace(value,'&'||names[i]||';',letters[i]);END LOOP;
 value:=normalize(value,NFC);
 value:=regexp_replace(value,'</?(p|div|br|li|h[1-6]|section|article)([[:space:]][^>]*)?/?>',' ','gi');
 value:=regexp_replace(value,'<[^>]*>','','g');
 value:=replace(replace(replace(replace(replace(value,'&nbsp;',' '),'&amp;','&'),'&lt;','<'),'&gt;','>'),'&quot;','"');
 value:=translate(value,chr(8203)||chr(8204)||chr(8205)||chr(65279),'');
 value:=lower(translate(value,'áéíóúüÁÉÍÓÚÜ','aeiouuAEIOUU'));
 RETURN trim(regexp_replace(value,'[^[:alnum:]]+',' ','g'));
END $$;
REVOKE ALL ON FUNCTION public.normalize_public_text(text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.normalize_public_text(text) TO service_role;

CREATE TABLE IF NOT EXISTS public.platform_word_rules(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),term text NOT NULL CHECK(length(trim(term)) BETWEEN 2 AND 80),
 normalized_term text GENERATED ALWAYS AS(public.normalize_public_text(term)) STORED UNIQUE,
 enabled boolean NOT NULL DEFAULT true,version integer NOT NULL DEFAULT 1 CHECK(version>0),
 created_by uuid NOT NULL REFERENCES public.profiles(id),updated_by uuid NOT NULL REFERENCES public.profiles(id),
 created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now(),
 CHECK(length(normalized_term)>=2)
);
ALTER TABLE public.platform_word_rules ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.platform_word_rules FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE ON public.platform_word_rules TO service_role;

CREATE OR REPLACE FUNCTION public.admin_governance_state(p_actor uuid,p_ids uuid[]) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE accounts jsonb;
BEGIN
 PERFORM public.assert_platform_manager(p_actor);
 IF p_ids IS NULL OR cardinality(p_ids)>20 THEN RAISE EXCEPTION 'Consulta hasta veinte cuentas por página' USING ERRCODE='23514';END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',u.id,'isAdmin',coalesce(u.raw_app_meta_data->'interaula_permissions','[]'::jsonb)?'catalog_admin',
  'restrictions',coalesce((SELECT jsonb_agg(jsonb_build_object('id',m.id,'caseId',m.incident_id,'reason',m.reason,'startsAt',m.starts_at,'endsAt',m.ends_at,
   'appealed',EXISTS(SELECT 1 FROM public.community_incidents c WHERE c.id=m.incident_id AND c.appeal_used),
   'canRevoke',EXISTS(SELECT 1 FROM public.catalog_admin_audit a WHERE a.entity_kind='account_restriction' AND a.entity_id=m.id::text AND a.action='suspend')
    AND NOT(m.issued_by=p_actor AND EXISTS(SELECT 1 FROM public.community_incidents c WHERE c.id=m.incident_id AND c.appeal_used))) ORDER BY m.starts_at DESC)
   FROM public.moderation_measures m WHERE m.subject_id=u.id AND m.scope='account' AND m.revoked_at IS NULL AND m.starts_at<=now() AND (m.ends_at IS NULL OR m.ends_at>now())),'[]'::jsonb))),'[]'::jsonb) INTO accounts
 FROM auth.users u WHERE u.id=ANY(p_ids);
 RETURN jsonb_build_object('accounts',accounts);
END $$;
REVOKE ALL ON FUNCTION public.admin_governance_state(uuid,uuid[]) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.admin_governance_state(uuid,uuid[]) TO service_role;

CREATE OR REPLACE FUNCTION public.admin_restrict_account(p_actor uuid,p_target uuid,p_days integer,p_reason text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE c uuid;f uuid;m uuid;ends timestamptz;reason text:=trim(p_reason);s record;
BEGIN
 PERFORM public.assert_platform_manager(p_actor);
 IF p_target=p_actor OR EXISTS(SELECT 1 FROM auth.users WHERE id=p_target AND coalesce(raw_app_meta_data->'interaula_permissions','[]'::jsonb)?'catalog_admin') THEN
  RAISE EXCEPTION 'No puedes suspender tu cuenta ni otra cuenta administradora desde este panel' USING ERRCODE='42501';END IF;
 IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=p_target) THEN RAISE EXCEPTION 'Cuenta no encontrada' USING ERRCODE='P0002';END IF;
 IF p_days IS NULL OR p_days NOT IN(0,1,7,30) OR coalesce(length(reason),0) NOT BETWEEN 40 AND 2000 THEN RAISE EXCEPTION 'Registra un motivo y una duración válidos' USING ERRCODE='23514';END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_target::text,28));
 IF public.user_capability_blocked(p_target,'account') THEN RAISE EXCEPTION 'La cuenta ya tiene una suspensión activa' USING ERRCODE='40001';END IF;
 ends:=CASE WHEN p_days=0 THEN NULL ELSE now()+make_interval(days=>p_days) END;
 INSERT INTO public.community_incidents(reporter_id,respondent_id,target_kind,target_id,category,description,status,shared_summary,resolved_by,resolution)
 VALUES(p_actor,p_target,'profile',p_target,'other',reason,'resolved',reason,p_actor,reason) RETURNING id INTO c;
 INSERT INTO public.community_incident_events(incident_id,actor_id,kind,body,audience) VALUES(c,p_actor,'resolve',reason,'parties');
 INSERT INTO public.moderation_findings(incident_id,subject_id,reviewer_id,severity,reason,fact_key) VALUES(c,p_target,p_actor,'serious',reason,'admin-case:'||c) RETURNING id INTO f;
 INSERT INTO public.moderation_measures(incident_id,finding_id,subject_id,issued_by,scope,reason,ends_at)
 VALUES(c,f,p_target,p_actor,'account',reason,ends) RETURNING id INTO m;
 -- Keep academic history; cancel future reservations affected by the suspension.
 FOR s IN UPDATE public.tutoring_sessions SET status='cancelled',cancellation_reason='La sesión se canceló porque un participante no está disponible.'
  WHERE status IN('pending','accepted') AND scheduled_at>now() AND p_target IN(student_id,tutor_id) RETURNING id,student_id,tutor_id LOOP
  PERFORM public.enqueue_user_notice(s.student_id,'session-status:'||s.id||':cancelled','Cambio en una tutoría','La tutoría se canceló. Revisa tu agenda.','/my-tutoring');
  PERFORM public.enqueue_user_notice(s.tutor_id,'session-status:'||s.id||':cancelled','Cambio en una tutoría','La tutoría se canceló. Revisa tu agenda.','/my-tutoring');
 END LOOP;
 FOR s IN UPDATE public.tutoring_workshops SET status='cancelled' WHERE tutor_id=p_target AND status='scheduled' AND scheduled_at>now() RETURNING id LOOP
  PERFORM public.enqueue_user_notice(student_id,'workshop-unavailable:'||s.id,'Cambio en un taller','El taller se canceló. Revisa tu agenda.','/my-tutoring') FROM public.workshop_enrollments WHERE workshop_id=s.id;
 END LOOP;
 DELETE FROM public.workshop_enrollments e USING public.tutoring_workshops w WHERE e.workshop_id=w.id AND e.student_id=p_target AND w.status='scheduled' AND w.scheduled_at>now();
 PERFORM public.enqueue_user_notice(p_target,'measure:'||m,'Tu cuenta tiene una suspensión','Consulta el motivo, la duración y la opción de revisión.','/support?case='||c);
 INSERT INTO public.catalog_admin_audit(actor_id,action,entity_kind,entity_id,reason,after_value)
 VALUES(p_actor,'suspend','account_restriction',m::text,reason,jsonb_build_object('profile_id',p_target,'case_id',c,'ends_at',ends));
 RETURN jsonb_build_object('id',m,'caseId',c,'endsAt',ends);
END $$;
REVOKE ALL ON FUNCTION public.admin_restrict_account(uuid,uuid,integer,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.admin_restrict_account(uuid,uuid,integer,text) TO service_role;

CREATE OR REPLACE FUNCTION public.admin_revoke_account_restriction(p_actor uuid,p_id uuid,p_reason text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE m public.moderation_measures;v_reason text:=trim(p_reason);
BEGIN
 PERFORM public.assert_platform_manager(p_actor);
 IF coalesce(length(v_reason),0) NOT BETWEEN 40 AND 2000 THEN RAISE EXCEPTION 'Justifica la retirada de la suspensión' USING ERRCODE='23514';END IF;
 SELECT * INTO m FROM public.moderation_measures WHERE id=p_id AND scope='account' FOR UPDATE;
 IF NOT FOUND OR NOT EXISTS(SELECT 1 FROM public.catalog_admin_audit WHERE entity_kind='account_restriction' AND entity_id=p_id::text AND action='suspend') THEN
  RAISE EXCEPTION 'Esta medida requiere revisión en su expediente de convivencia' USING ERRCODE='42501';END IF;
 IF m.revoked_at IS NOT NULL OR (m.ends_at IS NOT NULL AND m.ends_at<=now()) THEN RAISE EXCEPTION 'La suspensión ya no está activa' USING ERRCODE='40001';END IF;
 IF m.issued_by=p_actor AND EXISTS(SELECT 1 FROM public.community_incidents WHERE id=m.incident_id AND appeal_used) THEN RAISE EXCEPTION 'La apelación requiere otro responsable' USING ERRCODE='42501';END IF;
 UPDATE public.moderation_measures SET revoked_at=now(),revoked_by=p_actor,revocation_reason=v_reason WHERE id=p_id;
 UPDATE public.moderation_findings SET overturned_at=now(),overturned_by=p_actor WHERE id=m.finding_id AND overturned_at IS NULL;
 INSERT INTO public.community_incident_events(incident_id,actor_id,kind,body,audience) VALUES(m.incident_id,p_actor,'restriction_revoked',v_reason,'parties');
 INSERT INTO public.catalog_admin_audit(actor_id,action,entity_kind,entity_id,reason,before_value,after_value)
 VALUES(p_actor,'restore','account_restriction',p_id::text,v_reason,jsonb_build_object('profile_id',m.subject_id,'active',true),jsonb_build_object('active',false));
 PERFORM public.enqueue_user_notice(m.subject_id,'restriction-revoked:'||p_id,'Suspensión retirada','La suspensión administrativa fue retirada. Consulta el seguimiento de tu cuenta.','/support?case='||m.incident_id);
 RETURN jsonb_build_object('id',p_id,'revoked',true);
END $$;
REVOKE ALL ON FUNCTION public.admin_revoke_account_restriction(uuid,uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.admin_revoke_account_restriction(uuid,uuid,text) TO service_role;

CREATE OR REPLACE FUNCTION public.admin_save_word_rule(p_actor uuid,p_document jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE oldrule public.platform_word_rules;newrule public.platform_word_rules;ruleid uuid:=(p_document->>'id')::uuid;
 v_reason text:=trim(p_document->>'reason');v_term text:=trim(p_document->>'term');v_enabled boolean:=(p_document->>'enabled')::boolean;
BEGIN
 PERFORM public.assert_platform_manager(p_actor);
 IF jsonb_typeof(p_document) IS DISTINCT FROM 'object' OR EXISTS(SELECT 1 FROM jsonb_object_keys(p_document) k WHERE k NOT IN('id','term','enabled','expected_version','reason'))
  OR coalesce(length(v_reason),0) NOT BETWEEN 15 AND 2000 OR coalesce(length(v_term),0) NOT BETWEEN 2 AND 80 OR v_enabled IS NULL THEN RAISE EXCEPTION 'Revisa la expresión y el motivo del cambio' USING ERRCODE='23514';END IF;
 PERFORM pg_advisory_xact_lock(35035);
 IF v_enabled AND (SELECT count(*) FROM public.platform_word_rules WHERE platform_word_rules.enabled AND id IS DISTINCT FROM ruleid)>=300 THEN RAISE EXCEPTION 'Se permiten hasta trescientas reglas activas' USING ERRCODE='23514';END IF;
 IF ruleid IS NOT NULL THEN
  SELECT * INTO oldrule FROM public.platform_word_rules WHERE id=ruleid FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Regla no encontrada' USING ERRCODE='P0002';END IF;
  IF (p_document->>'expected_version')::integer IS DISTINCT FROM oldrule.version THEN RAISE EXCEPTION 'La regla cambió; actualiza antes de guardar' USING ERRCODE='40001';END IF;
  UPDATE public.platform_word_rules SET term=v_term,enabled=v_enabled,version=version+1,updated_by=p_actor,updated_at=now() WHERE id=ruleid RETURNING * INTO newrule;
 ELSE
  INSERT INTO public.platform_word_rules(term,enabled,created_by,updated_by) VALUES(v_term,v_enabled,p_actor,p_actor) RETURNING * INTO newrule;
 END IF;
 INSERT INTO public.catalog_admin_audit(actor_id,action,entity_kind,entity_id,reason,before_value,after_value)
 VALUES(p_actor,CASE WHEN ruleid IS NULL THEN 'create' ELSE 'update' END,'word_rule',newrule.id::text,v_reason,CASE WHEN ruleid IS NOT NULL THEN to_jsonb(oldrule) END,to_jsonb(newrule));
 RETURN to_jsonb(newrule);
END $$;
REVOKE ALL ON FUNCTION public.admin_save_word_rule(uuid,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.admin_save_word_rule(uuid,jsonb) TO service_role;

CREATE OR REPLACE FUNCTION public.enforce_public_word_rules() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE j jsonb:=to_jsonb(NEW);oldj jsonb;textvalue text:='';normalized text;project public.projects;field text;changed boolean:=TG_OP='INSERT';position public.project_positions;
 fields text[]:=ARRAY['title','description','short_description','summary','content','tags','technologies','subject_name','content_html','content_markdown',
  'problem_statement','objectives','requirements','agreements','milestones','skills_required','mandatory_requirements','optional_requirements','participation_rules','agenda_preview','anticipated_materials','file_name'];
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.platform_word_rules WHERE enabled) THEN RETURN NEW;END IF;
 IF TG_TABLE_NAME='academic_notes' AND (j->>'visibility'='private' OR (j->>'is_draft')::boolean) THEN RETURN NEW;END IF;
 IF TG_TABLE_NAME='projects' AND (j->>'visibility'<>'public' OR j->>'status'='draft') THEN RETURN NEW;END IF;
 IF TG_TABLE_NAME='project_positions' THEN
  SELECT * INTO project FROM public.projects WHERE id=(j->>'project_id')::uuid;
  IF project.visibility<>'public' OR project.status='draft' THEN RETURN NEW;END IF;
 END IF;
 IF TG_OP='UPDATE' THEN
  oldj:=to_jsonb(OLD);
  changed:=(j->>'visibility') IS DISTINCT FROM (oldj->>'visibility') OR (j->>'is_draft') IS DISTINCT FROM (oldj->>'is_draft') OR (oldj->>'status'='draft' AND j->>'status'<>'draft');
  FOREACH field IN ARRAY fields LOOP IF j->field IS DISTINCT FROM oldj->field THEN changed:=true;EXIT;END IF;END LOOP;
  IF NOT coalesce(changed,false) THEN RETURN NEW;END IF;
 END IF;
 FOREACH field IN ARRAY fields LOOP
  IF j ? field THEN textvalue:=textvalue||' '||coalesce(jsonb_path_query_array(j->field,'$.** ? (@.type() == "string")')::text,'');END IF;
 END LOOP;
 IF TG_TABLE_NAME='projects' THEN
  FOR position IN SELECT * FROM public.project_positions WHERE project_id=NEW.id LOOP
   FOREACH field IN ARRAY fields LOOP
    IF to_jsonb(position) ? field THEN textvalue:=textvalue||' '||coalesce(jsonb_path_query_array(to_jsonb(position)->field,'$.** ? (@.type() == "string")')::text,'');END IF;
   END LOOP;
  END LOOP;
 END IF;
 normalized:=' '||public.normalize_public_text(textvalue)||' ';
 IF EXISTS(SELECT 1 FROM public.platform_word_rules r WHERE r.enabled AND strpos(normalized,' '||r.normalized_term||' ')>0) THEN
  RAISE EXCEPTION 'Revisa el texto antes de publicarlo: contiene una expresión restringida por las normas de la comunidad' USING ERRCODE='P0001',DETAIL='CONTENT_FILTERED';
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.enforce_public_word_rules() FROM PUBLIC,anon,authenticated;
DO $$ DECLARE tab text;BEGIN
 FOREACH tab IN ARRAY ARRAY['forum_posts','forum_replies','projects','project_positions','academic_notes','tutoring_workshops'] LOOP
  EXECUTE format('DROP TRIGGER IF EXISTS enforce_public_word_rules ON public.%I',tab);
  EXECUTE format('CREATE TRIGGER enforce_public_word_rules BEFORE INSERT OR UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.enforce_public_word_rules()',tab);
 END LOOP;
END $$;
NOTIFY pgrst,'reload schema';

-- Academic catalog ownership and tutor contributions. Does not assign roles or grant accreditations.
CREATE OR REPLACE FUNCTION public.assert_academic_catalog_editor(p_actor uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN
 IF coalesce(auth.role(),'')<>'service_role' OR NOT public.is_academic_validator(p_actor)
  OR NOT EXISTS(SELECT 1 FROM auth.users u WHERE u.id=p_actor AND u.email_confirmed_at IS NOT NULL)
  OR public.user_capability_blocked(p_actor,'account') THEN
  RAISE EXCEPTION 'La gestión académica requiere un profesor autorizado' USING ERRCODE='42501';END IF;
END $$;
REVOKE ALL ON FUNCTION public.assert_academic_catalog_editor(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.assert_academic_catalog_editor(uuid) TO service_role;

-- Preserve the catalog's existing version, duplicate, identity and audit safeguards.
DO $$ DECLARE definition text;BEGIN
 SELECT pg_get_functiondef('public.admin_save_catalog_entry(uuid,text,jsonb)'::regprocedure) INTO definition;
 IF strpos(definition,'PERFORM public.assert_catalog_administrator(p_actor);')=0 THEN
  RAISE EXCEPTION 'Revisa la versión de gestión del catálogo antes de trasladarla al área académica';END IF;
 definition:=replace(definition,'public.admin_save_catalog_entry','public.academic_save_catalog_entry');
 definition:=replace(definition,'PERFORM public.assert_catalog_administrator(p_actor);','PERFORM public.assert_academic_catalog_editor(p_actor);');
 EXECUTE definition;
END $$;
REVOKE ALL ON FUNCTION public.academic_save_catalog_entry(uuid,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.academic_save_catalog_entry(uuid,text,jsonb) TO service_role;
REVOKE EXECUTE ON FUNCTION public.admin_save_catalog_entry(uuid,text,jsonb) FROM service_role;

CREATE OR REPLACE FUNCTION public.can_propose_academic_catalog() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
 SELECT auth.uid() IS NOT NULL AND NOT public.is_platform_staff(auth.uid())
  AND NOT public.user_capability_blocked(auth.uid(),'account') AND NOT public.user_capability_blocked(auth.uid(),'community')
  AND EXISTS(SELECT 1 FROM public.profile_offered_subjects WHERE profile_id=auth.uid() AND is_verified)
$$;
REVOKE ALL ON FUNCTION public.can_propose_academic_catalog() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.can_propose_academic_catalog() TO authenticated;

CREATE TABLE IF NOT EXISTS public.academic_catalog_proposals(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),owner_id uuid NOT NULL REFERENCES public.profiles(id),
 kind text NOT NULL CHECK(kind IN('subjects','topics')),name text NOT NULL CHECK(length(trim(name)) BETWEEN 2 AND 200),
 category text,aliases text[] NOT NULL DEFAULT '{}',reason text NOT NULL CHECK(length(trim(reason)) BETWEEN 20 AND 2000),
 status text NOT NULL DEFAULT 'pending' CHECK(status IN('pending','changes_requested','approved','rejected')),
 version integer NOT NULL DEFAULT 1 CHECK(version>0),reviewer_id uuid REFERENCES public.profiles(id),reviewer_feedback text,
 reviewed_at timestamptz,catalog_entry_id text,created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS academic_proposals_owner ON public.academic_catalog_proposals(owner_id,created_at DESC);
CREATE INDEX IF NOT EXISTS academic_proposals_queue ON public.academic_catalog_proposals(status,created_at);
ALTER TABLE public.academic_catalog_proposals ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.academic_catalog_proposals FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.academic_catalog_proposals TO authenticated;
GRANT SELECT,INSERT,UPDATE ON public.academic_catalog_proposals TO service_role;
DROP POLICY IF EXISTS academic_proposals_read ON public.academic_catalog_proposals;
CREATE POLICY academic_proposals_read ON public.academic_catalog_proposals FOR SELECT TO authenticated
 USING(owner_id=auth.uid() OR public.is_academic_validator(auth.uid()));

CREATE OR REPLACE FUNCTION public.submit_academic_catalog_proposal(p_document jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE actor uuid:=auth.uid();proposal public.academic_catalog_proposals;proposal_id uuid:=(p_document->>'id')::uuid;
 v_kind text:=p_document->>'kind';v_name text:=trim(p_document->>'name');v_category text:=nullif(trim(p_document->>'category'),'');
 v_reason text:=trim(p_document->>'reason');v_aliases text[];previous jsonb;
BEGIN
 IF NOT public.can_propose_academic_catalog() THEN RAISE EXCEPTION 'Acredita una materia antes de proponer cambios al catálogo' USING ERRCODE='42501';END IF;
 IF jsonb_typeof(p_document) IS DISTINCT FROM 'object' OR EXISTS(SELECT 1 FROM jsonb_object_keys(p_document) k WHERE k NOT IN('id','kind','name','category','aliases','reason','expected_version'))
  OR v_kind IS NULL OR v_kind NOT IN('subjects','topics') OR coalesce(length(v_name),0) NOT BETWEEN 2 AND 200
  OR coalesce(length(v_reason),0) NOT BETWEEN 20 AND 2000 OR coalesce(length(v_category),0)>120
  OR (v_kind='topics' AND v_category IS NULL) OR jsonb_typeof(p_document->'aliases') IS DISTINCT FROM 'array'
  OR jsonb_array_length(p_document->'aliases')>30 OR EXISTS(SELECT 1 FROM jsonb_array_elements(p_document->'aliases') a WHERE jsonb_typeof(a)<>'string' OR length(trim(a#>>'{}')) NOT BETWEEN 1 AND 120)
 THEN RAISE EXCEPTION 'Revisa la propuesta y explica su utilidad académica' USING ERRCODE='23514';END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(actor::text,36));
 IF proposal_id IS NOT NULL THEN
  SELECT * INTO proposal FROM public.academic_catalog_proposals WHERE id=proposal_id AND owner_id=actor FOR UPDATE;
  IF NOT FOUND OR proposal.status NOT IN('pending','changes_requested') THEN RAISE EXCEPTION 'Esta propuesta no admite cambios' USING ERRCODE='42501';END IF;
  IF proposal.version IS DISTINCT FROM (p_document->>'expected_version')::integer THEN RAISE EXCEPTION 'La propuesta cambió; actualiza antes de continuar' USING ERRCODE='40001';END IF;
  IF proposal.kind<>v_kind THEN RAISE EXCEPTION 'Conserva el tipo de propuesta' USING ERRCODE='23514';END IF;
  previous:=to_jsonb(proposal);
 ELSIF (SELECT count(*) FROM public.academic_catalog_proposals WHERE owner_id=actor AND status IN('pending','changes_requested'))>=10 THEN
  RAISE EXCEPTION 'Completa las propuestas abiertas antes de enviar otra' USING ERRCODE='23514';
 END IF;
 IF EXISTS(SELECT 1 FROM public.academic_catalog_proposals WHERE owner_id=actor AND kind=v_kind AND status IN('pending','changes_requested') AND id IS DISTINCT FROM proposal_id AND public.normalize_public_text(name)=public.normalize_public_text(v_name)) THEN
  RAISE EXCEPTION 'Ya tienes una propuesta abierta con ese nombre' USING ERRCODE='23505';END IF;
 SELECT coalesce(array_agg(DISTINCT trim(value)),'{}'::text[]) INTO v_aliases FROM jsonb_array_elements_text(p_document->'aliases');
 IF proposal_id IS NULL THEN
  INSERT INTO public.academic_catalog_proposals(owner_id,kind,name,category,aliases,reason) VALUES(actor,v_kind,v_name,v_category,v_aliases,v_reason) RETURNING * INTO proposal;
 ELSE
  UPDATE public.academic_catalog_proposals SET name=v_name,category=v_category,aliases=v_aliases,reason=v_reason,status='pending',version=version+1,updated_at=now() WHERE id=proposal_id RETURNING * INTO proposal;
 END IF;
 INSERT INTO public.catalog_admin_audit(actor_id,action,entity_kind,entity_id,reason,before_value,after_value)
 VALUES(actor,CASE WHEN proposal_id IS NULL THEN 'propose' ELSE 'resubmit' END,'catalog_proposal',proposal.id::text,v_reason,previous,to_jsonb(proposal));
 RETURN to_jsonb(proposal);
END $$;
REVOKE ALL ON FUNCTION public.submit_academic_catalog_proposal(jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.submit_academic_catalog_proposal(jsonb) TO authenticated;

CREATE OR REPLACE FUNCTION public.review_academic_catalog_proposal(p_actor uuid,p_id uuid,p_version integer,p_decision text,p_feedback text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE proposal public.academic_catalog_proposals;before_value jsonb;entry jsonb;document jsonb;slug text;
BEGIN
 PERFORM public.assert_academic_catalog_editor(p_actor);
 SELECT * INTO proposal FROM public.academic_catalog_proposals WHERE id=p_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Propuesta no encontrada' USING ERRCODE='P0002';END IF;
 IF proposal.owner_id=p_actor THEN RAISE EXCEPTION 'Otro profesor debe revisar tu propia propuesta' USING ERRCODE='42501';END IF;
 IF proposal.version IS DISTINCT FROM p_version THEN RAISE EXCEPTION 'La propuesta cambió; actualiza antes de continuar' USING ERRCODE='40001';END IF;
 IF proposal.status<>'pending' OR p_decision IS NULL OR p_decision NOT IN('approved','changes_requested','rejected') OR coalesce(length(trim(p_feedback)),0) NOT BETWEEN 20 AND 2000 THEN
  RAISE EXCEPTION 'Registra una decisión y una orientación concreta' USING ERRCODE='23514';END IF;
 before_value:=to_jsonb(proposal);
 IF p_decision='approved' THEN
  document:=jsonb_build_object('name',proposal.name,'category',proposal.category,'reason',left('Propuesta de tutor revisada: '||trim(p_feedback),2000));
  IF proposal.kind='topics' THEN
   slug:=trim(both '-' FROM left(regexp_replace(translate(lower(proposal.name),'áéíóúüñ','aeiouun'),'[^a-z0-9]+','-','g'),35));
   IF slug='' OR slug !~ '^[a-z]' THEN slug:='tema-'||slug;END IF;
   document:=document||jsonb_build_object('id',slug||'-'||left(replace(proposal.id::text,'-',''),8),'aliases',to_jsonb(proposal.aliases));
  END IF;
  entry:=public.academic_save_catalog_entry(p_actor,proposal.kind,document);
 END IF;
 UPDATE public.academic_catalog_proposals SET status=p_decision,version=version+1,reviewer_id=p_actor,reviewer_feedback=trim(p_feedback),reviewed_at=now(),updated_at=now(),catalog_entry_id=entry->>'id'
 WHERE id=p_id RETURNING * INTO proposal;
 INSERT INTO public.catalog_admin_audit(actor_id,action,entity_kind,entity_id,reason,before_value,after_value)
 VALUES(p_actor,p_decision,'catalog_proposal',proposal.id::text,trim(p_feedback),before_value,to_jsonb(proposal));
 RETURN to_jsonb(proposal);
END $$;
REVOKE ALL ON FUNCTION public.review_academic_catalog_proposal(uuid,uuid,integer,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.review_academic_catalog_proposal(uuid,uuid,integer,text,text) TO service_role;
NOTIFY pgrst,'reload schema';

COMMIT;
