import { createHash } from "node:crypto";
import { z } from "zod";
import { CronicaLugarSchema } from "../cronica/lugar";
import { CronicaContextoTemporalSchema } from "../cronica/contexto-temporal";
import { analizarChecklistCronica } from "../cronica/checklist";
import { cifrarTexto, descifrarTexto, esTextoCifrado } from "./cripto";

const Sha = z.string().regex(/^[0-9a-f]{64}$/);
const Instant = z.string().datetime({ offset: true });
const Identity = z.object({
  intentId: z.string().uuid(), sessionId: z.string().min(1), volcadoId: z.string().uuid(),
  version: z.number().int().positive(), sourceSha256: Sha, owner: z.string().min(1),
}).strict();
export const CronicaEvidenceSchema = Identity.extend({
  schemaVersion: z.literal(1),
  capturedAt: Instant,
  eventTime: z.string().max(180).nullable(),
  timeContext: CronicaContextoTemporalSchema.nullable(),
  checkpoint: z.object({ revisionId: z.string().uuid(), clientAt: z.number().int().nonnegative(), receivedAt: Instant }).strict().nullable(),
  capturePlace: CronicaLugarSchema.nullable(),
  reportedPlace: z.string().nullable(),
  reportedMoment: z.string().nullable(),
  durationSeconds: z.number().finite().nonnegative().nullable(),
  inputSource: z.enum(["texto", "microfono", "chrome_live_caption", "audio_archivo", "dialogo"]),
  semantics: z.literal("client_observations_and_testimony_not_verified_presence"),
}).strict();
export type CronicaEvidence = z.infer<typeof CronicaEvidenceSchema>;
type Identity = z.infer<typeof Identity>;
export type CronicaEvidenceInput = Identity & {
  capturedAt: string; eventTime: string | null; timeContext: CronicaEvidence["timeContext"];
  checkpoint: CronicaEvidence["checkpoint"]; capturePlace: CronicaEvidence["capturePlace"];
  durationSeconds: number | null; inputSource: CronicaEvidence["inputSource"]; originalText: string;
};
export const CronicaEvidenceEnvelopeSchema = z.object({
  version: z.literal(1), sha256: Sha, encrypted: z.string().refine(esTextoCifrado),
}).strict();
export type CronicaEvidenceEnvelope = z.infer<typeof CronicaEvidenceEnvelopeSchema>;

export function jsonCanonico(value: unknown): string {
  if (Array.isArray(value)) return "[" + value.map(jsonCanonico).join(",") + "]";
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    return "{" + Object.keys(record).filter(key => record[key] !== undefined).sort().map(key => JSON.stringify(key) + ":" + jsonCanonico(record[key])).join(",") + "}";
  }
  return JSON.stringify(value);
}
const digest = (text: string) => createHash("sha256").update(text, "utf8").digest("hex");

export function construirEvidenciaCronica(input: CronicaEvidenceInput): CronicaEvidence {
  const { originalText, ...data } = input;
  if (digest(originalText) !== data.sourceSha256) throw Error("cronica_evidencia_texto_no_coincide");
  const relato = analizarChecklistCronica(originalText, "", true, null);
  const track = (id: string) => relato.tracks.find(t => t.id === id && t.source === "relato")?.evidence ?? null;
  return CronicaEvidenceSchema.parse({
    ...data, capturedAt: new Date(data.capturedAt).toISOString(), schemaVersion: 1,
    reportedPlace: track("lugar"), reportedMoment: track("momento"),
    semantics: "client_observations_and_testimony_not_verified_presence",
  });
}

export function sellarEvidenciaCronica(input: CronicaEvidence): CronicaEvidenceEnvelope {
  const clear = jsonCanonico(CronicaEvidenceSchema.parse(input));
  return { version: 1, sha256: digest(clear), encrypted: cifrarTexto(clear) };
}

/** Internal server boundary only. Authenticate the owner before calling; never expose the
 * returned private evidence as a publication payload or generic MCP/telemetry metadata. */
export function leerEvidenciaCronica(envelope: unknown, expected: Identity): CronicaEvidence {
  const e = CronicaEvidenceEnvelopeSchema.parse(envelope);
  const clear = descifrarTexto(e.encrypted);
  if (digest(clear) !== e.sha256) throw Error("cronica_evidencia_sha_no_coincide");
  const evidence = CronicaEvidenceSchema.parse(JSON.parse(clear));
  for (const [key, value] of Object.entries(Identity.parse(expected))) {
    if (evidence[key as keyof Identity] !== value) throw Error("cronica_evidencia_identidad_no_coincide");
  }
  return evidence;
}
