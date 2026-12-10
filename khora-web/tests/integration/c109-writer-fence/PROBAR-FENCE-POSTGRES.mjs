// Disposable CI PostgreSQL only; no access to deployment credentials.
import assert from "node:assert/strict";
import {randomBytes} from "node:crypto";
import {readFileSync} from "node:fs";
import pg from "pg";
const fixture="postgresql://c99:c99-fixture@127.0.0.1:55499/c99_owner_fixture";
assert.equal(process.env.GITHUB_ACTIONS,"true");
assert.equal(process.env.C109_FENCE_FIXTURE_URL,fixture);
const {Client}=pg;
const admin=new Client({connectionString:fixture,connectionTimeoutMillis:5000,statement_timeout:10000});
const schema="c108_writer_fixture",A="c108_writer_a",B="c108_writer_b",C="c108_writer_c";
let a,b,c,stale,observer,createdSchema=false,checks=0;
const roles=[],clients=[];
const pass=s=>{checks++;console.log("PASS "+s)};
const expectCode=async(f,codes)=>assert.rejects(f,e=>codes.includes(e.code),codes.join("/"));
async function login(role,password){
 const u=new URL(fixture);u.username=role;u.password=password;
 const client=new Client({connectionString:u.toString(),connectionTimeoutMillis:5000,statement_timeout:10000,options:"-c search_path=c108_writer_fixture,pg_catalog"});await client.connect();clients.push(client);
 assert.equal((await client.query("SELECT session_user s")).rows[0].s,role);return client;
}
const flip=(epoch,role)=>admin.query("SELECT c108_writer_fixture.switch_writer($1,$2::name) AS epoch",[epoch,role]);
async function main(){
 await admin.connect();assert.equal((await admin.query("SELECT current_database() db")).rows[0].db,"c99_owner_fixture");
 assert.equal((await admin.query("SELECT rolname FROM pg_roles WHERE rolname=ANY($1::name[])",[[A,B,C]])).rows.length,0);
 assert.equal((await admin.query("SELECT to_regnamespace($1) v",[schema])).rows[0].v,null);
 const passwords=new Map();
 for(const role of [A,B,C]){
  const pw=randomBytes(24).toString("hex");passwords.set(role,pw);
  await admin.query("CREATE ROLE "+role+" LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD '"+pw+"'");roles.push(role);
 }
 await admin.query("CREATE SCHEMA "+schema);createdSchema=true;
 await admin.query(readFileSync(new URL("./FENCE-PROOF.sql",import.meta.url),"utf8"));
 await admin.query("REVOKE ALL ON SCHEMA "+schema+" FROM PUBLIC; GRANT USAGE ON SCHEMA "+schema+" TO "+[A,B,C].join(","));
 await admin.query("GRANT SELECT,INSERT,UPDATE,DELETE,TRUNCATE ON "+schema+".originals,"+schema+".checkpoints,"+schema+".jobs TO "+[A,B,C].join(","));
 a=await login(A,passwords.get(A));b=await login(B,passwords.get(B));c=await login(C,passwords.get(C));
 await a.query("INSERT INTO originals VALUES('a1','sha-a1')");assert.equal((await b.query("SELECT count(*)::int n FROM originals")).rows[0].n,1);pass("active login writes, reserve reads");
 for(const statement of ["INSERT INTO originals VALUES('reserve','bad')","UPDATE originals SET sha256='bad'","DELETE FROM originals","TRUNCATE originals"])await expectCode(()=>b.query(statement),["25006"]);
 pass("reserve cannot insert update delete truncate");
 for(const statement of ["UPDATE writer_epoch SET active_login='c108_writer_b'","ALTER TABLE originals DISABLE TRIGGER fence_originals","SET ROLE c108_writer_a","SELECT switch_writer(1,'c108_writer_b')"])await expectCode(()=>b.query(statement),["42501"]);
 pass("non-owner cannot change fence, disable trigger, impersonate or switch");
 const pid=(await admin.query("SELECT pg_backend_pid() p")).rows[0].p;
 await a.query("BEGIN");await a.query("INSERT INTO checkpoints VALUES('drain',1)");
 stale=await login(A,passwords.get(A));await stale.query("BEGIN ISOLATION LEVEL REPEATABLE READ");await stale.query("SELECT count(*) FROM originals");
 const switching=flip(1,B);switching.catch(()=>undefined);
 observer=new Client({connectionString:fixture,connectionTimeoutMillis:5000,statement_timeout:5000});await observer.connect();clients.push(observer);
 let blocked=false;const deadline=Date.now()+2500;
 while(Date.now()<deadline){const q=await observer.query("SELECT wait_event_type FROM pg_stat_activity WHERE pid=$1",[pid]);if(q.rows[0]?.wait_event_type==="Lock"){blocked=true;break;}await new Promise(r=>setTimeout(r,40));}
 assert(blocked,"switch did not drain the in-flight old writer");
 await a.query("COMMIT");assert.equal(String((await switching).rows[0].epoch),"2");pass("cutover drains committed old transaction before new epoch");
 for(const statement of ["INSERT INTO originals VALUES('stale','bad')","UPDATE checkpoints SET revision=2","INSERT INTO jobs VALUES('old','bad')"])await expectCode(()=>a.query(statement),["25006"]);
 pass("cached old login fenced across original checkpoint and jobs");
 await expectCode(()=>stale.query("INSERT INTO originals VALUES('snapshot','bad')"),["40001","25006"]);await stale.query("ROLLBACK");pass("pre-cutover repeatable-read snapshot cannot bypass fence");
 await b.query("INSERT INTO originals VALUES('b1','sha-b1')");await b.query("INSERT INTO jobs VALUES('b-job','pending')");pass("new active login writes");
 await expectCode(()=>flip(2,A),["23505"]);await expectCode(()=>flip(1,C),["40001"]);
 assert.equal(String((await admin.query("SELECT epoch FROM "+schema+".writer_epoch")).rows[0].epoch),"2");pass("reuse of old login and stale epoch rejected atomically");
 assert.equal(String((await flip(2,C)).rows[0].epoch),"3");
 await expectCode(()=>b.query("UPDATE originals SET sha256='bad'"),["25006"]);await expectCode(()=>a.query("INSERT INTO originals VALUES('zombie','bad')"),["25006"]);await c.query("INSERT INTO originals VALUES('c1','sha-c1')");
 assert.deepEqual((await c.query("SELECT id FROM originals ORDER BY id")).rows.map(x=>x.id),["a1","b1","c1"]);assert.deepEqual((await c.query("SELECT id FROM checkpoints")).rows.map(x=>x.id),["drain"]);assert.equal((await c.query("SELECT count(*)::int n FROM jobs")).rows[0].n,1);
 assert.deepEqual((await admin.query("SELECT active_login::text login FROM "+schema+".writer_epoch_history ORDER BY epoch")).rows.map(x=>x.login),[A,B,C]);
 pass("rollback uses fresh login, old pools remain fenced, preserves all commits");
 assert.equal(checks,9);console.log("C109_WRITER_FENCE_PROOF_PASS checks="+checks);
}
main().catch(e=>{console.error("C109_WRITER_FENCE_PROOF_FAILED",e.code||e.name,e.message);process.exitCode=1;}).finally(async()=>{
 for(const client of clients){try{await client.query("ROLLBACK")}catch{}await client.end();}
 try{if(createdSchema)await admin.query("DROP SCHEMA "+schema+" CASCADE");for(const role of roles)await admin.query("DROP ROLE "+role);}finally{await admin.end();}
});
