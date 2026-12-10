import { transcribeStoredSession,type BoundTranscriptionResult } from "./authoritative-transcription";
import { stagingTransportVersion,stagingChunkBytes } from "../audio/staging-transport";
export const MAX_IMPORT_AUDIO_BYTES = 24 * 1024 * 1024;
const ALLOWED_EXTENSIONS = new Set(["mp3", "m4a", "mp4", "wav", "webm", "ogg", "flac"]);
function bytesToBase64(bytes:Uint8Array):string{let binary="";for(const byte of bytes)binary+=String.fromCharCode(byte);return btoa(binary);}
function toHex(bytes:ArrayBuffer):string{return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,"0")).join("");}
async function readJson(response:Response):Promise<Record<string,any>>{const raw=await response.text();try{return raw?JSON.parse(raw):{};}catch{return{detail:raw.trim().slice(0,200)||`Respuesta HTTP ${response.status} sin JSON`};}}
export function validateImportedAudio(file:File):void{if(file.size<=0)throw new Error("El archivo de audio está vacío");if(file.size>MAX_IMPORT_AUDIO_BYTES)throw new Error("El archivo supera el límite de 24 MB para transcripción");const extension=file.name.split(".").pop()?.toLowerCase()||"";if(!ALLOWED_EXTENSIONS.has(extension))throw new Error("Formato no admitido. Usa MP3, M4A, MP4, WAV, WebM, OGG o FLAC");}
export async function importAndTranscribeAudio(args:{file:File;sessionId:string;previewText:string;isCurrent?:()=>boolean;transcribe?:(sessionId:string,previewText:string)=>Promise<BoundTranscriptionResult>}):Promise<{ok:boolean;data:Record<string,any>;operationId?:string;sourceRevision?:string}>{
 validateImportedAudio(args.file);
 const key=await crypto.subtle.generateKey({name:"AES-GCM",length:256},true,["encrypt"]);const iv=crypto.getRandomValues(new Uint8Array(12));
 const rawKey=new Uint8Array(await crypto.subtle.exportKey("raw",key));
 const original=await args.file.arrayBuffer();const originalSha256=toHex(await crypto.subtle.digest("SHA-256",original));
 const encrypted=await crypto.subtle.encrypt({name:"AES-GCM",iv},key,original);
 const stagingFile=new File([encrypted],"audio-importado.khstaging",{type:"application/octet-stream"});
 const policyResponse=await fetch("/api/audio/importar/token",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({kind:"storage-policy",sessionId:args.sessionId,bytes:stagingFile.size,transportVersion:2})});
 const policy=await readJson(policyResponse);if(!policyResponse.ok)throw new Error(policy.detail||"No se pudo preparar el almacenamiento cifrado");
 const transport=stagingTransportVersion(policy.uploadId);
 if(policy.provider!=="b2"||transport===null||policy.chunkSize!==stagingChunkBytes(policy.uploadId)||(transport===2?policy.transportVersion!==2:policy.transportVersion!==undefined&&policy.transportVersion!==1))throw new Error("No se confirmó un protocolo de custodia B2 compatible; se conserva el original.");
 const chunkCount=Math.ceil(stagingFile.size/policy.chunkSize);
 // Transport size is independent of audio boundaries. A legacy server may explicitly return its old layout; never reinterpret an existing v2 upload.
 for(let index=0;index<chunkCount;index++){
  const start=index*policy.chunkSize,end=Math.min(start+policy.chunkSize,stagingFile.size);const form=new FormData();
  form.append("sessionId",args.sessionId);form.append("uploadId",policy.uploadId);form.append("index",String(index));form.append("totalBytes",String(stagingFile.size));form.append("chunkCount",String(chunkCount));
  const chunk=stagingFile.slice(start,end);
  form.append("chunk",chunk,`chunk-${index}.part`);
  const expectedChunkSha=transport===2?toHex(await crypto.subtle.digest("SHA-256",await chunk.arrayBuffer())):undefined;
  // Retrying exactly the same encrypted chunk is safe; finalization/processing are not blindly retried.
  let accepted=false;let lastError:unknown;
  for(let attempt=0;attempt<3;attempt++){
   let chunkResponse:Response;
   try{chunkResponse=await fetch("/api/audio/importar/parte",{method:"POST",body:form,signal:AbortSignal.timeout(55000)});}catch(cause){lastError=cause;if(attempt<2){await new Promise(r=>setTimeout(r,250*2**attempt));continue;}break;}
   const chunkResult=await readJson(chunkResponse);
   if(chunkResponse.ok){
    if(chunkResult.ok!==true||chunkResult.index!==index||chunkResult.bytes!==end-start||(transport===2&&(chunkResult.transportVersion!==2||chunkResult.sha256!==expectedChunkSha)))throw new Error("El recibo de la parte no coincide con la carga cifrada.");
    accepted=true;break;
   }
   lastError=new Error(chunkResult.detail||"No se pudo transferir la parte a custodia");
   if(![408,429,500,502,503,504].includes(chunkResponse.status))throw lastError;
   if(attempt<2){
    const header=chunkResponse.headers.get("Retry-After");
    let delay=250*2**attempt;
    if(header){
     const seconds=/^\d+$/.test(header)?Number(header)*1000:Date.parse(header)-Date.now();
     if(!Number.isFinite(seconds)||seconds>2000)throw lastError;
     delay=Math.max(delay,seconds,0);
    }
    await new Promise(r=>setTimeout(r,delay));
   }
  }
  if(!accepted)throw lastError instanceof Error?lastError:new Error("No se pudo transferir la parte a custodia");
 }
 const stageSha256=toHex(await crypto.subtle.digest("SHA-256",encrypted));
 const finalizeBody=JSON.stringify({sessionId:args.sessionId,uploadId:policy.uploadId,bytes:stagingFile.size,chunkCount,sha256:stageSha256});
 let finalizeResponse:Response|undefined;
 // Only v2 finalization is replayable. Same upload/length/digest, never a new upload or processing retry.
 for(let n=0;n<(transport===2?2:1);n++){
  try{finalizeResponse=await fetch("/api/audio/importar/finalizar",{method:"POST",headers:{"Content-Type":"application/json"},body:finalizeBody,...(transport===2?{signal:AbortSignal.timeout(55000)}:{})});}
  catch(error){if(transport!==2||n===1)throw error;await new Promise(r=>setTimeout(r,250));continue;}
  if(transport!==2||n===1||![408,429,502,503,504].includes(finalizeResponse.status))break;
  const retry=finalizeResponse.headers.get("Retry-After");let delay=250;
  if(retry){const ms=/^\d+$/.test(retry)?Number(retry)*1000:Date.parse(retry)-Date.now();if(!Number.isFinite(ms)||ms>2000)break;delay=Math.max(delay,ms,0);}
  await finalizeResponse.body?.cancel().catch(()=>undefined);await new Promise(r=>setTimeout(r,delay));
 }
 if(!finalizeResponse)throw Error("No se confirmó la finalización de la carga.");
 const finalized=await readJson(finalizeResponse);if(!finalizeResponse.ok||(transport===2&&finalized.transportVersion!==2)||finalized.provider!=="b2"||typeof finalized.url!=="string"||!finalized.url.trim()||finalized.verificado!==true||finalized.bytes!==stagingFile.size||typeof finalized.sha256!=="string"||finalized.sha256.toLowerCase()!==stageSha256)throw new Error(finalized.detail||"No se pudo verificar la carga temporal cifrada en Backblaze B2");
 const stagingBlob={url:finalized.url};
 let storedResponse:Response|undefined,stored:Record<string,any>={},ambiguous=false;
 try{
  storedResponse=await fetch("/api/audio/importar/procesar",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({sessionId:args.sessionId,stagingUrl:stagingBlob.url,keyBase64:bytesToBase64(rawKey),ivBase64:bytesToBase64(iv),originalName:args.file.name}),...(transport===2?{signal:AbortSignal.timeout(55000)}:{})});
  stored=await readJson(storedResponse);
  ambiguous=[408,500,502,503,504].includes(storedResponse.status);
 }catch(error){
  if(transport!==2)throw error;
  ambiguous=true;
 }
 // A lost processing ACK can mean the row was committed. Ask only for the
 // canonical receipt, once, never resend the staging key or process again.
 if(transport===2&&ambiguous&&(!args.isCurrent||args.isCurrent())){
  try{
   const recovery=await fetch("/api/audio/importar/recibo",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({sessionId:args.sessionId,bytes:args.file.size,sha256:originalSha256,originalName:args.file.name.trim()||"audio"}),signal:AbortSignal.timeout(40000)});
   const candidate=await readJson(recovery);
   if(recovery.ok&&candidate.recuperado===true&&candidate.verificado===true&&candidate.sessionId===args.sessionId&&candidate.audioBytes===args.file.size&&candidate.sha256===originalSha256&&candidate.originalName===(args.file.name.trim()||"audio")&&candidate.estado==="audio_almacenado"&&typeof candidate.audioUrl==="string"&&candidate.audioUrl.trim()&&typeof candidate.mimeType==="string"&&candidate.mimeType){
    storedResponse=recovery;stored=candidate;
   }
  }catch{/* Ambiguous state is preserved. No retry of the writer or STT. */}
 }
 if(!storedResponse)return{ok:false,data:{sessionId:args.sessionId,stagingUrl:stagingBlob.url,audioBytes:args.file.size,sha256:originalSha256,verificado:false,recuperable:true,estadoTranscripcion:"fallido",detail:"No se confirmó el registro del audio. Se conserva el original local; no se repitió el procesamiento."}};
 const originalVerified=stored.verificado===true&&stored.sessionId===args.sessionId&&typeof stored.audioUrl==="string"&&stored.audioUrl.trim().length>0&&stored.audioBytes===args.file.size&&typeof stored.sha256==="string"&&stored.sha256.toLowerCase()===originalSha256;
 if(storedResponse.ok&&!originalVerified)return{ok:false,data:{...stored,sessionId:args.sessionId,stagingUrl:stagingBlob.url,audioBytes:args.file.size,sha256:originalSha256,verificado:false,recuperable:typeof stored.audioUrl==="string"||typeof stored.stagingUrl==="string",estadoTranscripcion:"fallido",detail:"El recibo del audio importado no coincide con el original. Se conserva el archivo local; no archives esta captura hasta reconciliar la custodia."}};
 if(!storedResponse.ok)return{ok:false,data:{...stored,sessionId:args.sessionId,stagingUrl:typeof stored.stagingUrl==="string"?stored.stagingUrl:stagingBlob.url,audioBytes:typeof stored.audioBytes==="number"?stored.audioBytes:args.file.size,sha256:typeof stored.sha256==="string"?stored.sha256:undefined,verificado:false,recuperable:stored.recuperable===true||typeof stored.audioUrl==="string"||typeof stored.stagingUrl==="string",detail:stored.detail||"No se pudo verificar el audio importado. El archivo local original se conserva; no archives esta captura hasta completar la verificación."}};
 let transcription:BoundTranscriptionResult;
 try{if(args.isCurrent&&!args.isCurrent())throw Error("La sesión cambió; se conserva el original confirmado.");transcription=await (args.transcribe??transcribeStoredSession)(args.sessionId,args.previewText);}catch(cause){return{ok:false,data:{sessionId:args.sessionId,audioUrl:stored.audioUrl,audioBytes:stored.audioBytes,mimeType:stored.mimeType,originalName:stored.originalName,sha256:stored.sha256,verificado:stored.verificado===true,estadoTranscripcion:"fallido",detail:`El audio original quedó almacenado y verificado, pero falló la solicitud de transcripción: ${cause instanceof Error?cause.message:String(cause)}. Puedes custodiarlo y exportarlo sin transcripción.`}};}
 return{ok:transcription.ok&&transcription.data?.exito===true,...(transcription.operationId?{operationId:transcription.operationId,sourceRevision:transcription.sourceRevision}:{}),data:{...transcription.data,sessionId:args.sessionId,audioUrl:stored.audioUrl,audioBytes:stored.audioBytes,mimeType:stored.mimeType,originalName:stored.originalName,sha256:stored.sha256,verificado:stored.verificado===true,estadoTranscripcion:transcription.data?.estadoTranscripcion||"fallido"}};
}