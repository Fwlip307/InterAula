-- Correccion de privacidad y retirada acotada. La limpieza es un solo bloque sin tablas temporales.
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

-- Retira solo los dos conjuntos identificados. No usa tablas temporales.
-- Ejecutar completo como operador en SQL Editor. Los archivos se retiran por Storage API.
DO $cleanup$
DECLARE
 v_accounts uuid[]:=ARRAY[]::uuid[];
 v_conversations uuid[]:=ARRAY[]::uuid[];
 v_approved_applications uuid[]:=ARRAY['362fcc79-ae59-4673-9e09-2b9adbf03b72']::uuid[];
 v_subjects integer:=0;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended('interaula-demo-presentacion-v1',0));
 PERFORM pg_advisory_xact_lock(hashtextextended('interaula-demo-interests-v1',0));
 SELECT coalesce(array_agg(u.id),ARRAY[]::uuid[]) INTO v_accounts FROM auth.users u WHERE
 (u.raw_app_meta_data->>'interaula_demo_set'='interaula-demo-presentacion-v1'
  AND u.email LIKE 'presentacion.%@interaula.example.invalid')
 OR (u.raw_user_meta_data->>'interaula_demo_set'='interaula-demo-interests-v1'
  AND u.email LIKE '%@interaula.example.invalid'
  AND (u.id IN(SELECT md5('interaula-demo-interests-v1:'||r||':'||t.id)::uuid
    FROM public.recommendation_topics t CROSS JOIN unnest(ARRAY['teach','learn','hidden']) r)
   OR u.id IN(md5('interaula-demo-interests-v1:seat:a')::uuid,md5('interaula-demo-interests-v1:seat:b')::uuid)));
 SELECT coalesce(array_agg(DISTINCT conversation_id),ARRAY[]::uuid[]) INTO v_conversations
 FROM public.direct_conversation_participants WHERE user_id=ANY(v_accounts);

 IF current_user IN('anon','authenticated') THEN RAISE EXCEPTION 'Usa SQL Editor con el operador del proyecto'; END IF;
 PERFORM set_config('request.jwt.claim.sub','',true);
 PERFORM set_config('request.jwt.claim.role','service_role',true);
 PERFORM set_config('request.jwt.claims','{"role":"service_role"}',true);
 IF EXISTS(SELECT 1 FROM storage.objects o JOIN unnest(v_accounts) AS d(id) ON o.name LIKE d.id::text||'/%') THEN
  RAISE EXCEPTION 'Aún hay archivos DEMO: retirarlos por Storage API antes de ejecutar la limpieza';
 END IF;
 IF EXISTS(SELECT 1 FROM public.community_reviewers WHERE profile_id IN(SELECT unnest(v_accounts)))
  OR EXISTS(SELECT 1 FROM public.academic_validators WHERE profile_id IN(SELECT unnest(v_accounts)))
  OR EXISTS(SELECT 1 FROM public.moderation_measures WHERE subject_id IN(SELECT unnest(v_accounts))) THEN
  RAISE EXCEPTION 'Una cuenta DEMO tiene permisos o medidas; se conserva todo para revisión';
 END IF;
 IF EXISTS(SELECT 1 FROM auth.identities i JOIN auth.users u ON u.id=i.user_id
   WHERE u.id IN(SELECT unnest(v_accounts))
   AND u.raw_user_meta_data->>'interaula_demo_set'='interaula-demo-interests-v1') THEN
  RAISE EXCEPTION 'Un placeholder antiguo tiene identidad de acceso; revisión manual necesaria';
 END IF;
 IF EXISTS(SELECT 1 FROM public.tutoring_sessions WHERE
   (student_id IN(SELECT unnest(v_accounts)))<>(tutor_id IN(SELECT unnest(v_accounts))))
  OR EXISTS(SELECT 1 FROM public.workshop_enrollments e JOIN public.tutoring_workshops w ON w.id=e.workshop_id WHERE
   (e.student_id IN(SELECT unnest(v_accounts)))<>(w.tutor_id IN(SELECT unnest(v_accounts))))
  OR EXISTS(SELECT 1 FROM public.forum_replies r JOIN public.forum_posts p ON p.id=r.post_id WHERE
   p.author_id IN(SELECT unnest(v_accounts)) AND r.author_id NOT IN(SELECT unnest(v_accounts)))
  OR EXISTS(SELECT 1 FROM public.project_members m JOIN public.projects p ON p.id=m.project_id WHERE
   p.owner_id IN(SELECT unnest(v_accounts)) AND m.profile_id NOT IN(SELECT unnest(v_accounts)))
  OR EXISTS(SELECT 1 FROM public.project_applications a JOIN public.projects p ON p.id=a.project_id WHERE
   p.owner_id IN(SELECT unnest(v_accounts)) AND a.applicant_id NOT IN(SELECT unnest(v_accounts))
   AND a.id NOT IN(SELECT unnest(v_approved_applications)))
  OR EXISTS(SELECT 1 FROM public.project_deliverables d JOIN public.projects p ON p.id=d.project_id WHERE
   p.owner_id IN(SELECT unnest(v_accounts)) AND d.created_by NOT IN(SELECT unnest(v_accounts)))
  OR EXISTS(SELECT 1 FROM public.community_incidents WHERE
   (reporter_id IN(SELECT unnest(v_accounts)) OR respondent_id IN(SELECT unnest(v_accounts)))
   AND (reporter_id NOT IN(SELECT unnest(v_accounts))
    OR respondent_id NOT IN(SELECT unnest(v_accounts)) OR assigned_reviewer IS NOT NULL))
  OR EXISTS(SELECT 1 FROM public.direct_conversation_participants WHERE
   conversation_id IN(SELECT unnest(v_conversations)) AND user_id NOT IN(SELECT unnest(v_accounts))) THEN
  RAISE EXCEPTION 'Existen interacciones con personas reales: limpieza cancelada sin borrar registros';
 END IF;
DELETE FROM public.recommendation_dismissals WHERE
 (kind='person' AND item_id IN(SELECT unnest(v_accounts))) OR
 (kind='note' AND item_id IN(SELECT id FROM public.academic_notes WHERE author_id IN(SELECT unnest(v_accounts)))) OR
 (kind='post' AND item_id IN(SELECT id FROM public.forum_posts WHERE author_id IN(SELECT unnest(v_accounts)))) OR
 (kind='project' AND item_id IN(SELECT id FROM public.projects WHERE owner_id IN(SELECT unnest(v_accounts)))) OR
 (kind='workshop' AND item_id IN(SELECT id FROM public.tutoring_workshops WHERE tutor_id IN(SELECT unnest(v_accounts))));
DELETE FROM public.direct_conversations WHERE id IN(SELECT unnest(v_conversations));
DELETE FROM public.community_incidents WHERE reporter_id IN(SELECT unnest(v_accounts))
 AND respondent_id IN(SELECT unnest(v_accounts));
DELETE FROM auth.users WHERE id IN(SELECT unnest(v_accounts));

 DELETE FROM public.subjects s WHERE
 (s.id IN(SELECT md5('interaula-demo-interests-v1:subject:'||id)::uuid FROM public.recommendation_topics)
  OR s.id IN(md5('interaula-demo-presentacion-v1:subject:calculo')::uuid,md5('interaula-demo-presentacion-v1:subject:python')::uuid))
 AND s.name ~* '^\[DEMO( [0-9]+)?\]'
 AND NOT EXISTS(SELECT 1 FROM public.profile_offered_subjects WHERE subject_id=s.id)
 AND NOT EXISTS(SELECT 1 FROM public.profile_needed_subjects WHERE subject_id=s.id)
 AND NOT EXISTS(SELECT 1 FROM public.tutoring_sessions WHERE subject_id=s.id)
 AND NOT EXISTS(SELECT 1 FROM public.tutoring_workshops WHERE subject_id=s.id)
 AND NOT EXISTS(SELECT 1 FROM public.tutor_verification_requests WHERE subject_id=s.id)
 AND NOT EXISTS(SELECT 1 FROM public.tutor_assessment_attempts WHERE subject_id=s.id)
 AND NOT EXISTS(SELECT 1 FROM public.academic_notes WHERE subject_id=s.id)
 AND NOT EXISTS(SELECT 1 FROM public.forum_posts WHERE subject_id=s.id)
 AND NOT EXISTS(SELECT 1 FROM public.learning_paths WHERE subject_id=s.id::text)
;
 GET DIAGNOSTICS v_subjects=ROW_COUNT;
 RAISE NOTICE 'Datos DEMO retirados: % cuentas y % materias sin referencias',cardinality(v_accounts),v_subjects;
END $cleanup$;

SELECT 'Datos DEMO retirados' AS estado,
 (SELECT count(*) FROM public.profiles WHERE email LIKE '%@interaula.example.invalid') AS perfiles_demo_restantes,
 (SELECT count(*) FROM public.subjects WHERE name ~* '^\[DEMO( [0-9]+)?\]') AS materias_demo_con_referencias_conservadas,
 NOT has_column_privilege('authenticated','public.direct_messages','body','UPDATE')
  AND NOT has_column_privilege('authenticated','public.direct_conversation_participants','conversation_id','UPDATE') AS proteccion_activada;
