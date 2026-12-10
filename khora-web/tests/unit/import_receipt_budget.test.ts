import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {cifrarBytes} from "../../lib/server/cripto";
import {recoverImportReceipt} from "../../lib/server/import-receipt";
import {handleImportReceipt} from "../../lib/server/import-receipt-http";
import {receiptSignal,withinReceiptBudget,IMPORT_RECEIPT_BUDGET_MS} from "../../lib/server/import-receipt-budget";
import {b2ObjectUrl} from "../../lib/storage/object-reference";
const origin="https://fixture.example.invalid",sessionId="00000000-0000-4000-8000-000000000109",usuario="fixture@example.invalid";
const location={bucket:"fixture-khora",region:"us-west-004"};
const bytes=Buffer.alloc(128,4);bytes.write("RIFF");bytes.write("WAVE",8);
const input={sessionId,usuario,bytes:bytes.length,sha256:createHash("sha256").update(bytes).digest("hex"),originalName:"original.wav"};
const row={blob_url:b2ObjectUrl("khora/dictado/"+sessionId+"/1.wav-00000000-0000-4000-8000-000000000110.khc",location),blob_path:"dictado/"+sessionId+"/1.wav.khc",bytes:bytes.length,sha256:input.sha256,original_name:input.originalName,mime_type:"audio/wav"};
const r={sessionId,audioUrl:row.blob_url,audioBytes:bytes.length,sha256:input.sha256,mimeType:row.mime_type,originalName:input.originalName,estado:"audio_almacenado",verificado:true as const,recuperado:true as const};
function deferred<T>(){let resolve!:(x:T)=>void;const promise=new Promise<T>(r=>resolve=r);return{promise,resolve};}
const tick=()=>new Promise<void>(r=>setImmediate(r));
test("C109 receipt budget rejects a pre-cancelled request without starting work",async()=>{
 const c=new AbortController();c.abort();let calls=0;
 await assert.rejects(withinReceiptBudget(receiptSignal(c.signal),async()=>{calls++;return 1}),/receipt_deadline/);
 await assert.rejects(recoverImportReceipt(input,{location,query:async()=>{calls++;return{rows:[row]}},read:async()=>{calls++;return new Response()}},c.signal),/receipt_deadline/);
 assert.equal(calls,0);assert.equal(IMPORT_RECEIPT_BUDGET_MS,35000);
});
test("C109 timeout while first SQL is pending cannot begin storage after late completion",async()=>{
 const c=new AbortController(),pending=deferred<{rows:typeof row[]}>();let queries=0,reads=0;
 const run=recoverImportReceipt(input,{location,query:()=>{queries++;return pending.promise},read:async()=>{reads++;return new Response()}},c.signal);
 assert.equal(queries,1);c.abort();await assert.rejects(run,/receipt_deadline/);pending.resolve({rows:[row]});await tick();assert.equal(reads,0);assert.equal(queries,1);
});
test("C109 late object response is cancelled and no second query can run",async()=>{
 const c=new AbortController(),pending=deferred<Response>(),started=deferred<AbortSignal>();let queries=0,cancelled=0;
 const run=recoverImportReceipt(input,{location,query:async()=>{queries++;return{rows:[row]}},read:(_url,signal)=>{started.resolve(signal);return pending.promise}},c.signal);
 const readSignal=await started.promise;c.abort();assert(readSignal.aborted);await assert.rejects(run,/receipt_deadline/);
 pending.resolve(new Response(new ReadableStream({cancel(){cancelled++;}})));await tick();assert.equal(cancelled,1);assert.equal(queries,1);
});
test("C109 abort during body stream cancels reader and never returns verified receipt",async()=>{
 const c=new AbortController(),pull=deferred<void>();let queries=0,cancelled=0;
 const run=recoverImportReceipt(input,{location,query:async()=>{queries++;return{rows:[row]}},read:async()=>new Response(new ReadableStream({pull(){pull.resolve();return new Promise(()=>{})},cancel(){cancelled++;}}))},c.signal);
 await pull.promise;c.abort();await assert.rejects(run,/receipt_deadline/);await tick();assert.equal(queries,1);assert.equal(cancelled,1);
});
test("C109 abort after physical verification blocks final receipt even if last SELECT later completes",async()=>{
 const prior=process.env.X_KHORA_KEY;process.env.X_KHORA_KEY="11".repeat(32);
 try{
 const c=new AbortController(),started=deferred<void>(),second=deferred<{rows:typeof row[]}>();let queries=0;
 const cipher=cifrarBytes(bytes);
 const run=recoverImportReceipt(input,{location,query:async()=>{queries++;if(queries===2){started.resolve();return second.promise;}return{rows:[row]}},read:async()=>new Response(new Uint8Array(cipher))},c.signal);
 await started.promise;c.abort();await assert.rejects(run,/receipt_deadline/);second.resolve({rows:[row]});await tick();assert.equal(queries,2);
 }finally{if(prior===undefined)delete process.env.X_KHORA_KEY;else process.env.X_KHORA_KEY=prior;}
});
test("C109 HTTP timeout is private 503 even if the recovery callback succeeds late",async()=>{
 const c=new AbortController(),started=deferred<void>(),late=deferred<typeof r>();
 const req=new Request(origin+"/api/audio/importar/recibo",{method:"POST",headers:{"Content-Type":"application/json","Origin":origin,"Sec-Fetch-Site":"same-origin"},body:JSON.stringify({sessionId,bytes:input.bytes,sha256:input.sha256,originalName:input.originalName})});
 const run=handleImportReceipt(req,usuario,origin,(_p,signal)=>{assert(!signal.aborted);started.resolve();return late.promise},c.signal);
 await started.promise;c.abort();const response=await run;assert.equal(response.status,503);assert.equal(response.headers.get("Cache-Control"),"private, no-store");assert.ok(!(await response.text()).includes(row.blob_url));late.resolve(r);await tick();
});
