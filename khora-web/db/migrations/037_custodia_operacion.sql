-- Additive, independent of the legacy titulo/espejo queue.
-- Never delete a capture, its audio, an archive, checkpoint or prior revision.
CREATE TABLE IF NOT EXISTS dictado_operacion (
 id TEXT PRIMARY KEY CHECK (id ~ '^[a-f0-9]{64}$'),
 session_id TEXT NOT NULL REFERENCES dictado_session(session_id),
 usuario TEXT NOT NULL,
 tipo TEXT NOT NULL CHECK (tipo IN ('transcripcion_v1','transporte_v1')),
 revision TEXT NOT NULL CHECK (revision ~ '^[a-f0-9]{64}$'),
 total_unidades INTEGER NOT NULL CHECK (total_unidades > 0),
 siguiente_unidad INTEGER NOT NULL DEFAULT 0,
 estado TEXT NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente','procesando','completa','revocada')),
 lease_id UUID,
 lease_until TIMESTAMPTZ,
 fence BIGINT NOT NULL DEFAULT 0,
 source_revision TEXT,
 attempt_id UUID,
 attempt_no INTEGER,
 retry_of TEXT REFERENCES dictado_operacion(id),
 creado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
 actualizado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
 CHECK (siguiente_unidad BETWEEN 0 AND total_unidades),
 CHECK (estado <> 'completa' OR siguiente_unidad = total_unidades),
 CHECK ((estado='procesando' AND lease_id IS NOT NULL AND lease_until IS NOT NULL)
     OR (estado<>'procesando' AND lease_id IS NULL AND lease_until IS NULL)),
 CHECK ((source_revision IS NULL AND attempt_id IS NULL AND attempt_no IS NULL AND retry_of IS NULL)
  OR (source_revision IS NOT NULL AND source_revision ~ '^[a-f0-9]{64}
);
CREATE TABLE IF NOT EXISTS dictado_operacion_recibo (
 operacion_id TEXT NOT NULL REFERENCES dictado_operacion(id),
 unidad INTEGER NOT NULL CHECK (unidad >= 0),
 recibo TEXT NOT NULL CHECK (recibo LIKE 'khc1.%'),
 sha256 TEXT NOT NULL CHECK (sha256 ~ '^[a-f0-9]{64}$'),
 fence BIGINT NOT NULL CHECK (fence > 0),
 creado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
 PRIMARY KEY (operacion_id,unidad)
);
CREATE INDEX IF NOT EXISTS dictado_operacion_owner_idx ON dictado_operacion(usuario,session_id,tipo,revision);
 AND attempt_id IS NOT NULL
      AND attempt_no IS NOT NULL AND attempt_no > 0 AND tipo='transcripcion_v1')),
 UNIQUE (usuario,session_id,tipo,revision),
 UNIQUE (usuario,session_id,tipo,source_revision,attempt_id),
 UNIQUE (usuario,session_id,tipo,source_revision,attempt_no)
);
CREATE TABLE IF NOT EXISTS dictado_operacion_recibo (
 operacion_id TEXT NOT NULL REFERENCES dictado_operacion(id),
 unidad INTEGER NOT NULL CHECK (unidad >= 0),
 recibo TEXT NOT NULL CHECK (recibo LIKE 'khc1.%'),
 sha256 TEXT NOT NULL CHECK (sha256 ~ '^[a-f0-9]{64}$'),
 fence BIGINT NOT NULL CHECK (fence > 0),
 creado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
 PRIMARY KEY (operacion_id,unidad)
);
CREATE INDEX IF NOT EXISTS dictado_operacion_owner_idx ON dictado_operacion(usuario,session_id,tipo,revision);
CREATE UNIQUE INDEX IF NOT EXISTS dictado_operacion_one_active_attempt_idx ON dictado_operacion(usuario,session_id,tipo,source_revision)
 WHERE source_revision IS NOT NULL AND estado IN ('pendiente','procesando');
