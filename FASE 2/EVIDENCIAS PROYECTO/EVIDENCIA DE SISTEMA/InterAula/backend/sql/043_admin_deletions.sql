-- Additive installation for the existing centralized roles and catalog (037/041).
-- No accounts, subjects or permissions are changed by installing this script.
BEGIN;

CREATE OR REPLACE FUNCTION public.admin_deletion_policy_version() RETURNS integer
LANGUAGE sql STABLE SET search_path=pg_catalog AS $$ SELECT 43 $$;
REVOKE ALL ON FUNCTION public.admin_deletion_policy_version() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.admin_deletion_policy_version() TO service_role;

CREATE OR REPLACE FUNCTION public.admin_delete_subject(p_actor uuid,p_id uuid,p_expected_version integer,p_reason text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE subject public.subjects;dependency record;used boolean;
BEGIN
 IF coalesce(auth.role(),'')<>'service_role' THEN RAISE EXCEPTION 'Operación reservada al servidor' USING ERRCODE='42501';END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('account-role-assignments',37));
 PERFORM public.assert_platform_manager(p_actor);
 IF coalesce(length(trim(p_reason)),0) NOT BETWEEN 30 AND 2000 THEN RAISE EXCEPTION 'Justifica la eliminación' USING ERRCODE='23514';END IF;
 SELECT * INTO subject FROM public.subjects WHERE id=p_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Materia no encontrada' USING ERRCODE='P0002';END IF;
 IF subject.catalog_version IS DISTINCT FROM p_expected_version THEN RAISE EXCEPTION 'La materia cambió' USING ERRCODE='40001';END IF;
 -- Protect every FK, including future catalog dependencies and ON DELETE CASCADE/SET NULL.
 FOR dependency IN
  SELECT ns.nspname AS schema_name,rel.relname AS table_name,col.attname AS column_name,cardinality(fk.conkey) AS keys
  FROM pg_constraint fk JOIN pg_class rel ON rel.oid=fk.conrelid
  JOIN pg_namespace ns ON ns.oid=rel.relnamespace
  JOIN pg_attribute col ON col.attrelid=fk.conrelid AND col.attnum=fk.conkey[1]
  WHERE fk.contype='f' AND fk.confrelid='public.subjects'::regclass
 LOOP
  IF dependency.keys<>1 THEN RAISE EXCEPTION 'Revisa la nueva relación de materias' USING ERRCODE='23503';END IF;
  EXECUTE format('SELECT EXISTS(SELECT 1 FROM %I.%I WHERE %I=$1)',dependency.schema_name,dependency.table_name,dependency.column_name) INTO used USING p_id;
  IF used THEN RAISE EXCEPTION 'La materia está en uso' USING ERRCODE='23503';END IF;
 END LOOP;
 DELETE FROM public.subjects WHERE id=p_id;
 INSERT INTO public.catalog_admin_audit(actor_id,action,entity_kind,entity_id,reason,before_value,after_value)
 VALUES(p_actor,'delete','subjects',p_id::text,trim(p_reason),to_jsonb(subject),NULL);
 RETURN jsonb_build_object('deleted',true,'id',p_id);
END $$;
REVOKE ALL ON FUNCTION public.admin_delete_subject(uuid,uuid,integer,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.admin_delete_subject(uuid,uuid,integer,text) TO service_role;

CREATE OR REPLACE FUNCTION public.admin_delete_account(p_actor uuid,p_target uuid,p_email text,p_expected_role text,p_reason text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE target auth.users;previous public.user_access;profile public.profiles;
BEGIN
 IF coalesce(auth.role(),'')<>'service_role' THEN RAISE EXCEPTION 'Operación reservada al servidor' USING ERRCODE='42501';END IF;
 -- Same lock as role assignment: authorization and target role remain valid until commit.
 PERFORM pg_advisory_xact_lock(hashtextextended('account-role-assignments',37));
 PERFORM public.assert_platform_manager(p_actor);
 IF p_target=p_actor THEN RAISE EXCEPTION 'No puedes eliminar tu propia cuenta' USING ERRCODE='42501';END IF;
 IF coalesce(length(trim(p_reason)),0) NOT BETWEEN 30 AND 2000 THEN RAISE EXCEPTION 'Justifica la eliminación' USING ERRCODE='23514';END IF;
 SELECT * INTO target FROM auth.users WHERE id=p_target FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Cuenta no encontrada' USING ERRCODE='P0002';END IF;
 SELECT * INTO profile FROM public.profiles WHERE id=p_target FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Perfil no encontrado' USING ERRCODE='P0002';END IF;
 SELECT * INTO previous FROM public.user_access WHERE user_id=p_target FOR UPDATE;
 IF NOT FOUND OR previous.role IS DISTINCT FROM p_expected_role OR lower(target.email) IS DISTINCT FROM lower(trim(p_email))
 THEN RAISE EXCEPTION 'La cuenta cambió' USING ERRCODE='40001';END IF;
 -- Do not let cascades erase other people's contributions or session history.
 PERFORM 1 FROM public.forum_posts WHERE author_id=p_target FOR UPDATE;
 PERFORM 1 FROM public.forum_replies WHERE author_id=p_target FOR UPDATE;
 PERFORM 1 FROM public.projects WHERE owner_id=p_target FOR UPDATE;
 PERFORM 1 FROM public.project_deliverables WHERE created_by=p_target OR project_id IN(SELECT id FROM public.projects WHERE owner_id=p_target) FOR UPDATE;
 PERFORM 1 FROM public.project_positions WHERE project_id IN(SELECT id FROM public.projects WHERE owner_id=p_target) FOR UPDATE;
 PERFORM 1 FROM public.tutoring_workshops WHERE tutor_id=p_target FOR UPDATE;
 IF EXISTS(SELECT 1 FROM public.forum_replies r JOIN public.forum_posts p ON p.id=r.post_id WHERE p.author_id=p_target AND r.author_id<>p_target)
 OR EXISTS(SELECT 1 FROM public.forum_replies child JOIN public.forum_replies parent ON parent.id=child.parent_reply_id WHERE parent.author_id=p_target AND child.author_id<>p_target)
 OR EXISTS(SELECT 1 FROM public.forum_post_votes v JOIN public.forum_posts p ON p.id=v.post_id WHERE p.author_id=p_target AND v.user_id<>p_target)
 OR EXISTS(SELECT 1 FROM public.project_members m JOIN public.projects p ON p.id=m.project_id WHERE p.owner_id=p_target AND m.profile_id<>p_target)
 OR EXISTS(SELECT 1 FROM public.project_deliverables d LEFT JOIN public.projects p ON p.id=d.project_id WHERE (p.owner_id=p_target AND (d.created_by<>p_target OR d.assignee_id IS NOT NULL AND d.assignee_id<>p_target OR d.comments<>'[]'::jsonb)) OR (d.created_by=p_target AND p.owner_id<>p_target))
 OR EXISTS(SELECT 1 FROM public.project_applications a JOIN public.projects p ON p.id=a.project_id WHERE p.owner_id=p_target AND a.applicant_id<>p_target)
 OR EXISTS(SELECT 1 FROM public.tutoring_sessions WHERE tutor_id=p_target OR student_id=p_target)
 OR EXISTS(SELECT 1 FROM public.workshop_enrollments e JOIN public.tutoring_workshops w ON w.id=e.workshop_id WHERE w.tutor_id=p_target AND e.student_id<>p_target)
 OR EXISTS(SELECT 1 FROM storage.objects o WHERE to_jsonb(o)->>'owner'=p_target::text OR to_jsonb(o)->>'owner_id'=p_target::text OR split_part(o.name,'/',1)=p_target::text)
 THEN RAISE EXCEPTION 'Conserva los archivos y actividades compartidas antes de eliminar' USING ERRCODE='23503';END IF;
 -- Auth, profile, credentials, private owned data and audit are removed/recorded atomically.
 -- Existing restrictive FKs preserve moderation cases and academic decisions.
 DELETE FROM auth.users WHERE id=p_target;
 INSERT INTO public.catalog_admin_audit(actor_id,action,entity_kind,entity_id,reason,before_value,after_value)
 VALUES(p_actor,'delete','account',p_target::text,trim(p_reason),jsonb_build_object('role',previous.role,'display_name',profile.display_name),NULL);
 RETURN jsonb_build_object('deleted',true,'id',p_target);
END $$;
REVOKE ALL ON FUNCTION public.admin_delete_account(uuid,uuid,text,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.admin_delete_account(uuid,uuid,text,text,text) TO service_role;
NOTIFY pgrst,'reload schema';
COMMIT;
