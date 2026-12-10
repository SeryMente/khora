-- C111 additive compatibility DDL lifted from exact C110 runtime definitions.
-- Execute only as the authorized migration owner in one transaction.
-- Existing data, keys and classification are not rewritten. No runtime grants.
ALTER TABLE public.volcado ADD COLUMN IF NOT EXISTS audio_partes JSONB;
ALTER TABLE public.volcado ADD COLUMN IF NOT EXISTS estado_transcripcion TEXT;
ALTER TABLE public.dictado_audio_parte ADD COLUMN IF NOT EXISTS original_name TEXT;
ALTER TABLE public.dictado_audio_parte ADD COLUMN IF NOT EXISTS mime_type TEXT;
ALTER TABLE public.dictado_audio_parte ADD COLUMN IF NOT EXISTS start_ms INTEGER;
ALTER TABLE public.dictado_audio_parte ADD COLUMN IF NOT EXISTS end_ms INTEGER;
ALTER TABLE public.dictado_audio_parte ADD COLUMN IF NOT EXISTS duracion_ms INTEGER;
ALTER TABLE public.dictado_audio_parte ADD COLUMN IF NOT EXISTS estado_verificacion TEXT DEFAULT 'pendiente';

CREATE TABLE IF NOT EXISTS public.volcado_palabra_timing (
  id UUID PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  volcado_id UUID NOT NULL REFERENCES public.volcado(id) ON DELETE CASCADE,
  version INTEGER NOT NULL,
  sha256 TEXT NOT NULL,
  palabra TEXT NOT NULL,
  char_inicio INTEGER NOT NULL,
  char_fin INTEGER NOT NULL,
  start_ms INTEGER NOT NULL,
  end_ms INTEGER NOT NULL,
  part_index INTEGER NOT NULL DEFAULT 1,
  fuente_timing TEXT NOT NULL DEFAULT 'segment_interpolated',
  confianza REAL NOT NULL DEFAULT 0.70,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS volcado_palabra_timing_volcado_ver_idx ON public.volcado_palabra_timing(volcado_id, version, sha256);

CREATE TABLE IF NOT EXISTS public.volcado_incidente (
    id UUID PRIMARY KEY,
    volcado_id UUID NOT NULL REFERENCES public.volcado(id) ON DELETE CASCADE,
    tipo TEXT NOT NULL,
    severidad TEXT NOT NULL DEFAULT 'media',
    origen TEXT NOT NULL DEFAULT 'detector_sistema',
    estado TEXT NOT NULL DEFAULT 'abierto',
    primera_deteccion TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    ultima_deteccion TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    reconocido_por TEXT,
    reconocido_en TIMESTAMPTZ,
    resuelto_por TEXT,
    resuelto_en TIMESTAMPTZ,
    codigo_resolucion TEXT,
    evidencia JSONB DEFAULT '{}'::jsonb,
    version_afectada INTEGER,
    sha256_afectado TEXT,
    CONSTRAINT volcado_incidente_tipo_uniq UNIQUE (volcado_id, tipo)
  );

CREATE INDEX IF NOT EXISTS volcado_incidente_volcado_idx ON public.volcado_incidente(volcado_id);

CREATE INDEX IF NOT EXISTS volcado_incidente_estado_idx ON public.volcado_incidente(estado);

CREATE TABLE IF NOT EXISTS public.volcado_incidente_auditoria (
    id UUID PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
    incidente_id UUID NOT NULL REFERENCES public.volcado_incidente(id) ON DELETE CASCADE,
    volcado_id UUID NOT NULL REFERENCES public.volcado(id) ON DELETE CASCADE,
    accion TEXT NOT NULL,
    estado_anterior TEXT,
    estado_nuevo TEXT,
    usuario TEXT,
    codigo_resolucion TEXT,
    evidencia JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );

CREATE TABLE IF NOT EXISTS public.volcado_hallazgo (
  id UUID PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  volcado_id UUID NOT NULL REFERENCES public.volcado(id) ON DELETE CASCADE,
  version INTEGER NOT NULL,
  sha256 TEXT NOT NULL,
  fingerprint TEXT NOT NULL,
  familia TEXT NOT NULL DEFAULT 'correccion_aplicable',
  origen TEXT NOT NULL DEFAULT 'detector_khora',
  char_inicio INTEGER NOT NULL,
  char_fin INTEGER NOT NULL,
  texto_original TEXT NOT NULL,
  sugerencia TEXT NOT NULL,
  regla TEXT NOT NULL,
  tipo_categoria TEXT NOT NULL,
  severidad TEXT NOT NULL DEFAULT 'media',
  confianza REAL NOT NULL DEFAULT 0.90,
  estado TEXT NOT NULL DEFAULT 'pendiente',
  explicacion TEXT,
  codigo_resolucion TEXT,
  resuelto_por TEXT,
  resuelto_en TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT volcado_hallazgo_fp_uniq UNIQUE (volcado_id, version, fingerprint)
);
CREATE INDEX IF NOT EXISTS volcado_hallazgo_volcado_ver_idx ON public.volcado_hallazgo(volcado_id, version);
