import { createHash } from "node:crypto";
import { descifrarBytes } from "./cripto";
import { detectAudioFormat, MAX_IMPORTED_AUDIO_BYTES } from "./importedAudio";
import { parseB2ObjectUrl, type B2Location } from "../storage/object-reference";
import { receiptSignal,checkReceiptBudget,withinReceiptBudget } from "./import-receipt-budget";
type Request={usuario:string;sessionId:string;bytes:number;sha256:string;originalName:string};
type Row={blob_url:string;blob_path:string;bytes:number|string;sha256:string;original_name:string;mime_type:string};
type Dependencies={query:(sql:string,params:unknown[])=>Promise<{rows:Row[]}>;read:(url:string,signal:AbortSignal)=>Promise<Response>;location:B2Location};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const hash=/^[a-f0-9]{64}$/;
const sha=(data:Buffer)=>createHash("sha256").update(data).digest("hex");
/** Exact current unarchived import, with the owner explicitly established by
 * processing. No owner claim, session creation, DDL, retry of processing,
 * inference from old names, or mutation of source records. */
export const IMPORT_RECEIPT_SQL=
"SELECT a.blob_url,a.blob_path,a.bytes,a.sha256,a.original_name,a.mime_type "+
"FROM dictado_audio_parte a JOIN dictado_session s ON s.session_id=a.session_id "+
"WHERE s.session_id=$1 AND s.custodia_owner=$2 "+
"AND (s.checkpoint_usuario IS NULL OR s.checkpoint_usuario=$2) "+
"AND s.volcado_id IS NULL AND s.estado<>'complete' AND a.volcado_id IS NULL "+
"AND a.part_index=1 AND a.fuente_audio='audio_archivo' AND a.estado_verificacion='verificado' "+
"AND a.bytes=$3 AND lower(a.sha256)=$4 AND a.original_name=$5 "+
"AND NOT EXISTS (SELECT 1 FROM volcado v WHERE v.session_id=s.session_id) "+
"AND NOT EXISTS (SELECT 1 FROM dictado_audio_parte x WHERE x.session_id=s.session_id AND x.part_index<>1) LIMIT 2";
const mimeExt:Record<string,string>={"audio/mpeg":"mp3","audio/mp4":"m4a","audio/wav":"wav","audio/webm":"webm","audio/ogg":"ogg","audio/flac":"flac"};
const canonical=(row:Row,req:Request,location:B2Location)=>{
 const ext=mimeExt[row.mime_type];
 if(!ext||row.blob_path!=="dictado/"+req.sessionId+"/1."+ext+".khc"||Number(row.bytes)!==req.bytes||
 row.sha256.toLowerCase()!==req.sha256||row.original_name!==req.originalName)return false;
 const key=parseB2ObjectUrl(row.blob_url,location),prefix="khora/dictado/"+req.sessionId+"/1."+ext+"-";
 return !!key&&key.startsWith(prefix)&&key.endsWith(".khc")&&uuid.test(key.slice(prefix.length,-4));
};
const stable=(r:Row)=>JSON.stringify([r.blob_url,r.blob_path,String(r.bytes),r.sha256,r.original_name,r.mime_type]);
async function verifyPhysical(row:Row,req:Request,deps:Dependencies,signal:AbortSignal){
 const encrypted=Buffer.alloc(req.bytes+32);
 let clear:Buffer|undefined;
 const response=await withinReceiptBudget(signal,()=>deps.read(row.blob_url,signal),r=>{void r.body?.cancel().catch(()=>undefined);});
 if(response.status!==200||!response.body){void response.body?.cancel().catch(()=>undefined);throw Error("receipt_object_unavailable");}
 const header=response.headers.get("content-length");
 if(header!==null&&(!/^\d+$/.test(header)||Number(header)!==encrypted.length)){
  void response.body.cancel().catch(()=>undefined);throw Error("receipt_integrity_mismatch");
 }
 const reader=response.body.getReader();let offset=0;
 try{
  for(;;){const {done,value}=await withinReceiptBudget(signal,()=>reader.read());if(done)break;if(offset+value.length>encrypted.length)throw Error("receipt_integrity_mismatch");encrypted.set(value,offset);offset+=value.length;}
  if(offset!==encrypted.length||encrypted.subarray(0,4).toString("ascii")!=="KHC1")throw Error("receipt_integrity_mismatch");
  checkReceiptBudget(signal);clear=descifrarBytes(encrypted);
  const format=detectAudioFormat(clear);
  if(clear.length!==req.bytes||sha(clear)!==req.sha256||!format||format.mimeType!==row.mime_type)throw Error("receipt_integrity_mismatch");
  checkReceiptBudget(signal);
 }catch(error){void reader.cancel().catch(()=>undefined);throw error;}
 finally{reader.releaseLock();encrypted.fill(0);clear?.fill(0);}
}
export async function recoverImportReceipt(req:Request,deps:Dependencies,parent?:AbortSignal){
 const signal=receiptSignal(parent);checkReceiptBudget(signal);
 if(!req.usuario||req.usuario.trim()!==req.usuario||!uuid.test(req.sessionId)||!Number.isSafeInteger(req.bytes)||req.bytes<=0||req.bytes>MAX_IMPORTED_AUDIO_BYTES||!hash.test(req.sha256)||
 !req.originalName||req.originalName.trim()!==req.originalName||req.originalName.length>1024||/[\u0000-\u001f\u007f]/.test(req.originalName))throw Error("receipt_request_invalid");
 const params=[req.sessionId,req.usuario,req.bytes,req.sha256,req.originalName];
 const lookup=async()=>{const r=await withinReceiptBudget(signal,()=>deps.query(IMPORT_RECEIPT_SQL,params));if(r.rows.length!==1)throw Error("receipt_not_confirmed");const row=r.rows[0];if(!canonical(row,req,deps.location))throw Error("receipt_integrity_mismatch");return row;};
 const row=await lookup(),before=stable(row);
 await verifyPhysical(row,req,deps,signal);
 const after=await lookup();
 if(stable(after)!==before)throw Error("receipt_source_changed");
 checkReceiptBudget(signal);
 return {sessionId:req.sessionId,audioUrl:row.blob_url,audioBytes:req.bytes,sha256:req.sha256,mimeType:row.mime_type,originalName:req.originalName,estado:"audio_almacenado",verificado:true as const,recuperado:true as const};
}
