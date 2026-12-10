import { RESUME_HEADER,RESUME_VERSION,SESSION_HEADER,OP_HEADER,SOURCE_HEADER,parseResumePacket,isResumeProgress,isFinalTranscription } from "../transcripcion/durable-protocol";
import type { avanzarTranscripcionPersistente, consultarTranscripcionPersistente } from "./transcripcion-persistente";
type Deps={advance:typeof avanzarTranscripcionPersistente;result:typeof consultarTranscripcionPersistente};
function headers(extra?:HeadersInit){
 const h=new Headers(extra);h.set("Cache-Control","private, no-store");h.set("Vary","Origin, "+RESUME_HEADER);h.set(RESUME_HEADER,RESUME_VERSION);return h;
}
function reply(body:unknown,status:number,extra?:HeadersInit){return Response.json(body,{status,headers:headers(extra)});}
function origin(raw:string|undefined):string|null{
 if(!raw)return null;
 try{const u=new URL(raw);return u.protocol==="https:"&&!u.username&&!u.password&&!u.search&&!u.hash&&u.pathname==="/"&&u.origin===raw?u.origin:null;}catch{return null;}
}
export function wantsDurableTranscription(req:Request,body:unknown):boolean{
 return req.headers.has(RESUME_HEADER)||!!(body&&typeof body==="object"&&Object.hasOwn(body,"khoraTranscription"));
}
/** Explicit exact HTTPS origin gates activation. No inferred host, forwarded
 * headers or caller-supplied identity. Never fall through to the legacy POST. */
export async function handleDurableTranscription(req:Request,body:unknown,usuario:string|undefined,configuredOrigin:string|undefined,deps:Deps):Promise<Response>{
 if(!usuario)return reply({detail:"no autenticado"},401);
 if(req.method!=="POST")return reply({detail:"Método no admitido"},405);
 if(req.headers.get(RESUME_HEADER)!==RESUME_VERSION)return reply({detail:"Protocolo de transcripción no admitido"},400);
 const approved=origin(configuredOrigin);
 if(!approved)return reply({detail:"Transcripción reanudable no habilitada"},503);
 const site=req.headers.get("Sec-Fetch-Site");
 if(new URL(req.url).origin!==approved||req.headers.get("Origin")!==approved||(site!==null&&site!=="same-origin"))return reply({detail:"Origen no autorizado"},403);
 const packet=parseResumePacket(body);
 if(!packet)return reply({detail:"Solicitud de transcripción inválida"},400);
 try{
  if(packet.action==="advance"){
   const p=await deps.advance({usuario,sessionId:packet.sessionId,attemptId:packet.attemptId,expectedOperationId:packet.expectedOperationId,retryFrom:packet.retryFrom,includeResult:false});
   const progress={sessionId:packet.sessionId,operationId:p.operationId,sourceRevision:p.sourceRevision,attemptId:p.attemptId,next:p.next,total:p.total,estado:p.estado};
   if(!isResumeProgress(progress)||(packet.expectedOperationId&&packet.expectedOperationId!==progress.operationId))return reply({detail:"Recibo de avance incoherente"},502);
   return reply(progress,202,{"Retry-After":progress.estado==="procesando"?"2":"1"});
  }
  const p=await deps.result({usuario,sessionId:packet.sessionId,attemptId:packet.attemptId,expectedOperationId:packet.expectedOperationId,previewText:packet.previewText});
  if(p.operationId!==packet.expectedOperationId||!isFinalTranscription(p.resultado)||p.resultado.totalPartes!==p.total)return reply({detail:"Resultado de transcripción incoherente"},502);
  return reply(p.resultado,200,{[SESSION_HEADER]:packet.sessionId,[OP_HEADER]:p.operationId,[SOURCE_HEADER]:p.sourceRevision});
 }catch(error){
  const code=error instanceof Error?error.message:"";
  if(["transcripcion_fuente_no_disponible","operacion_no_encontrada"].includes(code))return reply({detail:"Sesión no disponible"},404);
  if(["transcripcion_revision_cambiada","operacion_fuente_cambiada","operacion_revocada","transcripcion_reintento_no_autorizado","transcripcion_reintento_incoherente","transcripcion_fuente_no_verificada","transcripcion_fuente_integridad","transcripcion_intento_incoherente","dialogo_usa_transcripcion_por_fuentes_no_dictado_mono","operacion_incompleta"].includes(code))return reply({detail:"La sesión o el intento no admite esta operación. Se conserva el original."},409);
  if(code==="operacion_lease_perdido"||code==="transcripcion_almacen_inaccesible")return reply({detail:"Trabajo temporalmente no disponible; puede reanudarse."},503,{"Retry-After":"2"});
  return reply({detail:"Fallo de transcripción; el original permanece almacenado."},500);
 }
}
