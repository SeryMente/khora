import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {Client} from "pg";
import {cifrarBytes} from "../../lib/server/cripto";
import {recoverImportReceipt,IMPORT_RECEIPT_SQL} from "../../lib/server/import-receipt";
import {b2ObjectUrl} from "../../lib/storage/object-reference";
const url="postgresql://c99:c99-fixture@127.0.0.1:55499/c99_owner_fixture";
assert.equal(process.env.C108_POSTGRES_URL,url);assert.equal(process.env.GITHUB_ACTIONS,"true");
process.env.X_KHORA_KEY="f".repeat(64);
const c=new Client({connectionString:url,connectionTimeoutMillis:5000,statement_timeout:5000});
const usuario="c108-a@example.invalid",other="c108-b@example.invalid",sessionId="00000000-0000-4000-8000-000000000108",archive="00000000-0000-4000-8000-000000000109",location={bucket:"fixture-khora",region:"us-west-004"};
const audio=Buffer.alloc(128,4);audio.write("RIFF");audio.write("WAVE",8);
const sha256=createHash("sha256").update(audio).digest("hex"),cipher=cifrarBytes(audio),blobUrl=b2ObjectUrl("khora/dictado/"+sessionId+"/1.wav-00000000-0000-4000-8000-000000000110.khc",location);
const req={usuario,sessionId,bytes:audio.length,sha256,originalName:"original.wav"};
let checks=0,reads=0,queries=0;
const deps={location,query:async(sql:string,params:unknown[])=>{queries++;assert.equal(sql,IMPORT_RECEIPT_SQL);return c.query(sql,params)},read:async(locator:string)=>{reads++;assert.equal(locator,blobUrl);return new Response(new Uint8Array(cipher))}};
const pass=(label:string)=>{checks++;console.log("PASS "+label)};
async function refuse(label:string){const before=reads;await assert.rejects(recoverImportReceipt(req,deps),/receipt_not_confirmed/);assert.equal(reads,before);pass(label);}
async function patch(label:string,change:string,revert:string){await c.query(change);await refuse(label);await c.query(revert);}
async function main(){
 await c.connect();assert.equal((await c.query("SELECT current_database() db")).rows[0].db,"c99_owner_fixture");
 await c.query("BEGIN");await c.query("SET LOCAL search_path TO pg_temp,pg_catalog");
 await c.query("CREATE TEMP TABLE dictado_session(session_id text PRIMARY KEY,volcado_id uuid,custodia_owner text,checkpoint_usuario text,estado text NOT NULL)");
 await c.query("CREATE TEMP TABLE volcado(id uuid PRIMARY KEY,session_id text,usuario text)");
 await c.query("CREATE TEMP TABLE dictado_audio_parte(session_id text NOT NULL REFERENCES dictado_session(session_id),part_index int NOT NULL,volcado_id uuid,blob_url text,blob_path text,bytes bigint,sha256 text,fuente_audio text,estado_verificacion text,original_name text,mime_type text,PRIMARY KEY(session_id,part_index))");
 await c.query("INSERT INTO dictado_session VALUES($1,NULL,$2,NULL,'uploading')",[sessionId,usuario]);
 await c.query("INSERT INTO dictado_audio_parte VALUES($1,1,NULL,$2,$3,$4,$5,'audio_archivo','verificado',$6,'audio/wav')",[sessionId,blobUrl,"dictado/"+sessionId+"/1.wav.khc",audio.length,sha256,req.originalName]);
 const snapshot=async()=>JSON.stringify((await c.query("SELECT row_to_json(s) s,(SELECT json_agg(p ORDER BY p.part_index) FROM dictado_audio_parte p WHERE p.session_id=s.session_id) p FROM dictado_session s")).rows);
 const initial=await snapshot(),r=await recoverImportReceipt(req,deps);assert(r.verificado&&r.recuperado);assert.equal(reads,1);assert.equal(queries,2);assert.equal(await snapshot(),initial);pass("committed receipt exact and rows untouched");
 await assert.rejects(recoverImportReceipt({...req,usuario:other},deps),/receipt_not_confirmed/);assert.equal(reads,1);pass("foreign owner denied before storage");
 await patch("missing explicit owner denied","UPDATE dictado_session SET custodia_owner=NULL","UPDATE dictado_session SET custodia_owner='c108-a@example.invalid'");
 await patch("conflicting checkpoint denied","UPDATE dictado_session SET checkpoint_usuario='c108-b@example.invalid'","UPDATE dictado_session SET checkpoint_usuario=NULL");
 await patch("sealed session denied","UPDATE dictado_session SET estado='complete'","UPDATE dictado_session SET estado='uploading'");
 await c.query("INSERT INTO volcado VALUES($1,$2,$3)",[archive,sessionId,other]);await refuse("reverse archive link denied");await c.query("DELETE FROM volcado");
 await patch("part archive link denied","UPDATE dictado_audio_parte SET volcado_id='00000000-0000-4000-8000-000000000109'","UPDATE dictado_audio_parte SET volcado_id=NULL");
 await patch("unverified denied","UPDATE dictado_audio_parte SET estado_verificacion='pendiente'","UPDATE dictado_audio_parte SET estado_verificacion='verificado'");
 await patch("other source denied","UPDATE dictado_audio_parte SET fuente_audio='microphone'","UPDATE dictado_audio_parte SET fuente_audio='audio_archivo'");
 await patch("different bytes denied","UPDATE dictado_audio_parte SET bytes=129","UPDATE dictado_audio_parte SET bytes=128");
 await patch("different name denied","UPDATE dictado_audio_parte SET original_name='another.wav'","UPDATE dictado_audio_parte SET original_name='original.wav'");
 await c.query("INSERT INTO dictado_audio_parte SELECT session_id,2,volcado_id,blob_url,blob_path,bytes,sha256,fuente_audio,estado_verificacion,original_name,mime_type FROM dictado_audio_parte WHERE part_index=1");await refuse("multipart ambiguity denied");await c.query("DELETE FROM dictado_audio_parte WHERE part_index=2");
 assert.equal(await snapshot(),initial);pass("all original rows unchanged");
 await assert.rejects(recoverImportReceipt(req,{...deps,read:async()=>{await c.query("UPDATE dictado_session SET checkpoint_usuario=$1",[other]);return new Response(new Uint8Array(cipher));}}),/receipt_not_confirmed/);pass("owner drift during readback denied");
 await c.query("ROLLBACK");assert.equal(checks,14);console.log("C108_IMPORT_RECEIPT_POSTGRES_PASS checks="+checks);
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{try{await c.query("ROLLBACK")}catch{}await c.end();});
