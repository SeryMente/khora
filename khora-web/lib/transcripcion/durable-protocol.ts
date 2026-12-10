/** Nested v1 packet cannot be interpreted by a v0 session handler. */
export const RESUME_HEADER="X-Khora-Transcription-Protocol";
export const RESUME_VERSION="durable-v1";
export const SESSION_HEADER="X-Khora-Transcription-Session";
export const OP_HEADER="X-Khora-Transcription-Operation";
export const SOURCE_HEADER="X-Khora-Transcription-Source";
export const hash64=(x:unknown):x is string=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
export const sessionKey=(x:unknown):x is string=>typeof x==="string"&&/^[A-Za-z0-9._:-]{1,200}$/.test(x);
export const attemptKey=(x:unknown):x is string=>typeof x==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(x);
export type ResumePacket={action:"advance";sessionId:string;attemptId:string;expectedOperationId?:string;retryFrom?:string}|
 {action:"result";sessionId:string;attemptId:string;expectedOperationId:string;previewText:string};
export type ResumeProgress={sessionId:string;operationId:string;sourceRevision:string;attemptId:string;next:number;total:number;estado:"pendiente"|"procesando"|"completa"};
export type FinalTranscription={exito:boolean;textoAutoritativo:string;textoFinal:string;estadoTranscripcion:"completo"|"parcial"|"fallido";partesFallidas:number[];partesProcesadas:number;totalPartes:number;perdidaDetectada:boolean;motivoReconciliacion:string};
const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==="object"&&!Array.isArray(v);
export function parseResumePacket(body:unknown):ResumePacket|null{
 if(!object(body)||Object.keys(body).length!==1||!object(body.khoraTranscription))return null;
 const v=body.khoraTranscription;
 if(!sessionKey(v.sessionId)||!attemptKey(v.attemptId))return null;
 const keys=Object.keys(v);
 if(v.action==="advance"){
  if(keys.some(k=>!["action","sessionId","attemptId","expectedOperationId","retryFrom"].includes(k))||
   (v.expectedOperationId!==undefined&&!hash64(v.expectedOperationId))||
   (v.retryFrom!==undefined&&!hash64(v.retryFrom))||
   (v.expectedOperationId!==undefined&&v.retryFrom!==undefined))return null;
  return {action:"advance",sessionId:v.sessionId,attemptId:v.attemptId,
   ...(v.expectedOperationId!==undefined?{expectedOperationId:v.expectedOperationId as string}:{}),
   ...(v.retryFrom!==undefined?{retryFrom:v.retryFrom as string}:{})};
 }
 if(v.action==="result"&&keys.length===5&&keys.every(k=>["action","sessionId","attemptId","expectedOperationId","previewText"].includes(k))&&hash64(v.expectedOperationId)&&typeof v.previewText==="string"){
  return {action:"result",sessionId:v.sessionId,attemptId:v.attemptId,expectedOperationId:v.expectedOperationId,previewText:v.previewText};
 }
 return null;
}
export function isResumeProgress(v:unknown):v is ResumeProgress{
 if(!object(v))return false;
 return Object.keys(v).length===7&&sessionKey(v.sessionId)&&hash64(v.operationId)&&hash64(v.sourceRevision)&&attemptKey(v.attemptId)&&
  Number.isSafeInteger(v.next)&&Number.isSafeInteger(v.total)&&Number(v.total)>0&&Number(v.next)>=0&&Number(v.next)<=Number(v.total)&&
  (v.estado==="completa"?v.next===v.total:((v.estado==="pendiente"||v.estado==="procesando")&&Number(v.next)<Number(v.total)));
}
export function isFinalTranscription(v:unknown):v is FinalTranscription{
 if(!object(v)||typeof v.exito!=="boolean"||typeof v.textoAutoritativo!=="string"||typeof v.textoFinal!=="string"||
  typeof v.perdidaDetectada!=="boolean"||typeof v.motivoReconciliacion!=="string"||!Array.isArray(v.partesFallidas)||
  !v.partesFallidas.every(x=>Number.isSafeInteger(x)&&x>=0)||new Set(v.partesFallidas).size!==v.partesFallidas.length||
  !Number.isSafeInteger(v.partesProcesadas)||!Number.isSafeInteger(v.totalPartes)||Number(v.totalPartes)<=0||
  Number(v.partesProcesadas)<0||Number(v.partesProcesadas)+v.partesFallidas.length!==v.totalPartes||
  v.exito!==(Number(v.partesProcesadas)>0))return false;
 return v.estadoTranscripcion===(v.partesFallidas.length===0?"completo":v.exito?"parcial":"fallido");
}

/** One server-owned setting, no client-side environment substitution. */
export type ResumeGate={mode:"legacy"}|{mode:"blocked"}|{mode:"enabled";origin:string};
export function approvedResumeOrigin(raw:string|undefined):string|null{
 if(!raw)return null;
 try{const u=new URL(raw);return u.protocol==="https:"&&!u.username&&!u.password&&!u.search&&!u.hash&&u.pathname==="/"&&u.origin===raw?u.origin:null;}catch{return null;}
}
export function resolveResumeGate(raw:string|undefined):ResumeGate{
 if(raw===undefined||raw==="")return {mode:"legacy"};
 const origin=approvedResumeOrigin(raw);
 return origin?{mode:"enabled",origin}:{mode:"blocked"};
}
