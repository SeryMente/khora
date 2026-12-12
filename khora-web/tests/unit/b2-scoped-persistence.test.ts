import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { putEncryptedObject, fetchStoredObject } from '../../lib/server/object-storage';
import { cifrarBytes, descifrarBytes } from '../../lib/server/cripto';

test('scoped runtime writes encrypted new audio, reads it back, and refuses unverifiable ACK', async () => {
  const fixtures:Record<string,string>={
    KHORA_B2_AUTH_MODE:'bucket-restricted',
    KHORA_OBJECT_STORAGE:'b2',KHORA_B2_BUCKET_ID:'r19-bucket-id',
    KHORA_B2_BUCKET_NAME:'khora-r19-fixture',KHORA_B2_REGION:'us-east-005',
    KHORA_B2_KEY_ID:'r19-restricted-key-id',KHORA_B2_APPLICATION_KEY:'synthetic-r19-key',
    X_KHORA_KEY:'0123456789abcdef'.repeat(4),
  };
  const names=[...Object.keys(fixtures),'KHORA_B2_MASTER_APPLICATION_KEY_ID','KHORA_B2_MASTER_APPLICATION_KEY'];
  const old=Object.fromEntries(names.map(k=>[k,process.env[k]]));
  const originalFetch=globalThis.fetch;
  const objects=new Map<string,Buffer>();
  const calls:string[]=[];
  let corrupt=false;
  const hash=(data:Buffer)=>createHash('sha256').update(data).digest('hex');
  try{
    for(const name of names)delete process.env[name];
    Object.assign(process.env,fixtures);
    globalThis.fetch=(async(input:RequestInfo|URL,init?:RequestInit)=>{
      const url=String(input), headers=new Headers(init?.headers);
      calls.push(url);
      if(url==='https://api.backblazeb2.com/b2api/v4/b2_authorize_account'){
        assert.equal(headers.get('Authorization'),'Basic '+Buffer.from('r19-restricted-key-id:synthetic-r19-key').toString('base64'));
        return Response.json({accountId:'r19-account',authorizationToken:'synthetic-account-token',
          apiInfo:{storageApi:{apiUrl:'https://api.fixture.invalid',downloadUrl:'https://download.fixture.invalid',
            allowed:{capabilities:['listBuckets','listFiles','readFiles','writeFiles','deleteFiles'],buckets:[{id:'r19-bucket-id',name:'khora-r19-fixture'}],namePrefix:null}}}});
      }
      if(url==='https://api.fixture.invalid/b2api/v4/b2_list_buckets'){
        assert.deepEqual(JSON.parse(String(init?.body)),{accountId:'r19-account',bucketId:'r19-bucket-id'});
        return Response.json({buckets:[{accountId:'r19-account',bucketId:'r19-bucket-id',bucketName:'khora-r19-fixture',bucketType:'allPrivate'}]});
      }
      if(url==='https://api.fixture.invalid/b2api/v4/b2_get_upload_url'){
        assert.deepEqual(JSON.parse(String(init?.body)),{bucketId:'r19-bucket-id'});
        return Response.json({bucketId:'r19-bucket-id',uploadUrl:'https://upload.fixture.invalid/file',authorizationToken:'synthetic-upload-token'});
      }
      if(url==='https://upload.fixture.invalid/file'){
        assert.equal(headers.get('Authorization'),'synthetic-upload-token');
        assert.equal(headers.get('X-Bz-Server-Side-Encryption'),'AES256');
        const key=decodeURIComponent(headers.get('X-Bz-File-Name')||'');
        const body=Buffer.from(init?.body as Uint8Array);
        assert.ok(key.startsWith('khora/dictado/'));
        assert.equal(body.subarray(0,4).toString(),'KHC1');
        objects.set(key,body);
        return Response.json({fileId:'fixture-object',fileName:key,contentLength:body.length});
      }
      if(url.startsWith('https://download.fixture.invalid/file/khora-r19-fixture/')){
        assert.equal(headers.get('Authorization'),'synthetic-account-token');
        const key=decodeURIComponent(url.split('/file/khora-r19-fixture/')[1]);
        const body=objects.get(key);
        if(!body)return new Response(null,{status:404});
        return new Response(new Uint8Array(corrupt?Buffer.concat([body,Buffer.from('x')]):body));
      }
      throw new Error('unexpected network target in fixture: '+url);
    }) as typeof fetch;
    const original=Buffer.from('synthetic new record; no user content');
    const encrypted=cifrarBytes(original);
    const receipt=await putEncryptedObject('dictado/r19-fixture.khc',encrypted,{access:'public'});
    assert.equal(receipt.readbackVerified,true);
    assert.equal(receipt.sha256,hash(encrypted));
    const reread=await fetchStoredObject(receipt.url);
    const restored=descifrarBytes(Buffer.from(await reread.arrayBuffer()));
    assert.deepEqual(restored,original);
    assert.equal(hash(restored),hash(original));
    assert.ok(calls.some(url=>url.endsWith('/b2_list_buckets')));
    assert.ok(calls.some(url=>url.endsWith('/b2_get_upload_url')));
    corrupt=true;
    await assert.rejects(()=>putEncryptedObject('dictado/r19-corrupt-fixture.khc',encrypted,{access:'public'}),/storage_b2_readback_integrity_failed/);
  }finally{
    globalThis.fetch=originalFetch;
    for(const name of names){if(old[name]===undefined)delete process.env[name];else process.env[name]=old[name];}
  }
});