-- MB-COORD-01: additive, transactional. No backfill or historic reclassification.
ALTER TABLE public.integration_handoff ADD COLUMN IF NOT EXISTS publication_contract text;
ALTER TABLE public.integration_handoff ADD COLUMN IF NOT EXISTS consent_checkpoint_revision uuid;
ALTER TABLE public.integration_handoff ADD COLUMN IF NOT EXISTS consent_revoked_at timestamptz;
DO $guard$
BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='public.integration_handoff'::regclass AND conname='integration_personal_consent_v1') THEN
  ALTER TABLE public.integration_handoff ADD CONSTRAINT integration_personal_consent_v1 CHECK (
    (publication_contract IS NULL AND consent_checkpoint_revision IS NULL AND consent_revoked_at IS NULL)
    OR
    (publication_contract IS NOT DISTINCT FROM 'personal_dual_v1' AND
      COALESCE(representations->'personal_publication'->>'contract' = publication_contract,false) AND
      COALESCE(jsonb_typeof(representations->'capture_evidence')='object',false) AND
      ((state='queued' AND auto_publish AND publication_authorized AND consent_checkpoint_revision IS NOT NULL
        AND COALESCE(representations->'personal_publication'->>'checkpoint_revision'=consent_checkpoint_revision::text,false)
        AND destinations=ARRAY['ogp_microblog','facebook_page']::text[])
       OR
       (state='disabled' AND NOT auto_publish AND NOT publication_authorized AND consent_checkpoint_revision IS NULL
        AND consent_revoked_at IS NULL AND cardinality(destinations)=0))
      AND (consent_revoked_at IS NULL OR consent_revoked_at>=created_at))
  );
 END IF;
END $guard$;
-- Historic rows cannot be promoted. A new row's archive snapshot remains immutable;
-- revocation is the sole mutable consent attribute and cannot be undone.
CREATE OR REPLACE FUNCTION public.kh_personal_consent_guard() RETURNS trigger
LANGUAGE plpgsql SET search_path=pg_catalog,public AS $fn$
BEGIN
 IF OLD.publication_contract IS DISTINCT FROM NEW.publication_contract THEN
   RAISE EXCEPTION 'personal_contract_immutable';
 END IF;
 IF OLD.publication_contract='personal_dual_v1' THEN
   IF (to_jsonb(NEW)-'consent_revoked_at') IS DISTINCT FROM (to_jsonb(OLD)-'consent_revoked_at')
      OR (OLD.consent_revoked_at IS NOT NULL AND NEW.consent_revoked_at IS DISTINCT FROM OLD.consent_revoked_at) THEN
     RAISE EXCEPTION 'personal_consent_immutable';
   END IF;
 END IF;
 RETURN NEW;
END $fn$;
CREATE OR REPLACE TRIGGER kh_personal_consent_guard BEFORE UPDATE ON public.integration_handoff
FOR EACH ROW EXECUTE FUNCTION public.kh_personal_consent_guard();
-- Serialize changes to the current source version with the consumer's volcado
-- row lock. Old records are unaffected; no migration of existing versions.
CREATE OR REPLACE FUNCTION public.kh_personal_source_version_lock() RETURNS trigger
LANGUAGE plpgsql SET search_path=pg_catalog,public AS $fn$
DECLARE vid uuid;
BEGIN
 FOR vid IN SELECT DISTINCT x FROM unnest(ARRAY[
   CASE WHEN TG_OP<>'INSERT' THEN OLD.volcado_id ELSE NULL END,
   CASE WHEN TG_OP<>'DELETE' THEN NEW.volcado_id ELSE NULL END
 ]) AS u(x) WHERE x IS NOT NULL ORDER BY x LOOP
   IF EXISTS(SELECT 1 FROM public.integration_handoff WHERE volcado_id=vid AND publication_contract='personal_dual_v1') THEN
     PERFORM 1 FROM public.volcado WHERE id=vid FOR UPDATE;
     -- Supersession is irreversible for the old consent even if a later
     -- version is subsequently removed. The first exact v1 insert is allowed.
     IF TG_OP = 'INSERT' THEN
       UPDATE public.integration_handoff SET consent_revoked_at=clock_timestamp()
        WHERE volcado_id=vid AND publication_contract='personal_dual_v1' AND state='queued'
          AND consent_revoked_at IS NULL AND (NEW.version>version OR (NEW.version=version AND NEW.sha256 IS DISTINCT FROM source_sha256));
     ELSIF TG_OP = 'DELETE' THEN
       UPDATE public.integration_handoff SET consent_revoked_at=clock_timestamp()
        WHERE volcado_id=vid AND publication_contract='personal_dual_v1' AND state='queued'
          AND consent_revoked_at IS NULL AND OLD.version>=version;
     ELSIF OLD.volcado_id IS DISTINCT FROM NEW.volcado_id OR OLD.version IS DISTINCT FROM NEW.version OR OLD.sha256 IS DISTINCT FROM NEW.sha256 OR OLD.texto IS DISTINCT FROM NEW.texto THEN
       UPDATE public.integration_handoff SET consent_revoked_at=clock_timestamp()
        WHERE volcado_id=vid AND publication_contract='personal_dual_v1' AND state='queued'
          AND consent_revoked_at IS NULL AND (OLD.version>=version OR NEW.version>=version);
     END IF;
   END IF;
 END LOOP;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF;
 RETURN NEW;
END $fn$;
CREATE OR REPLACE TRIGGER kh_personal_source_version_lock BEFORE INSERT OR UPDATE OR DELETE ON public.volcado_version
FOR EACH ROW EXECUTE FUNCTION public.kh_personal_source_version_lock();
CREATE INDEX IF NOT EXISTS integration_handoff_personal_pending_idx ON public.integration_handoff(owner,created_at DESC,id DESC)
WHERE publication_contract='personal_dual_v1' AND state='queued' AND consent_revoked_at IS NULL;
CREATE INDEX IF NOT EXISTS integration_handoff_personal_source_idx ON public.integration_handoff(volcado_id) WHERE publication_contract='personal_dual_v1';

-- Editing the current source also invalidates its old authorization permanently.
CREATE OR REPLACE FUNCTION public.kh_personal_current_source_guard() RETURNS trigger
LANGUAGE plpgsql SET search_path=pg_catalog,public AS $fn$
BEGIN
 IF OLD.sha256 IS DISTINCT FROM NEW.sha256 OR OLD.usuario IS DISTINCT FROM NEW.usuario OR OLD.session_id IS DISTINCT FROM NEW.session_id OR OLD.modalidad IS DISTINCT FROM NEW.modalidad THEN
   UPDATE public.integration_handoff SET consent_revoked_at=clock_timestamp()
    WHERE volcado_id=OLD.id AND publication_contract='personal_dual_v1' AND state='queued' AND consent_revoked_at IS NULL;
 END IF;
 RETURN NEW;
END $fn$;
CREATE OR REPLACE TRIGGER kh_personal_current_source_guard AFTER UPDATE OF sha256,usuario,session_id,modalidad ON public.volcado
FOR EACH ROW EXECUTE FUNCTION public.kh_personal_current_source_guard();
