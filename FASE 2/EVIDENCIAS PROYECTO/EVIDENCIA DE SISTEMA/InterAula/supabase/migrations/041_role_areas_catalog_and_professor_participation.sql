-- Requires centralized roles (037) and academic catalog (036). No records or roles are deleted.
-- Compatible with the forum extension (039); does not grant tutor accreditations.
BEGIN;
CREATE OR REPLACE FUNCTION public.assert_academic_catalog_editor(p_actor uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN PERFORM public.assert_platform_manager(p_actor); END $$;
REVOKE ALL ON FUNCTION public.assert_academic_catalog_editor(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.assert_academic_catalog_editor(uuid) TO service_role;

DO $$ DECLARE definition text;BEGIN
 SELECT pg_get_functiondef('public.admin_save_catalog_entry(uuid,text,jsonb)'::regprocedure) INTO definition;
 definition:=replace(definition,'PERFORM public.assert_catalog_administrator(p_actor);','PERFORM public.assert_platform_manager(p_actor);');
 EXECUTE definition;
 SELECT pg_get_functiondef('public.review_academic_catalog_proposal(uuid,uuid,integer,text,text)'::regprocedure) INTO definition;
 definition:=replace(definition,'Otro profesor debe revisar tu propia propuesta','Otro administrador debe revisar tu propia propuesta');
 EXECUTE definition;
END $$;
GRANT EXECUTE ON FUNCTION public.admin_save_catalog_entry(uuid,text,jsonb) TO service_role;

CREATE OR REPLACE FUNCTION public.can_manage_academic_catalog() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
 SELECT public.is_platform_administrator(auth.uid()) AND NOT public.user_capability_blocked(auth.uid(),'account')
$$;
REVOKE ALL ON FUNCTION public.can_manage_academic_catalog() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.can_manage_academic_catalog() TO authenticated,service_role;
DROP POLICY IF EXISTS academic_proposals_read ON public.academic_catalog_proposals;
CREATE POLICY academic_proposals_read ON public.academic_catalog_proposals FOR SELECT TO authenticated
 USING(owner_id=auth.uid() OR public.can_manage_academic_catalog());

-- Specific academic capabilities bypass the staff workspace exclusion, never real moderation.
CREATE OR REPLACE FUNCTION public.user_capability_blocked(p_user uuid,p_cap text,p_subject uuid DEFAULT NULL) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
 SELECT (p_cap IN('tutoring','community') AND public.is_platform_staff(p_user))
 OR EXISTS(SELECT 1 FROM public.moderation_measures m WHERE m.subject_id=p_user AND m.revoked_at IS NULL
  AND m.starts_at<=now() AND (m.ends_at IS NULL OR m.ends_at>now())
  AND (m.scope='account' OR m.scope=p_cap
   OR (p_cap IN('forum','academic_notes','workshop_supervision') AND m.scope='community')
   OR (p_cap='workshop_supervision' AND m.scope='tutoring')
   OR (p_cap IN('tutoring','workshop_supervision') AND p_subject IS NOT NULL AND m.scope='subject' AND m.subject_course_id=p_subject)))
$$;
DO $$ DECLARE definition text;old_expression text;new_expression text;BEGIN
 SELECT pg_get_functiondef('public.enforce_member_measures()'::regprocedure) INTO definition;
 old_expression:='CASE WHEN TG_TABLE_NAME IN(''forum_posts'',''forum_replies'',''forum_post_votes'') THEN ''forum'' ELSE ''community'' END';
 new_expression:='CASE WHEN TG_TABLE_NAME IN(''forum_posts'',''forum_replies'',''forum_post_votes'') THEN ''forum'' WHEN TG_TABLE_NAME=''academic_notes'' AND public.is_academic_validator(actor) THEN ''academic_notes'' ELSE ''community'' END';
 IF strpos(definition,old_expression)>0 THEN definition:=replace(definition,old_expression,new_expression);
 ELSIF strpos(definition,'IF public.user_capability_blocked(actor,''community'') THEN')>0 THEN
  definition:=replace(definition,'IF public.user_capability_blocked(actor,''community'') THEN','IF public.user_capability_blocked(actor,'||new_expression||') THEN');
 ELSIF strpos(definition,'''academic_notes'' AND public.is_academic_validator(actor)')=0 THEN
  RAISE EXCEPTION 'Revisa la versión de las medidas de convivencia antes de actualizar roles';
 END IF;
 EXECUTE definition;
END $$;

CREATE OR REPLACE FUNCTION public.can_supervise_workshop(p_workshop_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
 SELECT public.is_academic_validator(auth.uid()) AND EXISTS(SELECT 1 FROM public.tutoring_workshops w
  WHERE w.id=p_workshop_id AND w.status IN('scheduled','in_progress')
   AND NOT public.user_capability_blocked(auth.uid(),'workshop_supervision',w.subject_id)
   AND NOT public.user_capability_blocked(w.tutor_id,'tutoring',w.subject_id))
$$;
REVOKE ALL ON FUNCTION public.can_supervise_workshop(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.can_supervise_workshop(uuid) TO authenticated,service_role;
CREATE OR REPLACE FUNCTION public.can_access_classroom_room(p_room_id text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
 SELECT (NOT public.is_platform_staff(auth.uid()) AND EXISTS(SELECT 1 FROM public.tutoring_sessions s
  WHERE (s.room_id=p_room_id OR s.id::text=p_room_id OR 'session-'||s.id::text=p_room_id)
   AND auth.uid() IN(s.student_id,s.tutor_id)))
 OR EXISTS(SELECT 1 FROM public.tutoring_workshops w WHERE (w.room_id=p_room_id OR w.id::text=p_room_id)
  AND (w.tutor_id=auth.uid() OR EXISTS(SELECT 1 FROM public.workshop_enrollments e WHERE e.workshop_id=w.id AND e.student_id=auth.uid())
   OR public.can_supervise_workshop(w.id)))
$$;
REVOKE ALL ON FUNCTION public.can_access_classroom_room(text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.can_access_classroom_room(text) TO authenticated,service_role;

CREATE OR REPLACE FUNCTION public.enforce_role_area_booking() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN
 IF public.is_platform_staff(NEW.student_id) THEN
  RAISE EXCEPTION 'El personal no solicita tutorías ni ocupa cupos de estudiante' USING ERRCODE='42501';END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS enforce_role_area_booking ON public.tutoring_sessions;
CREATE TRIGGER enforce_role_area_booking BEFORE INSERT ON public.tutoring_sessions FOR EACH ROW EXECUTE FUNCTION public.enforce_role_area_booking();
DROP TRIGGER IF EXISTS enforce_role_area_booking ON public.workshop_enrollments;
CREATE TRIGGER enforce_role_area_booking BEFORE INSERT ON public.workshop_enrollments FOR EACH ROW EXECUTE FUNCTION public.enforce_role_area_booking();

CREATE INDEX IF NOT EXISTS verification_reviewer_decisions ON public.tutor_verification_requests(reviewed_by,status,reviewed_at DESC);
CREATE OR REPLACE FUNCTION public.role_area_policy_version() RETURNS integer
LANGUAGE sql STABLE SET search_path=pg_catalog AS $$ SELECT 41 $$;
REVOKE ALL ON FUNCTION public.role_area_policy_version() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.role_area_policy_version() TO authenticated,service_role;
NOTIFY pgrst,'reload schema';
COMMIT;
