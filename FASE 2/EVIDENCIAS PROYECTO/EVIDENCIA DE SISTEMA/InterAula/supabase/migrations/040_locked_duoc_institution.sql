-- Fixed tenant label for every account, not proof of enrollment or a role grant.
-- Run in the Supabase SQL Editor. Repeating this transaction is safe.
BEGIN;
ALTER TABLE public.profiles ALTER COLUMN institution SET DEFAULT 'Duoc UC';
UPDATE public.profiles SET institution='Duoc UC' WHERE institution IS DISTINCT FROM 'Duoc UC';
ALTER TABLE public.profiles ALTER COLUMN institution SET NOT NULL;

CREATE OR REPLACE FUNCTION public.enforce_fixed_duoc_institution()
RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $function$
BEGIN
 IF TG_OP='UPDATE' AND NEW.institution IS DISTINCT FROM 'Duoc UC' THEN
  RAISE EXCEPTION 'La institución está bloqueada en Duoc UC y no se puede modificar.' USING ERRCODE='23514';
 END IF;
 -- Even an Auth signup with missing or different metadata uses this tenant.
 NEW.institution:='Duoc UC';
 RETURN NEW;
END;
$function$;
DROP TRIGGER IF EXISTS enforce_fixed_duoc_institution ON public.profiles;
CREATE TRIGGER enforce_fixed_duoc_institution BEFORE INSERT OR UPDATE ON public.profiles
 FOR EACH ROW EXECUTE FUNCTION public.enforce_fixed_duoc_institution();
ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_institution_duoc_only;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_institution_duoc_only CHECK(institution='Duoc UC');
COMMENT ON COLUMN public.profiles.institution IS 'Fixed InterAula tenant: Duoc UC. Does not verify enrollment or grant permissions.';
COMMIT;
