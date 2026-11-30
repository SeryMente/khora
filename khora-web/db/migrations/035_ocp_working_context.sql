-- OCP 2.0 bounded working context (BOC/IPZ).
-- Chat transcripts remain exclusively in Open WebUI's PostgreSQL schema.
CREATE TABLE IF NOT EXISTS public.ocp_working_context (
  owner_email TEXT NOT NULL CHECK (length(owner_email) BETWEEN 3 AND 320 AND owner_email = lower(owner_email)),
  front_id VARCHAR(64) NOT NULL CHECK (front_id ~ '^[a-z0-9][a-z0-9_-]{0,63}$'),
  project_id VARCHAR(80) NOT NULL CHECK (project_id ~ '^[a-z0-9][a-z0-9_-]{0,79}$'),
  boc JSONB NOT NULL DEFAULT '{}'::jsonb,
  ipz VARCHAR(256) NOT NULL,
  source_hashes JSONB NOT NULL DEFAULT '[]'::jsonb,
  chat_id VARCHAR(128),
  version INTEGER NOT NULL DEFAULT 1 CHECK (version > 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (owner_email, front_id, project_id),
  CONSTRAINT ocp_working_context_boc_object CHECK (jsonb_typeof(boc) = 'object'),
  CONSTRAINT ocp_working_context_boc_size CHECK (char_length(boc::text) <= 1500),
  CONSTRAINT ocp_working_context_hashes_array CHECK (
    CASE WHEN jsonb_typeof(source_hashes) = 'array'
      THEN jsonb_array_length(source_hashes) <= 16
      ELSE false
    END
  ),
  CONSTRAINT ocp_working_context_ipz_size CHECK (char_length(ipz) BETWEEN 1 AND 256)
);

CREATE INDEX IF NOT EXISTS ocp_working_context_owner_updated_idx
  ON public.ocp_working_context (owner_email, updated_at DESC);
