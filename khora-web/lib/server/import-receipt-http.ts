import { approvedResumeOrigin } from "../transcripcion/durable-protocol";
import { MAX_IMPORTED_AUDIO_BYTES } from "./importedAudio";
import type { recoverImportReceipt } from "./import-receipt";
import { receiptSignal,checkReceiptBudget,withinReceiptBudget } from "./import-receipt-budget";
type Recover=(req:Parameters<typeof recoverImportReceipt>[0],signal:AbortSignal)=>ReturnType<typeof recoverImportReceipt>;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const hash=/^[a-f0-9]{64}$/;
const headers={"Cache-Control":"private, no-store","Vary":"Origin","X-Content-Type-Options":"nosniff"};
const reply=(data:unknown,status:number)=>Response.json(data,{status,headers});
async function packet(req:Request,signal:AbortSignal):Promise<{sessionId:string;bytes:number;sha256:string;originalName:string}|null>{
 if(!/^application\/json(?:\s*;.*)?$/i.test(req.headers.get("Content-Type")||"")||!req.body)return null;
 const limit=8192,declared=req.headers.get("Content-Length");
 if(declared!==null&&(!/^\d+$/.test(declared)||Number(declared)>limit))return null;
 const reader=req.body.getReader(),buffer=new Uint8Array(limit);let n=0;
 try{
  for(;;){const {done,value}=await withinReceiptBudget(signal,()=>reader.read());if(done)break;if(n+value.length>limit){void reader.cancel().catch(()=>undefined);return null;}buffer.set(value,n);n+=value.length;}
  const o=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(buffer.subarray(0,n)));
  if(!o||typeof o!=="object"||Array.isArray(o)||Object.keys(o).sort().join(",")!=="bytes,originalName,sessionId,sha256"||
   typeof o.sessionId!=="string"||!uuid.test(o.sessionId)||!Number.isSafeInteger(o.bytes)||o.bytes<=0||o.bytes>MAX_IMPORTED_AUDIO_BYTES||
   typeof o.sha256!=="string"||!hash.test(o.sha256)||typeof o.originalName!=="string"||!o.originalName||o.originalName.trim()!==o.originalName||o.originalName.length>1024||/[\u0000-\u001f\u007f]/.test(o.originalName))return null;
  return {sessionId:o.sessionId,bytes:o.bytes,sha256:o.sha256,originalName:o.originalName};
 }catch{void reader.cancel().catch(()=>undefined);return null;}finally{reader.releaseLock();}
}
/** Uses the same approved HTTPS origin as resumable transcription. Only the
 * authenticated session supplies owner identity. No credentials or staging key
 * in this packet; no call to the processing route or provider STT. */
export async function handleImportReceipt(req:Request,usuario:string|undefined,configuredOrigin:string|undefined,recover:Recover,parent?:AbortSignal):Promise<Response>{
 const signal=receiptSignal(parent??req.signal);
 if(!usuario)return reply({detail:"no autenticado"},401);
 if(req.method!=="POST")return reply({detail:"Método no admitido"},405);
 const origin=approvedResumeOrigin(configuredOrigin);
 if(!origin)return reply({detail:"Recuperación de recibo no habilitada"},503);
 const site=req.headers.get("Sec-Fetch-Site");
 if(new URL(req.url).origin!==origin||req.headers.get("Origin")!==origin||(site!==null&&site!=="same-origin"))return reply({detail:"Origen no autorizado"},403);
 try{
  checkReceiptBudget(signal);
  const p=await packet(req,signal);
  checkReceiptBudget(signal);
  if(!p)return reply({detail:"Solicitud de recibo inválida"},400);
  const r=await withinReceiptBudget(signal,()=>recover({...p,usuario},signal));
  checkReceiptBudget(signal);
  if(r.verificado!==true||r.recuperado!==true||r.sessionId!==p.sessionId||r.audioBytes!==p.bytes||r.sha256!==p.sha256||r.originalName!==p.originalName||!r.audioUrl||!r.mimeType||r.estado!=="audio_almacenado")return reply({detail:"Recibo no confirmado"},502);
  return reply(r,200);
 }catch(e){
  const code=e instanceof Error?e.message:"";
  if(code==="receipt_deadline")return reply({detail:"Recibo pendiente de verificación; se conserva el original"},503);
  if(code==="receipt_not_confirmed")return reply({detail:"Recibo no disponible"},404);
  if(code==="receipt_request_invalid")return reply({detail:"Solicitud de recibo inválida"},400);
  if(code==="receipt_source_changed")return reply({detail:"La fuente cambió; no se confirma el recibo"},409);
  return reply({detail:"No se pudo verificar el original; se conserva la captura"},502);
 }
}
