/** Layout is fixed by server-issued opaque UUID, not caller-supplied count.
 * v4/legacy IDs retain 4 MiB; v8 marks the portable 2 MiB layout.
 * The identifier conveys layout only, never authentication or authorization. */
export const LEGACY_STAGING_CHUNK_BYTES=4*1024*1024;
export const PORTABLE_STAGING_CHUNK_BYTES=2*1024*1024;
export const MAX_STAGING_BYTES=24*1024*1024+32;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function stagingTransportVersion(uploadId:unknown):1|2|null{
 if(typeof uploadId!=="string"||!uuid.test(uploadId))return null;
 return uploadId[14].toLowerCase()==="8"?2:1;
}
export function stagingChunkBytes(uploadId:unknown):number|null{
 const v=stagingTransportVersion(uploadId);
 return v===2?PORTABLE_STAGING_CHUNK_BYTES:v===1?LEGACY_STAGING_CHUNK_BYTES:null;
}
export function stagingLayout(uploadId:unknown,totalBytes:unknown,count:unknown){
 const chunkBytes=stagingChunkBytes(uploadId);
 if(chunkBytes===null||typeof totalBytes!=="number"||!Number.isSafeInteger(totalBytes)||totalBytes<=16||totalBytes>MAX_STAGING_BYTES||
 typeof count!=="number"||!Number.isSafeInteger(count)||count!==Math.ceil(totalBytes/chunkBytes))return null;
 return {chunkBytes,totalBytes,count};
}
export function expectedStagingChunk(uploadId:unknown,totalBytes:unknown,count:unknown,index:unknown):number|null{
 const layout=stagingLayout(uploadId,totalBytes,count);
 if(!layout||typeof index!=="number"||!Number.isSafeInteger(index)||index<0||index>=layout.count)return null;
 return Math.min(layout.chunkBytes,layout.totalBytes-index*layout.chunkBytes);
}
