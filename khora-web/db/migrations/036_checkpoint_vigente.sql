-- Custodia: un autosalvado vigente por sesion (autorizado 2026-12-09).
-- Aplicar como una unica transaccion. No compacta historiales existentes.
-- Si hay mas de una fila por sesion, respaldar, verificar y compactar explicitamente antes.
-- No conectar escritores a ramas de resguardo.
LOCK TABLE public.dictado_session IN SHARE ROW EXCLUSIVE MODE;
LOCK TABLE public.dictado_checkpoint IN ACCESS EXCLUSIVE MODE;
DO $guard$
BEGIN
 IF EXISTS(SELECT 1 FROM public.dictado_checkpoint GROUP BY session_id HAVING count(*)>1) THEN
   RAISE EXCEPTION 'checkpoint_compactacion_requerida';
 END IF;
END $guard$;
CREATE OR REPLACE FUNCTION public.kh_checkpoint_guard_vigente() RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog, public AS $fn$
DECLARE vigente record; owner_actual text;
BEGIN
 SELECT coalesce(s.custodia_owner,s.checkpoint_usuario) INTO owner_actual FROM public.dictado_session s WHERE s.session_id=NEW.session_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'checkpoint_sesion_inexistente' USING ERRCODE='23503'; END IF;
 IF owner_actual IS NOT NULL AND owner_actual IS DISTINCT FROM NEW.usuario THEN RAISE EXCEPTION 'checkpoint_propietario_conflicto' USING ERRCODE='P0001'; END IF;
 SELECT c.revision_id,c.client_at,c.usuario INTO vigente FROM public.dictado_checkpoint c WHERE c.session_id=NEW.session_id ORDER BY c.client_at DESC,c.creado_en DESC,c.revision_id DESC LIMIT 1;
 IF FOUND THEN
   IF vigente.usuario IS DISTINCT FROM NEW.usuario THEN RAISE EXCEPTION 'checkpoint_propietario_conflicto' USING ERRCODE='P0001'; END IF;
   IF vigente.revision_id=NEW.revision_id THEN
     IF vigente.client_at<>NEW.client_at THEN RAISE EXCEPTION 'checkpoint_revision_conflict' USING ERRCODE='P0001'; END IF;
   ELSIF NEW.client_at<=vigente.client_at THEN
     RAISE EXCEPTION 'checkpoint_obsoleto' USING ERRCODE='P0001';
   END IF;
 END IF;
 RETURN NEW;
END
$fn$;
CREATE OR REPLACE FUNCTION public.kh_checkpoint_prune_vigente() RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog, public AS $fn$
BEGIN
 DELETE FROM public.dictado_checkpoint c WHERE c.session_id=NEW.session_id AND c.revision_id<>NEW.revision_id;
 RETURN NULL;
END
$fn$;
CREATE OR REPLACE TRIGGER kh_checkpoint_guard_vigente BEFORE INSERT ON public.dictado_checkpoint FOR EACH ROW EXECUTE FUNCTION public.kh_checkpoint_guard_vigente();
CREATE OR REPLACE TRIGGER kh_checkpoint_prune_vigente AFTER INSERT ON public.dictado_checkpoint FOR EACH ROW EXECUTE FUNCTION public.kh_checkpoint_prune_vigente();
DO $constraint$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_constraint WHERE conrelid='public.dictado_checkpoint'::regclass AND conname='dictado_checkpoint_one_per_session') THEN
   ALTER TABLE public.dictado_checkpoint ADD CONSTRAINT dictado_checkpoint_one_per_session UNIQUE(session_id) DEFERRABLE INITIALLY DEFERRED;
 ELSIF NOT EXISTS(SELECT 1 FROM pg_constraint WHERE conrelid='public.dictado_checkpoint'::regclass AND conname='dictado_checkpoint_one_per_session' AND contype='u' AND convalidated AND condeferrable AND condeferred AND pg_get_constraintdef(oid)='UNIQUE (session_id) DEFERRABLE INITIALLY DEFERRED') THEN
   RAISE EXCEPTION 'checkpoint_restriccion_incompatible';
 END IF;
END $constraint$;
