-- C112: exact existing DDL for portable feature catalogs, qualified public schema.

-- Additive only; apply separately by authorized migration owner after validation.

-- No grants, destructive statements, production execution or authentication changes.

CREATE TABLE IF NOT EXISTS public.khora_cronica_geo_requests (
 session_id text PRIMARY KEY, usuario text NOT NULL, requested_at timestamptz NOT NULL DEFAULT clock_timestamp()
); CREATE INDEX IF NOT EXISTS khora_cronica_geo_requests_time ON public.khora_cronica_geo_requests(requested_at);

CREATE TABLE IF NOT EXISTS public.khora_cronica_lugares (
  usuario text NOT NULL,lugar_id uuid NOT NULL,payload_encrypted text NOT NULL,
  actualizado_en timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(usuario,lugar_id)
);

CREATE TABLE IF NOT EXISTS public.khora_function_experience (
 owner_key text NOT NULL, record_id uuid NOT NULL, session_id uuid NOT NULL,
 release_sha text, server_release_sha text, payload jsonb NOT NULL,
 comment_encrypted text, content_mac text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY (owner_key, record_id)
); CREATE INDEX IF NOT EXISTS khora_function_experience_owner_time ON public.khora_function_experience(owner_key, created_at);
