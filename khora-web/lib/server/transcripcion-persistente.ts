import { createHash } from "node:crypto";
import { getDb } from "./neon";
import { obtenerGlosario } from "./pulido";
import { resolveTranscriptionAttempt, readTranscriptionAttempt, readOperation, advanceOperation, completedOperationReceipts } from "./custodia-operacion";
import { resolverPartesSesion, transcribirParteSesion, componerResultadoSesion, type ParteAudioDB, type ResultadoParteSesion, type DependenciasParteSesion, type ResultadoTranscribirSesion } from "./transcribirSesion";

type Request={usuario:string;sessionId:string;attemptId:string;expectedOperationId?:string;retryFrom?:string;previewText?:string|null;includeResult?:boolean};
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
async function context(req:Request){
 if(!req.usuario||!req.sessionId||!uuid.test(req.attemptId))throw Error("transcripcion_solicitud_invalida");
 const options={usuario:req.usuario,sessionId:req.sessionId};
 const parts=await resolverPartesSesion(options);
 const fixedModel=model();
 const revisionFor=(p:ParteAudioDB[])=>sha(JSON.stringify(["stt-session-v1",fixedModel,Object.entries(obtenerGlosario()),verifiedManifest(p)]));
 const sourceRevision=revisionFor(parts);
 const current=async()=>{
  if(model()!==fixedModel)return false;
  try{return revisionFor(await resolverPartesSesion(options))===sourceRevision;}catch{return false;}
 };
 const assertCurrent=async()=>{if(!await current())throw Error("operacion_fuente_cambiada");};
 return {parts,fixedModel,sourceRevision,current,assertCurrent,db:getDb()};
}
/** One part per advance. Historical internal callers retain their result shape;
 * the versioned HTTP protocol requests only progress. */
export async function avanzarTranscripcionPersistente(req:Request,deps?:DependenciasParteSesion):Promise<Progress>{
 const {parts,fixedModel,sourceRevision,current,assertCurrent,db}=await context(req);
 const attempt=await resolveTranscriptionAttempt(db,{...req,sourceRevision,total:parts.length});
 const op=attempt.op,revision=op.revision;
 const state=await advanceOperation(db,op,current,async unit=>{
  const signal=AbortSignal.timeout(45000);
  return transcribirParteSesion(parts[unit],{strict:true,signal,beforeProvider:assertCurrent,model:fixedModel},deps);
 });
 if(state.estado==="revocada")throw Error("operacion_revocada");
 const progress:Progress={operationId:op.id,revision,attemptId:attempt.attemptId,sourceRevision,next:state.next,total:state.total,estado:state.estado};
 if(state.estado==="completa"&&req.includeResult!==false){
  const receipts=await completedOperationReceipts<ResultadoParteSesion>(db,op);
  await assertCurrent();
  progress.resultado=componerResultadoSesion(parts,receipts,req.previewText?.trim()||"");
 }
 return progress;
}

/** Exact final read: no ensure, no claim, no retry or provider call. */
export async function consultarTranscripcionPersistente(req:Request&{expectedOperationId:string}){
 const {parts,sourceRevision,assertCurrent,db}=await context(req);
 const attempt=await readTranscriptionAttempt(db,{...req,sourceRevision,total:parts.length});
 const op=attempt.op,state=await readOperation(db,op);
 if(state.estado==="revocada")throw Error("operacion_revocada");
 if(state.estado!=="completa")throw Error("operacion_incompleta");
 const receipts=await completedOperationReceipts<ResultadoParteSesion>(db,op);
 await assertCurrent();
 const resultado=componerResultadoSesion(parts,receipts,req.previewText?.trim()||"");
 if((await readOperation(db,op)).estado!=="completa")throw Error("operacion_revocada");
 return {operationId:op.id,sourceRevision,total:op.total,resultado};
}
