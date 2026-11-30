-- Academic catalog ownership and tutor contributions. Does not assign roles or grant accreditations.
BEGIN;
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
