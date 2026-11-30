-- OCP 2.0 IPZ/BOC bounds correction.
-- IPZ is the short entry instruction (maximum 1,500 characters).
-- BOC is the full structured context and must not inherit the IPZ size limit.
-- This migration changes schema constraints only; it does not synthesize or rewrite rows.

BEGIN;

ALTER TABLE public.ocp_working_context
  DROP CONSTRAINT IF EXISTS ocp_working_context_boc_size,
  DROP CONSTRAINT IF EXISTS ocp_working_context_ipz_size;

ALTER TABLE public.ocp_working_context
  ALTER COLUMN ipz TYPE VARCHAR(1500);

ALTER TABLE public.ocp_working_context
  ADD CONSTRAINT ocp_working_context_ipz_size
    CHECK (char_length(ipz) BETWEEN 1 AND 1500);

COMMIT;
