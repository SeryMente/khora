import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { Pool } from "pg";
import { setDbForTesting,resetDbForTesting } from "../../lib/server/neon";
import { cifrarBytes } from "../../lib/server/cripto";
import { transcribirSesion,type DependenciasParteSesion } from "../../lib/server/transcribirSesion";
import { avanzarTranscripcionPersistente, consultarTranscripcionPersistente } from "../../lib/server/transcripcion-persistente";
const fixture="postgresql://c99:c99-fixture@127.0.0.1:55499/c99_owner_fixture";
assert.equal(process.env.C101_POSTGRES_URL,fixture);assert.equal(process.env.GITHUB_ACTIONS,"true");
process.env.X_KHORA_KEY="b".repeat(64);
const db=new Pool({connectionString:fixture,options:"-c search_path=c101_stt_fixture,pg_catalog",max:4,connectionTimeoutMillis:5000,statement_timeout:5000});
const owner="stt-a@example.invalid",other="stt-b@example.invalid",s="00000000-0000-4000-8000-000000000101";
const attempt=(n:number)=>"00000000-0000-4000-8000-"+String(n).padStart(12,"0");
const payloads=["audio one","audio two","audio three"].map(x=>Buffer.from(x));
const hash=(b:Buffer)=>createHash("sha256").update(b).digest("hex");
const input={usuario:owner,sessionId:s,previewText:"Estas son palabras de prueba para preservar texto."};
let calls:number[]=[],reads:number[]=[],corrupt=false,changeAfter=false,failThird=true,checks=0;
const pass=(label:string)=>{checks++;console.log("PASS "+label);};
const deps:DependenciasParteSesion={
 read:async(url,init)=>{init?.signal?.throwIfAborted();const i=Number(url.split(":")[1]);assert.ok(i>=0&&i<3);reads.push(i);const p=corrupt?Buffer.from("tampered"):payloads[i];return new Response(new Uint8Array(cifrarBytes(p)));},
 transcribe:async(buffer,filename,options)=>{const i=payloads.findIndex(p=>p.equals(buffer));assert.ok(i>=0);assert.equal(filename,"dictado-parte-"+(i+1)+".webm");assert.equal(options?.verboseJson,true);calls.push(i);
 if(changeAfter){await db.query("UPDATE dictado_audio_parte SET end_ms=end_ms+1 WHERE session_id=$1 AND part_index=1",[s]);changeAfter=false;}
 return {exito:i!==2||!failThird,texto:i===0?"Estas son palabras de prueba":i===1?"palabras de prueba para preservar texto":"una tercera parte",modelo:options?.model??"fixture"};
 }
};
async function main(){
 assert.equal((await db.query("SELECT current_database() AS db")).rows[0].db,"c99_owner_fixture");
 await db.query("CREATE SCHEMA c101_stt_fixture");
 await db.query("CREATE TABLE volcado(id uuid PRIMARY KEY,usuario text,session_id text,audio_partes jsonb,audio_url text)");
 await db.query("CREATE TABLE dictado_session(session_id text PRIMARY KEY,volcado_id uuid REFERENCES volcado(id),custodia_owner text,checkpoint_usuario text)");
 await db.query("CREATE TABLE dictado_audio_parte(session_id text REFERENCES dictado_session(session_id),volcado_id uuid REFERENCES volcado(id),part_index integer,blob_url text,blob_path text,fuente_audio text,start_ms bigint,end_ms bigint,bytes bigint,sha256 text,estado_verificacion text,PRIMARY KEY(session_id,part_index))");
 await db.query(readFileSync("db/migrations/037_custodia_operacion.sql","utf8"));
 await db.query("INSERT INTO dictado_session(session_id,custodia_owner,checkpoint_usuario) VALUES($1,$2,$2)",[s,owner]);
 for(let i=0;i<3;i++)await db.query("INSERT INTO dictado_audio_parte(session_id,part_index,blob_url,blob_path,fuente_audio,start_ms,end_ms,bytes,sha256,estado_verificacion) VALUES($1,$2,$3,$4,'microphone',$5,$6,$7,$8,'verificado')",[s,i+1,"fixture:"+i,"part.webm.khc",i*40000,i*40000+45000,payloads[i].length,hash(payloads[i])]);
 setDbForTesting(db);
 const baseline=await transcribirSesion(input,deps);assert.equal(baseline.estadoTranscripcion,"parcial");assert.deepEqual(calls,[0,1,2]);calls=[];reads=[];
 const first=await avanzarTranscripcionPersistente({...input,attemptId:attempt(1)},deps);assert.equal(first.next,1);assert.equal(first.resultado,undefined);assert.deepEqual(calls,[0]);pass("one original part per invocation, no partial publication");
 const second=await avanzarTranscripcionPersistente({...input,attemptId:attempt(99)},deps);assert.equal(second.operationId,first.operationId);assert.equal(second.next,2);assert.deepEqual(calls,[0,1]);pass("resume from durable receipt across invocations");
 const final=await avanzarTranscripcionPersistente({...input,attemptId:attempt(1),expectedOperationId:first.operationId},deps);assert.equal(final.estado,"completa");assert.deepEqual(final.resultado,baseline);assert.deepEqual(calls,[0,1,2]);pass("same overlap and reconciliation including failed part as synchronous baseline");
 const again=await avanzarTranscripcionPersistente({...input,attemptId:attempt(1),expectedOperationId:first.operationId},deps);assert.deepEqual(again.resultado,baseline);assert.deepEqual(calls,[0,1,2]);pass("lost final ACK returns committed result without provider call");
 const countBefore=Number((await db.query("SELECT count(*)::int n FROM dictado_operacion")).rows[0].n);
 const readOnly=await consultarTranscripcionPersistente({...input,attemptId:attempt(99),expectedOperationId:first.operationId});assert.deepEqual(readOnly.resultado,baseline);assert.deepEqual(calls,[0,1,2]);
 await assert.rejects(consultarTranscripcionPersistente({...input,attemptId:attempt(90),expectedOperationId:"f".repeat(64)}),/revision_cambiada/);assert.equal(Number((await db.query("SELECT count(*)::int n FROM dictado_operacion")).rows[0].n),countBefore);pass("exact read-only final lookup no provider no new operation");
 const raw=(await db.query("SELECT recibo FROM dictado_operacion_recibo WHERE operacion_id=$1",[first.operationId])).rows;assert.equal(raw.length,3);assert.ok(raw.every(x=>x.recibo.startsWith("khc1.")&&!x.recibo.includes("palabras")));pass("text receipts are encrypted");
 failThird=false;calls=[];let retried=await avanzarTranscripcionPersistente({...input,attemptId:attempt(2),retryFrom:first.operationId},deps);while(retried.estado!=="completa")retried=await avanzarTranscripcionPersistente({...input,attemptId:attempt(2),expectedOperationId:retried.operationId},deps);
 assert.notEqual(retried.operationId,first.operationId);assert.equal(retried.resultado?.estadoTranscripcion,"completo");assert.deepEqual(calls,[0,1,2]);pass("new explicit attempt can recover former provider failure");
 calls=[];reads=[];await assert.rejects(avanzarTranscripcionPersistente({...input,usuario:other,attemptId:attempt(1)},deps),/fuente_no_disponible/);assert.equal(reads.length,0);assert.equal(calls.length,0);pass("cross-owner rejection before storage or STT");
 corrupt=true;await assert.rejects(avanzarTranscripcionPersistente({...input,attemptId:attempt(3),retryFrom:retried.operationId},deps),/fuente_integridad/);assert.equal(calls.length,0);corrupt=false;pass("source tampering denied before provider");
 changeAfter=true;await assert.rejects(avanzarTranscripcionPersistente({...input,attemptId:attempt(4)},deps),/fuente_cambiada/);
 assert.equal((await db.query("SELECT count(*)::int n FROM dictado_operacion_recibo")).rows[0].n,6);pass("manifest change during provider work cannot publish a receipt");
 await assert.rejects(avanzarTranscripcionPersistente({...input,attemptId:attempt(1),expectedOperationId:first.operationId},deps),/revision_cambiada/);pass("old attempt token cannot silently attach to new source");
 const finalPart=(await db.query("SELECT count(*)::int n FROM dictado_audio_parte")).rows[0].n;assert.equal(finalPart,3);pass("all originals and source references retained");
 assert.equal(checks,12);console.log("C101_TRANSCRIPTION_POSTGRES_PASS checks="+checks);
}
main().catch(error=>{console.error(error);process.exitCode=1;}).finally(async()=>{resetDbForTesting();await db.end();});
