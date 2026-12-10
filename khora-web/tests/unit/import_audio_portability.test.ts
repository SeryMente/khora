import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { importAndTranscribeAudio, MAX_IMPORT_AUDIO_BYTES } from "../../lib/client/import-audio-file";

const sessionId="00000000-0000-4000-8000-000000000097";
const uploadId="00000000-0000-4000-8000-000000000098";
const chunkSize=4*1024*1024;
const digest=(b:Uint8Array)=>createHash("sha256").update(b).digest("hex");
type Issue="none"|"chunk"|"final"|"original"|"transient"|"denied"|"rate-limit"|"stale";
async function fixture(issue:Issue,size=128){
 const original=Buffer.alloc(size,0x6b);original.set([82,73,70,70],0);
 const file=new File([new Uint8Array(original)],"synthetic.wav",{type:"audio/wav"});
 const chunks=new Map<number,Buffer>(),attempts=new Map<number,number>();
 let encrypted:Buffer|undefined,finalized=0,processed=0,transcribed=0,maxWire=0,maxBase64=0;
 const saved=globalThis.fetch;
 globalThis.fetch=async(input,init)=>{
  const u=String(input);const json=(x:unknown,status=200,headers?:HeadersInit)=>Response.json(x,{status,headers});
  if(u==="/api/audio/importar/token"){const b=JSON.parse(String(init?.body));assert.equal(b.sessionId,sessionId);assert.equal(b.bytes,size+16);return json({provider:"b2",uploadId,chunkSize});}
  if(u==="/api/audio/importar/parte"){
   const req=new Request("http://fixture.invalid"+u,{method:"POST",body:init?.body});
   const wire=(await req.clone().arrayBuffer()).byteLength;maxWire=Math.max(maxWire,wire);maxBase64=Math.max(maxBase64,4*Math.ceil(wire/3));assert.ok(wire<=4500000);assert.ok(4*Math.ceil(wire/3)<=6000000);
   const f=await req.formData();assert.equal(f.get("sessionId"),sessionId);assert.equal(f.get("uploadId"),uploadId);
   const i=Number(f.get("index")),blob=f.get("chunk");assert.ok(blob instanceof Blob);
   const data=Buffer.from(await blob.arrayBuffer()),previous=chunks.get(i);
   if(previous)assert.deepEqual(previous,data);chunks.set(i,data);attempts.set(i,(attempts.get(i)??0)+1);
   if(issue==="transient"&&i===0&&attempts.get(i)===1)throw new TypeError("synthetic lost ACK");
   if(issue==="chunk")return json({ok:true,index:i+1,bytes:data.length});
   if(issue==="denied")return json({detail:"fixture forbidden"},403);
   if(issue==="rate-limit")return json({detail:"fixture rate limited"},429,{"Retry-After":"60"});
   return json({ok:true,index:i,bytes:data.length});
  }
  if(u==="/api/audio/importar/finalizar"){
   finalized++;const b=JSON.parse(String(init?.body));
   encrypted=Buffer.concat([...chunks.entries()].sort((a,b)=>a[0]-b[0]).map(x=>x[1]));assert.equal(encrypted.length,size+16);assert.equal(b.bytes,encrypted.length);assert.equal(b.sha256,digest(encrypted));assert.equal(b.chunkCount,chunks.size);
   return json({provider:"b2",url:"fixture-stage",bytes:encrypted.length,sha256:issue==="final"?"0".repeat(64):digest(encrypted),verificado:true});
  }
  if(u==="/api/audio/importar/procesar"){
   processed++;const b=JSON.parse(String(init?.body));assert.equal(b.stagingUrl,"fixture-stage");assert.ok(encrypted);
   const key=await crypto.subtle.importKey("raw",new Uint8Array(Buffer.from(b.keyBase64,"base64")),"AES-GCM",false,["decrypt"]);
   const recovered=Buffer.from(await crypto.subtle.decrypt({name:"AES-GCM",iv:new Uint8Array(Buffer.from(b.ivBase64,"base64"))},key,new Uint8Array(encrypted)));
   assert.deepEqual(recovered,original);
   return json({sessionId,audioUrl:"fixture-original",audioBytes:size,sha256:issue==="original"?"0".repeat(64):digest(recovered),verificado:true,mimeType:"audio/wav",originalName:"synthetic.wav",estado:"audio_almacenado"});
  }
  if(u==="/api/transcribir/sesion"){transcribed++;assert.equal(JSON.parse(String(init?.body)).sessionId,sessionId);return json({exito:true,estadoTranscripcion:"completo"});}
  throw Error("unexpected request");
 };
 try{
  let result:Awaited<ReturnType<typeof importAndTranscribeAudio>>|undefined,error=false;
  try{result=await importAndTranscribeAudio({file,sessionId,previewText:"synthetic",...(issue==="stale"?{isCurrent:()=>processed===0}:{})});}catch{error=true;}
  return{ok:result?.ok===true,verified:result?.data?.verificado===true,error,finalized,processed,transcribed,chunks:chunks.size,attempts:[...attempts.values()],maxWire,maxBase64};
 }finally{globalThis.fetch=saved;}
}
test("import preserves full 24 MiB source and bounded wire payload",async()=>{const r=await fixture("none",MAX_IMPORT_AUDIO_BYTES);assert.ok(r.ok&&r.verified);assert.equal(r.chunks,7);assert.equal(r.finalized,1);assert.equal(r.processed,1);assert.equal(r.transcribed,1);assert.ok(r.maxWire<=4500000&&r.maxBase64<=6000000);});
test("wrong chunk receipt prevents finalization",async()=>{const r=await fixture("chunk");assert.ok(r.error&&!r.ok&&r.finalized===0&&r.transcribed===0);});
test("wrong stage hash prevents processing",async()=>{const r=await fixture("final");assert.ok(r.error&&!r.ok&&r.processed===0&&r.transcribed===0);});
test("wrong original hash prevents transcription and confirmation",async()=>{const r=await fixture("original");assert.ok(!r.ok&&!r.verified&&r.transcribed===0&&r.processed===1);});
test("lost chunk ACK retries identical ciphertext",async()=>{const r=await fixture("transient");assert.ok(r.ok&&r.attempts[0]===2&&r.finalized===1&&r.processed===1);});
test("permanent denial is not retried",async()=>{const r=await fixture("denied");assert.ok(r.error&&r.attempts[0]===1&&r.finalized===0);});
test("Retry-After beyond bounded foreground wait stops retry",async()=>{const r=await fixture("rate-limit");assert.ok(r.error&&r.attempts[0]===1&&r.finalized===0);});

test("changing capture during import preserves verified original and avoids transcription",async()=>{const r=await fixture("stale");assert.ok(!r.ok&&r.verified&&r.processed===1&&r.transcribed===0);});
