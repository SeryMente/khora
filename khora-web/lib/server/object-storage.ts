/** Native Backblaze B2 transport. Master credentials and account token remain server-only. */
import { createHash, randomUUID } from 'node:crypto';
import { b2CredentialMode, assertB2CredentialScope } from './b2-credential-policy';
import { LEGACY_STAGING_CHUNK_BYTES, PORTABLE_STAGING_CHUNK_BYTES, stagingChunkBytes, stagingTransportVersion, stagingLayout } from '../audio/staging-transport';
import { ensureStagingBytes, finalizePortableStage } from './staging-portable';
import { del as delBlob, get as getBlob } from '@vercel/blob';
import { b2ObjectUrl, parseB2ObjectUrl, legacyBlobUrl, parseLegacyBlobReference, safeObjectKey, stagingKeyForSession } from '../storage/object-reference';

type B2Auth = {
  accountId: string;
  authorizationToken: string;
  apiInfo: { storageApi: { apiUrl: string; downloadUrl: string; allowed: { capabilities?: string[]; buckets?: Array<{id:string;name:string|null}> | null; namePrefix?: string | null } } };
};
type B2Bucket = { accountId:string; bucketId:string; bucketName:string; bucketType:string; corsRules?:Array<Record<string,unknown>>; defaultServerSideEncryption?:{isClientAuthorizedToRead:boolean;value?:{algorithm:string;mode:string}|null} };
let authCache: { auth:B2Auth; expiresAt:number; credentialFingerprint:string } | null = null;
const API_VERSION = 'v4';
const REQUEST_TIMEOUT_MS = 30000;
export const B2_MULTIPART_PART_SIZE = 16 * 1024 * 1024;
const B2_MULTIPART_PART_RETRIES = 3;
const B2_MULTIPART_RETRY_BASE_DELAY_MS = 500;
const B2_MULTIPART_PART_TIMEOUT_MS = 60000;

type LegacyBlobReader = (pathname: string, access: 'public' | 'private', signal: AbortSignal) => Promise<Response>;

const readLegacyBlob: LegacyBlobReader = async (pathname, access, signal) => {
  // Pass a pathname, never a database-supplied URL, to the official SDK.
  // The SDK constructs the Blob origin from the configured store token.
  const encodedPathname = pathname.split('/').map(encodeURIComponent).join('/');
  try {
    const result = await getBlob(encodedPathname, { access, abortSignal: signal });
    if (!result) return new Response(null, { status: 404 });
    return new Response(result.stream, { status: result.statusCode, headers: Object.fromEntries(result.headers.entries()) });
  } catch (error) {
    if (error instanceof Error && /\b403\b/.test(error.message)) {
      throw new Error('storage_legacy_temporarily_unavailable');
    }
    throw error;
  }
};

let legacyBlobReader: LegacyBlobReader = readLegacyBlob;

/** Test seam: keeps legacy reads deterministic without contacting Blob. */
export function setLegacyBlobReaderForTesting(reader: LegacyBlobReader | null) {
  legacyBlobReader = reader ?? readLegacyBlob;
}

type B2HttpError = Error & {
  status?: number;
  providerCode?: string;
  providerMessage?: string;
};

function b2ErrorDetails(error: unknown) {
  const value = error as B2HttpError;
  return {
    status: Number.isInteger(value?.status) ? value.status! : undefined,
    providerCode: typeof value?.providerCode === 'string' ? value.providerCode : undefined,
  };
}

function isExpiredB2AuthToken(error: unknown) {
  const details = b2ErrorDetails(error);
  return details.status === 401 ||
    ['expired_auth_token', 'bad_auth_token', 'invalid_auth_token'].includes(details.providerCode || '');
}

function isRetryableB2PartError(error: unknown) {
  const { status } = b2ErrorDetails(error);
  if (status !== undefined) {
    return isExpiredB2AuthToken(error) || status === 408 || status === 425 || status === 429 || status >= 500;
  }
  const value = error as Error & { code?: string };
  return error instanceof TypeError ||
    value?.name === 'AbortError' ||
    value?.name === 'TimeoutError' ||
    ['ECONNRESET', 'ETIMEDOUT', 'EPIPE', 'ECONNREFUSED', 'UND_ERR_CONNECT_TIMEOUT', 'UND_ERR_SOCKET'].includes(value?.code || '');
}

function wait(ms: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, ms));
}

export function storageLocation() {
  return { bucket: process.env.KHORA_B2_BUCKET_NAME || '', bucketId: process.env.KHORA_B2_BUCKET_ID || '', region: process.env.KHORA_B2_REGION || 'us-east-005' };
}
export function b2Enabled() { return process.env.KHORA_OBJECT_STORAGE === 'b2'; }
function credentials() {
  const mode = b2CredentialMode(process.env.KHORA_B2_AUTH_MODE);
  const masterId = process.env.KHORA_B2_MASTER_APPLICATION_KEY_ID || '';
  const masterKey = process.env.KHORA_B2_MASTER_APPLICATION_KEY || '';
  const scopedId = process.env.KHORA_B2_KEY_ID || '';
  const scopedKey = process.env.KHORA_B2_APPLICATION_KEY || '';
  if (mode === 'bucket-restricted' && (masterId || masterKey)) {
    throw new Error('storage_b2_scoped_mode_master_credentials_forbidden');
  }
  const useMasterPair = mode === 'master' && Boolean(masterId || masterKey);
  const keyId = useMasterPair ? masterId : scopedId;
  const applicationKey = useMasterPair ? masterKey : scopedKey;
  if (!keyId || !applicationKey) throw new Error('storage_b2_credentials_missing');
  return { keyId, applicationKey, mode };
}
function apiUrl(auth:B2Auth, operation:string) { return `${auth.apiInfo.storageApi.apiUrl}/b2api/${API_VERSION}/${operation}`; }
async function jsonResponse<T>(response:Response, code:string):Promise<T> {
  if (!response.ok) {
    const payload = await response.clone().json().catch(() => null) as { code?: unknown; message?: unknown } | null;
    const error = new Error(code) as B2HttpError;
    error.status = response.status;
    if (typeof payload?.code === 'string') error.providerCode = payload.code;
    if (typeof payload?.message === 'string') error.providerMessage = payload.message.slice(0, 240);
    throw error;
  }
  try { return await response.json() as T; } catch { throw new Error(`${code}_invalid_response`); }
}
async function b2Json<T>(auth:B2Auth, operation:string, payload:Record<string,unknown>):Promise<T> {
  const response = await fetch(apiUrl(auth, operation), {
    method:'POST', headers:{ Authorization:auth.authorizationToken, 'Content-Type':'application/json' },
    body:JSON.stringify(payload), cache:'no-store', redirect:'error', signal:AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  return jsonResponse<T>(response, `storage_b2_${operation}_failed`);
}
function fileDownloadUrl(auth:B2Auth,bucket:string,key:string) {
  const encoded=key.split('/').map(encodeURIComponent).join('/');
  return `${auth.apiInfo.storageApi.downloadUrl.replace(/\/+$/, '')}/file/${encodeURIComponent(bucket)}/${encoded}`;
}
async function uploadUrl(auth:B2Auth) {
  const c=storageLocation();
  if (!c.bucketId) throw new Error('storage_b2_bucket_config_missing');
  return b2Json<{bucketId:string;uploadUrl:string;authorizationToken:string}>(auth,'b2_get_upload_url',{bucketId:c.bucketId});
}
async function uploadFile(url:string,token:string,key:string,data:Buffer) {
  const response=await fetch(url,{
    method:'POST',
    headers:{
      Authorization:token,
      'X-Bz-File-Name':encodeURIComponent(key),
      'Content-Type':'application/octet-stream',
      'Content-Length':String(data.length),
      'X-Bz-Content-Sha1':createHash('sha1').update(data).digest('hex'),
      'X-Bz-Server-Side-Encryption':'AES256',
    },
    body:new Uint8Array(data),
    cache:'no-store',redirect:'error',signal:AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  return jsonResponse<{fileId:string;fileName:string;contentLength:number;serverSideEncryption?:{mode:string;algorithm:string}}>(response,'storage_b2_upload_failed');
}async function authorize(parent?:AbortSignal):Promise<B2Auth> {
  parent?.throwIfAborted();
  const { keyId, applicationKey, mode } = credentials();
  const credentialFingerprint = createHash('sha256')
    .update(keyId)
    .update('\0')
    .update(applicationKey)
    .update(JSON.stringify([mode,storageLocation()]))
    .digest('hex');
  if (
    authCache &&
    authCache.credentialFingerprint === credentialFingerprint &&
    authCache.expiresAt > Date.now() + 60000
  ) return authCache.auth;
  const response = await fetch(`https://api.backblazeb2.com/b2api/${API_VERSION}/b2_authorize_account`, {
    method:'GET', headers:{ Authorization:`Basic ${Buffer.from(`${keyId}:${applicationKey}`).toString('base64')}` },
    cache:'no-store', redirect:'error', signal:parent?AbortSignal.any([parent,AbortSignal.timeout(REQUEST_TIMEOUT_MS)]):AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  const auth = await jsonResponse<B2Auth>(response, 'storage_b2_authorization_failed');
  parent?.throwIfAborted();
  const location=storageLocation();
  assertB2CredentialScope({mode,keyId,accountId:auth.accountId,allowed:auth.apiInfo?.storageApi?.allowed,bucketId:location.bucketId,bucketName:location.bucket});
  if (!auth.authorizationToken || !auth.apiInfo?.storageApi?.apiUrl || !auth.apiInfo?.storageApi?.downloadUrl) throw new Error('storage_b2_authorization_invalid');
  if (mode === 'bucket-restricted') await bucketMetadata(auth);
  parent?.throwIfAborted();
  authCache = { auth, expiresAt:Date.now() + 50*60*1000, credentialFingerprint };
  return auth;
}
async function bucketMetadata(auth:B2Auth):Promise<B2Bucket> {
  const c=storageLocation();
  if (!c.bucket || !c.bucketId) throw new Error('storage_b2_bucket_config_missing');
  const result=await b2Json<{buckets:B2Bucket[]}>(auth,'b2_list_buckets',{accountId:auth.accountId,bucketId:c.bucketId});
  const bucket=result.buckets?.find(x=>x.bucketId===c.bucketId);
  if (!bucket || bucket.bucketName!==c.bucket || bucket.accountId!==auth.accountId) throw new Error('storage_b2_bucket_identity_mismatch');
  if (bucket.bucketType!=='allPrivate') throw new Error('storage_b2_bucket_must_be_private');
  return bucket;
}
export async function inspectB2ReadOnly() {
  const auth=await authorize();
  const bucket=await bucketMetadata(auth);
  const credentialMode=credentials().mode;
  return { accountVerified:true, credentialMode, masterKeyVerified:credentialMode==='master', bucketScopedKeyVerified:credentialMode==='bucket-restricted', bucketVerified:true, bucketPrivate:bucket.bucketType==='allPrivate',
    sseB2:bucket.defaultServerSideEncryption?.isClientAuthorizedToRead===true && bucket.defaultServerSideEncryption?.value?.mode==='SSE-B2' && bucket.defaultServerSideEncryption?.value?.algorithm==='AES256',
    corsRules:bucket.corsRules||[] };
}

type B2ListedFileVersion = {
  fileName?: string;
  fileId?: string;
  action?: string;
  contentLength?: number;
  contentSha1?: string;
  contentType?: string;
  fileInfo?: Record<string, string>;
  uploadTimestamp?: number;
  serverSideEncryption?: { mode?: string; algorithm?: string };
};

export async function inspectB2ObjectVersion(pathname: string) {
  if (!b2Enabled()) throw new Error('storage_b2_not_enabled');
  const c = storageLocation();
  if (!c.bucket || !c.bucketId) throw new Error('storage_b2_bucket_config_missing');
  const key = safeObjectKey(pathname.startsWith('khora/') ? pathname : 'khora/' + pathname);
  const auth = await authorize();
  const bucket = await bucketMetadata(auth);
  const result = await b2Json<{
    files?: B2ListedFileVersion[];
    nextFileName?: string | null;
    nextFileId?: string | null;
  }>(auth, 'b2_list_file_versions', {
    bucketId: c.bucketId,
    prefix: key,
    maxFileCount: 1000,
  });
  if (result.nextFileName || result.nextFileId) {
    throw new Error('storage_b2_version_listing_incomplete');
  }

  const versions = (result.files || [])
    .filter((file) => file.fileName === key)
    .sort((left, right) => (right.uploadTimestamp || 0) - (left.uploadTimestamp || 0));
  // A newest delete marker must not be hidden by an older upload version.
  const latest = versions[0];
  if (!latest || latest.action !== 'upload' || !latest.fileId) {
    throw new Error('storage_b2_object_not_found');
  }
  if (!Number.isSafeInteger(latest.contentLength) || Number(latest.contentLength) <= 0) {
    throw new Error('storage_b2_object_metadata_invalid');
  }

  const bucketSseB2 =
    bucket.defaultServerSideEncryption?.isClientAuthorizedToRead === true &&
    bucket.defaultServerSideEncryption?.value?.mode === 'SSE-B2' &&
    bucket.defaultServerSideEncryption?.value?.algorithm === 'AES256';
  const fileSseB2 = latest.serverSideEncryption
    ? latest.serverSideEncryption.mode === 'SSE-B2' &&
      latest.serverSideEncryption.algorithm === 'AES256'
    : bucketSseB2;

  return {
    fileName: key,
    fileId: latest.fileId,
    contentLength: Number(latest.contentLength),
    contentSha1: typeof latest.contentSha1 === 'string' ? latest.contentSha1 : null,
    contentType: typeof latest.contentType === 'string' ? latest.contentType : null,
    fileInfo: latest.fileInfo || {},
    uploadTimestamp: Number(latest.uploadTimestamp || 0),
    bucketPrivate: bucket.bucketType === 'allPrivate',
    sseB2: bucketSseB2 && fileSseB2,
  };
}

/** Downloads one immutable B2 file version by ID; this function never mutates B2. */
export async function fetchB2ObjectVersion(
  fileId: string,
  options: { signal?: AbortSignal; timeoutMs?: number } = {},
): Promise<Response> {
  if (!/^[A-Za-z0-9_-]{1,256}$/.test(fileId)) {
    throw new Error('storage_b2_file_id_invalid');
  }
  const auth = await authorize();
  const timeoutSignal = AbortSignal.timeout(options.timeoutMs ?? 240000);
  const signal = options.signal
    ? AbortSignal.any([options.signal, timeoutSignal])
    : timeoutSignal;
  const downloadUrl = auth.apiInfo.storageApi.downloadUrl.replace(/\/+$/, '');
  const url = `${downloadUrl}/b2api/${API_VERSION}/b2_download_file_by_id?fileId=${encodeURIComponent(fileId)}`;
  return fetch(url, {
    method: 'GET',
    headers: { Authorization: auth.authorizationToken },
    cache: 'no-store',
    redirect: 'error',
    signal,
  });
}

export function isStoredObjectUrl(value:string) { return parseLegacyBlobReference(value)!==null || parseB2ObjectUrl(value,storageLocation())!==null; }
export function legacyBlobReadsEnabled() { return process.env.KHORA_LEGACY_BLOB_READS_ENABLED === 'true'; }
export function describeStoredObject(value:string) {
  const c=storageLocation();
  if(parseB2ObjectUrl(value,c)!==null) return {
    storage_provider:'backblaze_b2' as const, storage_generation:'new' as const,
    availability:'not_checked' as const, migration_status:'not_required' as const,
  };
  if(legacyBlobUrl(value)) return {
    storage_provider:'vercel_blob_legacy' as const, storage_generation:'legacy' as const,
    availability:(legacyBlobReadsEnabled()?'not_checked':'temporarily_unavailable') as 'not_checked'|'temporarily_unavailable',
    migration_status:'pending' as const,
  };
  return {
    storage_provider:'unknown' as const, storage_generation:'unknown' as const,
    availability:'not_checked' as const, migration_status:'not_required' as const,
  };
}
export function isLegacyBlobTemporarilyUnavailable(error:unknown) {
  return error instanceof Error && error.message === 'storage_legacy_temporarily_unavailable';
}
export async function fetchStoredObject(value:string,init?:RequestInit):Promise<Response> {
  const c=storageLocation(),key=parseB2ObjectUrl(value,c);
  const timeoutSignal=AbortSignal.timeout(REQUEST_TIMEOUT_MS);
  const signal=init?.signal ? AbortSignal.any([init.signal,timeoutSignal]) : timeoutSignal;
  if(key!==null) {
    const auth=await authorize(signal);
    signal.throwIfAborted();
    return fetch(fileDownloadUrl(auth,c.bucket,key),{headers:{Authorization:auth.authorizationToken},cache:'no-store',redirect:'error',signal});
  }
  const legacy = parseLegacyBlobReference(value);
  if(!legacy) throw new Error('storage_reference_not_allowed');
  if(!legacyBlobReadsEnabled()) throw new Error('storage_legacy_temporarily_unavailable');
  return legacyBlobReader(legacy.pathname, legacy.access, signal);
}
export async function putEncryptedObject(pathname:string,data:Buffer,options:{access:'public';contentType?:string;addRandomSuffix?:boolean}) {
  if(data.length<32||data.subarray(0,4).toString('ascii')!=='KHC1') throw new Error('storage_requires_encrypted_envelope');
  if(!b2Enabled()) throw new Error('storage_b2_not_enabled');
  const c=storageLocation(),key=safeObjectKey(pathname.startsWith('khora/')?pathname:'khora/'+pathname);
  const unique=key.replace(/(\.[^/.]+)?$/, `-${randomUUID()}$1`);
  const auth=await authorize();
  let target=await uploadUrl(auth);
  try { await uploadFile(target.uploadUrl,target.authorizationToken,unique,data); }
  catch(error) { if((error as Error & {status?:number}).status === undefined || (error as Error & {status?:number}).status! < 500) throw new Error('storage_b2_write_failed'); target=await uploadUrl(auth); await uploadFile(target.uploadUrl,target.authorizationToken,unique,data).catch(()=>{throw new Error('storage_b2_write_failed');}); }
  const url=b2ObjectUrl(unique,c);
  const readbackResponse=await fetchStoredObject(url);
  if(!readbackResponse.ok) throw new Error('storage_b2_readback_failed');
  const readback=Buffer.from(await readbackResponse.arrayBuffer());
  const expectedHash=createHash('sha256').update(data).digest('hex');
  const readbackHash=createHash('sha256').update(readback).digest('hex');
  if(readback.length!==data.length||readbackHash!==expectedHash) throw new Error('storage_b2_readback_integrity_failed');
  return {url,pathname:unique.slice('khora/'.length),contentType:'application/octet-stream',bytes:readback.length,sha256:readbackHash,readbackVerified:true};
}
/** The server mints the opaque upload ID. Browser never receives B2 account/upload tokens. */
export function createStagingUploadId(version:1|2=1) { const id=randomUUID();return version===2?id.slice(0,14)+'8'+id.slice(15):id; }
export const STAGING_CHUNK_BYTES = LEGACY_STAGING_CHUNK_BYTES;
export { PORTABLE_STAGING_CHUNK_BYTES };
function stagingChunkKey(sessionId:string,uploadId:string,index:number) {
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if(!uuid.test(sessionId)||!uuid.test(uploadId)||!Number.isInteger(index)||index<0||index>(stagingTransportVersion(uploadId)===2?12:8)) throw new Error('storage_staging_invalid');
  return safeObjectKey(`khora/staging/chunks/${sessionId}/${uploadId}/${index}.part`);
}
async function uploadB2Bytes(key:string,data:Buffer) {
  const auth=await authorize();
  let target=await uploadUrl(auth);
  try { await uploadFile(target.uploadUrl,target.authorizationToken,key,data); }
  catch(error) { if((error as Error & {status?:number}).status === undefined || (error as Error & {status?:number}).status! < 500) throw new Error('storage_b2_write_failed'); target=await uploadUrl(auth); await uploadFile(target.uploadUrl,target.authorizationToken,key,data).catch(()=>{throw new Error('storage_b2_write_failed');}); }
}
// Private B2 adapter: one write attempt; reconcile its exact readback before ACK.
function portableStageIO(){
 const c=storageLocation();
 return {read:(key:string)=>fetchStoredObject(b2ObjectUrl(key,c)),writeOnce:async(key:string,data:Buffer)=>{
  const auth=await authorize(),target=await uploadUrl(auth);await uploadFile(target.uploadUrl,target.authorizationToken,key,data);
 }};
}
export async function putStagingChunk(sessionId:string,uploadId:string,index:number,data:Buffer) {
  if(!b2Enabled()) throw new Error('storage_b2_not_enabled');
  const chunkBytes=stagingChunkBytes(uploadId);
  if(chunkBytes===null||data.length<=0||data.length>chunkBytes) throw new Error('storage_staging_chunk_invalid');
  const key=stagingChunkKey(sessionId,uploadId,index);
  if(stagingTransportVersion(uploadId)===2){
   const receipt=await ensureStagingBytes(portableStageIO(),key,data);return {index,bytes:receipt.bytes,sha256:receipt.sha256,transportVersion:2 as const};
  }
  await uploadB2Bytes(key,data);
  return {index,bytes:data.length};
}
async function deleteExactB2Versions(auth:B2Auth,key:string) {
  const c=storageLocation();
  const versions=await b2Json<{files:Array<{fileName:string;fileId:string;action:string}>;nextFileName?:string|null;nextFileId?:string|null}>(auth,'b2_list_file_versions',
    {bucketId:c.bucketId,prefix:key,maxFileCount:1000});
  if(versions.nextFileName||versions.nextFileId) throw new Error('storage_staging_versions_exceeded');
  for(const file of versions.files||[]) if(file.fileName===key&&file.fileId&&file.action==='upload') {
    await b2Json(auth,'b2_delete_file_version',{fileName:key,fileId:file.fileId});
  }
}
export async function finalizeStagingUpload(sessionId:string,uploadId:string,totalBytes:number,chunkCount:number,expectedSha256:string) {
  if(!b2Enabled()) throw new Error('storage_b2_not_enabled');
  if(!stagingLayout(uploadId,totalBytes,chunkCount)||!/^([a-f0-9]{64})$/i.test(expectedSha256)) throw new Error('storage_staging_invalid');
  const c=storageLocation();
  if(stagingTransportVersion(uploadId)===2){
   // Validate session and index before any provider I/O.
   stagingChunkKey(sessionId,uploadId,0);
   const finalKey=safeObjectKey('khora/staging/audio/'+sessionId+'/'+uploadId+'.khstaging');
   const receipt=await finalizePortableStage(portableStageIO(),{uploadId,totalBytes,count:chunkCount,digest:expectedSha256,finalKey,chunkKey:index=>stagingChunkKey(sessionId,uploadId,index)});
   if(!receipt.reused){try{const auth=await authorize();for(let index=0;index<chunkCount;index++)await deleteExactB2Versions(auth,stagingChunkKey(sessionId,uploadId,index));}catch{console.warn('[storage] temporary chunk cleanup pending');}}
   return {url:b2ObjectUrl(finalKey,c),bytes:receipt.bytes,sha256:receipt.sha256,transportVersion:2 as const};
  }
  const parts:Buffer[]=[];
  for(let index=0;index<chunkCount;index++) {
    const key=stagingChunkKey(sessionId,uploadId,index);
    const response=await fetchStoredObject(b2ObjectUrl(key,c));
    if(!response.ok) throw new Error('storage_staging_chunk_missing');
    const bytes=Buffer.from(await response.arrayBuffer());
    const expected=index===chunkCount-1?totalBytes-index*STAGING_CHUNK_BYTES:STAGING_CHUNK_BYTES;
    if(bytes.length!==expected) throw new Error('storage_staging_chunk_size_mismatch');
    parts.push(bytes);
  }
  const combined=Buffer.concat(parts,totalBytes);
  const digest=createHash('sha256').update(combined).digest('hex');
  if(digest.toLowerCase()!==expectedSha256.toLowerCase()) throw new Error('storage_staging_integrity_failed');
  const finalKey=safeObjectKey(`khora/staging/audio/${sessionId}/${uploadId}.khstaging`);
  await uploadB2Bytes(finalKey,combined);
  // Only exact, server-created chunk names for this upload are removed, after final readback succeeds.
  const check=await fetchStoredObject(b2ObjectUrl(finalKey,c));
  if(!check.ok) throw new Error('storage_staging_finalize_readback_failed');
  const readback=Buffer.from(await check.arrayBuffer());
  if(readback.length!==combined.length||createHash('sha256').update(readback).digest('hex')!==digest) throw new Error('storage_staging_finalize_integrity_failed');
  try {
    const auth=await authorize();
    for(let index=0;index<chunkCount;index++) await deleteExactB2Versions(auth,stagingChunkKey(sessionId,uploadId,index));
  } catch { console.warn('[storage] temporary chunk cleanup pending'); }
  return {url:b2ObjectUrl(finalKey,c),bytes:readback.length,sha256:digest};
}
export function isStagingObject(value:string,sessionId:string) {
  const c=storageLocation(),key=parseB2ObjectUrl(value,c);
  if(key!==null)return stagingKeyForSession(key,sessionId);
  const legacy = parseLegacyBlobReference(value);
  return legacy !== null && legacy.pathname.startsWith(`staging/audio/${sessionId}/`);
}
export async function deleteStagedObject(value:string,sessionId:string) {
  if(!isStagingObject(value,sessionId))throw new Error('storage_delete_not_staging');
  const c=storageLocation(),key=parseB2ObjectUrl(value,c);
  if(key===null){
    const legacy = parseLegacyBlobReference(value);
    if(!legacy) throw new Error('storage_delete_not_staging');
    await delBlob(legacy.pathname);
    return;
  }
  const auth=await authorize();
  const versions=await b2Json<{files:Array<{fileName:string;fileId:string;action:string}>;nextFileName?:string|null;nextFileId?:string|null}>(auth,'b2_list_file_versions',
    {bucketId:c.bucketId,prefix:key,maxFileCount:10});
  if(versions.nextFileName||versions.nextFileId)throw new Error('storage_staging_versions_exceeded');
  for(const file of versions.files||[]) if(file.fileName===key&&file.fileId&&file.action==='upload') {
    await b2Json(auth,'b2_delete_file_version',{fileName:key,fileId:file.fileId});
  }
}
export async function listB2Objects() {
  if(!b2Enabled())return [];
  const c=storageLocation(),auth=await authorize(),objects:{url:string;pathname:string;size:number;uploadedAt:Date}[]=[];
  let startFileName:string|undefined;
  for(let pageNo=0;pageNo<100;pageNo++) {
    const page=await b2Json<{files:Array<{fileName:string;contentLength:number;uploadTimestamp:number;action:string}>;nextFileName?:string|null}>(auth,'b2_list_file_names',
      {bucketId:c.bucketId,prefix:'khora/dictado/',maxFileCount:1000,...(startFileName?{startFileName}:{})});
    for(const f of page.files||[]) if(f.action==='upload'&&f.fileName?.startsWith('khora/dictado/')) objects.push({url:b2ObjectUrl(f.fileName,c),pathname:f.fileName.slice('khora/'.length),size:f.contentLength||0,uploadedAt:new Date(f.uploadTimestamp||0)});
    if(!page.nextFileName) return objects;
    if(page.nextFileName===startFileName) throw new Error('storage_listing_incomplete');
    startFileName=page.nextFileName;
  }
  throw new Error('storage_listing_limit');
}


/**
 * Streams one encrypted KHC2 archive to a single native B2 large-file object.
 * Parts are bounded in memory; the finished object is physically downloaded
 * again and checked byte-for-byte by length and SHA-256 before success is returned.
 */
export async function putEncryptedObjectStream(
  pathname: string,
  source: AsyncIterable<Uint8Array>,
  options: {
    contentType?: string;
    partSize?: number;
    verifyReadback: (source: AsyncIterable<Uint8Array>) => Promise<void>;
  },
) {
  if (typeof options.verifyReadback !== 'function') {
    throw new Error('storage_b2_logical_readback_verifier_required');
  }
  const MIN_PART = 5 * 1024 * 1024;
  const MAX_PART = 5 * 1024 * 1024 * 1024;
  const partSize = options.partSize ?? B2_MULTIPART_PART_SIZE;
  if (!Number.isSafeInteger(partSize) || partSize < MIN_PART || partSize > MAX_PART) {
    throw new Error('storage_b2_multipart_part_size_invalid');
  }
  if (!b2Enabled()) throw new Error('storage_b2_not_enabled');
  const c = storageLocation();
  if (!c.bucket || !c.bucketId) throw new Error('storage_b2_bucket_config_missing');
  let auth = await authorize();
  const bucket = await bucketMetadata(auth);
  const encryption = bucket.defaultServerSideEncryption;
  if (
    encryption?.isClientAuthorizedToRead !== true ||
    encryption.value?.mode !== 'SSE-B2' ||
    encryption.value?.algorithm !== 'AES256'
  ) throw new Error('storage_b2_sse_b2_required');

  const key = safeObjectKey(
    pathname.startsWith('khora/') ? pathname : 'khora/' + pathname,
  );
  const started = await b2Json<{ fileId: string }>(
    auth,
    'b2_start_large_file',
    {
      bucketId: c.bucketId,
      fileName: key,
      contentType: options.contentType || 'application/octet-stream',
      fileInfo: {
        format: 'khora-checkpoint-backup-khc2-jsonl-gzip-v1',
        source: 'dictado_checkpoint',
      },
    },
  );
  if (!started.fileId) throw new Error('storage_b2_large_file_start_invalid');
  const fileId = started.fileId;
  let finished = false;
  let totalBytes = 0;
  let partCount = 0;
  const sha256 = createHash('sha256');
  const partSha1Array: string[] = [];

  async function* boundedParts(): AsyncGenerator<Buffer> {
    let chunks: Buffer[] = [];
    let chunkBytes = 0;
    let firstChunk = true;

    for await (const raw of source) {
      const data = Buffer.from(raw);
      if (!data.length) continue;
      if (firstChunk) {
        firstChunk = false;
        if (data.length < 4 || data.subarray(0, 4).toString('ascii') !== 'KHC2') {
          throw new Error('storage_requires_khc2_stream_envelope');
        }
      }
      sha256.update(data);
      totalBytes += data.length;
      let offset = 0;
      while (offset < data.length) {
        const take = Math.min(partSize - chunkBytes, data.length - offset);
        chunks.push(data.subarray(offset, offset + take));
        chunkBytes += take;
        offset += take;
        if (chunkBytes === partSize) {
          yield Buffer.concat(chunks, chunkBytes);
          chunks = [];
          chunkBytes = 0;
        }
      }
    }
    if (chunkBytes > 0) yield Buffer.concat(chunks, chunkBytes);
    if (firstChunk) throw new Error('storage_empty_encrypted_stream');
  }

  async function uploadPart(partNumber: number, part: Buffer): Promise<string> {
    const digest = createHash('sha1').update(part).digest('hex');
    const send = async (target: { fileId: string; uploadUrl: string; authorizationToken: string }) => {
      if (target.fileId !== fileId) throw new Error('storage_b2_upload_part_file_mismatch');
      const response = await fetch(target.uploadUrl, {
        method: 'POST',
        headers: {
          Authorization: target.authorizationToken,
          'X-Bz-Part-Number': String(partNumber),
          'Content-Type': 'application/octet-stream',
          'Content-Length': String(part.length),
          'X-Bz-Content-Sha1': digest,
        },
        body: new Uint8Array(part),
        cache: 'no-store',
        redirect: 'error',
        signal: AbortSignal.timeout(B2_MULTIPART_PART_TIMEOUT_MS),
      });
      const result = await jsonResponse<{ fileId: string; partNumber: number; contentLength: number }>(
        response,
        'storage_b2_upload_part_failed',
      );
      if (result.partNumber !== partNumber || result.contentLength !== part.length) {
        throw new Error('storage_b2_upload_part_response_mismatch');
      }
    };

    let refreshAuth = false;
    let lastError: unknown = new Error('storage_b2_upload_part_failed');
    for (let attempt = 0; attempt <= B2_MULTIPART_PART_RETRIES; attempt += 1) {
      try {
        if (refreshAuth) {
          authCache = null;
          auth = await authorize();
          refreshAuth = false;
        }
        // A new part URL and upload token are requested for every attempt.
        const target = await b2Json<{ fileId: string; uploadUrl: string; authorizationToken: string }>(
          auth,
          'b2_get_upload_part_url',
          { fileId },
        );
        await send(target);
        return digest;
      } catch (error) {
        lastError = error;
        const details = b2ErrorDetails(error);
        const retryable = isRetryableB2PartError(error);
        const willRetry = retryable && attempt < B2_MULTIPART_PART_RETRIES;
        const delayMs = willRetry ? B2_MULTIPART_RETRY_BASE_DELAY_MS * (2 ** attempt) : 0;

        console[willRetry ? 'warn' : 'error']('[storage] B2 multipart part upload attempt failed', {
          partNumber,
          attempt: attempt + 1,
          maxAttempts: B2_MULTIPART_PART_RETRIES + 1,
          httpStatus: details.status ?? null,
          providerCode: details.providerCode ?? null,
          retrying: willRetry,
          nextDelayMs: delayMs,
        });

        if (!willRetry) {
          const failure = new Error('storage_b2_upload_part_failed') as B2HttpError & {
            attempts?: number;
            partNumber?: number;
          };
          failure.status = details.status;
          failure.providerCode = details.providerCode;
          failure.attempts = attempt + 1;
          failure.partNumber = partNumber;
          console.error('[storage] B2 multipart part upload exhausted retries', {
            partNumber,
            attempts: failure.attempts,
            httpStatus: failure.status ?? null,
            providerCode: failure.providerCode ?? null,
          });
          throw failure;
        }

        if (isExpiredB2AuthToken(error)) {
          authCache = null;
          refreshAuth = true;
        }
        await wait(delayMs);
      }
    }

    throw lastError;
  }

  try {
    for await (const part of boundedParts()) {
      partCount += 1;
      if (partCount > 10000) throw new Error('storage_b2_large_file_part_limit');
      partSha1Array.push(await uploadPart(partCount, part));
    }

    if (totalBytes < MIN_PART || partCount < 2) {
      throw new Error('storage_b2_large_file_requires_two_parts');
    }

    const expectedSha256 = sha256.digest('hex');
    await b2Json(
      auth,
      'b2_finish_large_file',
      { fileId, partSha1Array },
    );
    finished = true;

    const response = await fetch(fileDownloadUrl(auth, c.bucket, key), {
      headers: { Authorization: auth.authorizationToken },
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(240000),
    });
    if (!response.ok || !response.body) throw new Error('storage_b2_readback_failed');

    const readbackHash = createHash('sha256');
    let readbackBytes = 0;
    async function* readbackChunks(): AsyncGenerator<Buffer> {
      const reader = response.body!.getReader();
      let completed = false;
      try {
        while (true) {
          const next = await reader.read();
          if (next.done) {
            completed = true;
            return;
          }
          const chunk = Buffer.from(next.value);
          readbackHash.update(chunk);
          readbackBytes += chunk.length;
          yield chunk;
        }
      } finally {
        if (!completed) await reader.cancel().catch(() => undefined);
        reader.releaseLock();
      }
    }

    const logicalReadback = readbackChunks();
    try {
      await options.verifyReadback(logicalReadback);
    } finally {
      await logicalReadback.return(undefined);
    }

    const readbackSha256 = readbackHash.digest('hex');
    if (readbackBytes !== totalBytes || readbackSha256 !== expectedSha256) {
      throw new Error('storage_b2_readback_integrity_failed');
    }

    return {
      url: b2ObjectUrl(key, c),
      pathname: key.slice('khora/'.length),
      bytes: readbackBytes,
      sha256: readbackSha256,
      partCount,
      fileId,
      readbackVerified: true as const,
      logicalReadbackVerified: true as const,
    };
  } catch (error) {
    if (!finished) {
      await b2Json(auth, 'b2_cancel_large_file', { fileId }).catch(() => undefined);
    }
    throw error;
  }
}
