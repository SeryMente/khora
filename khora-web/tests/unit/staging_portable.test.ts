import assert from "node:assert/strict";
import test from "node:test";
import { createHash } from "node:crypto";
import { LEGACY_STAGING_CHUNK_BYTES,PORTABLE_STAGING_CHUNK_BYTES,MAX_STAGING_BYTES,stagingTransportVersion,stagingLayout,expectedStagingChunk } from "../../lib/audio/staging-transport";
import { ensureStagingBytes,finalizePortableStage } from "../../lib/server/staging-portable";
import { importAndTranscribeAudio,MAX_IMPORT_AUDIO_BYTES } from "../../lib/client/import-audio-file";
const legacy="00000000-0000-4000-8000-000000000104",portable="00000000-0000-8000-8000-000000000104",session="00000000-0000-4000-8000-000000000105";
const sha=(b:Uint8Array)=>createHash("sha256").update(b).digest("hex");
const size=PORTABLE_STAGING_CHUNK_BYTES;
function store(){
 const objects=new Map<string,Buffer>(),reads:string[]=[],writes:string[]=[];
 let failRead:number|undefined,loseAck=false,dropWrite=false;
 const io={
  read:async(key:string)=>{reads.push(key);const b=objects.get(key);return failRead?new Response(null,{status:failRead}):b?new Response(new Uint8Array(b),{headers:{"Content-Length":String(b.length)}}):new Response(null,{status:404});},
  writeOnce:async(key:string,data:Buffer)=>{writes.push(key);if(dropWrite)throw Error("unavailable");objects.set(key,Buffer.from(data));if(loseAck)throw Error("ACK lost after commit");}
 };
 return {objects,reads,writes,io,failRead:(v:number|undefined)=>{failRead=v;},loseAck:()=>{loseAck=true;},dropWrite:()=>{dropWrite=true;}};
}
test("C104 layout binds 2MiB and 4MiB to distinct IDs, full original capacity preserved",()=>{
 assert.equal(stagingTransportVersion(legacy),1);assert.equal(stagingTransportVersion(portable),2);
 assert.equal(stagingLayout(legacy,MAX_STAGING_BYTES,7)?.chunkBytes,LEGACY_STAGING_CHUNK_BYTES);
 assert.equal(stagingLayout(portable,MAX_STAGING_BYTES,13)?.chunkBytes,size);
 assert.equal(expectedStagingChunk(portable,MAX_STAGING_BYTES,13,12),32);
 assert.equal(expectedStagingChunk(portable,MAX_IMPORT_AUDIO_BYTES+16,13,12),16);
 for(const args of [[portable,MAX_STAGING_BYTES,7,6],[legacy,MAX_STAGING_BYTES,13,12],[portable,MAX_STAGING_BYTES,13,13],[portable,MAX_STAGING_BYTES+1,13,0],["invalid",100,1,0],[portable,20,1,-1]] as const)assert.equal(expectedStagingChunk(args[0],args[1],args[2],args[3]),null);
});
test("C104 exact chunk ACK is physical readback; lost write ACK and replay do not write twice",async()=>{
 const s=store(),b=Buffer.alloc(size,17);s.loseAck();
 const receipt=await ensureStagingBytes(s.io,"chunk0",b);assert.equal(receipt.sha256,sha(b));assert.equal(receipt.reused,false);assert.equal(s.writes.length,1);
 const replay=await ensureStagingBytes(s.io,"chunk0",b);assert.equal(replay.reused,true);assert.equal(s.writes.length,1);assert.deepEqual(s.objects.get("chunk0"),b);
});
test("C104 conflicts, authorization and unknown write outcomes fail without replacing data",async()=>{
 const s=store(),a=Buffer.alloc(64,1),b=Buffer.alloc(64,2);s.objects.set("chunk0",a);
 await assert.rejects(ensureStagingBytes(s.io,"chunk0",b),/integrity_conflict/);assert.deepEqual(s.objects.get("chunk0"),a);assert.equal(s.writes.length,0);
 s.failRead(403);await assert.rejects(ensureStagingBytes(s.io,"absent",a),/read_unavailable/);assert.equal(s.writes.length,0);
 s.failRead(undefined);s.dropWrite();await assert.rejects(ensureStagingBytes(s.io,"absent",a),/write_unconfirmed/);assert.equal(s.writes.length,1);
});
test("C104 rejects a misleading length or an oversized stream before write",async()=>{
 for(const response of [()=>new Response(new Uint8Array(9),{headers:{"Content-Length":"8"}}),()=>new Response(new Uint8Array(7)),()=>new Response(new Uint8Array(8),{headers:{"Content-Length":"9"}})]){
  let writes=0;await assert.rejects(ensureStagingBytes({read:async()=>response(),writeOnce:async()=>{writes++;}},"fixture",Buffer.alloc(8)),/integrity_conflict/);assert.equal(writes,0);
 }
});
test("C104 finalization verifies complete ordered ciphertext and replays after temporary cleanup",async()=>{
 const s=store(),data=Buffer.alloc(MAX_IMPORT_AUDIO_BYTES+16,0x37),digest=sha(data),count=Math.ceil(data.length/size);
 for(let i=0;i<count;i++)s.objects.set("chunk"+i,data.subarray(i*size,Math.min((i+1)*size,data.length)));
 const args={uploadId:portable,totalBytes:data.length,count,digest,finalKey:"final",chunkKey:(i:number)=>"chunk"+i};
 s.loseAck();const r=await finalizePortableStage(s.io,args);assert.equal(r.sha256,digest);assert.equal(r.bytes,data.length);assert.equal(r.reused,false);assert.deepEqual(s.objects.get("final"),data);assert.deepEqual(s.writes,["final"]);
 for(let i=0;i<count;i++)s.objects.delete("chunk"+i);s.reads.length=0;
 const retry=await finalizePortableStage(s.io,args);assert.equal(retry.reused,true);assert.deepEqual(s.reads,["final"]);assert.deepEqual(s.writes,["final"]);
 await assert.rejects(finalizePortableStage(s.io,{...args,digest:"f".repeat(64)}),/integrity_conflict/);assert.deepEqual(s.writes,["final"]);
});
test("C104 missing, corrupt, wrong layout cannot publish a stage",async()=>{
 const s=store(),data=Buffer.alloc(size+16,4),args={uploadId:portable,totalBytes:data.length,count:2,digest:sha(data),finalKey:"final",chunkKey:(i:number)=>"chunk"+i};
 s.objects.set("chunk0",data.subarray(0,size));
 await assert.rejects(finalizePortableStage(s.io,args),/chunk_missing/);
 s.objects.set("chunk1",Buffer.alloc(16,3));await assert.rejects(finalizePortableStage(s.io,args),/integrity_failed/);
 await assert.rejects(finalizePortableStage(s.io,{...args,count:1}),/staging_invalid/);assert.equal(s.writes.length,0);
});
type Mode="normal"|"legacy"|"lost-final"|"bad-chunk"|"bad-policy"|"bad-final";
async function clientFixture(mode:Mode,bytes:number){
 const original=Buffer.alloc(bytes,0x6b);original.set([82,73,70,70],0);
 const file=new File([new Uint8Array(original)],"synthetic.wav",{type:"audio/wav"}),s=store();
 const id=mode==="legacy"?legacy:portable,chunkSize=mode==="legacy"?LEGACY_STAGING_CHUNK_BYTES:size;
 let maxWire=0,policyCalls=0,finalCalls=0,processCalls=0,sttCalls=0,partCalls=0;
 const sentFinal:string[]=[],saved=globalThis.fetch;
 globalThis.fetch=async(input,init)=>{
  const u=String(input);
  if(u==="/api/audio/importar/token"){policyCalls++;const b=JSON.parse(String(init?.body));assert.equal(b.transportVersion,2);assert.equal(b.sessionId,session);return Response.json({provider:"b2",uploadId:id,chunkSize:mode==="bad-policy"?LEGACY_STAGING_CHUNK_BYTES:chunkSize,...(mode==="legacy"?{}:{transportVersion:2})});}
  if(u==="/api/audio/importar/parte"){
   partCalls++;const req=new Request("https://fixture.invalid"+u,{method:"POST",body:init?.body});
   maxWire=Math.max(maxWire,(await req.clone().arrayBuffer()).byteLength);const f=await req.formData();
   const index=Number(f.get("index")),total=Number(f.get("totalBytes")),count=Number(f.get("chunkCount")),chunk=f.get("chunk");
   assert.equal(f.get("uploadId"),id);assert.equal(f.get("sessionId"),session);assert.ok(chunk instanceof Blob);const b=Buffer.from(await chunk.arrayBuffer());assert.equal(b.length,expectedStagingChunk(id,total,count,index));
   const r=await ensureStagingBytes(s.io,"chunk"+index,b);
   return Response.json({ok:true,index,bytes:r.bytes,...(mode==="legacy"?{}:{transportVersion:2,sha256:mode==="bad-chunk"?"0".repeat(64):r.sha256})});
  }
  if(u==="/api/audio/importar/finalizar"){
   finalCalls++;sentFinal.push(String(init?.body));const b=JSON.parse(String(init?.body));assert.equal(b.uploadId,id);
   const r=await finalizePortableStage(s.io,{uploadId:id,totalBytes:b.bytes,count:b.chunkCount,digest:b.sha256,finalKey:"final",chunkKey:i=>"chunk"+i});
   if(!r.reused)for(let i=0;i<b.chunkCount;i++)s.objects.delete("chunk"+i);
   if(mode==="lost-final"&&finalCalls===1)throw new TypeError("lost final ACK");
   return Response.json({provider:"b2",url:"fixture-final",bytes:r.bytes,sha256:r.sha256,verificado:true,...(mode==="legacy"||mode==="bad-final"?{}:{transportVersion:2})});
  }
  if(u==="/api/audio/importar/procesar"){
   processCalls++;const b=JSON.parse(String(init?.body)),cipher=s.objects.get("final");assert.ok(cipher);
   const key=await crypto.subtle.importKey("raw",new Uint8Array(Buffer.from(b.keyBase64,"base64")),"AES-GCM",false,["decrypt"]);
   const clear=Buffer.from(await crypto.subtle.decrypt({name:"AES-GCM",iv:new Uint8Array(Buffer.from(b.ivBase64,"base64"))},key,new Uint8Array(cipher)));
   assert.deepEqual(clear,original);return Response.json({sessionId:session,audioUrl:"fixture-original",audioBytes:clear.length,sha256:sha(clear),verificado:true});
  }
  if(u==="/api/transcribir/sesion"){sttCalls++;return Response.json({exito:true,estadoTranscripcion:"completo"});}
  throw Error("unexpected request "+u);
 };
 try{
  const result=await importAndTranscribeAudio({file,sessionId:session,previewText:"fixture"}).then(x=>({ok:x.ok,verified:x.data.verificado===true}),()=>({ok:false,verified:false}));
  return {...result,policyCalls,partCalls,finalCalls,processCalls,sttCalls,maxWire,sentFinal,finalWrites:s.writes.filter(x=>x==="final").length};
 }finally{globalThis.fetch=saved;}
}
test("C104 actual import client negotiates 2MiB with full 24MiB original and verifies every encrypted chunk",async()=>{
 const r=await clientFixture("normal",MAX_IMPORT_AUDIO_BYTES);
 assert.ok(r.ok&&r.verified);assert.equal(r.partCalls,13);assert.equal(r.finalCalls,1);assert.equal(r.finalWrites,1);assert.equal(r.processCalls,1);assert.equal(r.sttCalls,1);
 assert.ok(r.maxWire<2200000&&4*Math.ceil(r.maxWire/3)<3000000);
 console.log("C104_WIRE_BYTES "+r.maxWire+" BASE64 "+4*Math.ceil(r.maxWire/3));
});
test("C104 actual client replays exact finalization after lost ACK, once per original",async()=>{
 const r=await clientFixture("lost-final",size+17);
 assert.ok(r.ok&&r.verified);assert.equal(r.policyCalls,1);assert.equal(r.partCalls,2);assert.equal(r.finalCalls,2);assert.equal(r.finalWrites,1);assert.equal(r.sentFinal[0],r.sentFinal[1]);assert.equal(r.processCalls,1);assert.equal(r.sttCalls,1);
});
test("C104 explicit legacy layout remains compatible without 2MiB reinterpretation",async()=>{
 const r=await clientFixture("legacy",MAX_IMPORT_AUDIO_BYTES);
 assert.ok(r.ok&&r.verified);assert.equal(r.partCalls,7);assert.equal(r.finalCalls,1);assert.equal(r.processCalls,1);
});
test("C104 rejects false policy, chunk hash, and missing final protocol receipt",async()=>{
 for(const mode of ["bad-policy","bad-chunk","bad-final"] as const){
  const r=await clientFixture(mode,128);assert.equal(r.ok,false);assert.equal(r.processCalls,0);assert.equal(r.sttCalls,0);
  if(mode==="bad-policy")assert.equal(r.partCalls,0);
  if(mode==="bad-chunk")assert.equal(r.finalCalls,0);
 }
});
