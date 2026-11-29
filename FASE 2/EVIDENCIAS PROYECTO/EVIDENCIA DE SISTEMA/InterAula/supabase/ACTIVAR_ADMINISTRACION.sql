BEGIN;
ALTER TABLE public.subjects ADD COLUMN IF NOT EXISTS catalog_version integer NOT NULL DEFAULT 1 CHECK(catalog_version>0);
ALTER TABLE public.recommendation_topics ADD COLUMN IF NOT EXISTS catalog_version integer NOT NULL DEFAULT 1 CHECK(catalog_version>0);
REVOKE INSERT,UPDATE,DELETE ON public.subjects,public.recommendation_topics,public.academic_validators FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON public.subjects,public.recommendation_topics,public.academic_validators TO service_role;
CREATE OR REPLACE FUNCTION public.increment_catalog_version() RETURNS trigger LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
BEGIN NEW.catalog_version:=OLD.catalog_version+1;RETURN NEW;END $$;
DROP TRIGGER IF EXISTS increment_catalog_version ON public.subjects;
CREATE TRIGGER increment_catalog_version BEFORE UPDATE ON public.subjects FOR EACH ROW EXECUTE FUNCTION public.increment_catalog_version();
DROP TRIGGER IF EXISTS increment_catalog_version ON public.recommendation_topics;
CREATE TRIGGER increment_catalog_version BEFORE UPDATE ON public.recommendation_topics FOR EACH ROW EXECUTE FUNCTION public.increment_catalog_version();
CREATE TABLE IF NOT EXISTS public.catalog_admin_audit (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),actor_id uuid,action text NOT NULL,
 entity_kind text NOT NULL,entity_id text NOT NULL,reason text NOT NULL,
 before_value jsonb,after_value jsonb,created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.catalog_admin_audit ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.catalog_admin_audit FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT ON public.catalog_admin_audit TO service_role;

CREATE OR REPLACE FUNCTION public.assert_catalog_administrator(p_actor uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM auth.users u WHERE u.id=p_actor AND u.email_confirmed_at IS NOT NULL
  AND coalesce(u.raw_app_meta_data->'interaula_permissions','[]'::jsonb)?'catalog_admin'
  AND coalesce(u.raw_app_meta_data->>'interaula_demo_set','')=''
  AND coalesce(u.raw_user_meta_data->>'interaula_demo_set','')='') THEN
  RAISE EXCEPTION 'Se requiere administración de catálogo autorizada' USING ERRCODE='42501';
 END IF;
END $$;
REVOKE ALL ON FUNCTION public.assert_catalog_administrator(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.assert_catalog_administrator(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.admin_save_catalog_entry(p_actor uuid,p_kind text,p_document jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE v_name text:=trim(p_document->>'name');v_category text:=nullif(trim(p_document->>'category'),'');
 v_reason text:=trim(p_document->>'reason');v_id text:=p_document->>'id';v_before jsonb;v_after jsonb;
 v_expected integer:=(p_document->>'expected_version')::integer;v_subject public.subjects;v_topic public.recommendation_topics;
 v_aliases text[];
BEGIN
 PERFORM public.assert_catalog_administrator(p_actor);
 IF p_kind NOT IN('subjects','topics') OR jsonb_typeof(p_document) IS DISTINCT FROM 'object'
  OR EXISTS(SELECT 1 FROM jsonb_object_keys(p_document) k WHERE k NOT IN('id','name','category','aliases','expected_version','reason'))
  OR coalesce(length(v_name),0) NOT BETWEEN 2 AND 200 OR coalesce(length(v_reason),0) NOT BETWEEN 15 AND 2000
  OR coalesce(length(v_category),0)>120 THEN RAISE EXCEPTION 'Revisa los datos y el motivo del cambio' USING ERRCODE='23514';END IF;
 IF p_kind='subjects' THEN
  IF v_id IS NOT NULL THEN
   SELECT * INTO v_subject FROM public.subjects WHERE id=v_id::uuid FOR UPDATE;
   IF NOT FOUND THEN RAISE EXCEPTION 'Materia no encontrada' USING ERRCODE='P0002';END IF;
   IF v_expected IS DISTINCT FROM v_subject.catalog_version THEN RAISE EXCEPTION 'La materia cambió; actualiza antes de guardar' USING ERRCODE='40001';END IF;
   v_before:=to_jsonb(v_subject);
   IF lower(trim(v_subject.name))<>lower(v_name) AND EXISTS(SELECT 1 FROM public.profile_offered_subjects WHERE subject_id=v_subject.id AND is_verified) THEN
    RAISE EXCEPTION 'Conserva la identidad de la materia acreditada; crea otra materia para otro contenido' USING ERRCODE='23514';
   END IF;
  END IF;
  IF EXISTS(SELECT 1 FROM public.subjects WHERE lower(regexp_replace(trim(name),'\s+',' ','g'))=lower(regexp_replace(v_name,'\s+',' ','g')) AND id IS DISTINCT FROM v_id::uuid) THEN
   RAISE EXCEPTION 'Ya existe una materia con ese nombre' USING ERRCODE='23505';
  END IF;
  IF v_id IS NULL THEN INSERT INTO public.subjects(name,category) VALUES(v_name,v_category) RETURNING to_jsonb(subjects.*) INTO v_after;
  ELSE UPDATE public.subjects SET name=v_name,category=v_category,catalog_version=catalog_version+1 WHERE id=v_id::uuid RETURNING to_jsonb(subjects.*) INTO v_after;END IF;
 ELSE
  IF v_id IS NULL OR v_id !~ '^[a-z][a-z0-9-]{1,49}$' OR v_category IS NULL
   OR jsonb_typeof(p_document->'aliases') IS DISTINCT FROM 'array' OR jsonb_array_length(p_document->'aliases')>30
   OR EXISTS(SELECT 1 FROM jsonb_array_elements(p_document->'aliases') x WHERE jsonb_typeof(x)<>'string' OR length(x#>>'{}')>120) THEN
   RAISE EXCEPTION 'El tema necesita identificador, categoría y alias válidos' USING ERRCODE='23514';END IF;
  SELECT * INTO v_topic FROM public.recommendation_topics WHERE id=v_id FOR UPDATE;
  IF FOUND THEN
   IF v_expected IS DISTINCT FROM v_topic.catalog_version THEN RAISE EXCEPTION 'El tema cambió; actualiza antes de guardar' USING ERRCODE='40001';END IF;
   v_before:=to_jsonb(v_topic);
   IF lower(trim(v_topic.name))<>lower(v_name) AND EXISTS(SELECT 1 FROM public.user_topic_interests WHERE topic_id=v_id) THEN
    RAISE EXCEPTION 'Un tema ya seleccionado conserva su identidad; crea otro para un significado distinto' USING ERRCODE='23514';END IF;
  ELSIF v_expected IS NOT NULL THEN RAISE EXCEPTION 'Tema no encontrado' USING ERRCODE='P0002';END IF;
  IF EXISTS(SELECT 1 FROM public.recommendation_topics WHERE id<>v_id AND lower(regexp_replace(trim(name),'\s+',' ','g'))=lower(regexp_replace(v_name,'\s+',' ','g'))) THEN
   RAISE EXCEPTION 'Ya existe un tema con ese nombre' USING ERRCODE='23505';END IF;
  SELECT coalesce(array_agg(DISTINCT trim(value)),ARRAY[]::text[]) INTO v_aliases FROM jsonb_array_elements_text(p_document->'aliases') WHERE trim(value)<>'';
  IF v_before IS NULL THEN INSERT INTO public.recommendation_topics(id,name,category,aliases) VALUES(v_id,v_name,v_category,v_aliases) RETURNING to_jsonb(recommendation_topics.*) INTO v_after;
  ELSE UPDATE public.recommendation_topics SET name=v_name,category=v_category,aliases=v_aliases,catalog_version=catalog_version+1 WHERE id=v_id RETURNING to_jsonb(recommendation_topics.*) INTO v_after;END IF;
 END IF;
 INSERT INTO public.catalog_admin_audit(actor_id,action,entity_kind,entity_id,reason,before_value,after_value)
 VALUES(p_actor,CASE WHEN v_before IS NULL THEN 'create' ELSE 'update' END,p_kind,v_after->>'id',v_reason,v_before,v_after);
 RETURN v_after;
END $$;
REVOKE ALL ON FUNCTION public.admin_save_catalog_entry(uuid,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.admin_save_catalog_entry(uuid,text,jsonb) TO service_role;

CREATE OR REPLACE FUNCTION public.admin_set_academic_validator(p_actor uuid,p_email text,p_enabled boolean,p_reason text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE v_target auth.users;v_before jsonb;v_after jsonb;
BEGIN
 PERFORM public.assert_catalog_administrator(p_actor);
 IF p_enabled IS NULL OR coalesce(length(trim(p_reason)),0) NOT BETWEEN 30 AND 2000 THEN RAISE EXCEPTION 'Registra la comprobación de identidad y responsabilidad docente' USING ERRCODE='23514';END IF;
 SELECT * INTO v_target FROM auth.users WHERE lower(email)=lower(trim(p_email));
 IF NOT FOUND THEN RAISE EXCEPTION 'Cuenta no encontrada' USING ERRCODE='P0002';END IF;
 IF v_target.id=p_actor THEN RAISE EXCEPTION 'La designación propia requiere otro responsable' USING ERRCODE='42501';END IF;
 IF v_target.email_confirmed_at IS NULL OR coalesce(v_target.raw_app_meta_data->>'interaula_demo_set','')<>'' OR coalesce(v_target.raw_user_meta_data->>'interaula_demo_set','')<>'' THEN
  RAISE EXCEPTION 'La cuenta debe estar confirmada y no puede ser ficticia' USING ERRCODE='23514';END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(v_target.id::text,34));
 SELECT to_jsonb(a.*) INTO v_before FROM public.academic_validators a WHERE profile_id=v_target.id;
 IF p_enabled THEN INSERT INTO public.academic_validators(profile_id,role_title,department) VALUES(v_target.id,'Validador académico designado',NULL) ON CONFLICT(profile_id) DO NOTHING;
 ELSE DELETE FROM public.academic_validators WHERE profile_id=v_target.id;END IF;
 SELECT to_jsonb(a.*) INTO v_after FROM public.academic_validators a WHERE profile_id=v_target.id;
 INSERT INTO public.catalog_admin_audit(actor_id,action,entity_kind,entity_id,reason,before_value,after_value)
 VALUES(p_actor,CASE WHEN p_enabled THEN 'grant' ELSE 'revoke' END,'academic_validator',v_target.id::text,trim(p_reason),v_before,v_after);
 RETURN jsonb_build_object('profile_id',v_target.id,'enabled',p_enabled);
END $$;
REVOKE ALL ON FUNCTION public.admin_set_academic_validator(uuid,text,boolean,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.admin_set_academic_validator(uuid,text,boolean,text) TO service_role;

CREATE OR REPLACE FUNCTION public.audit_academic_decision() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE r jsonb:=to_jsonb(NEW);v_actor uuid;
BEGIN
 IF r->>'status' IS DISTINCT FROM to_jsonb(OLD)->>'status' AND r->>'status' IN('approved','rejected','requires_reevaluation','revoked') THEN
  v_actor:=coalesce(auth.uid(),nullif(r->>'reviewed_by','')::uuid,nullif(r->>'verified_by','')::uuid);
  INSERT INTO public.catalog_admin_audit(actor_id,action,entity_kind,entity_id,reason,before_value,after_value)
  VALUES(v_actor,'review',TG_TABLE_NAME,r->>'id','Dictamen académico registrado; la evidencia y justificación permanecen en el expediente privado.',jsonb_build_object('status',to_jsonb(OLD)->>'status'),jsonb_build_object('status',r->>'status'));
 END IF;RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS audit_academic_decision ON public.tutor_verification_requests;
CREATE TRIGGER audit_academic_decision AFTER UPDATE ON public.tutor_verification_requests FOR EACH ROW EXECUTE FUNCTION public.audit_academic_decision();
DROP TRIGGER IF EXISTS audit_academic_decision ON public.inclusive_tutor_accreditations;
CREATE TRIGGER audit_academic_decision AFTER UPDATE ON public.inclusive_tutor_accreditations FOR EACH ROW EXECUTE FUNCTION public.audit_academic_decision();

NOTIFY pgrst,'reload schema';
COMMIT;

SELECT 'Administracion de catalogo y revision preparada' AS estado, to_regclass('public.catalog_admin_audit') IS NOT NULL AS historial_activado, to_regprocedure('public.admin_save_catalog_entry(uuid,text,jsonb)') IS NOT NULL AS catalogo_activado;
