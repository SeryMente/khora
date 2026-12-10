import { fetchStoredObject } from "./object-storage";
import { createHash } from "node:crypto";
// @l0 L0-002-R · @req FIX-DICTADO/D13
import { getDb } from "./neon";
import { descifrarBytes } from "./cripto";
import {
  transcribirAudioConGroq,
  unirDosTranscriptsConOverlapTemporal,
  type IntervaloTemporal,
} from "./transcribir";
import { evaluarCoberturaYReconciliar } from "../transcripcion/reconciliar";

export interface OpcionesTranscribirSesion {
  usuario: string;
  sessionId?: string | null;
  volcadoId?: string | null;
  previewText?: string | null;
}

export interface ResultadoTranscribirSesion {
  exito: boolean;
  textoAutoritativo: string;
  textoFinal: string;
  estadoTranscripcion: "completo" | "parcial" | "fallido";
  partesFallidas: number[];
  partesProcesadas: number;
  totalPartes: number;
  perdidaDetectada: boolean;
  motivoReconciliacion: string;
}

export interface ParteAudioDB {
  bytes?: number | null;
  sha256?: string | null;
  estado_verificacion?: string | null;
  part_index: number;
  blob_url: string;
  blob_path?: string | null;
  fuente_audio?: string | null;
  start_ms?: number | null;
  end_ms?: number | null;
}

export async function resolverPartesSesion(
  opciones: OpcionesTranscribirSesion
): Promise<ParteAudioDB[]> {
  const usuario = opciones.usuario;
  if (!usuario || usuario.trim() !== usuario) throw new Error("propietario_obligatorio");
  const db = getDb();
  const sessionId = opciones.sessionId?.trim() || null;
  const volcadoId = opciones.volcadoId?.trim() || null;

  if (!sessionId && !volcadoId) {
    throw new Error("Se requiere sessionId o volcadoId para re-transcribir la sesión");
  }

  // 1. Resolver partes desde dictado_audio_parte (ORDER BY part_index)
  let partes: ParteAudioDB[] = [];

  if (sessionId) {
    const res = await db.query(
      `SELECT p.part_index, p.blob_url, p.blob_path, p.start_ms, p.end_ms, p.fuente_audio, p.bytes, p.sha256, p.estado_verificacion
       FROM dictado_audio_parte p
       JOIN dictado_session s ON s.session_id=p.session_id
       LEFT JOIN volcado v ON v.id=s.volcado_id
       WHERE s.session_id=$1
         AND COALESCE(s.custodia_owner,s.checkpoint_usuario,v.usuario)=$2
         AND (s.custodia_owner IS NULL OR s.custodia_owner=$2)
         AND (s.checkpoint_usuario IS NULL OR s.checkpoint_usuario=$2)
         AND (v.id IS NULL OR v.usuario=$2)
         AND ($3::text IS NULL OR v.id::text=$3)
         AND NOT EXISTS (
           SELECT 1 FROM dictado_audio_parte q JOIN volcado w ON w.id=q.volcado_id
           WHERE q.session_id=s.session_id AND w.usuario IS DISTINCT FROM $2
         )
       ORDER BY p.part_index ASC`,
      [sessionId, usuario, volcadoId]
    );
    partes = res.rows.map((r) => ({
      part_index: Number(r.part_index),
      fuente_audio: r.fuente_audio,
      bytes: r.bytes == null ? null : Number(r.bytes),
      sha256: r.sha256 == null ? null : String(r.sha256).toLowerCase(),
      estado_verificacion: r.estado_verificacion ?? null,
      blob_url: String(r.blob_url),
      blob_path: r.blob_path ? String(r.blob_path) : null,
      start_ms: r.start_ms !== null ? Number(r.start_ms) : null,
      end_ms: r.end_ms !== null ? Number(r.end_ms) : null,
    }));
  }

  if (partes.length === 0 && volcadoId) {
    const resV = await db.query(
      `SELECT v.audio_partes, v.audio_url, v.session_id
       FROM volcado v
       WHERE v.id::text=$1 AND v.usuario=$2
         AND ($3::text IS NULL OR v.session_id=$3)
         AND NOT EXISTS (
           SELECT 1 FROM dictado_audio_parte q JOIN volcado linked ON linked.id=q.volcado_id
           WHERE linked.usuario IS DISTINCT FROM $2
             AND (q.session_id=v.session_id OR EXISTS (
               SELECT 1 FROM dictado_session reverse_session
               WHERE reverse_session.session_id=q.session_id AND reverse_session.volcado_id=v.id
             ))
         )
         AND NOT EXISTS (
           SELECT 1 FROM dictado_session s LEFT JOIN volcado w ON w.id=s.volcado_id
           WHERE (s.session_id=v.session_id OR s.volcado_id=v.id)
             AND (COALESCE(s.custodia_owner,s.checkpoint_usuario,w.usuario) IS DISTINCT FROM $2
               OR (s.custodia_owner IS NOT NULL AND s.custodia_owner<>$2)
               OR (s.checkpoint_usuario IS NOT NULL AND s.checkpoint_usuario<>$2)
               OR (w.id IS NOT NULL AND w.usuario IS DISTINCT FROM $2))
         )`,
      [volcadoId, usuario, sessionId]
    );
    if (resV.rows.length > 0) {
      const v = resV.rows[0];
      const audioPartesRaw = v.audio_partes;
      const audioUrlRaw = v.audio_url;

      if (Array.isArray(audioPartesRaw) && audioPartesRaw.length > 0) {
        partes = audioPartesRaw.map((p: any) => ({
          part_index: Number(p.parte || p.part_index || 1),
          fuente_audio: p.fuenteAudio || p.fuente_audio,
          blob_url: String(p.url || p.blob_url),
          start_ms: p.start_ms ? Number(p.start_ms) : null,
          end_ms: p.end_ms ? Number(p.end_ms) : null,
        }));
      } else if (audioUrlRaw) {
        partes = [{ part_index: 1, blob_url: String(audioUrlRaw) }];
      }
    }
  }

  return partes;
}

export type ResultadoParteSesion =
  | { ok: true; partIndex: number; texto: string; intervalo: IntervaloTemporal }
  | { ok: false; partIndex: number };
export type DependenciasParteSesion = { read: typeof fetchStoredObject; transcribe: typeof transcribirAudioConGroq };
type OpcionesParteSesion = { strict?: boolean; signal?: AbortSignal; beforeProvider?: () => Promise<void>; model?: string };
const defaultDeps: DependenciasParteSesion = {read:fetchStoredObject,transcribe:transcribirAudioConGroq};

export async function transcribirParteSesion(
  parte: ParteAudioDB, opciones: OpcionesParteSesion = {}, deps: DependenciasParteSesion = defaultDeps
): Promise<ResultadoParteSesion> {
  const failed:ResultadoParteSesion={ok:false,partIndex:parte.part_index};
  try {
    opciones.signal?.throwIfAborted();
    const respBlob = await deps.read(parte.blob_url,opciones.signal?{signal:opciones.signal}:undefined);
    if (!respBlob.ok) {
      if(opciones.strict)throw Error("transcripcion_almacen_inaccesible");
      return failed;
    }
    const bufferCifrado=Buffer.from(await respBlob.arrayBuffer());
    const bufferDescifrado=descifrarBytes(bufferCifrado);
    opciones.signal?.throwIfAborted();
    if(opciones.strict&&(
      bufferDescifrado.length!==parte.bytes||createHash("sha256").update(bufferDescifrado).digest("hex")!==parte.sha256
    ))throw Error("transcripcion_fuente_integridad");
    if (bufferDescifrado.length === 0) return failed;
    if(opciones.beforeProvider)await opciones.beforeProvider();
    opciones.signal?.throwIfAborted();
    const extension = parte.blob_path?.match(/\.([a-z0-9]+)\.khc$/i)?.[1] || "webm";
    const resGroq=await deps.transcribe(bufferDescifrado,
      "dictado-parte-"+parte.part_index+"."+extension,
      {verboseJson:true,...(opciones.model?{model:opciones.model}:{}),...(opciones.signal?{signal:opciones.signal}:{})});
    opciones.signal?.throwIfAborted();
    if(!resGroq.exito||!resGroq.texto.trim())return failed;
    return {ok:true,partIndex:parte.part_index,texto:resGroq.texto.trim(),intervalo:{
      start_ms:parte.start_ms??(parte.part_index-1)*45000,
      end_ms:parte.end_ms??parte.part_index*45000
    }};
  }catch(error){
    if(opciones.strict)throw error;
    return failed;
  }
}

export function componerResultadoSesion(partes:ParteAudioDB[],resultados:ResultadoParteSesion[],previewText:string):ResultadoTranscribirSesion {
  if (partes.length === 0) {
    return {
      exito: false,
      textoAutoritativo: "",
      textoFinal: previewText,
      estadoTranscripcion: "fallido",
      partesFallidas: [],
      partesProcesadas: 0,
      totalPartes: 0,
      perdidaDetectada: false,
      motivoReconciliacion: "No se encontraron partes de audio para la sesión o volcado especificado.",
    };
  }

  if(resultados.length!==partes.length||resultados.some((r,i)=>r.partIndex!==partes[i].part_index))throw Error("transcripcion_recibos_incoherentes");
  const partesExitosas=resultados.filter((r):r is Extract<ResultadoParteSesion,{ok:true}>=>r.ok);
  const partesFallidas=resultados.filter(r=>!r.ok).map(r=>r.partIndex);

  // 3. Fundir SOLO las partes exitosas con unirDosTranscriptsConOverlapTemporal (sin marcadores de relleno)
  let textoAutoritativo = "";
  for (let i = 0; i < partesExitosas.length; i++) {
    const item = partesExitosas[i];
    if (i === 0) {
      textoAutoritativo = item.texto;
    } else {
      const prev = partesExitosas[i - 1];
      textoAutoritativo = unirDosTranscriptsConOverlapTemporal(
        textoAutoritativo,
        item.texto,
        prev.intervalo,
        item.intervalo
      );
    }
  }

  // 4. Derivar estadoTranscripcion + Reconciliar contra previewText con el guardián D12
  const totalPartes = partes.length;
  const partesProcesadas = partesExitosas.length;
  const fallos = partesFallidas.length;

  const estadoTranscripcion: "completo" | "parcial" | "fallido" =
    fallos === 0
      ? "completo"
      : partesProcesadas > 0
      ? "parcial"
      : "fallido";

  const evaluacion = evaluarCoberturaYReconciliar(previewText, textoAutoritativo);

  return {
    exito: partesProcesadas > 0,
    textoAutoritativo,
    textoFinal: evaluacion.textoResultado,
    estadoTranscripcion,
    partesFallidas,
    partesProcesadas,
    totalPartes,
    perdidaDetectada: evaluacion.perdidaDetectada,
    motivoReconciliacion: evaluacion.motivo,
  };
}

export async function transcribirSesion(opciones:OpcionesTranscribirSesion,deps?:DependenciasParteSesion):Promise<ResultadoTranscribirSesion>{
 const partes=await resolverPartesSesion(opciones);
 if(new Set(partes.map(p=>p.fuente_audio).filter(Boolean)).size>1)throw Error("dialogo_usa_transcripcion_por_fuentes_no_dictado_mono");
 const resultados:ResultadoParteSesion[]=[];
 for(const parte of partes)resultados.push(await transcribirParteSesion(parte,{},deps));
 return componerResultadoSesion(partes,resultados,opciones.previewText?.trim()||"");
}
