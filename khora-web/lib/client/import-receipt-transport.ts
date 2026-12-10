/** Candidate consumer contract for Studio/Dictado. Not wired to a route or production caller.
 * Never retry processing, transmit credentials or follow server-provided URLs. */
export const RECEIPT_PROTOCOL="khora-receipt-v1";
const ENDPOINT="/api/audio/importar/recibo";
export type ReceiptIdentity={sessionId:string;bytes:number;sha256:string;originalName:string};
export type VerifiedReceipt={sessionId:string;audioBytes:number;sha256:string;originalName:string;audioUrl:string;mimeType:string;estado:"audio_almacenado";verificado:true;recuperado:true};
export type ReceiptTransportResult={state:"confirmed";receipt:VerifiedReceipt}|{state:"unconfirmed";reason:"cancelled"|"pending"|"unavailable"|"invalid"};
type Options={fetcher:(url:string,init:RequestInit)=>Promise<Response>;isCurrent:()=>boolean;signal?:AbortSignal;wait?:(ms:number,signal:AbortSignal)=>Promise<void>};
const hex=/^[a-f0-9]{64}$/;const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const plain=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==="object"&&!Array.isArray(v);
const exact=(v:Record<string,unknown>,keys:string)=>Object.keys(v).sort().join(",")===keys;
function matches(v:Record<string,unknown>,p:ReceiptIdentity){return v.sessionId===p.sessionId&&v.bytes===p.bytes&&v.sha256===p.sha256&&v.originalName===p.originalName;}
function validPacket(p:ReceiptIdentity){return plain(p)&&exact(p,"bytes,originalName,sessionId,sha256")&&typeof p.sessionId==="string"&&uuid.test(p.sessionId)&&Number.isSafeInteger(p.bytes)&&p.bytes>0&&p.bytes<=24*1024*1024&&typeof p.sha256==="string"&&hex.test(p.sha256)&&typeof p.originalName==="string"&&p.originalName.length>0&&p.originalName.length<=1024&&p.originalName===p.originalName.trim()&&!/[\u0000-\u001f\u007f]/.test(p.originalName);}
function receipt(v:unknown,p:ReceiptIdentity):VerifiedReceipt|null{
 if(!plain(v)||!exact(v,"audioBytes,audioUrl,estado,mimeType,originalName,recuperado,sessionId,sha256,verificado")||v.sessionId!==p.sessionId||v.audioBytes!==p.bytes||v.sha256!==p.sha256||v.originalName!==p.originalName||v.estado!=="audio_almacenado"||v.verificado!==true||v.recuperado!==true||typeof v.audioUrl!=="string"||typeof v.mimeType!=="string")return null;
 const extensions:Record<string,string>={"audio/mpeg":"mp3","audio/mp4":"m4a","audio/wav":"wav","audio/webm":"webm","audio/ogg":"ogg","audio/flac":"flac"};
 const ext=extensions[v.mimeType];if(!ext)return null;
 try{const url=new URL(v.audioUrl);const segments=url.pathname.split("/");const object=segments.at(-1)||"";const prefix="1."+ext+"-";
  if(url.protocol!=="https:"||!/^s3\.[a-z]{2}-[a-z]+-\d{3}\.backblazeb2\.com$/.test(url.hostname)||url.port||url.username||url.password||url.search||url.hash||url.href!==v.audioUrl||segments.length!==6||segments[0]!==""||!(/^[a-z0-9][a-z0-9-]{4,61}[a-z0-9]$/).test(segments[1])||segments[2]!=="khora"||segments[3]!=="dictado"||segments[4]!==p.sessionId||!object.startsWith(prefix)||!object.endsWith(".khc")||!uuid.test(object.slice(prefix.length,-4)))return null;
 }catch{return null;}
 return v as VerifiedReceipt;
}
async function readBounded(response:Response,signal:AbortSignal):Promise<unknown>{
 if(!/^application\/json(?:\s*;.*)?$/i.test(response.headers.get("Content-Type")||"")||!response.body)throw Error("invalid");
 const limit=8192,declared=response.headers.get("Content-Length");if(declared!==null&&(!/^\d+$/.test(declared)||Number(declared)>limit)){void response.body.cancel().catch(()=>undefined);throw Error("invalid");}
 const reader=response.body.getReader(),buf=new Uint8Array(limit);let n=0;
 const cancel=()=>{void reader.cancel().catch(()=>undefined);};signal.addEventListener("abort",cancel,{once:true});
 try{if(signal.aborted)throw Error("cancelled");for(;;){const r=await reader.read();if(signal.aborted)throw Error("cancelled");if(r.done)break;if(n+r.value.length>limit)throw Error("invalid");buf.set(r.value,n);n+=r.value.length;}return JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(buf.subarray(0,n)));}
 catch(e){cancel();throw e;}finally{signal.removeEventListener("abort",cancel);reader.releaseLock();}
}
function delay(ms:number,signal:AbortSignal):Promise<void>{return new Promise((resolve,reject)=>{if(signal.aborted){reject(Error("cancelled"));return;}const stop=()=>{clearTimeout(timer);reject(Error("cancelled"));};const timer=setTimeout(()=>{signal.removeEventListener("abort",stop);resolve();},ms);signal.addEventListener("abort",stop,{once:true});});}
export async function recoverReceiptTransport(p:ReceiptIdentity,o:Options):Promise<ReceiptTransportResult>{
 const miss=(reason:"cancelled"|"pending"|"unavailable"|"invalid"):ReceiptTransportResult=>({state:"unconfirmed",reason});
 if(!validPacket(p))return miss("invalid");
 // Candidate budget: initial legacy request unchanged at 40s; total observation bounded, no write timeout changes.
 const total=AbortSignal.timeout(90000),signal=o.signal?AbortSignal.any([total,o.signal]):total;
 const current=()=>!signal.aborted&&o.isCurrent();
 let jobId:string|undefined;
 for(let poll=0;poll<=10;poll++){
  if(!current())return miss("cancelled");
  const step=AbortSignal.any([signal,AbortSignal.timeout(poll===0?40000:20000)]);
  try{
   const body=jobId?{protocol:RECEIPT_PROTOCOL,action:"status",jobId,...p}:p;
   const response=await o.fetcher(ENDPOINT,{method:"POST",headers:{"Content-Type":"application/json","X-Khora-Receipt-Protocol":RECEIPT_PROTOCOL},credentials:"same-origin",cache:"no-store",redirect:"error",signal:step,body:JSON.stringify(body)});
   if(!current()||step.aborted){void response.body?.cancel().catch(()=>undefined);return miss("cancelled");}
   if(response.status!==200&&response.status!==202){void response.body?.cancel().catch(()=>undefined);return miss("unavailable");}
   const cache=(response.headers.get("Cache-Control")||"").toLowerCase().split(",").map(x=>x.trim());
   if(response.redirected||!cache.includes("private")||!cache.includes("no-store")||cache.some(x=>x==="public"||x.startsWith("s-maxage="))){void response.body?.cancel().catch(()=>undefined);return miss("invalid");}
   const value=await readBounded(response,step);if(!current()||step.aborted)return miss("cancelled");
   if(response.status===200){
    let final:unknown=value;
    if(jobId){if(!plain(value)||!exact(value,"jobId,protocol,receipt,state")||value.protocol!==RECEIPT_PROTOCOL||value.state!=="confirmed"||value.jobId!==jobId)return miss("invalid");final=value.receipt;}
    const confirmed=receipt(final,p);if(!confirmed)return miss("invalid");return {state:"confirmed",receipt:confirmed};
   }
   if(!plain(value)||!exact(value,"bytes,jobId,originalName,protocol,retryAfterMs,sessionId,sha256,state")||value.protocol!==RECEIPT_PROTOCOL||value.state!=="pending"||!matches(value,p)||typeof value.jobId!=="string"||!hex.test(value.jobId)||(jobId&&value.jobId!==jobId)||typeof value.retryAfterMs!=="number"||!Number.isSafeInteger(value.retryAfterMs)||value.retryAfterMs<100||value.retryAfterMs>2000)return miss("invalid");
   jobId=value.jobId;if(poll===10)return miss("pending");await (o.wait??delay)(value.retryAfterMs,signal);
  }catch{return miss(!current()?"cancelled":jobId?"pending":"unavailable");}
 }return miss("pending");
}
