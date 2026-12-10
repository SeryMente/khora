import { RESUME_HEADER,RESUME_VERSION,SESSION_HEADER,OP_HEADER,SOURCE_HEADER,attemptKey,hash64,sessionKey,isResumeProgress,isFinalTranscription,type ResumePacket,type ResumeProgress,type FinalTranscription } from "../transcripcion/durable-protocol";
type FetchLike=(input:RequestInfo|URL,init?:RequestInit)=>Promise<Response>;
type Options={signal?:AbortSignal;isCurrent?:()=>boolean;attemptId?:string;retryFrom?:string;expectedOperationId?:string;fetchImpl?:FetchLike;delay?:(ms:number,signal?:AbortSignal)=>Promise<void>};
export type ResumedTranscription={ok:true;status:200;data:FinalTranscription;operationId:string;sourceRevision:string}|{ok:false;status:number;data:{detail:string}};
const fail=(status:number,detail:string):ResumedTranscription=>({ok:false,status,data:{detail}});
function wait(ms:number,signal?:AbortSignal):Promise<void>{
 return new Promise((resolve,reject)=>{
  if(signal?.aborted){reject(signal.reason);return;}
  const abort=()=>{clearTimeout(timer);reject(signal?.reason);};
  const timer=setTimeout(()=>{signal?.removeEventListener("abort",abort);resolve();},ms);
  signal?.addEventListener("abort",abort,{once:true});
 });
}
/** Explicit opt-in only. Existing callers retain their synchronous API until
 * runtime, retention and UX activation gates pass. No automatic legacy POST. */
export async function transcribeStoredSessionResumable(sessionId:string,previewText:string,options:Options={}):Promise<ResumedTranscription>{
 const attemptId=options.attemptId??crypto.randomUUID();
 if(!sessionKey(sessionId)||!attemptKey(attemptId)||(options.retryFrom!==undefined&&!hash64(options.retryFrom))||
  (options.expectedOperationId!==undefined&&!hash64(options.expectedOperationId))||
  (options.retryFrom!==undefined&&options.expectedOperationId!==undefined))return fail(400,"Solicitud inválida");
 const fetchImpl=options.fetchImpl??fetch,delay=options.delay??wait;
 const current=()=>!options.signal?.aborted&&(options.isCurrent?.()??true);
 let operationId=options.expectedOperationId,sourceRevision:string|undefined,last:ResumeProgress|undefined,noProgress=0;
 const call=async(packet:ResumePacket):Promise<{response:Response;data:unknown}|ResumedTranscription>=>{
  for(let i=0;i<3;i++){
   if(!current())return fail(409,"Sesión cambiada o transcripción cancelada; se conserva el original.");
   let response:Response;
   try{response=await fetchImpl("/api/transcribir/sesion",{method:"POST",headers:{"Content-Type":"application/json",[RESUME_HEADER]:RESUME_VERSION},
    body:JSON.stringify({khoraTranscription:packet}),credentials:"same-origin",cache:"no-store",redirect:"error",signal:options.signal});}
   catch{if(!current())return fail(409,"Sesión cambiada o transcripción cancelada.");if(i===2)return fail(503,"Conexión interrumpida; puede reanudarse sin perder el original.");await delay(1000*(i+1),options.signal);continue;}
   if(!current())return fail(409,"Sesión cambiada o transcripción cancelada.");
   if(response.headers.get(RESUME_HEADER)!==RESUME_VERSION)return fail(response.ok?502:response.status,"El servidor no confirmó el protocolo reanudable; no se ejecutará una retranscripción antigua.");
   if([429,502,503,504].includes(response.status)&&i<2){
    const retry=response.headers.get("Retry-After"),seconds=retry!==null&&/^\d+$/.test(retry)?Number(retry):NaN;
    const ms=Number.isFinite(seconds)?seconds*1000:retry?Math.max(0,Date.parse(retry)-Date.now()):1000*(i+1);
    if(!Number.isFinite(ms)||ms>120000)return fail(response.status,"El servidor solicita una espera prolongada; reanude después.");
    await delay(Math.max(1000*(i+1),ms),options.signal);continue;
   }
   let data:unknown;
   try{data=await response.json();}catch{return fail(response.ok?502:response.status,"Respuesta de transcripción no verificable.");}
   if(!current())return fail(409,"Sesión cambiada o transcripción cancelada.");
   return {response,data};
  }
  return fail(503,"Transcripción temporalmente no disponible.");
 };
 try{
  while(current()){
   const packet:ResumePacket={action:"advance",sessionId,attemptId,...(operationId?{expectedOperationId:operationId}:options.retryFrom?{retryFrom:options.retryFrom}:{})};
   const r=await call(packet);if("ok" in r)return r;
   if(r.response.status!==202)return fail(r.response.ok?502:r.response.status,"No se confirmó el avance; el original se conserva.");
   const p=r.data;
   if(!isResumeProgress(p)||p.sessionId!==sessionId||(operationId!==undefined&&p.operationId!==operationId)||
    (sourceRevision!==undefined&&p.sourceRevision!==sourceRevision)||(last&&(p.total!==last.total||p.attemptId!==last.attemptId||p.next<last.next)))return fail(502,"Recibo de avance incoherente.");
   operationId=p.operationId;sourceRevision=p.sourceRevision;
   if(p.estado==="completa"){
    const final=await call({action:"result",sessionId,attemptId,expectedOperationId:operationId,previewText});
    if("ok" in final)return final;
    if(final.response.status!==200||final.response.headers.get(SESSION_HEADER)!==sessionId||final.response.headers.get(OP_HEADER)!==operationId||
     final.response.headers.get(SOURCE_HEADER)!==sourceRevision||!isFinalTranscription(final.data)||final.data.totalPartes!==p.total)
      return fail(final.response.ok?502:final.response.status,"Resultado final no verificado; se conserva la vista preliminar.");
    if(!current())return fail(409,"Sesión cambiada o transcripción cancelada.");
    return {ok:true,status:200,data:final.data,operationId,sourceRevision};
   }
   noProgress=last&&p.next===last.next?noProgress+1:0;
   if(noProgress>=60)return fail(503,"El trabajo permanece en curso; puede reanudarse.");
   last=p;
   if(p.estado==="procesando"||noProgress>0)await delay(2000,options.signal);
  }
  return fail(409,"Sesión cambiada o transcripción cancelada.");
 }catch{return fail(current()?503:409,"La transcripción no se confirmó; se conserva el original.");}
}
