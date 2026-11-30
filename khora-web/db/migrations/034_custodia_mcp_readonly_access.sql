-- Dedicated non-login group for Custodia's narrowly scoped MCP read access.
-- khora_lector remains the existing LOGIN identity used by KHORA_READONLY_DATABASE_URL.
-- Removing its broad SELECT from these seven tables prevents access to unlisted columns.
-- It receives the explicit SELECT allowlist only through khora_custodia_reader.
-- No data rows are changed.

CREATE ROLE khora_custodia_reader NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
GRANT USAGE ON SCHEMA public TO khora_custodia_reader;

REVOKE SELECT ON TABLE public.dictado_session FROM khora_lector;
REVOKE SELECT ON TABLE public.dictado_audio_parte FROM khora_lector;
REVOKE SELECT ON TABLE public.dictado_checkpoint FROM khora_lector;
REVOKE SELECT ON TABLE public.dictado_mp3 FROM khora_lector;
REVOKE SELECT ON TABLE public.volcado FROM khora_lector;
REVOKE SELECT ON TABLE public.volcado_version FROM khora_lector;
REVOKE SELECT ON TABLE public.volcado_revision_auditoria FROM khora_lector;

GRANT SELECT (
  session_id, volcado_id, estado, total_partes, creado_en, actualizado_en,
  cerrado_en, custodia_owner, checkpoint_usuario, checkpoint_text,
  checkpoint_sha256, checkpoint_en
) ON TABLE public.dictado_session TO khora_custodia_reader;

GRANT SELECT (
  id, session_id, part_index, bytes, sha256, blob_url,
  estado_verificacion, mime_type, original_name
) ON TABLE public.dictado_audio_parte TO khora_custodia_reader;

GRANT SELECT (
  revision_id, session_id, usuario, creado_en, client_at, texto, sha256, snapshot
) ON TABLE public.dictado_checkpoint TO khora_custodia_reader;

GRANT SELECT (
  session_id, estado, captura_completa, source_parts, actualizado_en,
  blob_url, sha256, bytes, ultimo_error
) ON TABLE public.dictado_mp3 TO khora_custodia_reader;

GRANT SELECT (
  id, folio, usuario, session_id, texto, titulo, estado, recibido_en,
  chars, sha256, origen, fuente, duracion_seg, audio_url, audio_bytes,
  version_aprobada, sha256_aprobado, aprobado_en, aprobador
) ON TABLE public.volcado TO khora_custodia_reader;

GRANT SELECT (volcado_id, version, texto, sha256, chars, motivo, creado_en)
  ON TABLE public.volcado_version TO khora_custodia_reader;

GRANT SELECT (
  volcado_id, accion, estado_anterior, estado_nuevo, version,
  sha256, usuario, created_at
) ON TABLE public.volcado_revision_auditoria TO khora_custodia_reader;

GRANT khora_custodia_reader TO khora_lector;
