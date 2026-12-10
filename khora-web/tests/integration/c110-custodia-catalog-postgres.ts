// C110 fixture: a separate database on the already disposable CI PostgreSQL
// service. No production environment, host, schema, credential or rows.
import assert from "node:assert/strict";
import {randomBytes} from "node:crypto";
import {readFileSync} from "node:fs";
import {Client} from "pg";
import {verifyCustodiaCatalog,CUSTODIA_CATALOG_SQL} from "../../lib/server/custodia-schema-catalog";
const fixture="postgresql://c99:c99-fixture@127.0.0.1:55499/c99_owner_fixture";
assert.equal(process.env.GITHUB_ACTIONS,"true");assert.equal(process.env.C110_CATALOG_FIXTURE_URL,fixture);
const dbName="c110_catalog_fixture",role="c110_catalog_runtime",pw=randomBytes(24).toString("hex");
const admin=new Client({connectionString:fixture,connectionTimeoutMillis:5000,statement_timeout:10000});
let db:Client|undefined,runtime:Client|undefined,createdDb=false,createdRole=false,checks=0,queryCalls=0;
const pass=(label:string)=>{checks++;console.log("PASS "+label)};
function connect(name:string,user?:string,password?:string){const url=new URL(fixture);url.pathname="/"+name;if(user){url.username=user;url.password=password!;}return new Client({connectionString:url.toString(),connectionTimeoutMillis:5000,statement_timeout:10000});}
const verify=async(client:Client)=>verifyCustodiaCatalog(async(sql,args)=>{queryCalls++;assert.equal(sql,CUSTODIA_CATALOG_SQL);return client.query(sql,args)});
async function reject(label:string,mutate:string,repair:string){await db!.query(mutate);await assert.rejects(verify(runtime!),/custodia_schema_not_ready/);await db!.query(repair);await verify(runtime!);pass(label);}
async function main(){
 await admin.connect();assert.equal((await admin.query("SELECT current_database() db")).rows[0].db,"c99_owner_fixture");
 assert.equal((await admin.query("SELECT datname FROM pg_database WHERE datname=$1",[dbName])).rowCount,0);
 assert.equal((await admin.query("SELECT rolname FROM pg_roles WHERE rolname=$1",[role])).rowCount,0);
 await admin.query("CREATE DATABASE "+dbName);createdDb=true;
 await admin.query("CREATE ROLE "+role+" LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD '"+pw+"'");createdRole=true;
 db=connect(dbName);await db.connect();assert.equal((await db.query("SELECT current_database() db")).rows[0].db,dbName);
 const migrate=async(name:string)=>db!.query(readFileSync(new URL("../../db/migrations/"+name,import.meta.url),"utf8"));
 for(const n of ["003_volcados.sql","004_dictado.sql","008_revision_volcados.sql","010_dictado_sessions_and_parts.sql","014_audio_source.sql"])await migrate(n);
 // Compatibility columns from current runtime, in synthetic fixture only.
 await db.query("ALTER TABLE public.volcado ADD COLUMN texto_estructurado text, ADD COLUMN estructura_ratificada_en timestamptz, ADD COLUMN audio_partes jsonb, ADD COLUMN estado_transcripcion text, ADD COLUMN modalidad text; ALTER TABLE public.dictado_audio_parte ADD COLUMN original_name text,ADD COLUMN mime_type text,ADD COLUMN start_ms integer,ADD COLUMN end_ms integer,ADD COLUMN duracion_ms integer,ADD COLUMN estado_verificacion text");
 await db.query("INSERT INTO public.volcado(id,texto,sha256,chars,origen,usuario) VALUES('00000000-0000-4000-8000-000000000110','fixture',repeat('a',64),7,'fixture','fixture@example.invalid')");
 await migrate("009_folio.sql");await migrate("030_custodia_continua.sql");await migrate("031_custodia_reconciliacion.sql");
 await db.query("BEGIN");try{await migrate("036_checkpoint_vigente.sql");await db.query("COMMIT");}catch(e){await db.query("ROLLBACK");throw e;}
 await db.query("REVOKE CREATE ON SCHEMA public FROM PUBLIC; GRANT USAGE ON SCHEMA public TO "+role+"; GRANT SELECT ON ALL TABLES IN SCHEMA public TO "+role+"; GRANT USAGE ON SEQUENCE public.volcado_folio_seq TO "+role);
 runtime=connect(dbName,role,pw);await runtime.connect();
 const before=await db.query("SELECT id,folio,sha256 FROM public.volcado ORDER BY id");
 await verify(runtime);assert.equal(queryCalls,1);assert.deepEqual((await db.query("SELECT id,folio,sha256 FROM public.volcado ORDER BY id")).rows,before.rows);
 pass("real migrated core, non-owner role, one query and unchanged records");
 await assert.rejects(runtime.query("ALTER TABLE public.dictado_session ADD COLUMN forbidden integer"),e=>(e as {code?:string}).code==="42501");pass("runtime cannot execute legacy DDL");
 await assert.rejects(verify(db),/custodia_schema_not_ready/);pass("owner or superuser rejected");
 await reject("missing required column fails closed","ALTER TABLE public.dictado_mp3 DROP COLUMN lease_id","ALTER TABLE public.dictado_mp3 ADD COLUMN lease_id uuid");
 await reject("missing select grant rejected","REVOKE SELECT ON public.dictado_checkpoint FROM "+role,"GRANT SELECT ON public.dictado_checkpoint TO "+role);
 await reject("public schema CREATE privilege rejected","GRANT CREATE ON SCHEMA public TO "+role,"REVOKE CREATE ON SCHEMA public FROM "+role);
 await reject("disabled checkpoint trigger rejected","ALTER TABLE public.dictado_checkpoint DISABLE TRIGGER kh_checkpoint_guard_vigente","ALTER TABLE public.dictado_checkpoint ENABLE TRIGGER kh_checkpoint_guard_vigente");
 await reject("wrong checkpoint uniqueness rejected","ALTER TABLE public.dictado_checkpoint DROP CONSTRAINT dictado_checkpoint_one_per_session; ALTER TABLE public.dictado_checkpoint ADD CONSTRAINT dictado_checkpoint_one_per_session UNIQUE(session_id)","ALTER TABLE public.dictado_checkpoint DROP CONSTRAINT dictado_checkpoint_one_per_session; ALTER TABLE public.dictado_checkpoint ADD CONSTRAINT dictado_checkpoint_one_per_session UNIQUE(session_id) DEFERRABLE INITIALLY DEFERRED");
 await reject("missing sequence privilege rejected","REVOKE USAGE ON SEQUENCE public.volcado_folio_seq FROM "+role,"GRANT USAGE ON SEQUENCE public.volcado_folio_seq TO "+role);
 await runtime.query("CREATE TEMP TABLE dictado_session(session_id text)");
 await assert.rejects(verify(runtime),/custodia_schema_not_ready/);await runtime.query("DROP TABLE pg_temp.dictado_session");await verify(runtime);pass("shadowed unqualified runtime table rejected");
 assert.deepEqual((await db.query("SELECT id,folio,sha256 FROM public.volcado ORDER BY id")).rows,before.rows);pass("no original changes throughout catalog verification");
 assert.equal(checks,11);console.log("C110_CUSTODIA_CATALOG_POSTGRES_PASS checks="+checks);
}
main().catch(e=>{console.error("C110_CATALOG_FAILED",e);process.exitCode=1;}).finally(async()=>{try{if(runtime)await runtime.end();if(db)await db.end();if(createdDb)await admin.query("DROP DATABASE "+dbName);if(createdRole)await admin.query("DROP ROLE "+role);}finally{await admin.end();}});
