import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {cifrarBytes} from "../../lib/server/cripto";
import {recoverImportReceipt,IMPORT_RECEIPT_SQL} from "../../lib/server/import-receipt";
import {handleImportReceipt} from "../../lib/server/import-receipt-http";
import {b2ObjectUrl} from "../../lib/storage/object-reference";
import {importAndTranscribeAudio} from "../../lib/client/import-audio-file";
const origin="https://khora-fixture.example.invalid",usuario="fixture@example.invalid",sessionId="00000000-0000-4000-8000-000000000108";
const uploadId="00000000-0000-8000-8000-000000000109";
const location={bucket:"fixture-khora",region:"us-west-004"};
const audio=Buffer.alloc(128,4);audio.write("RIFF");audio.write("WAVE",8);
const sha=(x:Buffer)=>createHash("sha256").update(x).digest("hex");
const packet={sessionId,bytes:audio.length,sha256:sha(audio),originalName:"original.wav"};
const input={...packet,usuario};
const row={blob_url:b2ObjectUrl("khora/dictado/"+sessionId+"/1.wav-00000000-0000-4000-8000-000000000110.khc",location),blob_path:"dictado/"+sessionId+"/1.wav.khc",bytes:audio.length,sha256:packet.sha256,original_name:packet.originalName,mime_type:"audio/wav"};
const receipt={sessionId,audioUrl:row.blob_url,audioBytes:audio.length,sha256:packet.sha256,mimeType:row.mime_type,originalName:packet.originalName,estado:"audio_almacenado",verificado:true as const,recuperado:true as const};
const request=(body:unknown=packet,requestOrigin=origin,url=origin,site="same-origin")=>new Request(url+"/api/audio/importar/recibo",{method:"POST",headers:{"Content-Type":"application/json","Origin":requestOrigin,"Sec-Fetch-Site":site},body:JSON.stringify(body)});
test("C108 HTTP exact owner comes from authenticated session; no cache",async()=>{
 let calls=0;const result=await handleImportReceipt(request(),usuario,origin,async p=>{calls++;assert.deepEqual(p,input);return receipt;});
 assert.equal(result.status,200);assert.equal(result.headers.get("Cache-Control"),"private, no-store");assert.deepEqual(await result.json(),receipt);assert.equal(calls,1);
});
test("C108 HTTP refuses unauthenticated, disabled and noncanonical or foreign origins before lookup",async()=>{
 let calls=0;const recover=async()=>{calls++;return receipt};
 const cases:[Request,string|undefined,string|undefined,number][]=[
 [request(),undefined,origin,401],[request(),usuario,undefined,503],[request(),usuario,"http://insecure.invalid",503],[request(packet,"https://foreign.invalid"),usuario,origin,403],[request(packet,origin,"https://foreign.invalid"),usuario,origin,403],[request(packet,origin,origin,"cross-site"),usuario,origin,403]];
 for(const [r,u,o,status] of cases)assert.equal((await handleImportReceipt(r,u,o,recover)).status,status);
 assert.equal(calls,0);
});
test("C108 HTTP refuses caller owner, staging reference, malformed and oversized packet",async()=>{
 let calls=0;const recover=async()=>{calls++;return receipt};
 for(const p of [{...packet,usuario:"foreign"},{...packet,stagingUrl:"https://other.invalid"},{...packet,sha256:"0"},{...packet,bytes:0},{...packet,originalName:"x".repeat(9000)},{...packet,originalName:"bad\nname"},null]){
  assert.equal((await handleImportReceipt(request(p),usuario,origin,recover)).status,400);
 }
 assert.equal(calls,0);
});
test("C108 HTTP hides internal failure details and rejects mismatching receipt",async()=>{
 const expected:[string,number][]=[["receipt_not_confirmed",404],["receipt_source_changed",409],["fixture-private-db-url",502]];
 for(const [code,status] of expected){const r=await handleImportReceipt(request(),usuario,origin,async()=>{throw Error(code)});assert.equal(r.status,status);assert.ok(!(await r.text()).includes(code));}
 const r=await handleImportReceipt(request(),usuario,origin,async()=>({...receipt,sha256:"a".repeat(64)}));assert.equal(r.status,502);
});
test("C108 service verifies original ciphertext, rejects changed canonical row and plaintext",async()=>{
 const prior=process.env.X_KHORA_KEY;process.env.X_KHORA_KEY="11".repeat(32);
 try{
 const cipher=cifrarBytes(audio);let queries=0,reads=0;
 const deps={location,query:async(sql:string,params:unknown[])=>{queries++;assert.equal(sql,IMPORT_RECEIPT_SQL);assert.deepEqual(params,[sessionId,usuario,audio.length,packet.sha256,packet.originalName]);return{rows:[row]}},read:async(url:string)=>{reads++;assert.equal(url,row.blob_url);return new Response(new Uint8Array(cipher))}};
 assert.deepEqual(await recoverImportReceipt(input,deps),receipt);assert.equal(queries,2);assert.equal(reads,1);
 const wrong={...deps,query:async()=>({rows:[{...row,blob_url:row.blob_url+"?signed=fixture"}]})};await assert.rejects(recoverImportReceipt(input,wrong),/receipt_integrity_mismatch/);
 const plain={...deps,read:async()=>new Response(new Uint8Array(Buffer.concat([audio,Buffer.alloc(32)])))};await assert.rejects(recoverImportReceipt(input,plain),/receipt_integrity_mismatch/);
 const corrupt=Buffer.from(cipher);corrupt[16]^=1;await assert.rejects(recoverImportReceipt(input,{...deps,read:async()=>new Response(new Uint8Array(corrupt))}));
 let n=0;await assert.rejects(recoverImportReceipt(input,{...deps,query:async()=>({rows:++n===1?[row]:[]})}),/receipt_not_confirmed/);
 }finally{if(prior===undefined)delete process.env.X_KHORA_KEY;else process.env.X_KHORA_KEY=prior;}
});
type Issue="lost"|"http503"|"missing"|"wrong"|"denied"|"stale"|"normal"|"bad200"|"legacy";
async function clientFixture(issue:Issue){
 const originalFetch=globalThis.fetch;let writes=0,lookups=0,stt=0,processed=false;const encryptedParts:Buffer[]=[];
 const file=new File([new Uint8Array(audio)],packet.originalName,{type:"audio/wav"});
 globalThis.fetch=async(url,init)=>{
  const path=String(url);const j=(data:unknown,status=200)=>Response.json(data,{status});
  if(path==="/api/audio/importar/token")return j(issue==="legacy"?{provider:"b2",uploadId:"00000000-0000-4000-8000-000000000109",chunkSize:4*1024*1024}:{provider:"b2",uploadId,chunkSize:2*1024*1024,transportVersion:2});
  if(path==="/api/audio/importar/parte"){const f=init?.body as FormData,part=f.get("chunk");assert(part instanceof Blob);const b=Buffer.from(await part.arrayBuffer());encryptedParts.push(b);return j({ok:true,index:0,bytes:b.length,sha256:sha(b),transportVersion:2});}
  if(path==="/api/audio/importar/finalizar"){const b=Buffer.concat(encryptedParts);return j({provider:"b2",url:"fixture-stage",bytes:b.length,sha256:sha(b),verificado:true,transportVersion:2});}
  if(path==="/api/audio/importar/procesar"){
   writes++;processed=true;
   if(["lost","missing","wrong","stale","legacy"].includes(issue))throw new TypeError("lost ACK");
   if(issue==="http503")return j({detail:"ambiguous"},503);
   if(issue==="denied")return j({detail:"denied"},403);
   if(issue==="bad200")return j({...receipt,sha256:"0".repeat(64)});
   return j(receipt);
  }
  if(path==="/api/audio/importar/recibo"){
   lookups++;assert.deepEqual(JSON.parse(String(init?.body)),packet);
   if(issue==="missing")return j({detail:"not found"},404);
   return j(issue==="wrong"?{...receipt,sha256:"0".repeat(64)}:receipt);
  }
  throw Error("Unexpected request "+path);
 };
 try{
  let result:Awaited<ReturnType<typeof importAndTranscribeAudio>>|undefined;
  try{result=await importAndTranscribeAudio({file,sessionId,previewText:"fixture",isCurrent:()=>issue!=="stale"||!processed,transcribe:async()=>{stt++;return{ok:true,status:200,data:{exito:true,estadoTranscripcion:"completo"}}}});}catch(e){if(issue!=="legacy")throw e;}
  return {writes,lookups,stt,ok:result?.ok===true,verified:result?.data.verificado===true};
 }finally{globalThis.fetch=originalFetch;}
}
test("C108 client recovers lost or ambiguous processing ACK without second write",async()=>{for(const issue of ["lost","http503"] as const)assert.deepEqual(await clientFixture(issue),{writes:1,lookups:1,stt:1,ok:true,verified:true});});
test("C108 client rejects unavailable or inconsistent receipt without STT",async()=>{for(const issue of ["missing","wrong"] as const)assert.deepEqual(await clientFixture(issue),{writes:1,lookups:1,stt:0,ok:false,verified:false});});
test("C108 client preserves v1, denial, stale and malformed success behavior",async()=>{
 for(const issue of ["denied","stale","bad200","legacy"] as const)assert.deepEqual(await clientFixture(issue),{writes:1,lookups:0,stt:0,ok:false,verified:false});
 assert.deepEqual(await clientFixture("normal"),{writes:1,lookups:0,stt:1,ok:true,verified:true});
});
