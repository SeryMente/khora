import { createHash } from "node:crypto";
import { getDb } from "./neon";
import { obtenerGlosario } from "./pulido";
import { resolveTranscriptionAttempt, advanceOperation, completedOperationReceipts } from "./custodia-operacion";
import { resolverPartesSesion, transcribirParteSesion, componerResultadoSesion, type ParteAudioDB, type ResultadoParteSesion, type DependenciasParteSesion, type ResultadoTranscribirSesion } from "./transcribirSesion";

type Request={usuario:string;sessionId:string;attemptId:string;expectedOperationId?:string;retryFrom?:string;previewText?:string|null};
type Progress={operationId:string;revision:string;attemptId:string;sourceRevision:string;next:number;total:number;estado:"pendiente"|"procesando"|"completa"|"revocada";resultado?:ResultadoTranscribirSesion};
const sha=(s:string)=>createHash("sha256").update(s,"utf8").digest("hex");
const model=()=>process.env.GROQ_WHISPER_MODEL??process.env.GROQ_STT_MODEL??"whisper-large-v3";
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function verifiedManifest(parts:ParteAudioDB[]){
 if(!parts.length)throw Error("transcripcion_fuente_no_disponible");
 let prev=-1;
 for(const p of parts){
  if(!Number.isInteger(p.part_index)||p.part_index<=prev||!p.blob_url||!Number.isSafeInteger(p.bytes)||Number(p.bytes)<=0||
  !/^[a-f0-9]{64}$/.test(p.sha256??"")||p.estado_verificacion!=="verificado"||
  (p.start_ms!=null&&!Number.isFinite(p.start_ms))||(p.end_ms!=null&&!Number.isFinite(p.end_ms)))throw Error("transcripcion_fuente_no_verificada");
  prev=p.part_index;
 }
 if(new Set(parts.map(p=>p.fuente_audio).filter(Boolean)).size>1)throw Error("dialogo_usa_transcripcion_por_fuentes_no_dictado_mono");
 return parts.map(p=>[p.part_index,p.blob_url,p.blob_path??null,p.fuente_audio??null,p.start_ms??null,p.end_ms??null,p.bytes,p.sha256,p.estado_verificacion]);
}
/** Internal worker; no HTTP handler is activated until negotiation, retry and
 * lifecycle are certified. An explicit new attempt differs from resuming the
 * same one. The server resolves the same attempt across authorized runtimes.
 * At most one source part per invocation. Source originals are read-only. */
export async function avanzarTranscripcionPersistente(req:Request,deps?:DependenciasParteSesion):Promise<Progress>{
 if(!req.usuario||!req.sessionId||!uuid.test(req.attemptId))throw Error("transcripcion_solicitud_invalida");
 const options={usuario:req.usuario,sessionId:req.sessionId};
 const parts=await resolverPartesSesion(options);
 const fixedModel=model();
 const revisionFor=(p:ParteAudioDB[])=>sha(JSON.stringify(["stt-session-v1",fixedModel,Object.entries(obtenerGlosario()),verifiedManifest(p)]));
 const sourceRevision=revisionFor(parts);
 const db=getDb();
 const attempt=await resolveTranscriptionAttempt(db,{...req,sourceRevision,total:parts.length});
 const op=attempt.op,revision=op.revision;
 const current=async()=>{
  if(model()!==fixedModel)return false;
  try{return revisionFor(await resolverPartesSesion(options))===sourceRevision;}catch{return false;}
 };
 const assertCurrent=async()=>{if(!await current())throw Error("operacion_fuente_cambiada");};
 const state=await advanceOperation(db,op,current,async unit=>{
  const signal=AbortSignal.timeout(50000);
  return transcribirParteSesion(parts[unit],{strict:true,signal,beforeProvider:assertCurrent,model:fixedModel},deps);
 });
 if(state.estado==="revocada")throw Error("operacion_revocada");
 const progress:Progress={operationId:op.id,revision,attemptId:attempt.attemptId,sourceRevision,next:state.next,total:state.total,estado:state.estado};
 if(state.estado==="completa"){
  const receipts=await completedOperationReceipts<ResultadoParteSesion>(db,op);
  await assertCurrent();
  progress.resultado=componerResultadoSesion(parts,receipts,req.previewText?.trim()||"");
 }
 return progress;
}
