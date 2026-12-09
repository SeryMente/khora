/** Contract shared by browser, server, tests and future agents. See docs/CUSTODIA-DICTADOS.md. */
export const CHECKPOINT_IDLE_MS = 1500;
export const CHECKPOINT_MAX_MS = 10000;
export const AUDIO_CHECKPOINT_MS = 5000;
export const LOCAL_CHECKPOINT_MS = 250;
/** Modality is independent of the physical input source. */
export const MODOS_INGRESO = ["dictado", "cronica", "verbatim_ocp"] as const;
export type ModoIngreso = typeof MODOS_INGRESO[number];
export const ORIGEN_VERBATIM_OCP = "web:ingreso:verbatim-ocp";
export const ETIQUETA_VERBATIM_OCP = "Verbatim OCP";
export const ETIQUETAS_MODALIDAD: Record<ModoIngreso, string> = {
  dictado: "Dictado", cronica: "Crónica", verbatim_ocp: ETIQUETA_VERBATIM_OCP,
};
/** Never infer an archived record's modality from its physical source. */
export function leerModalidadIngreso(value: unknown): ModoIngreso | null {
  return value === "dictado" || value === "cronica" || value === "verbatim_ocp" ? value : null;
}
export function etiquetaModalidadIngreso(value: unknown): string {
  const mode = leerModalidadIngreso(value);
  return mode === null ? "Sin clasificar" : ETIQUETAS_MODALIDAD[mode];
}
export function normalizarModoIngreso(value: unknown): ModoIngreso {
  return value === "cronica" || value === "verbatim_ocp" ? value : "dictado";
}
export type FuenteCaptura = "texto" | "microfono" | "chrome_live_caption" | "audio_archivo" | "dialogo";
export type CapturaSnapshot = {
  sessionId: string; revisionId: string; clientAt: number; texto: string;
  parcial: string; titulo: string; fuenteEntrada: FuenteCaptura;
  duracionSeg: number; audioPartes: unknown[];
  dialogo?: import("../dialogo/contrato").ManifiestoDialogo;
  corteAudio?: { hastaParte: number; finMs: number };
  recuperadaDe?: { sessionId: string; revisionId: string };
  /** Modality and optional Crónica metadata; encrypted in the same snapshot. */
  mode?: ModoIngreso;
  autoPublish?: boolean;
  publicationContract?: import("../cronica/publicacion").PersonalPublicationContract;
  publicationIntentId?: string;
  eventTime?: string | null;
  capturedAt?: string;
  cronicaLugar?: import("../cronica/lugar").CronicaLugar;
  cronicaContextoTemporal?: import("../cronica/contexto-temporal").CronicaContextoTemporal;
};
export function nuevaRevision(): Pick<CapturaSnapshot, "revisionId" | "clientAt"> {
  return { revisionId: crypto.randomUUID(), clientAt: Date.now() };
}
export function textoRecuperable(s: Pick<CapturaSnapshot, "texto" | "parcial">): string {
  return s.texto + (s.parcial ? (s.texto ? "\n\n" : "") + s.parcial : "");
}
