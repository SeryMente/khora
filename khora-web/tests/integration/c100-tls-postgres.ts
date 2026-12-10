import assert from "node:assert/strict";
import { Client } from "pg";
import { securePostgresOptions } from "../../lib/server/postgres-tls";
import { getDb, resetDbForTesting } from "../../lib/server/neon";
import { getMcpReadOnlyDb } from "../../lib/server/mcp-db";
assert.equal(process.env.GITHUB_ACTIONS,"true");
const expected="c99_owner_fixture",good="postgresql://c99:c99-fixture@c100-db.test:55499/"+expected+"?sslmode=require&channel_binding=require";
const wrong=good.replace("@c100-db.test:","@c100-wrong.test:");
const mode=process.argv[2];
async function checkBad(url:string,matcher:RegExp){
 const c=new Client({...securePostgresOptions(url,{NODE_ENV:"production"}),connectionTimeoutMillis:5000});
 try{await assert.rejects(c.connect(),matcher);}finally{await c.end().catch(()=>undefined);}
}
async function main(){
 if(mode==="untrusted"){assert.equal(process.env.NODE_EXTRA_CA_CERTS,undefined);await checkBad(good,/certificate|issuer|self.signed/i);console.log("C100_TLS_UNTRUSTED_REJECTED");return;}
 assert.equal(mode,"trusted");
 Object.assign(process.env,{NODE_ENV:"production"});process.env.DATABASE_URL=good;process.env.KHORA_READONLY_DATABASE_URL=good;
 const writer=getDb(),reader=getMcpReadOnlyDb();
 try{
  for(const [name,pool] of [["writer",writer],["reader",reader]] as const){
   const r=await pool.query("SELECT current_database() AS db, ssl FROM pg_stat_ssl WHERE pid=pg_backend_pid()");
   assert.equal(r.rows[0].db,expected);assert.equal(r.rows[0].ssl,true);console.log("C100_TLS_"+name.toUpperCase()+"_PASS");
  }
  await checkBad(wrong,/hostname|altnames|certificate/i);
  console.log("C100_TLS_WRONG_HOST_REJECTED");
 }finally{await writer.end();await reader.end();resetDbForTesting();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
