import assert from "node:assert/strict";
import test from "node:test";
import { handleDurableTranscription,wantsDurableTranscription } from "../../lib/server/transcripcion-http";
import { transcribeStoredSessionResumable } from "../../lib/client/resumable-transcription";
import { transcribeStoredSessionForOrigin } from "../../lib/client/authoritative-transcription";
import { RESUME_HEADER,RESUME_VERSION,SESSION_HEADER,OP_HEADER,SOURCE_HEADER,parseResumePacket,resolveResumeGate } from "../../lib/transcripcion/durable-protocol";
const origin="https://khora.example.invalid",sessionId="test-session",id="a".repeat(64),source="b".repeat(64),attemptId="00000000-0000-4000-8000-000000000001",owner="owner@example.invalid";
const final={exito:true,textoAutoritativo:"texto",textoFinal:"texto final",estadoTranscripcion:"parcial" as const,partesFallidas:[2],partesProcesadas:1,totalPartes:2,perdidaDetectada:true,motivoReconciliacion:"fixture"};
const packet={khoraTranscription:{action:"advance",sessionId,attemptId}};
const req=(options:Record<string,string>={})=>new Request(origin+"/api/transcribir/sesion",{method:"POST",headers:{Origin:origin,[RESUME_HEADER]:RESUME_VERSION,"Sec-Fetch-Site":"same-origin",...options}});
function fixture(){
 let advance=0,results=0;const seen:unknown[]=[];
 const deps={
  advance:async(p:any)=>{advance++;seen.push(p);return {operationId:id,sourceRevision:source,revision:"c".repeat(64),attemptId,next:Math.min(advance,2),total:2,estado:advance<2?"pendiente" as const:"completa" as const,resultado:final};},
  result:async(p:any)=>{results++;seen.push(p);return {operationId:id,sourceRevision:source,total:2,resultado:final};}
 };
 return {deps,seen,counts:()=>[advance,results]};
}
test("C103 old shape cannot accidentally run v1; nested packet cannot run old route",()=>{
 assert(!wantsDurableTranscription(new Request(origin,{method:"POST"}),{sessionId,previewText:"old"}));
 assert(wantsDurableTranscription(req(),packet));assert.equal((packet as any).sessionId,undefined);assert.equal((packet as any).volcadoId,undefined);
 assert.equal(parseResumePacket({...packet,sessionId}),null);
});
test("C103 HTTP fails closed before work for no auth, wrong origin, disabled, bad version, impersonation",async()=>{
 const f=fixture();
 for(const [request,body,user,configured,status] of [
  [req(),packet,undefined,origin,401],
  [req(),packet,owner,undefined,503],
  [req(),packet,owner,origin+"/",503],
  [req({Origin:"https://wrong.example.invalid"}),packet,owner,origin,403],
  [req({"Sec-Fetch-Site":"same-site"}),packet,owner,origin,403],
  [req({[RESUME_HEADER]:"v2"}),packet,owner,origin,400],
  [req(),{khoraTranscription:{...packet.khoraTranscription,usuario:"foreign"}},owner,origin,400],
  [req(),{khoraTranscription:{...packet.khoraTranscription,expectedOperationId:id,retryFrom:id}},owner,origin,400]
 ] as const){
  const r=await handleDurableTranscription(request,body,user,configured,f.deps);assert.equal(r.status,status);assert.equal(r.headers.get("cache-control"),"private, no-store");
 }
 assert.deepEqual(f.counts(),[0,0]);
});
test("C103 advance returns only progress even when worker completes, result is separate and exact",async()=>{
 const f=fixture();
 for(let n=1;n<=2;n++){const r=await handleDurableTranscription(req(),packet,owner,origin,f.deps);assert.equal(r.status,202);const p=await r.json();assert.equal(p.next,n);assert.equal(p.resultado,undefined);assert.equal(p.textoFinal,undefined);assert.equal(Object.keys(p).length,7);}
 const r=await handleDurableTranscription(req(),{khoraTranscription:{action:"result",sessionId,attemptId,expectedOperationId:id,previewText:"preview"}},owner,origin,f.deps);
 assert.equal(r.status,200);assert.deepEqual(await r.json(),final);assert.equal(r.headers.get(OP_HEADER),id);assert.equal(r.headers.get(SESSION_HEADER),sessionId);assert.equal(r.headers.get(SOURCE_HEADER),source);
 assert.deepEqual(f.counts(),[2,1]);assert.equal((f.seen[0] as any).usuario,owner);assert.equal((f.seen[0] as any).includeResult,false);
});
test("C103 server maps stale/revoked to conflict without leaking errors",async()=>{
 const f=fixture();
 f.deps.advance=async()=>{throw Error("operacion_revocada");};
 assert.equal((await handleDurableTranscription(req(),packet,owner,origin,f.deps)).status,409);
 f.deps.advance=async()=>{throw Error("secret://private-object");};
 const r=await handleDurableTranscription(req(),packet,owner,origin,f.deps);assert.equal(r.status,500);assert(!((await r.text()).includes("secret")));
});
test("C103 client and HTTP complete partial result without intermediate text or legacy request",async()=>{
 const f=fixture();const bodies:any[]=[];
 const out=await transcribeStoredSessionResumable(sessionId,"preview",{attemptId,delay:async()=>{},fetchImpl:async(url,init)=>{
  assert.equal(url,"/api/transcribir/sesion");assert.equal(init?.redirect,"error");assert.equal(init?.credentials,"same-origin");const b=JSON.parse(String(init?.body));bodies.push(b);
  return handleDurableTranscription(req(),b,owner,origin,f.deps);
 }});
 assert(out.ok);assert.deepEqual(out.data,final);assert.deepEqual(f.counts(),[2,1]);
 assert(bodies.every(b=>!b.sessionId&&!b.volcadoId));assert.equal(bodies[0].khoraTranscription.previewText,undefined);assert.equal(bodies[1].khoraTranscription.expectedOperationId,id);assert.equal(bodies[2].khoraTranscription.previewText,"preview");
});
const progress=(n:number,extra:Record<string,unknown>={})=>({sessionId,attemptId,operationId:id,sourceRevision:source,next:n,total:2,estado:n===2?"completa":"pendiente",...extra});
const response=(v:unknown,status=202,extra:Record<string,string>={})=>Response.json(v,{status,headers:{[RESUME_HEADER]:RESUME_VERSION,...extra}});
test("C103 lost first response retries identical attempt and resumes at confirmed cursor",async()=>{
 const sent:string[]=[];let count=0;
 const out=await transcribeStoredSessionResumable(sessionId,"preview",{attemptId,delay:async()=>{},fetchImpl:async(_url,init)=>{
  sent.push(String(init?.body));count++;
  if(count===1)throw Error("network after commit");
  if(count===2)return response(progress(2));
  return response(final,200,{[SESSION_HEADER]:sessionId,[OP_HEADER]:id,[SOURCE_HEADER]:source});
 }});
 assert(out.ok);assert.equal(sent[0],sent[1]);assert.equal(count,3);
});
test("C103 old server, non-JSON success, malformed cursor and changed source cannot trigger legacy fallback",async()=>{
 for(const f of [
  async()=>Response.json({detail:"legacy"}, {status:400}),
  async()=>new Response("not-json",{status:200,headers:{[RESUME_HEADER]:RESUME_VERSION}}),
  async()=>response(progress(3)),
  async()=>response(progress(1,{sessionId:"foreign"})),
  async()=>response(progress(1,{estado:"completa"}))
 ]){
  let count=0;const o=await transcribeStoredSessionResumable(sessionId,"preview",{attemptId,delay:async()=>{},fetchImpl:async()=>{count++;return f();}});
  assert(!o.ok);assert.equal(count,1);
 }
 let n=0;const o=await transcribeStoredSessionResumable(sessionId,"preview",{attemptId,delay:async()=>{},fetchImpl:async()=>response(++n===1?progress(1):progress(2,{sourceRevision:"d".repeat(64)}))});assert(!o.ok);assert.equal(n,2);
});
test("C103 client refuses incoherent final binding and never publishes stale session",async()=>{
 for(const bad of [{[OP_HEADER]:"e".repeat(64)},{[SESSION_HEADER]:"foreign"},{[SOURCE_HEADER]:"d".repeat(64)}]){
  let count=0;const o=await transcribeStoredSessionResumable(sessionId,"preview",{attemptId,delay:async()=>{},fetchImpl:async()=>++count===1?response(progress(2)):response(final,200,{[SESSION_HEADER]:sessionId,[OP_HEADER]:id,[SOURCE_HEADER]:source,...bad})});assert(!o.ok);assert.equal(count,2);
 }
 let valid=true;let calls=0;
 const o=await transcribeStoredSessionResumable(sessionId,"preview",{attemptId,isCurrent:()=>valid,delay:async()=>{},fetchImpl:async()=>{calls++;valid=false;return response(progress(2));}});
 assert(!o.ok);assert.equal(calls,1);
});
test("C103 explicit retry is bound and retries only same packet respecting Retry-After",async()=>{
 const sent:any[]=[],waits:number[]=[];let n=0;const parent="f".repeat(64);
 const o=await transcribeStoredSessionResumable(sessionId,"preview",{attemptId,retryFrom:parent,delay:async ms=>{waits.push(ms);},fetchImpl:async(_u,i)=>{
  sent.push(JSON.parse(String(i?.body)).khoraTranscription);n++;
  if(n===1)return response({detail:"busy"},429,{"Retry-After":"4"});
  if(n===2)return response(progress(1));
  if(n===3)return response(progress(2));
  return response(final,200,{[SESSION_HEADER]:sessionId,[OP_HEADER]:id,[SOURCE_HEADER]:source});
 }});
 assert(o.ok);assert.deepEqual(sent[0],sent[1]);assert.equal(sent[0].retryFrom,parent);assert.equal(sent[2].retryFrom,undefined);assert.equal(sent[2].expectedOperationId,id);assert.deepEqual(waits,[4000]);
});
test("C103 incomplete and inconsistent final results are rejected",async()=>{
 const f=fixture();f.deps.result=async()=>{throw Error("operacion_incompleta");};
 const r=await handleDurableTranscription(req(),{khoraTranscription:{action:"result",sessionId,attemptId,expectedOperationId:id,previewText:"preview"}},owner,origin,f.deps);assert.equal(r.status,409);assert.deepEqual(f.counts(),[0,0]);
 let n=0;const o=await transcribeStoredSessionResumable(sessionId,"preview",{attemptId,delay:async()=>{},fetchImpl:async()=>++n===1?response(progress(2)):response({...final,partesProcesadas:2},200,{[SESSION_HEADER]:sessionId,[OP_HEADER]:id,[SOURCE_HEADER]:source})});assert(!o.ok);
});

test("C103 R02 one server gate, no accidental legacy fallback on invalid or foreign origin",async()=>{
 assert.deepEqual(resolveResumeGate(undefined),{mode:"legacy"});
 assert.deepEqual(resolveResumeGate(""),{mode:"legacy"});
 assert.deepEqual(resolveResumeGate(origin),{mode:"enabled",origin});
 for(const bad of ["http://khora.example.invalid",origin+"/","https://user@khora.example.invalid",origin+"/api",origin+"?q=1"]){
  assert.deepEqual(resolveResumeGate(bad),{mode:"blocked"});
 }
 let requests=0;
 for(const gate of [resolveResumeGate("invalid"),resolveResumeGate(origin)]){
  const r=await transcribeStoredSessionForOrigin(sessionId,"preview",{gate,currentOrigin:"https://foreign.example.invalid",fetchImpl:async()=>{requests++;throw Error("unexpected");}});
  assert(!r.ok);
 }
 assert.equal(requests,0);
});
test("C103 R02 disabled gate sends exactly the historical POST, with no capability roundtrip",async()=>{
 let calls=0;
 const result=await transcribeStoredSessionForOrigin(sessionId,"preview",{gate:resolveResumeGate(undefined),currentOrigin:origin,fetchImpl:async(url,init)=>{
  calls++;assert.equal(url,"/api/transcribir/sesion");assert.deepEqual(JSON.parse(String(init?.body)),{sessionId,previewText:"preview"});
  assert.equal(new Headers(init?.headers).has(RESUME_HEADER),false);return Response.json(final);
 }});
 assert(result.ok);assert.deepEqual(result.data,final);assert.equal(calls,1);assert.equal(result.operationId,undefined);
});
test("C103 R02 gate selects durable path with same-origin proof and no legacy fallback",async()=>{
 const f=fixture();const sent:any[]=[];
 const result=await transcribeStoredSessionForOrigin(sessionId,"preview",{gate:resolveResumeGate(origin),currentOrigin:origin,attemptId,delay:async()=>{},fetchImpl:async(_url,init)=>{
  const b=JSON.parse(String(init?.body));sent.push(b);
  return handleDurableTranscription(req(),b,owner,origin,f.deps);
 }});
 assert(result.ok);assert.equal(result.operationId,id);assert.deepEqual(result.data,final);assert.deepEqual(f.counts(),[2,1]);assert(sent.every(x=>!x.sessionId));
});
test("C103 R02 even a late legacy result cannot overwrite a new capture",async()=>{
 let current=true,requests=0;
 const r=await transcribeStoredSessionForOrigin(sessionId,"preview",{gate:resolveResumeGate(undefined),currentOrigin:origin,isCurrent:()=>current,fetchImpl:async()=>{requests++;current=false;return Response.json(final);}});
 assert(!r.ok);assert.equal(r.status,409);assert.equal(requests,1);assert.equal(r.data.textoFinal,undefined);
});
test("C103 R02 canceled before work never contacts either protocol",async()=>{
 for(const gate of [resolveResumeGate(undefined),resolveResumeGate(origin)]){
  const signal=AbortSignal.abort();let n=0;
  const r=await transcribeStoredSessionForOrigin(sessionId,"preview",{gate,currentOrigin:origin,signal,fetchImpl:async()=>{n++;return Response.json(final);}});
  assert(!r.ok);assert.equal(r.status,409);assert.equal(n,0);
 }
});
