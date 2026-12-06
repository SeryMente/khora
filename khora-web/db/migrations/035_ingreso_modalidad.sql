-- Additive, repeatable modality normalization. NULL means historical/other
-- provenance without sufficient evidence. No default that misclassifies history.
ALTER TABLE public.volcado ADD COLUMN IF NOT EXISTS modalidad TEXT
  CONSTRAINT volcado_modalidad_check CHECK (modalidad IN ('dictado', 'cronica', 'verbatim_ocp'));

-- Legacy explicit Verbatim provenance, excluding inconsistent handoffs.
UPDATE public.volcado AS v
SET modalidad = 'verbatim_ocp'
WHERE v.modalidad IS NULL
  AND v.origen = 'web:ingreso:verbatim-ocp'
  AND NOT EXISTS (SELECT 1 FROM public.integration_handoff h WHERE h.volcado_id = v.id);

-- A durable, exact, owner-bound Crónica receipt corroborates the sealed version.
UPDATE public.volcado AS v
SET modalidad = 'cronica'
WHERE v.modalidad IS NULL
  AND v.origen <> 'web:ingreso:verbatim-ocp'
  AND EXISTS (
    SELECT 1 FROM public.integration_handoff h
    LEFT JOIN public.volcado_version vv ON vv.volcado_id = v.id AND vv.version = 1
    WHERE h.volcado_id = v.id
      AND h.session_id = v.session_id
      AND h.owner = v.usuario
      AND h.mode = 'cronica'
      AND h.version = 1
      AND h.source_sha256 = COALESCE(vv.sha256, v.sha256)
  );
