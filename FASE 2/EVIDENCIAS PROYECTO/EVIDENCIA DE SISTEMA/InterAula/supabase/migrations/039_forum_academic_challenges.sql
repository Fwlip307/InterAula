-- Community participation and challenges extend the existing forum. Requires 038.
BEGIN;
ALTER TABLE public.user_access ADD COLUMN IF NOT EXISTS can_publish_challenges boolean NOT NULL DEFAULT false;
ALTER TABLE public.forum_posts ADD COLUMN IF NOT EXISTS challenge_difficulty text,
 ADD COLUMN IF NOT EXISTS challenge_state text,ADD COLUMN IF NOT EXISTS challenge_deadline timestamptz,
 ADD COLUMN IF NOT EXISTS challenge_resources jsonb NOT NULL DEFAULT '[]',ADD COLUMN IF NOT EXISTS challenge_feedback text,
 ADD COLUMN IF NOT EXISTS challenge_version integer NOT NULL DEFAULT 1;
ALTER TABLE public.forum_replies ADD COLUMN IF NOT EXISTS reply_kind text NOT NULL DEFAULT 'comment',
 ADD COLUMN IF NOT EXISTS parent_reply_id uuid REFERENCES public.forum_replies(id) ON DELETE RESTRICT,
 ADD COLUMN IF NOT EXISTS reasoning text,ADD COLUMN IF NOT EXISTS is_featured boolean NOT NULL DEFAULT false,
 ADD COLUMN IF NOT EXISTS review_feedback text,ADD COLUMN IF NOT EXISTS reviewed_by uuid REFERENCES public.profiles(id),
 ADD COLUMN IF NOT EXISTS reviewed_at timestamptz,ADD COLUMN IF NOT EXISTS reply_version integer NOT NULL DEFAULT 1;
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_constraint WHERE conname='forum_challenge_shape') THEN
 ALTER TABLE public.forum_posts ADD CONSTRAINT forum_challenge_shape CHECK(
  challenge_version>0 AND jsonb_typeof(challenge_resources)='array' AND jsonb_array_length(challenge_resources)<=5 AND
  ((post_type='desafio' AND challenge_difficulty IN('basic','intermediate','advanced') AND challenge_difficulty IS NOT NULL
    AND challenge_state IN('open','under_review','resolved','closed') AND challenge_state IS NOT NULL)
   OR (post_type<>'desafio' AND challenge_difficulty IS NULL AND challenge_state IS NULL AND challenge_deadline IS NULL AND challenge_resources='[]'::jsonb AND challenge_feedback IS NULL)));
 END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_constraint WHERE conname='forum_solution_shape') THEN
 ALTER TABLE public.forum_replies ADD CONSTRAINT forum_solution_shape CHECK(reply_version>0 AND reply_kind IN('comment','solution')
  AND (reply_kind<>'comment' OR reasoning IS NULL)
  AND (reply_kind<>'solution' OR (parent_reply_id IS NULL AND length(trim(reasoning)) BETWEEN 20 AND 5000 AND reasoning IS NOT NULL))
  AND (NOT is_featured OR reply_kind='solution'));
 END IF;
END $$;
CREATE INDEX IF NOT EXISTS forum_challenge_feed ON public.forum_posts(challenge_state,created_at DESC) WHERE post_type='desafio';
CREATE INDEX IF NOT EXISTS forum_solution_thread ON public.forum_replies(post_id,parent_reply_id,created_at);

-- Staff keep their separate workspaces and tutor restrictions, but can participate in the forum.
CREATE OR REPLACE FUNCTION public.user_capability_blocked(p_user uuid,p_cap text,p_subject uuid DEFAULT NULL) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
 SELECT (p_cap IN('tutoring','community') AND public.is_platform_staff(p_user))
 OR EXISTS(SELECT 1 FROM public.moderation_measures m WHERE m.subject_id=p_user AND m.revoked_at IS NULL
  AND m.starts_at<=now() AND (m.ends_at IS NULL OR m.ends_at>now())
  AND (m.scope='account' OR m.scope=p_cap OR (p_cap='forum' AND m.scope='community')
    OR (p_cap='tutoring' AND p_subject IS NOT NULL AND m.scope='subject' AND m.subject_course_id=p_subject)))
$$;
DO $$ DECLARE definition text;BEGIN
 SELECT pg_get_functiondef('public.enforce_member_measures()'::regprocedure) INTO definition;
 IF strpos(definition,'IF public.user_capability_blocked(actor,''community'') THEN')>0 THEN
  definition:=replace(definition,'IF public.user_capability_blocked(actor,''community'') THEN',
   'IF public.user_capability_blocked(actor,CASE WHEN TG_TABLE_NAME IN(''forum_posts'',''forum_replies'',''forum_post_votes'') THEN ''forum'' ELSE ''community'' END) THEN');
  EXECUTE definition;
 END IF;
 SELECT pg_get_functiondef('public.enforce_public_word_rules()'::regprocedure) INTO definition;
 IF strpos(definition,'''reasoning''')=0 THEN
  definition:=replace(definition,'''title'',''description''','''reasoning'',''review_feedback'',''challenge_feedback'',''challenge_resources'',''title'',''description''');
  EXECUTE definition;
 END IF;
END $$;

CREATE OR REPLACE FUNCTION public.can_publish_forum_challenges(p_user uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
 SELECT NOT public.user_capability_blocked(p_user,'forum') AND EXISTS(
  SELECT 1 FROM public.user_access a JOIN auth.users u ON u.id=a.user_id WHERE a.user_id=p_user
   AND (a.role IN('professor','admin') OR a.can_publish_challenges) AND u.email_confirmed_at IS NOT NULL
   AND coalesce(u.raw_app_meta_data->>'interaula_demo_set','')='' AND coalesce(u.raw_user_meta_data->>'interaula_demo_set','')='')
$$;
REVOKE ALL ON FUNCTION public.can_publish_forum_challenges(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.can_publish_forum_challenges(uuid) TO authenticated,service_role;
CREATE OR REPLACE FUNCTION public.forum_access_context() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Inicia sesión' USING ERRCODE='42501';END IF;
 RETURN jsonb_build_object('ready',true,'canPublishChallenges',public.can_publish_forum_challenges(auth.uid()),
  'canParticipate',NOT public.user_capability_blocked(auth.uid(),'forum'));
END $$;
REVOKE ALL ON FUNCTION public.forum_access_context() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.forum_access_context() TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_set_challenge_publisher(p_actor uuid,p_user uuid,p_enabled boolean,p_reason text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE previous boolean;BEGIN
 PERFORM public.assert_platform_manager(p_actor);
 IF p_enabled IS NULL OR coalesce(length(trim(p_reason)),0) NOT BETWEEN 30 AND 2000 THEN RAISE EXCEPTION 'Justifica el permiso de publicación' USING ERRCODE='23514';END IF;
 SELECT can_publish_challenges INTO previous FROM public.user_access WHERE user_id=p_user FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Cuenta no encontrada' USING ERRCODE='P0002';END IF;
 UPDATE public.user_access SET can_publish_challenges=p_enabled WHERE user_id=p_user;
 INSERT INTO public.catalog_admin_audit(actor_id,action,entity_kind,entity_id,reason,before_value,after_value)
 VALUES(p_actor,'challenge_permission','account_role',p_user::text,trim(p_reason),jsonb_build_object('can_publish_challenges',previous),jsonb_build_object('can_publish_challenges',p_enabled));
END $$;
REVOKE ALL ON FUNCTION public.admin_set_challenge_publisher(uuid,uuid,boolean,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.admin_set_challenge_publisher(uuid,uuid,boolean,text) TO service_role;

-- SECURITY INVOKER deliberately distinguishes direct writes from trusted resolution RPCs.
CREATE OR REPLACE FUNCTION public.lock_forum_thread(p_post uuid) RETURNS public.forum_posts
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE result public.forum_posts;BEGIN
 IF auth.uid() IS NULL AND coalesce(auth.role(),'')<>'service_role' AND NOT(coalesce(auth.role(),'')='' AND session_user='postgres') THEN RAISE EXCEPTION 'Inicia sesión' USING ERRCODE='42501';END IF;
 SELECT * INTO result FROM public.forum_posts WHERE id=p_post FOR UPDATE;RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.lock_forum_thread(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.lock_forum_thread(uuid) TO authenticated,service_role;
CREATE OR REPLACE FUNCTION public.guard_forum_challenge_post() RETURNS trigger
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
DECLARE item jsonb;direct boolean:=current_user IN('authenticated','anon');
BEGIN
 IF TG_OP='DELETE' THEN
  IF OLD.post_type='desafio' AND EXISTS(SELECT 1 FROM public.forum_replies WHERE post_id=OLD.id) THEN
   RAISE EXCEPTION 'Conserva las propuestas de la comunidad: cierra el desafío en lugar de eliminarlo' USING ERRCODE='23514';END IF;
  RETURN OLD;
 END IF;
 IF TG_OP='INSERT' AND direct AND (NEW.votes_count<>0 OR NEW.replies_count<>0 OR NEW.is_solved OR NEW.accepted_reply_id IS NOT NULL OR NEW.challenge_version<>1 OR NEW.challenge_feedback IS NOT NULL) THEN
  RAISE EXCEPTION 'Campos reservados del foro' USING ERRCODE='42501';END IF;
 IF TG_OP='UPDATE' THEN
  IF (NEW.post_type='desafio') IS DISTINCT FROM (OLD.post_type='desafio') THEN RAISE EXCEPTION 'Conserva el tipo de publicación' USING ERRCODE='23514';END IF;
  IF direct AND OLD.post_type='desafio' AND OLD.challenge_state='closed' THEN RAISE EXCEPTION 'Reabre el desafío antes de editar su planteamiento' USING ERRCODE='23514';END IF;
  IF direct AND (NEW.challenge_state IS DISTINCT FROM OLD.challenge_state OR NEW.challenge_feedback IS DISTINCT FROM OLD.challenge_feedback OR NEW.challenge_version<>OLD.challenge_version) THEN
   RAISE EXCEPTION 'Usa el seguimiento del desafío para cambiar su estado' USING ERRCODE='42501';END IF;
 END IF;
 IF NEW.post_type='desafio' THEN
  IF TG_OP='INSERT' OR (TG_OP='UPDATE' AND direct) THEN
   IF NOT public.can_publish_forum_challenges(auth.uid()) THEN RAISE EXCEPTION 'Necesitas autorización para publicar desafíos' USING ERRCODE='42501';END IF;
  END IF;
  IF TG_OP='INSERT' AND NEW.challenge_state<>'open' THEN RAISE EXCEPTION 'El desafío comienza abierto' USING ERRCODE='23514';END IF;
  IF NEW.subject_id IS NULL THEN RAISE EXCEPTION 'Indica la materia del desafío' USING ERRCODE='23514';END IF;
  IF NEW.challenge_deadline IS NOT NULL AND (TG_OP='INSERT' OR NEW.challenge_deadline IS DISTINCT FROM OLD.challenge_deadline) AND NEW.challenge_deadline<=clock_timestamp() THEN
   RAISE EXCEPTION 'La fecha límite debe ser futura' USING ERRCODE='23514';END IF;
  FOR item IN SELECT * FROM jsonb_array_elements(NEW.challenge_resources) LOOP
   IF jsonb_typeof(item)<>'object' OR jsonb_typeof(item->'title') IS DISTINCT FROM 'string' OR jsonb_typeof(item->'url') IS DISTINCT FROM 'string' OR coalesce(length(trim(item->>'title')),0) NOT BETWEEN 2 AND 120
    OR coalesce(length(item->>'url'),0)>2000 OR coalesce(item->>'url','') !~ '^https://[^/[:space:]]+'
    OR EXISTS(SELECT 1 FROM jsonb_object_keys(item) k WHERE k NOT IN('title','url')) THEN
    RAISE EXCEPTION 'Revisa los enlaces de apoyo del desafío' USING ERRCODE='23514';END IF;
  END LOOP;
  NEW.is_solved:=NEW.challenge_state='resolved';
  IF TG_OP='UPDATE' AND (to_jsonb(NEW)-ARRAY['votes_count','replies_count','updated_at','challenge_version']) IS DISTINCT FROM (to_jsonb(OLD)-ARRAY['votes_count','replies_count','updated_at','challenge_version']) THEN
   NEW.challenge_version:=OLD.challenge_version+1;NEW.updated_at:=clock_timestamp();
  END IF;
 END IF;RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS guard_forum_challenge_post ON public.forum_posts;
CREATE TRIGGER guard_forum_challenge_post BEFORE INSERT OR UPDATE OR DELETE ON public.forum_posts FOR EACH ROW EXECUTE FUNCTION public.guard_forum_challenge_post();

CREATE OR REPLACE FUNCTION public.guard_forum_solution() RETURNS trigger
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
DECLARE post public.forum_posts;parent public.forum_replies;direct boolean:=current_user IN('authenticated','anon');row_post uuid;
BEGIN
 row_post:=CASE WHEN TG_OP='DELETE' THEN OLD.post_id ELSE NEW.post_id END;
 SELECT * INTO post FROM public.lock_forum_thread(row_post);
 IF TG_OP='DELETE' THEN
  IF post.post_type='desafio' AND post.challenge_state='closed' THEN RAISE EXCEPTION 'Este desafío está cerrado' USING ERRCODE='23514';END IF;
  IF OLD.is_featured THEN RAISE EXCEPTION 'Una propuesta destacada se conserva; solicita su revisión antes de retirarla' USING ERRCODE='23514';END IF;RETURN OLD;
 END IF;
 IF TG_OP='INSERT' AND direct AND (NEW.is_featured OR NEW.review_feedback IS NOT NULL OR NEW.reviewed_by IS NOT NULL OR NEW.reviewed_at IS NOT NULL OR NEW.reply_version<>1 OR NEW.is_accepted OR NEW.votes_count<>0) THEN
  RAISE EXCEPTION 'La retroalimentación oficial requiere una revisión autorizada' USING ERRCODE='42501';END IF;
 IF TG_OP='UPDATE' AND direct THEN
  IF (to_jsonb(NEW)-ARRAY['content','reasoning','updated_at']) IS DISTINCT FROM (to_jsonb(OLD)-ARRAY['content','reasoning','updated_at']) THEN
   RAISE EXCEPTION 'Campos reservados de la propuesta' USING ERRCODE='42501';END IF;
  IF OLD.is_featured THEN RAISE EXCEPTION 'La propuesta destacada se conserva: publica una versión alternativa' USING ERRCODE='23514';END IF;
 END IF;
 IF post.post_type='desafio' THEN
  IF post.challenge_state='closed' THEN RAISE EXCEPTION 'Este desafío está cerrado' USING ERRCODE='23514';END IF;
  IF TG_OP='INSERT' AND NEW.reply_kind='solution' AND (post.challenge_state<>'open' OR (post.challenge_deadline IS NOT NULL AND post.challenge_deadline<=clock_timestamp())) THEN
   RAISE EXCEPTION 'El plazo para enviar propuestas terminó o el desafío está en revisión' USING ERRCODE='23514';END IF;
  IF TG_OP='UPDATE' AND direct AND OLD.reply_kind='solution' AND (post.challenge_state<>'open' OR (post.challenge_deadline IS NOT NULL AND post.challenge_deadline<=clock_timestamp())) THEN
   RAISE EXCEPTION 'La entrega ya está en revisión; comparte tus mejoras como comentario' USING ERRCODE='23514';END IF;
 ELSE
  IF NEW.reply_kind<>'comment' OR NEW.parent_reply_id IS NOT NULL OR NEW.reasoning IS NOT NULL OR NEW.is_featured THEN
   RAISE EXCEPTION 'Las propuestas corresponden a un desafío académico' USING ERRCODE='23514';END IF;
 END IF;
 IF NEW.parent_reply_id IS NOT NULL THEN
  SELECT * INTO parent FROM public.forum_replies WHERE id=NEW.parent_reply_id;
  IF NOT FOUND OR parent.post_id<>NEW.post_id OR parent.reply_kind<>'solution' OR NEW.reply_kind<>'comment' THEN
   RAISE EXCEPTION 'El comentario debe pertenecer a una propuesta de este desafío' USING ERRCODE='23514';END IF;
 END IF;
 IF TG_OP='UPDATE' THEN
  IF NEW.content IS DISTINCT FROM OLD.content OR NEW.reasoning IS DISTINCT FROM OLD.reasoning THEN
   NEW.reply_version:=OLD.reply_version+1;NEW.is_featured:=false;NEW.review_feedback:=NULL;NEW.reviewed_by:=NULL;NEW.reviewed_at:=NULL;
  ELSIF NEW.review_feedback IS DISTINCT FROM OLD.review_feedback OR NEW.is_featured IS DISTINCT FROM OLD.is_featured OR NEW.reviewed_by IS DISTINCT FROM OLD.reviewed_by OR NEW.reviewed_at IS DISTINCT FROM OLD.reviewed_at THEN NEW.reply_version:=OLD.reply_version+1;
  END IF;
 END IF;RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS guard_forum_solution ON public.forum_replies;
CREATE TRIGGER guard_forum_solution BEFORE INSERT OR UPDATE OR DELETE ON public.forum_replies FOR EACH ROW EXECUTE FUNCTION public.guard_forum_solution();

CREATE OR REPLACE FUNCTION public.set_forum_challenge_state(p_post uuid,p_version integer,p_state text,p_feedback text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE post public.forum_posts;previous jsonb;BEGIN
 SELECT * INTO post FROM public.forum_posts WHERE id=p_post FOR UPDATE;
 IF NOT FOUND OR post.post_type<>'desafio' THEN RAISE EXCEPTION 'Desafío no encontrado' USING ERRCODE='P0002';END IF;
 IF auth.uid() IS NULL OR public.user_capability_blocked(auth.uid(),'forum') OR NOT (public.is_platform_administrator(auth.uid()) OR (post.author_id=auth.uid() AND public.can_publish_forum_challenges(auth.uid()))) THEN
  RAISE EXCEPTION 'Solo el responsable del desafío o un administrador puede gestionar su seguimiento' USING ERRCODE='42501';END IF;
 IF post.challenge_version IS DISTINCT FROM p_version THEN RAISE EXCEPTION 'El desafío cambió; actualiza antes de continuar' USING ERRCODE='40001';END IF;
 IF p_state IS NULL OR p_state NOT IN('open','under_review','resolved','closed') OR coalesce(length(trim(p_feedback)),0) NOT BETWEEN 20 AND 2000 THEN
  RAISE EXCEPTION 'Indica el estado y una explicación concreta' USING ERRCODE='23514';END IF;
 IF p_state='resolved' AND NOT EXISTS(SELECT 1 FROM public.forum_replies WHERE post_id=p_post AND is_featured) THEN RAISE EXCEPTION 'Destaca una propuesta antes de resolver el desafío' USING ERRCODE='23514';END IF;
 previous:=jsonb_build_object('state',post.challenge_state,'version',post.challenge_version);
 UPDATE public.forum_posts SET challenge_state=p_state,challenge_feedback=trim(p_feedback) WHERE id=p_post RETURNING * INTO post;
 INSERT INTO public.catalog_admin_audit(actor_id,action,entity_kind,entity_id,reason,before_value,after_value)
 VALUES(auth.uid(),'challenge_state','forum_challenge',p_post::text,trim(p_feedback),previous,jsonb_build_object('state',post.challenge_state,'version',post.challenge_version));
 RETURN to_jsonb(post);
END $$;
REVOKE ALL ON FUNCTION public.set_forum_challenge_state(uuid,integer,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.set_forum_challenge_state(uuid,integer,text,text) TO authenticated;

CREATE OR REPLACE FUNCTION public.review_forum_solution(p_reply uuid,p_version integer,p_featured boolean,p_feedback text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE reply public.forum_replies;post public.forum_posts;previous jsonb;BEGIN
 SELECT * INTO reply FROM public.forum_replies WHERE id=p_reply FOR UPDATE;
 IF NOT FOUND OR reply.reply_kind<>'solution' THEN RAISE EXCEPTION 'Propuesta no encontrada' USING ERRCODE='P0002';END IF;
 SELECT * INTO post FROM public.forum_posts WHERE id=reply.post_id FOR UPDATE;
 IF auth.uid() IS NULL OR reply.author_id=auth.uid() OR public.user_capability_blocked(auth.uid(),'forum') OR NOT
  (public.is_platform_administrator(auth.uid()) OR (post.author_id=auth.uid() AND public.can_publish_forum_challenges(auth.uid()))) THEN
  RAISE EXCEPTION 'La propuesta necesita una revisión autorizada e independiente' USING ERRCODE='42501';END IF;
 IF reply.reply_version IS DISTINCT FROM p_version THEN RAISE EXCEPTION 'La propuesta cambió; actualiza antes de revisarla' USING ERRCODE='40001';END IF;
 IF post.challenge_state='closed' OR p_featured IS NULL OR coalesce(length(trim(p_feedback)),0) NOT BETWEEN 20 AND 2000 THEN
  RAISE EXCEPTION 'El desafío debe admitir revisión y la orientación debe ser concreta' USING ERRCODE='23514';END IF;
 previous:=jsonb_build_object('version',reply.reply_version,'featured',reply.is_featured,'feedback',reply.review_feedback);
 UPDATE public.forum_replies SET is_featured=p_featured,review_feedback=trim(p_feedback),reviewed_by=auth.uid(),reviewed_at=clock_timestamp() WHERE id=p_reply RETURNING * INTO reply;
 IF NOT p_featured AND post.challenge_state='resolved' AND NOT EXISTS(SELECT 1 FROM public.forum_replies WHERE post_id=post.id AND is_featured) THEN
  UPDATE public.forum_posts SET challenge_state='under_review',challenge_feedback=trim(p_feedback) WHERE id=post.id;
 END IF;
 INSERT INTO public.catalog_admin_audit(actor_id,action,entity_kind,entity_id,reason,before_value,after_value)
 VALUES(auth.uid(),'solution_review','forum_solution',reply.id::text,trim(p_feedback),previous,jsonb_build_object('version',reply.reply_version,'featured',reply.is_featured,'feedback',reply.review_feedback));
 RETURN to_jsonb(reply);
END $$;
REVOKE ALL ON FUNCTION public.review_forum_solution(uuid,integer,boolean,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.review_forum_solution(uuid,integer,boolean,text) TO authenticated;

-- Preserve ordinary questions; their older resolution RPC cannot bypass challenge review.
DO $$ DECLARE definition text;BEGIN
 SELECT pg_get_functiondef('public.resolve_forum_post(uuid,uuid,boolean)'::regprocedure) INTO definition;
 IF strpos(definition,'Los desafíos usan su seguimiento académico')=0 THEN
  definition:=replace(definition,'BEGIN','BEGIN
  IF EXISTS(SELECT 1 FROM public.forum_posts WHERE id=p_post_id AND post_type=''desafio'') THEN
   RAISE EXCEPTION ''Los desafíos usan su seguimiento académico'' USING ERRCODE=''23514'';END IF;');
  EXECUTE definition;
 END IF;
END $$;
NOTIFY pgrst,'reload schema';
COMMIT;

