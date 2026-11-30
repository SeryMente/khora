-- KHORA Custodia MCP: dedicated read-only login and column-limited group.
-- Additive only. No capture, checkpoint, transcription, archive or object is modified.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname='khora_custodia_reader') THEN
    CREATE ROLE khora_custodia_reader NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname='khora_custodia_mcp') THEN
    CREATE ROLE khora_custodia_mcp LOGIN INHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
  END IF;
END $$;

ALTER ROLE khora_custodia_reader NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
ALTER ROLE khora_custodia_mcp LOGIN INHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
REVOKE khora_custodia_reader FROM khora_custodia_mcp;
GRANT khora_custodia_reader TO khora_custodia_mcp;
GRANT CONNECT ON DATABASE neondb TO khora_custodia_mcp;
GRANT USAGE ON SCHEMA public TO khora_custodia_reader;
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM khora_custodia_reader;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM khora_custodia_reader;

GRANT SELECT (session_id,volcado_id,estado,total_partes,creado_en,actualizado_en,cerrado_en,custodia_owner,checkpoint_usuario)
  ON public.dictado_session TO khora_custodia_reader;
GRANT SELECT (revision_id,session_id,usuario,client_at,texto,sha256,snapshot,creado_en)
  ON public.dictado_checkpoint TO khora_custodia_reader;
GRANT SELECT (id,session_id,part_index,bytes,sha256,blob_url,estado_verificacion,mime_type,original_name)
  ON public.dictado_audio_parte TO khora_custodia_reader;
GRANT SELECT (session_id,estado,captura_completa,source_parts,actualizado_en,blob_url,sha256,bytes,duracion_seg,ultimo_error)
  ON public.dictado_mp3 TO khora_custodia_reader;
GRANT SELECT (id,session_id,source_manifest,source_parts,captura_completa,blob_url,sha256,bytes,duracion_seg,creado_en)
  ON public.dictado_mp3_historial TO khora_custodia_reader;
GRANT SELECT (id,folio,usuario,session_id,titulo)
  ON public.volcado TO khora_custodia_reader;

-- Never grant khora_lector or PUBLIC; configure only KHORA_CUSTODIA_READONLY_DATABASE_URL.
