import { createHash } from "node:crypto";
import { expectedStagingChunk, stagingLayout } from "../audio/staging-transport";
type StageIO={read:(key:string)=>Promise<Response>;writeOnce:(key:string,data:Buffer)=>Promise<unknown>};
const sha=(data:Uint8Array)=>createHash("sha256").update(data).digest("hex");
const validHash=(s:string)=>/^[a-f0-9]{64}$/i.test(s);
/** Only explicit 404 is absence. A truncated, oversized, unauthorized or
 * mismatching object is not absence and must never authorize replacement. */
async function readBounded(io:StageIO,key:string,size:number):Promise<Buffer|null>{
 const response=await io.read(key);
 if(response.status===404){await response.body?.cancel().catch(()=>undefined);return null;}
 if(response.status!==200){await response.body?.cancel().catch(()=>undefined);throw Error("storage_staging_read_unavailable");}
 const length=response.headers.get("Content-Length");
 if(length!==null&&(!/^\d+$/.test(length)||Number(length)!==size)){
  await response.body?.cancel().catch(()=>undefined);throw Error("storage_staging_integrity_conflict");
 }
 const reader=response.body?.getReader();if(!reader)throw Error("storage_staging_integrity_conflict");
 const data=Buffer.alloc(size);let offset=0;
 try{
  for(;;){const {done,value}=await reader.read();if(done)break;if(offset+value.byteLength>size)throw Error("storage_staging_integrity_conflict");data.set(value,offset);offset+=value.byteLength;}
  if(offset!==size)throw Error("storage_staging_integrity_conflict");
  return data;
 }catch(error){await reader.cancel().catch(()=>undefined);throw error;}finally{reader.releaseLock();}
}
async function readExact(io:StageIO,key:string,size:number,digest:string):Promise<Buffer|null>{
 const data=await readBounded(io,key,size);
 if(data&&sha(data)!==digest.toLowerCase())throw Error("storage_staging_integrity_conflict");
 return data;
}
/** Read-after-ambiguous-write reconciles one exact key + bytes + digest.
 * No blind retries, no overwrite of an observed conflict. Concurrent writers
 * still require the external journal/fence before product activation. */
export async function ensureStagingBytes(io:StageIO,key:string,data:Buffer):Promise<{bytes:number;sha256:string;reused:boolean}>{
 const digest=sha(data),prior=await readExact(io,key,data.length,digest);
 if(prior)return {bytes:data.length,sha256:digest,reused:true};
 let failed=false;
 try{await io.writeOnce(key,data);}catch{failed=true;}
 const check=await readExact(io,key,data.length,digest);
 if(!check)throw Error(failed?"storage_staging_write_unconfirmed":"storage_staging_readback_missing");
 return {bytes:check.length,sha256:digest,reused:false};
}
/** Reuse a fully verified stage even after temporary chunks were reclaimed.
 * Only the first successful assembly requests cleanup of exact temporary keys.
 * No writes on a conflicting existing object or an unverified source. */
export async function finalizePortableStage(io:StageIO,args:{uploadId:string,totalBytes:number,count:number,digest:string;finalKey:string;chunkKey:(index:number)=>string}){
 if(!stagingLayout(args.uploadId,args.totalBytes,args.count)||!validHash(args.digest))throw Error("storage_staging_invalid");
 const digest=args.digest.toLowerCase();
 const prior=await readExact(io,args.finalKey,args.totalBytes,digest);
 if(prior)return {bytes:prior.length,sha256:digest,reused:true};
 const combined=Buffer.alloc(args.totalBytes);let offset=0;
 for(let i=0;i<args.count;i++){
  const expected=expectedStagingChunk(args.uploadId,args.totalBytes,args.count,i);
  if(expected===null)throw Error("storage_staging_invalid");
  const bytes=await readBounded(io,args.chunkKey(i),expected);
  if(!bytes)throw Error("storage_staging_chunk_missing");
  combined.set(bytes,offset);offset+=bytes.length;
 }
 if(offset!==args.totalBytes||sha(combined)!==digest)throw Error("storage_staging_integrity_failed");
 return ensureStagingBytes(io,args.finalKey,combined);
}
