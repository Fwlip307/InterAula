-- Retira solo los tres perfiles de la muestra breve y sus publicaciones. No altera materias ni los conjuntos antiguos.
-- Ejecutar completo como operador en SQL Editor. Los archivos se retiran por Storage API.
DO $cleanup$
DECLARE
 v_accounts uuid[]:=ARRAY[]::uuid[];
 v_conversations uuid[]:=ARRAY[]::uuid[];
 v_approved_applications uuid[]:=ARRAY[]::uuid[];
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended('interaula-muestra-breve-v1',0));
 SELECT coalesce(array_agg(u.id),ARRAY[]::uuid[]) INTO v_accounts FROM auth.users u WHERE
 u.raw_app_meta_data->>'interaula_demo_set'='interaula-muestra-breve-v1'
 AND u.email IN('muestra.python@interaula.example.invalid','muestra.biology@interaula.example.invalid','muestra.mathematics@interaula.example.invalid');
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

 RAISE NOTICE 'Muestra breve retirada: % perfiles ficticios',cardinality(v_accounts);
END $cleanup$;

SELECT 'Muestra breve retirada' AS estado,
 (SELECT count(*) FROM auth.users WHERE raw_app_meta_data->>'interaula_demo_set'='interaula-muestra-breve-v1') AS perfiles_restantes;
