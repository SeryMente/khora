-- C113: existing runtime compatibility DDL moved to migration owner.

-- Historical keys, token hashes, PINs, identity and rows are preserved.

-- Additive only, no grants or production execution; retain historical output-format defaults.

ALTER TABLE public.normative_turns ADD COLUMN IF NOT EXISTS methodology_version TEXT NOT NULL DEFAULT 'UNKNOWN';

ALTER TABLE public.normative_turns ADD COLUMN IF NOT EXISTS methodology_git_commit_sha TEXT NOT NULL DEFAULT 'UNKNOWN';

ALTER TABLE public.normative_turns ADD COLUMN IF NOT EXISTS methodology_git_blob_sha TEXT NOT NULL DEFAULT 'UNKNOWN';

ALTER TABLE public.normative_turns ADD COLUMN IF NOT EXISTS methodology_sha256 TEXT NOT NULL DEFAULT 'UNKNOWN';

ALTER TABLE public.normative_receipts ADD COLUMN IF NOT EXISTS methodology_version TEXT NOT NULL DEFAULT 'UNKNOWN';

ALTER TABLE public.normative_receipts ADD COLUMN IF NOT EXISTS methodology_git_commit_sha TEXT NOT NULL DEFAULT 'UNKNOWN';

ALTER TABLE public.normative_receipts ADD COLUMN IF NOT EXISTS methodology_git_blob_sha TEXT NOT NULL DEFAULT 'UNKNOWN';

ALTER TABLE public.normative_receipts ADD COLUMN IF NOT EXISTS methodology_sha256 TEXT NOT NULL DEFAULT 'UNKNOWN';

CREATE TABLE IF NOT EXISTS public.boveda_pin (id int primary key, hash text not null, salt text not null, creado_en timestamptz not null default now(), actualizado_en timestamptz not null default now());

CREATE TABLE IF NOT EXISTS public.vault_agent_tokens (
      token_hash TEXT PRIMARY KEY,
      usuario TEXT NOT NULL,
      expira_en TIMESTAMPTZ NOT NULL,
      emitido_en TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      revocado_en TIMESTAMPTZ NULL,
      scope TEXT NOT NULL,
      audience TEXT NOT NULL
    );

CREATE INDEX IF NOT EXISTS vault_agent_tokens_user_idx ON public.vault_agent_tokens(usuario, emitido_en DESC);
