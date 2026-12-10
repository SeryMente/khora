import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { b2Endpoint,b2ObjectUrl,parseB2ObjectUrl,legacyBlobUrl,safeObjectKey,stagingKeyForSession } from '../../lib/storage/object-reference';
import { fetchStoredObject,putEncryptedObject,putEncryptedObjectStream,deleteStagedObject,createStagingUploadId,STAGING_CHUNK_BYTES,putStagingChunk,finalizeStagingUpload,inspectB2ReadOnly,describeStoredObject,isStagingObject,B2_MULTIPART_PART_SIZE } from '../../lib/server/object-storage';
const c={bucket:'khora-test-private',region:'us-east-005'};
const session='12345678-1234-1234-1234-123456789012';
test('B2 region cannot become an SSRF host',()=>assert.throws(()=>b2Endpoint('us-east-005.evil.invalid')));
test('stable private B2 locator contains no token or query capability',()=>{const u=b2ObjectUrl(`khora/staging/audio/${session}/1234.khstaging`,c);assert.equal(parseB2ObjectUrl(u,c),`khora/staging/audio/${session}/1234.khstaging`);assert.equal(new URL(u).search,'');});
for(const [name,url] of Object.entries({otherBucket:'https://s3.us-east-005.backblazeb2.com/other-private/khora/a',otherRegion:'https://s3.us-west-004.backblazeb2.com/khora-test-private/khora/a',otherHost:'https://evil.invalid/khora-test-private/khora/a',credentials:'https://user@s3.us-east-005.backblazeb2.com/khora-test-private/khora/a',query:b2ObjectUrl('khora/a',c)+'?token=x',fragment:b2ObjectUrl('khora/a',c)+'#x',encoded:b2ObjectUrl('khora/a',c).replace('khora/','khora%2F'),traversal:b2ObjectUrl('khora/a',c).replace('/a','/../a')}))test('rejects '+name,()=>assert.equal(parseB2ObjectUrl(url,c),null));
for(const path of ['outside/file','khora/../file','khora//file','khora/user@email/file','khora/a%2fb','khora/./file'])test('invalid key '+path,()=>assert.throws(()=>safeObjectKey(path)));
test('legacy Blob URLs stay restricted to explicit HTTPS Blob hosts',()=>{assert.equal(legacyBlobUrl('https://0123456789abcdef.public.blob.vercel-storage.com/dictado/a.khc'),true);assert.equal(legacyBlobUrl('https://not-a-store.blob.vercel-storage.com/a'),false);assert.equal(legacyBlobUrl('https://blob.vercel-storage.com.evil.invalid/a'),false);assert.equal(legacyBlobUrl('http://store.blob.vercel-storage.com/a'),false);assert.equal(legacyBlobUrl('https://u:p@store.blob.vercel-storage.com/a'),false);});
test('staging refs cannot cross sessions',()=>{const key=`khora/staging/audio/${session}/1234.khstaging`;assert.equal(stagingKeyForSession(key,session),true);assert.equal(stagingKeyForSession(key,'99999999-9999-9999-9999-999999999999'),false);});
test('new staging ID is opaque and valid UUIDv4',()=>assert.match(createStagingUploadId(),/^[0-9a-f-]{36}$/i));
test('staging chunks use the fixed 4 MiB B2 transport size',()=>assert.equal(STAGING_CHUNK_BYTES,4*1024*1024));
test('transport rejects cleartext before network access',async()=>{await assert.rejects(()=>putEncryptedObject('dictado/test.khc',Buffer.from('not-an-envelope'),{access:'public'}),/encrypted_envelope/);});
test('new B2 writes fail closed when provider flag is not enabled; no Blob fallback',async()=>{const previous=process.env.KHORA_OBJECT_STORAGE;delete process.env.KHORA_OBJECT_STORAGE;const encrypted=Buffer.concat([Buffer.from('KHC1'),Buffer.alloc(32)]);try{await assert.rejects(()=>putEncryptedObject('dictado/test.khc',encrypted,{access:'public'}),/storage_b2_not_enabled/);await assert.rejects(()=>putStagingChunk(session,createStagingUploadId(),0,Buffer.alloc(100)),/storage_b2_not_enabled/);}finally{if(previous===undefined)delete process.env.KHORA_OBJECT_STORAGE;else process.env.KHORA_OBJECT_STORAGE=previous;}});
test('chunk size and total hash bounds are enforced before network access',async()=>{const previous=process.env.KHORA_OBJECT_STORAGE;process.env.KHORA_OBJECT_STORAGE='b2';try{await assert.rejects(()=>putStagingChunk(session,createStagingUploadId(),0,Buffer.alloc(STAGING_CHUNK_BYTES+1)),/storage_staging_chunk_invalid/);await assert.rejects(()=>finalizeStagingUpload(session,createStagingUploadId(),1024,1,'bad'),/storage_staging_invalid/);}finally{if(previous===undefined)delete process.env.KHORA_OBJECT_STORAGE;else process.env.KHORA_OBJECT_STORAGE=previous;}});
test('untrusted stored URLs are rejected before network access',async()=>{await assert.rejects(()=>fetchStoredObject('http://127.0.0.1/private'),/reference_not_allowed/);});
test('staging deletion rejects original audio URLs',async()=>{await assert.rejects(()=>deleteStagedObject('https://0123456789abcdef.public.blob.vercel-storage.com/dictado/x/1.khc',session),/not_staging/);});
test('legacy Blob objects are classified as pending and reads are paused without contacting Blob',async()=>{
 const previous=process.env.KHORA_LEGACY_BLOB_READS_ENABLED;delete process.env.KHORA_LEGACY_BLOB_READS_ENABLED;
 const url='https://0123456789abcdef.public.blob.vercel-storage.com/dictado/historical.khc';
 try {
  assert.deepEqual(describeStoredObject(url),{storage_provider:'vercel_blob_legacy',storage_generation:'legacy',availability:'temporarily_unavailable',migration_status:'pending'});
  await assert.rejects(()=>fetchStoredObject(url),/storage_legacy_temporarily_unavailable/);
 } finally {if(previous===undefined)delete process.env.KHORA_LEGACY_BLOB_READS_ENABLED;else process.env.KHORA_LEGACY_BLOB_READS_ENABLED=previous;}
});
test('B2 locators are classified independently from legacy Blob',()=>{
 const names=['KHORA_B2_BUCKET_NAME','KHORA_B2_REGION'];
 const before=Object.fromEntries(names.map(k=>[k,process.env[k]]));
 try {
  process.env.KHORA_B2_BUCKET_NAME=c.bucket;process.env.KHORA_B2_REGION=c.region;
  const url=b2ObjectUrl('khora/dictado/new.khc',c);
  assert.deepEqual(describeStoredObject(url),{storage_provider:'backblaze_b2',storage_generation:'new',availability:'not_checked',migration_status:'not_required'});
 } finally { for(const k of names){if(before[k]===undefined)delete process.env[k];else process.env[k]=before[k];} }
});
test('B2 staging objects are scoped to the owning session',()=>{
 const names=['KHORA_B2_BUCKET_NAME','KHORA_B2_REGION'];
 const before=Object.fromEntries(names.map(k=>[k,process.env[k]]));
 try {
  process.env.KHORA_B2_BUCKET_NAME=c.bucket;process.env.KHORA_B2_REGION=c.region;
  const key=`khora/staging/audio/${session}/upload.khstaging`;
  const url=b2ObjectUrl(key,c);
  assert.equal(isStagingObject(url,session),true);
  assert.equal(isStagingObject(url,'99999999-9999-9999-9999-999999999999'),false);
  assert.equal(isStagingObject(b2ObjectUrl('khora/dictado/audio.khc',c),session),false);
 } finally { for(const k of names){if(before[k]===undefined)delete process.env[k];else process.env[k]=before[k];} }
});
test('read-only preflight proves Master Key identity and exact private bucket',async()=>{
 const names=['KHORA_B2_MASTER_APPLICATION_KEY_ID','KHORA_B2_MASTER_APPLICATION_KEY','KHORA_B2_BUCKET_NAME','KHORA_B2_BUCKET_ID','KHORA_B2_REGION'];
 const before=Object.fromEntries(names.map(k=>[k,process.env[k]]));const originalFetch=globalThis.fetch;const calls:string[]=[];
 try{
  process.env.KHORA_B2_MASTER_APPLICATION_KEY_ID='master-id';process.env.KHORA_B2_MASTER_APPLICATION_KEY='synthetic-master-secret';process.env.KHORA_B2_BUCKET_NAME=c.bucket;process.env.KHORA_B2_BUCKET_ID='bucket-123';process.env.KHORA_B2_REGION=c.region;
  globalThis.fetch=(async(input:RequestInfo|URL,init?:RequestInit)=>{
   const url=String(input);calls.push(`${init?.method||'GET'} ${url}`);
   if(url.endsWith('/b2api/v4/b2_authorize_account'))return new Response(JSON.stringify({accountId:'master-id',authorizationToken:'synthetic-account-token',apiInfo:{storageApi:{apiUrl:'https://api.test.b2',downloadUrl:'https://f001.test.b2',allowed:{capabilities:['listBuckets','listFiles','readFiles','writeFiles','deleteFiles','readBucketEncryption','writeBucketEncryption'],buckets:null,namePrefix:null}}}}),{status:200});
   if(url.endsWith('/b2api/v4/b2_list_buckets'))return new Response(JSON.stringify({buckets:[{accountId:'master-id',bucketId:'bucket-123',bucketName:c.bucket,bucketType:'allPrivate',corsRules:[],defaultServerSideEncryption:{isClientAuthorizedToRead:true,value:{mode:'SSE-B2',algorithm:'AES256'}}}]}),{status:200});
   throw new Error('unexpected fetch '+url);
  }) as typeof fetch;
  const result=await inspectB2ReadOnly();assert.equal(result.masterKeyVerified,true);assert.equal(result.bucketPrivate,true);assert.equal(result.sseB2,true);
  assert.equal(calls.length,2);assert.equal(calls.some(x=>x.includes('s3.us-east-005')),false);
 }finally{globalThis.fetch=originalFetch;for(const k of names){if(before[k]===undefined)delete process.env[k];else process.env[k]=before[k];}}
});
test('native B2 encrypted writes use only the server-side bucket upload token',async()=>{
 const names=['KHORA_B2_MASTER_APPLICATION_KEY_ID','KHORA_B2_MASTER_APPLICATION_KEY','KHORA_B2_BUCKET_NAME','KHORA_B2_BUCKET_ID','KHORA_B2_REGION','KHORA_OBJECT_STORAGE'];
 const before=Object.fromEntries(names.map(k=>[k,process.env[k]]));const originalFetch=globalThis.fetch;const calls:Array<{url:string;method:string;headers:Headers;body:BodyInit|null|undefined}>=[];let readbackPayload:Buffer|null=null;
 try{
  process.env.KHORA_B2_MASTER_APPLICATION_KEY_ID='master-id';process.env.KHORA_B2_MASTER_APPLICATION_KEY='synthetic-master-secret';
  process.env.KHORA_B2_BUCKET_NAME=c.bucket;process.env.KHORA_B2_BUCKET_ID='bucket-123';process.env.KHORA_B2_REGION=c.region;process.env.KHORA_OBJECT_STORAGE='b2';
  globalThis.fetch=(async(input:RequestInfo|URL,init?:RequestInit)=>{
   const url=String(input),headers=new Headers(init?.headers);calls.push({url,method:init?.method||'GET',headers,body:init?.body});
   if(url.endsWith('/b2api/v4/b2_authorize_account'))return new Response(JSON.stringify({accountId:'master-id',authorizationToken:'synthetic-account-token',apiInfo:{storageApi:{apiUrl:'https://api.test.b2',downloadUrl:'https://f001.test.b2',allowed:{capabilities:['listBuckets','listFiles','readFiles','writeFiles','deleteFiles'],buckets:null,namePrefix:null}}}}),{status:200});
   if(url.endsWith('/b2api/v4/b2_get_upload_url'))return new Response(JSON.stringify({bucketId:'bucket-123',uploadUrl:'https://pod.test.b2/b2api/v4/b2_upload_file',authorizationToken:'bucket-upload-token'}),{status:200});
   if(url==='https://pod.test.b2/b2api/v4/b2_upload_file')return new Response(JSON.stringify({fileId:'synthetic-file-id',fileName:decodeURIComponent(headers.get('X-Bz-File-Name')||''),contentLength:Number(headers.get('Content-Length'))}),{status:200});
   if(url.startsWith('https://f001.test.b2/file/'))return new Response(readbackPayload ? new Uint8Array(readbackPayload) : null,{status:200});
   throw new Error('unexpected fetch '+url);
  }) as typeof fetch;
  const payload=Buffer.concat([Buffer.from('KHC1'),Buffer.alloc(32,7)]);
  readbackPayload=payload;
  const stored=await putEncryptedObject('dictado/unit-test.khc',payload,{access:'public'});
  assert.match(stored.url,/^https:\/\/s3\.us-east-005\.backblazeb2\.com\/khora-test-private\/khora\/dictado\/unit-test-/);
  const upload=calls.find(x=>x.url==='https://pod.test.b2/b2api/v4/b2_upload_file');assert.ok(upload);
  assert.equal(upload.method,'POST');assert.equal(upload.headers.get('Authorization'),'bucket-upload-token');
  assert.equal(upload.headers.get('Authorization')==='synthetic-account-token',false);
  assert.equal(upload.headers.get('Content-Length'),String(payload.length));assert.equal(upload.headers.get('X-Bz-Content-Sha1'),createHash('sha1').update(payload).digest('hex'));
  assert.equal(upload.headers.get('X-Bz-Server-Side-Encryption'),'AES256');
  const readback=calls.find(x=>x.url.startsWith('https://f001.test.b2/file/'));assert.ok(readback);assert.equal(readback.method,'GET');assert.equal(stored.readbackVerified,true);assert.equal(stored.bytes,payload.length);assert.equal(stored.sha256,createHash('sha256').update(payload).digest('hex'));
  readbackPayload=Buffer.concat([payload,Buffer.from('different')]);
  await assert.rejects(()=>putEncryptedObject('dictado/unit-test-mismatch.khc',payload,{access:'public'}),/storage_b2_readback_integrity_failed/);
  assert.equal(calls.some(x=>x.url.includes('amazonaws.com')||x.url.includes('s3.us-east-005')),false);
 }finally{globalThis.fetch=originalFetch;for(const k of names){if(before[k]===undefined)delete process.env[k];else process.env[k]=before[k];}}
});

test('B2 multipart refreshes expired auth and retries transient part failures three times with fresh upload URLs',async()=>{
 const names=['KHORA_B2_MASTER_APPLICATION_KEY_ID','KHORA_B2_MASTER_APPLICATION_KEY','KHORA_B2_BUCKET_NAME','KHORA_B2_BUCKET_ID','KHORA_B2_REGION','KHORA_OBJECT_STORAGE'];
 const before=Object.fromEntries(names.map(k=>[k,process.env[k]]));const originalFetch=globalThis.fetch;
 let authorizeCalls=0,partUrlCalls=0,uploadCalls=0;const uploaded=new Map<number,Buffer>();
 const payload=Buffer.concat([Buffer.from('KHC2'),Buffer.alloc(5*1024*1024-4,0x37),Buffer.from('tail')]);
 const fail=(status:number,code:string)=>new Response(JSON.stringify({status,code,message:'synthetic transient B2 failure'}),{status});
 try{
  process.env.KHORA_B2_MASTER_APPLICATION_KEY_ID='multipart-master-id';
  process.env.KHORA_B2_MASTER_APPLICATION_KEY='synthetic-multipart-master-secret';
  process.env.KHORA_B2_BUCKET_NAME=c.bucket;process.env.KHORA_B2_BUCKET_ID='bucket-123';
  process.env.KHORA_B2_REGION=c.region;process.env.KHORA_OBJECT_STORAGE='b2';
  globalThis.fetch=(async(input:RequestInfo|URL,init?:RequestInit)=>{
   const url=String(input),headers=new Headers(init?.headers);
   if(url.endsWith('/b2api/v4/b2_authorize_account')){
    authorizeCalls++;
    return new Response(JSON.stringify({accountId:'multipart-master-id',authorizationToken:'multipart-account-token-'+authorizeCalls,apiInfo:{storageApi:{apiUrl:'https://api.test.b2',downloadUrl:'https://f001.test.b2',allowed:{capabilities:['listBuckets','listFiles','readFiles','writeFiles','deleteFiles'],buckets:null,namePrefix:null}}}}),{status:200});
   }
   if(url.endsWith('/b2api/v4/b2_list_buckets'))return new Response(JSON.stringify({buckets:[{accountId:'multipart-master-id',bucketId:'bucket-123',bucketName:c.bucket,bucketType:'allPrivate',defaultServerSideEncryption:{isClientAuthorizedToRead:true,value:{mode:'SSE-B2',algorithm:'AES256'}}}]}),{status:200});
   if(url.endsWith('/b2api/v4/b2_start_large_file'))return new Response(JSON.stringify({fileId:'multipart-file-id'}),{status:200});
   if(url.endsWith('/b2api/v4/b2_get_upload_part_url')){
    partUrlCalls++;
    return new Response(JSON.stringify({fileId:'multipart-file-id',uploadUrl:'https://pod.test.b2/b2api/v4/b2_upload_part',authorizationToken:'multipart-part-token-'+partUrlCalls}),{status:200});
   }
   if(url==='https://pod.test.b2/b2api/v4/b2_upload_part'){
    uploadCalls++;
    if(uploadCalls===1)return fail(401,'expired_auth_token');
    if(uploadCalls===2||uploadCalls===3)return fail(503,'service_unavailable');
    const partNumber=Number(headers.get('X-Bz-Part-Number'));
    uploaded.set(partNumber,Buffer.from(init?.body as Uint8Array));
    return new Response(JSON.stringify({fileId:'multipart-file-id',partNumber,contentLength:Number(headers.get('Content-Length'))}),{status:200});
   }
   if(url.endsWith('/b2api/v4/b2_finish_large_file'))return new Response(JSON.stringify({fileId:'multipart-file-id'}),{status:200});
   if(url.startsWith('https://f001.test.b2/file/'))return new Response(new Uint8Array(payload),{status:200});
   throw new Error('unexpected fetch '+url);
  }) as typeof fetch;
  const result=await putEncryptedObjectStream(
   'backups/unit-test.khc',
   (async function*(){yield payload;})(),
   {partSize:5*1024*1024,verifyReadback:async source=>{for await(const _ of source){}}}
  );
  assert.equal(B2_MULTIPART_PART_SIZE,16*1024*1024);
  assert.equal(result.readbackVerified,true);assert.equal(result.logicalReadbackVerified,true);
  assert.equal(result.partCount,2);assert.equal(result.bytes,payload.length);
  assert.equal(uploadCalls,5);assert.equal(partUrlCalls,5);
  assert.equal(authorizeCalls,2,'expired account/upload authorization must be refreshed exactly once after initial authorization');
  assert.equal(uploaded.get(1)?.length,5*1024*1024);
  assert.equal(uploaded.get(2)?.length,4);
 }finally{
  globalThis.fetch=originalFetch;
  for(const k of names){if(before[k]===undefined)delete process.env[k];else process.env[k]=before[k];}
 }
});


test('historical B2 verification lists and downloads one immutable file version without mutation', async () => {
  const names = [
    'KHORA_B2_MASTER_APPLICATION_KEY_ID',
    'KHORA_B2_MASTER_APPLICATION_KEY',
    'KHORA_B2_BUCKET_NAME',
    'KHORA_B2_BUCKET_ID',
    'KHORA_B2_REGION',
    'KHORA_OBJECT_STORAGE',
  ];
  const before = Object.fromEntries(names.map((key) => [key, process.env[key]]));
  const originalFetch = globalThis.fetch;
  const calls: Array<{ url: string; method: string; authorization: string | null }> = [];
  let deleted = false;
  const payload = Buffer.from('KHC2-synthetic-encrypted-object');
  const fileId = '4_zSyntheticFile_123';
  const fileName = 'khora/backups/dictado_checkpoint/archive-test.jsonl.gz.khc';
  try {
    process.env.KHORA_B2_MASTER_APPLICATION_KEY_ID = 'readback-master-id';
    process.env.KHORA_B2_MASTER_APPLICATION_KEY = 'synthetic-readback-master-secret';
    process.env.KHORA_B2_BUCKET_NAME = c.bucket;
    process.env.KHORA_B2_BUCKET_ID = 'readback-bucket-id';
    process.env.KHORA_B2_REGION = c.region;
    process.env.KHORA_OBJECT_STORAGE = 'b2';

    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method || 'GET';
      const headers = new Headers(init?.headers);
      calls.push({ url, method, authorization: headers.get('Authorization') });

      if (url.endsWith('/b2api/v4/b2_authorize_account')) {
        return new Response(JSON.stringify({
          accountId: 'readback-master-id',
          authorizationToken: 'readback-account-token',
          apiInfo: {
            storageApi: {
              apiUrl: 'https://api.readback.test',
              downloadUrl: 'https://f001.readback.test',
              allowed: {
                capabilities: ['listBuckets', 'listFiles', 'readFiles', 'writeFiles', 'deleteFiles'],
                buckets: null,
                namePrefix: null,
              },
            },
          },
        }), { status: 200 });
      }

      if (url.endsWith('/b2api/v4/b2_list_buckets')) {
        return new Response(JSON.stringify({
          buckets: [{
            accountId: 'readback-master-id',
            bucketId: 'readback-bucket-id',
            bucketName: c.bucket,
            bucketType: 'allPrivate',
            defaultServerSideEncryption: {
              isClientAuthorizedToRead: true,
              value: { mode: 'SSE-B2', algorithm: 'AES256' },
            },
          }],
        }), { status: 200 });
      }

      if (url.endsWith('/b2api/v4/b2_list_file_versions')) {
        const body = JSON.parse(String(init?.body || '{}'));
        assert.equal(body.bucketId, 'readback-bucket-id');
        assert.equal(body.prefix, fileName);
        assert.equal(body.maxFileCount, 1000);
        return new Response(JSON.stringify({
          files: deleted
            ? [
                {
                  fileName,
                  fileId: 'older-file-id',
                  action: 'upload',
                  contentLength: payload.length,
                  contentSha1: 'none',
                  contentType: 'application/octet-stream',
                  uploadTimestamp: 1780000000000,
                },
                {
                  fileName,
                  fileId: 'deleted-file-id',
                  action: 'delete',
                  uploadTimestamp: 1790000000000,
                },
              ]
            : [{
                fileName,
                fileId,
                action: 'upload',
                contentLength: payload.length,
                contentSha1: 'none',
                contentType: 'application/octet-stream',
                fileInfo: {
                  format: 'khora-checkpoint-backup-khc2-jsonl-gzip-v1',
                  source: 'dictado_checkpoint',
                },
                uploadTimestamp: 1790000000000,
              }],
        }), { status: 200 });
      }

      if (url.endsWith('/b2api/v4/b2_download_file_by_id?fileId=' + encodeURIComponent(fileId))) {
        assert.equal(method, 'GET');
        assert.equal(headers.get('Authorization'), 'readback-account-token');
        return new Response(new Uint8Array(payload), {
          status: 200,
          headers: {
            'Content-Length': String(payload.length),
            'X-Bz-File-Id': fileId,
            'X-Bz-File-Name': encodeURIComponent(fileName),
            'X-Bz-Server-Side-Encryption': 'AES256',
            'X-Bz-Content-Sha1': 'none',
          },
        });
      }

      throw new Error('unexpected B2 request: ' + url);
    }) as typeof fetch;

    const { inspectB2ObjectVersion, fetchB2ObjectVersion } = await import('../../lib/server/object-storage');
    const metadata = await inspectB2ObjectVersion('backups/dictado_checkpoint/archive-test.jsonl.gz.khc');
    assert.equal(metadata.fileName, fileName);
    assert.equal(metadata.fileId, fileId);
    assert.equal(metadata.contentLength, payload.length);
    assert.equal(metadata.bucketPrivate, true);
    assert.equal(metadata.sseB2, true);
    assert.equal(metadata.fileInfo.format, 'khora-checkpoint-backup-khc2-jsonl-gzip-v1');

    const response = await fetchB2ObjectVersion(metadata.fileId);
    assert.equal(response.status, 200);
    assert.deepEqual(Buffer.from(await response.arrayBuffer()), payload);

    assert.equal(calls.some((call) => call.url.endsWith('/b2api/v4/b2_list_file_versions') && call.method === 'POST'), true);
    assert.equal(calls.some((call) => call.url.includes('b2_download_file_by_id') && call.method === 'GET'), true);
    assert.equal(calls.some((call) => /b2_(?:start_large_file|upload_part|finish_large_file|delete_file_version|cancel_large_file)/.test(call.url)), false);

    deleted = true;
    await assert.rejects(
      () => inspectB2ObjectVersion('backups/dictado_checkpoint/archive-test.jsonl.gz.khc'),
      /storage_b2_object_not_found/,
      'a later delete marker must not expose an older upload version',
    );
  } finally {
    globalThis.fetch = originalFetch;
    for (const key of names) {
      if (before[key] === undefined) delete process.env[key];
      else process.env[key] = before[key];
    }
  }
});

test('C104 B2 adapter negotiates portable ID, exact readback and finalize replay after cleanup',async()=>{
 const names=['KHORA_B2_MASTER_APPLICATION_KEY_ID','KHORA_B2_MASTER_APPLICATION_KEY','KHORA_B2_BUCKET_NAME','KHORA_B2_BUCKET_ID','KHORA_B2_REGION','KHORA_OBJECT_STORAGE'];
 const before=Object.fromEntries(names.map(k=>[k,process.env[k]]));const originalFetch=globalThis.fetch;
 const stored=new Map<string,Buffer>(),writes:string[]=[],reads:string[]=[],deleted:string[]=[];
 let loseAck=true;
 const size=2*1024*1024,bytes=Buffer.alloc(size+16,0x51),digest=createHash('sha256').update(bytes).digest('hex'),id=createStagingUploadId(2);
 assert.match(id,/^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
 const finalKey='khora/staging/audio/'+session+'/'+id+'.khstaging',key=(i:number)=>'khora/staging/chunks/'+session+'/'+id+'/'+i+'.part';
 try{
  process.env.KHORA_B2_MASTER_APPLICATION_KEY_ID='c104-fixture-id';process.env.KHORA_B2_MASTER_APPLICATION_KEY='c104-fixture-secret';
  process.env.KHORA_B2_BUCKET_NAME=c.bucket;process.env.KHORA_B2_BUCKET_ID='bucket-123';process.env.KHORA_B2_REGION=c.region;process.env.KHORA_OBJECT_STORAGE='b2';
  globalThis.fetch=(async(input:RequestInfo|URL,init?:RequestInit)=>{
   const url=String(input),h=new Headers(init?.headers),json=(x:unknown,status=200)=>Response.json(x,{status});
   if(url.endsWith('/b2api/v4/b2_authorize_account'))return json({accountId:'c104-fixture-id',authorizationToken:'c104-account-token',apiInfo:{storageApi:{apiUrl:'https://api.test.b2',downloadUrl:'https://f001.test.b2',allowed:{capabilities:['listBuckets','listFiles','readFiles','writeFiles','deleteFiles'],buckets:null,namePrefix:null}}}});
   if(url.endsWith('/b2api/v4/b2_get_upload_url'))return json({bucketId:'bucket-123',uploadUrl:'https://pod.test.b2/b2api/v4/b2_upload_file',authorizationToken:'c104-upload-token'});
   if(url.endsWith('/b2api/v4/b2_upload_file')){
    assert.equal(h.get('Authorization'),'c104-upload-token');const k=decodeURIComponent(h.get('X-Bz-File-Name')||'');const body=Buffer.from(init?.body as Uint8Array);
    assert.equal(h.get('X-Bz-Content-Sha1'),createHash('sha1').update(body).digest('hex'));assert.equal(h.get('X-Bz-Server-Side-Encryption'),'AES256');
    writes.push(k);stored.set(k,body);
    if(loseAck){loseAck=false;throw new TypeError('fixture ACK lost after commit');}
    return json({fileName:k,fileId:'fixture:'+k,contentLength:body.length});
   }
   if(url.startsWith('https://f001.test.b2/file/')){
    assert.equal(h.get('Authorization'),'c104-account-token');const k=new URL(url).pathname.split('/').slice(3).map(decodeURIComponent).join('/');reads.push(k);const body=stored.get(k);return body?new Response(new Uint8Array(body),{headers:{'Content-Length':String(body.length)}}):new Response(null,{status:404});
   }
   if(url.endsWith('/b2api/v4/b2_list_file_versions')){
    const body=JSON.parse(String(init?.body));assert.equal(h.get('Authorization'),'c104-account-token');assert.ok([key(0),key(1)].includes(body.prefix));
    return json({files:stored.has(body.prefix)?[{fileName:body.prefix,fileId:'fixture:'+body.prefix,action:'upload'}]:[],nextFileName:null,nextFileId:null});
   }
   if(url.endsWith('/b2api/v4/b2_delete_file_version')){
    const body=JSON.parse(String(init?.body));assert.ok([key(0),key(1)].includes(body.fileName));assert.equal(body.fileId,'fixture:'+body.fileName);deleted.push(body.fileName);stored.delete(body.fileName);return json({fileName:body.fileName,fileId:body.fileId});
   }
   throw Error('unexpected fixture request '+url);
  }) as typeof fetch;
  const first=await putStagingChunk(session,id,0,bytes.subarray(0,size));
  assert.deepEqual(first,{index:0,bytes:size,sha256:createHash('sha256').update(bytes.subarray(0,size)).digest('hex'),transportVersion:2});
  assert.deepEqual(await putStagingChunk(session,id,0,bytes.subarray(0,size)),first);
  await assert.rejects(putStagingChunk(session,id,0,Buffer.alloc(size,1)),/integrity_conflict/);
  await putStagingChunk(session,id,1,bytes.subarray(size));
  const final=await finalizeStagingUpload(session,id,bytes.length,2,digest);
  assert.equal(final.bytes,bytes.length);assert.equal(final.sha256,digest);assert.equal('transportVersion' in final?final.transportVersion:null,2);
  assert.deepEqual(stored.get(finalKey),bytes);assert.deepEqual(writes,[key(0),key(1),finalKey]);assert.deepEqual(deleted,[key(0),key(1)]);
  reads.length=0;assert.deepEqual(await finalizeStagingUpload(session,id,bytes.length,2,digest),final);assert.deepEqual(reads,[finalKey]);
  await assert.rejects(finalizeStagingUpload(session,id,bytes.length,2,'0'.repeat(64)),/integrity_conflict/);assert.deepEqual(writes,[key(0),key(1),finalKey]);
 }finally{globalThis.fetch=originalFetch;for(const k of names){if(before[k]===undefined)delete process.env[k];else process.env[k]=before[k];}}
});
