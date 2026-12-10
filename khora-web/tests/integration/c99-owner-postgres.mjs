import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import pg from "pg";

const fixtureUrl = "postgresql://c99:c99-fixture@127.0.0.1:55499/c99_owner_fixture";
assert.equal(process.env.C99_POSTGRES_URL, fixtureUrl, "only the disposable CI fixture is permitted");
assert.equal(process.env.GITHUB_ACTIONS, "true", "only the CI fixture runner is permitted");
const src = readFileSync(new URL("../../lib/server/transcribirSesion.ts", import.meta.url), "utf8");
const queries = [...src.matchAll(/db\.query\(\s*\x60([\s\S]*?)\x60\s*,\s*\[(sessionId|volcadoId),\s*usuario,\s*(volcadoId|sessionId)\]/g)];
assert.equal(queries.length, 2, "execute the exact service queries, not a rewritten copy");
const part = queries.find(q=>q[2]==="sessionId")[1];
const legacy = queries.find(q=>q[2]==="volcadoId")[1];

const a="a@example.invalid", b="b@example.invalid";
const ids=Array.from({length:10},(_,i)=>"00000000-0000-4000-8000-"+String(i+1).padStart(12,"0"));
const c=new pg.Client({connectionString:fixtureUrl,connectionTimeoutMillis:5000,statement_timeout:5000});
let checks=0;
async function check(label,sql,params,expected,field){
 const r=await c.query(sql,params);
 assert.deepEqual(r.rows.map(x=>x[field]),expected,label);
 checks++;console.log("PASS "+label);
}
try{
 await c.connect();
 assert.equal((await c.query("SELECT current_database() AS db")).rows[0].db,"c99_owner_fixture");
 await c.query("BEGIN");
 await c.query("SET LOCAL search_path TO pg_temp, pg_catalog");
 await c.query("CREATE TEMP TABLE volcado(id uuid PRIMARY KEY, usuario text, session_id text UNIQUE, audio_partes jsonb, audio_url text)");
 await c.query("CREATE TEMP TABLE dictado_session(session_id text PRIMARY KEY, volcado_id uuid UNIQUE REFERENCES volcado(id), custodia_owner text, checkpoint_usuario text)");
 await c.query("CREATE TEMP TABLE dictado_audio_parte(session_id text NOT NULL REFERENCES dictado_session(session_id), volcado_id uuid REFERENCES volcado(id), part_index int NOT NULL, blob_url text NOT NULL, blob_path text, start_ms bigint, end_ms bigint, fuente_audio text, bytes bigint, sha256 text, estado_verificacion text, UNIQUE(session_id,part_index))");
 const vols=[
  [ids[0],a,"sa","a-legacy"],
  [ids[1],b,"sb","b-legacy"],
  [ids[2],a,"s-conflict","conflict-legacy"],
  [ids[3],a,null,"standalone-a"],
  [ids[4],a,"s-cross","cross-legacy"],
  [ids[5],a,"s-fallback","fallback-a"],
  [ids[6],a,null,"reverse-conflict"],
  [ids[7],a,"s-link-conflict","link-conflict"],
  [ids[8],b,null,"foreign-archive"],
  [ids[9],a,"s-reverse-link","reverse-legacy"]
 ];
 for(const [id,owner,session,url] of vols)await c.query("INSERT INTO volcado(id,usuario,session_id,audio_url) VALUES($1,$2,$3,$4)",[id,owner,session,url]);
 const sessions=[
  ["sa",ids[0],a,a],["sb",ids[1],b,b],["s-unknown",null,null,null],
  ["s-conflict",ids[2],a,b],["s-cross",ids[4],a,a],
  ["s-fallback",ids[5],null,null],["s-reverse-conflict",ids[6],a,b],
  ["s-link-conflict",ids[8],a,a],["s-checkpoint",null,null,a],
  ["s-reverse-link",null,a,a]
 ];
 for(const x of sessions)await c.query("INSERT INTO dictado_session(session_id,volcado_id,custodia_owner,checkpoint_usuario) VALUES($1,$2,$3,$4)",x);
 const parts=[
 ["sa",ids[0],1,"a1"],["sa",ids[0],2,"a2"],["sb",ids[1],1,"b1"],
 ["s-unknown",null,1,"unknown"],["s-conflict",ids[2],1,"conflict"],
 ["s-cross",ids[4],1,"cross-a"],["s-cross",ids[1],2,"cross-b"],
 ["s-fallback",ids[5],1,"fallback"],["s-reverse-conflict",ids[6],1,"reverse-conflict"],
 ["s-link-conflict",ids[8],1,"link-conflict"],["s-checkpoint",null,1,"checkpoint"],
 ["s-reverse-link",ids[0],1,"reverse-link-a"]
 ];
 for(const x of parts)await c.query("INSERT INTO dictado_audio_parte(session_id,volcado_id,part_index,blob_url) VALUES($1,$2,$3,$4)",x);
 const P=(label,s,u,v,expected)=>check(label,part,[s,u,v],expected,"blob_url");
 const L=(label,v,u,s,expected)=>check(label,legacy,[v,u,s],expected,"audio_url");
 await P("owner A ordered parts","sa",a,null,["a1","a2"]);
 await P("owner B ordered parts","sb",b,null,["b1"]);
 await P("cross-owner session denied","sa",b,null,[]);
 await P("missing owner metadata denied","s-unknown",a,null,[]);
 await P("conflicting owner metadata denied","s-conflict",a,null,[]);
 await P("mixed-owner parts deny entire session","s-cross",a,null,[]);
 await P("legacy session owner inherited from linked archive","s-fallback",a,null,["fallback"]);
 await P("checkpoint-only owner supported","s-checkpoint",a,null,["checkpoint"]);
 await P("matching pair accepted","sa",a,ids[0],["a1","a2"]);
 await P("mismatched pair denied","sa",a,ids[3],[]);
 await P("foreign linked archive denied","s-link-conflict",a,null,[]);
 await P("nonexistent session denied","absent",a,null,[]);
 await L("standalone historical original allowed",ids[3],a,null,["standalone-a"]);
 await L("foreign historical original denied",ids[3],b,null,[]);
 await L("own archive and matching pair allowed",ids[0],a,"sa",["a-legacy"]);
 await L("historical mismatched pair denied",ids[0],a,"sb",[]);
 await L("historical conflicting checkpoint denied",ids[2],a,null,[]);
 await L("historical mixed-owner parts denied",ids[4],a,null,[]);
 await L("reverse-linked conflicting session denied",ids[6],a,null,[]);
 await L("historical foreign linked archive denied",ids[7],a,null,[]);
 await L("historical owner inherited from own archive",ids[5],a,null,["fallback-a"]);
 await L("historical reverse link with own session allowed",ids[9],a,"s-reverse-link",["reverse-legacy"]);
 assert.equal(checks,22);
 await c.query("ROLLBACK");
 console.log("C99_OWNER_POSTGRES_PASS checks="+checks+" db="+(await c.query("SELECT current_database() AS db")).rows[0].db+" version="+(await c.query("SHOW server_version")).rows[0].server_version);
}finally{try{await c.query("ROLLBACK")}catch{}await c.end();}
