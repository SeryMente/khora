-- MCP Custodia read-only access contract.
-- Grants only explicit SELECT columns to the existing non-login khora_lector role.
-- No data mutation, no table creation, no PUBLIC revokes, and no DML grants.

DO $khora_reader_role$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_roles
    WHERE rolname = 'khora_lector'
      AND NOT rolcanlogin
      AND NOT rolsuper
      AND NOT rolbypassrls
      AND NOT rolcreatedb
      AND NOT rolcreaterole
      AND NOT rolreplication
  ) THEN
    RAISE EXCEPTION 'khora_lector must exist as a non-login, non-privileged group role';
  END IF;
END
$khora_reader_role$;

GRANT USAGE ON SCHEMA public TO khora_lector;

GRANT SELECT (
  session_id, volcado_id, estado, total_partes, creado_en, actualizado_en,
  cerrado_en, custodia_owner, checkpoint_usuario, checkpoint_text,
  checkpoint_sha256, checkpoint_en
) ON TABLE public.dictado_session TO khora_lector;

GRANT SELECT (
  id, session_id, part_index, bytes, sha256, blob_url,
  estado_verificacion, mime_type, original_name
) ON TABLE public.dictado_audio_parte TO khora_lector;

GRANT SELECT (
  revision_id, session_id, usuario, creado_en, client_at, texto, sha256, snapshot
) ON TABLE public.dictado_checkpoint TO khora_lector;

GRANT SELECT (
  session_id, estado, captura_completa, source_parts, actualizado_en,
  blob_url, sha256, bytes, ultimo_error
) ON TABLE public.dictado_mp3 TO khora_lector;

GRANT SELECT (
  id, folio, usuario, session_id, texto, titulo, estado, recibido_en,
  chars, sha256, origen, fuente, duracion_seg, audio_url, audio_bytes,
  version_aprobada, sha256_aprobado, aprobado_en, aprobador
) ON TABLE public.volcado TO khora_lector;

GRANT SELECT (volcado_id, version, texto, sha256, chars, motivo, creado_en)
  ON TABLE public.volcado_version TO khora_lector;

GRANT SELECT (
  volcado_id, accion, estado_anterior, estado_nuevo, version,
  sha256, usuario, created_at
) ON TABLE public.volcado_revision_auditoria TO khora_lector;

