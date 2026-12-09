// MB-COORD-01. Actual PostgreSQL 17, disposable launcher, synthetic records only.
import { test,before,after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { randomUUID,createHash } from "node:crypto";
import { resolve,join } from "node:path";
import { pathToFileURL } from "node:url";
import { setTimeout as sleep } from "node:timers/promises";
import { Pool,type PoolClient } from "pg";
import { construirEvidenciaCronica } from "../../lib/server/cronica-evidencia";
import { persistirHandoffIntegracion,type HandoffIntegracionInput } from "../../lib/server/handoff-integracion";
import { lockPersonalConsent,revokePersonalConsent,listPersonalConsents,type PersonalConsentSource,type PersonalConsentIdentity } from "../../lib/server/consentimiento-publicacion";
const phase=process.env.MB_C05_PHASE,marker=process.env.MB_C05_MARKER,password=process.env.MB_C05_PASSWORD,port=Number(process.env.MB_C05_PORT);
const consumerDir=process.env.MB_COORD_CONSUMER_DIR;
assert.ok(["initial","recovery"].includes(phase??"")&&marker&&password&&port>=1024&&port<=65535&&consumerDir);
const pool=new Pool({host:"127.0.0.1",port,user:"mb_fixture",password,database:"mb_c05",ssl:false,max:4,connectionTimeoutMillis:5000,statement_timeout:7000});
const key="7".repeat(64),previous=process.env.X_KHORA_KEY;process.env.X_KHORA_KEY=key;
const cut="2020-01-01T00:00:00Z",owner="fixture-owner@example.invalid";
const sha=(s:string)=>createHash("sha256").update(s).digest("hex");
const migration=(name:string)=>readFileSync(resolve("db/migrations",name),"utf8");
const tx=async<T>(f:(c:PoolClient)=>Promise<T>)=>{const c=await pool.connect();try{await c.query("BEGIN");const r=await f(c);await c.query("COMMIT");return r;}catch(e){await c.query("ROLLBACK");throw e;}finally{c.release();}};
const ident=(p:HandoffIntegracionInput):PersonalConsentIdentity=>({intentId:p.intentId,sessionId:p.sessionId,volcadoId:p.volcadoId,version:p.version,sourceSha256:p.sourceSha256});
const mk=(label:string,enabled=true,format:"personal"|"modern"|"legacy"="personal")=>{
  const originalText="Sintético "+label+".";
  const base={intentId:randomUUID(),sessionId:randomUUID(),volcadoId:randomUUID(),version:1,sourceSha256:sha(originalText),eventTime:null,capturedAt:"2026-12-09T12:00:00.000Z",owner};
  const evidence=construirEvidenciaCronica({...base,originalText,timeContext:null,checkpoint:{revisionId:randomUUID(),clientAt:123,receivedAt:"2026-12-09T12:01:00.000Z"},capturePlace:null,durationSeconds:null,inputSource:"texto"});
  return {...base,autoPublish:enabled,...(format!=="legacy"?{evidence}:{}),...(format==="personal"?{publicationContract:"personal_dual_v1" as const}:{}),label};
};
type Fixture=ReturnType<typeof mk>;
const save=async(c:PoolClient,p:Fixture)=>{
  await c.query("INSERT INTO volcado(id,texto,sha256,chars,titulo,origen,usuario,session_id,modalidad) VALUES($1,'fixture-private',$2,1,$3,'web',$4,$5,'cronica')",[p.volcadoId,p.sourceSha256,p.label,p.owner,p.sessionId]);
  await c.query("INSERT INTO dictado_session(session_id,volcado_id) VALUES($1,$2)",[p.sessionId,p.volcadoId]);
  await c.query("INSERT INTO volcado_version(id,volcado_id,version,texto,sha256,chars) VALUES($1,$2,1,'fixture-private',$3,1)",[randomUUID(),p.volcadoId,p.sourceSha256]);
  const {label,...input}=p;
  const receipt=await persistirHandoffIntegracion(c,input);
  return {input,receipt,source:{...ident(p),owner:p.owner,evidenceSha256:receipt.evidenceSha256??"0".repeat(64)} as PersonalConsentSource};
};
const row=async(intentId:string)=>(await pool.query("SELECT * FROM integration_handoff WHERE intent_id=$1",[intentId])).rows[0];
let old:Array<Awaited<ReturnType<typeof save>>>=[],beforeRows:string[]=[];
let safe=false;
before(async()=>{
  const q=(await pool.query("SELECT current_database() db,current_user usr,host(inet_server_addr()) addr,current_setting('server_version_num')::int ver,marker FROM mb_c05_isolation_marker")).rows;
  assert.equal(q.length,1);assert.equal(q[0].db,"mb_c05");assert.equal(q[0].usr,"mb_fixture");assert.equal(q[0].addr,"127.0.0.1");assert.equal(q[0].marker,marker);assert.ok(q[0].ver>=170000&&q[0].ver<180000);
  console.log("POSTGRES_VERSION",q[0].ver,"PHASE",phase);
  if(phase==="initial"){
    assert.equal((await pool.query("SELECT to_regclass('public.integration_handoff') existing")).rows[0].existing,null);
    await tx(async c=>{
      await c.query(migration("003_volcados.sql"));
      await c.query("ALTER TABLE volcado ADD COLUMN session_id text; ALTER TABLE volcado ADD COLUMN modalidad text; CREATE TABLE dictado_session(session_id text PRIMARY KEY,volcado_id uuid REFERENCES volcado(id));");
      await c.query(migration("006_versiones.sql").split("ALTER TABLE correccion")[0]);
      await c.query(migration("034_integration_handoff_cronica.sql"));
    });
    old=[await tx(c=>save(c,mk("old-legacy",true,"legacy"))),await tx(c=>save(c,mk("old-modern",true,"modern")))];
    beforeRows=await Promise.all(old.map(async p=>JSON.stringify(await row(p.input.intentId))));
    await tx(async c=>{await c.query(migration("037_integration_personal_consent.sql"));});
    await tx(async c=>{await c.query(migration("037_integration_personal_consent.sql"));});
  }
  safe=true;
});
after(async()=>{if(previous===undefined)delete process.env.X_KHORA_KEY;else process.env.X_KHORA_KEY=previous;await pool.end()});
const check=async(s:PersonalConsentSource,activation=cut)=>tx(c=>lockPersonalConsent(c,s,activation));
const run=(name:string,fn:()=>Promise<void>)=>test(name,async()=>{assert.ok(safe);await fn()});
if(phase==="initial"){
  run("migration preserves both historical row shapes byte-for-byte; no promotion or new pair",async()=>{
    for(let i=0;i<old.length;i++){
      const x=old[i],r=await row(x.input.intentId),{publication_contract,consent_checkpoint_revision,consent_revoked_at,...historical}=r;
      assert.equal(publication_contract,null);assert.equal(consent_checkpoint_revision,null);assert.equal(consent_revoked_at,null);
      assert.equal(JSON.stringify(historical),beforeRows[i]);
      assert.deepEqual(await tx(c=>persistirHandoffIntegracion(c,{...x.input,replayOnly:true})),x.receipt);
      assert.equal(await check(x.source),"HOLD_LEGACY");
      await assert.rejects(()=>pool.query("UPDATE integration_handoff SET publication_contract='personal_dual_v1' WHERE intent_id=$1",[x.input.intentId]),/personal_contract_immutable/);
    }
  });
  run("new active/disabled and historical consumer pair preparation using exact MB source",async()=>{
    const a=await tx(c=>save(c,mk("active"))),b=await tx(c=>save(c,mk("disabled",false)));
    const ar=await row(a.input.intentId),br=await row(b.input.intentId);
    assert.deepEqual(ar.destinations,["ogp_microblog","facebook_page"]);assert.equal(ar.publication_contract,"personal_dual_v1");assert.ok(ar.consent_checkpoint_revision);
    assert.deepEqual(br.destinations,[]);assert.equal(br.state,"disabled");assert.equal(br.consent_checkpoint_revision,null);
    assert.equal(await check(a.source),"AUTHORIZED");assert.equal(await check(b.source),"HOLD_DISABLED");
    const {preparePersonalPair}=await import(pathToFileURL(join(consumerDir!,"personal-pair.mjs")).href);
    const dest=[{target:"ogp_microblog",platform:"ogp",accountId:"synthetic-site",resourceId:"synthetic-feed"},{target:"facebook_page",platform:"facebook",accountId:"synthetic-page",resourceId:"synthetic-feed"}];
    const representation={sourceSha256:a.source.sourceSha256,sourceVersion:1,sourceIds:["s1"],draft:{decision:"CANDIDATE",body:"Registro sintético.",support:[{claim:"Registro sintético.",source_ids:["s1"]}],reason:""},imageSha256:"a".repeat(64),privateImageRef:"synthetic-only",publicMetadata:{}};
    const p=preparePersonalPair(ar,dest,representation);
    assert.equal(p.status,"PREPARED_PAIR_REQUIRES_ADMISSION");assert.equal(p.jobs.length,2);assert.notEqual(p.jobs[0].key,p.jobs[1].key);
    assert.deepEqual(p.jobs[0].origin,a.source);assert.deepEqual(p.jobs[1].origin,a.source);
    assert.equal(preparePersonalPair(br,dest,representation).status,"DISABLED");
    for(const x of old)assert.notEqual(preparePersonalPair(await row(x.input.intentId),dest,representation).status,"PREPARED_PAIR_REQUIRES_ADMISSION");
  });
  run("no activation or wrong source/owner/envelope cannot authorize",async()=>{
    const a=await tx(c=>save(c,mk("identity")));
    assert.equal(await check(a.source,"bad"),"HOLD_ACTIVATION");
    assert.equal(await check(a.source,"2099-01-01T00:00:00Z"),"HOLD_ACTIVATION");
    for(const patch of [{owner:"other@example.invalid"},{intentId:randomUUID()},{sessionId:randomUUID()},{volcadoId:randomUUID()},{version:2},{sourceSha256:"0".repeat(64)}])assert.equal(await check({...a.source,...patch}),"HOLD_IDENTITY");
    assert.equal(await check({...a.source,evidenceSha256:"0".repeat(64)}),"HOLD_EVIDENCE");
  });
  run("revocation after reserve, before begin/final fence blocks both, exact replay does not restore",async()=>{
    const a=await tx(c=>save(c,mk("revoked")));let effects=0;
    assert.equal(await check(a.source),"AUTHORIZED");
    assert.equal(await revokePersonalConsent(pool,"other@example.invalid",ident(a.input)),null);
    const first=await revokePersonalConsent(pool,owner,ident(a.input));assert.ok(first?.revokedAt);
    const repeat=await revokePersonalConsent(pool,owner,ident(a.input));assert.deepEqual(repeat,first);
    assert.equal(await check(a.source),"HOLD_REVOKED");
    await tx(async c=>{if(await lockPersonalConsent(c,a.source,cut)==="AUTHORIZED")effects++;});
    assert.equal(effects,0);
    assert.deepEqual(await tx(c=>persistirHandoffIntegracion(c,{...a.input,replayOnly:true})),a.receipt);
    const actual=await row(a.input.intentId);assert.ok(actual.consent_revoked_at);assert.equal(actual.state,"queued");assert.equal(actual.publication_authorized,true);
    await assert.rejects(()=>pool.query("UPDATE integration_handoff SET consent_revoked_at=NULL WHERE intent_id=$1",[a.input.intentId]),/personal_consent_immutable/);
    await assert.rejects(()=>pool.query("UPDATE integration_handoff SET destinations=ARRAY['facebook_page'] WHERE intent_id=$1",[a.input.intentId]),/personal_consent_immutable/);
  });
  run("final fence serializes a concurrent revoke; post-initiation effects cannot be retracted",async()=>{
    const a=await tx(c=>save(c,mk("concurrent-revoke"))),c=await pool.connect();let pending=false,effects=0;
    let rev:Promise<any>|undefined;
    try{
      await c.query("BEGIN");assert.equal(await lockPersonalConsent(c,a.source,cut),"AUTHORIZED");
      rev=revokePersonalConsent(pool,owner,ident(a.input)).then(x=>{pending=true;return x;});
      await sleep(160);assert.equal(pending,false);
      // Synthetic transport initiation only, under the locked authorization.
      effects++;await c.query("COMMIT");
      assert.ok((await rev)?.revokedAt);assert.equal(effects,1);assert.equal(await check(a.source),"HOLD_REVOKED");
    }finally{await c.query("ROLLBACK").catch(()=>{});c.release();if(rev)await rev.catch(()=>{});}
  });
  run("source revision writer cannot cross the final fence; a later version invalidates the old consent",async()=>{
    const a=await tx(c=>save(c,mk("new-revision"))),c=await pool.connect();let done=false;let later:Promise<any>|undefined;
    try{
      await c.query("BEGIN");assert.equal(await lockPersonalConsent(c,a.source,cut),"AUTHORIZED");
      later=pool.query("INSERT INTO volcado_version(id,volcado_id,version,texto,sha256,chars) VALUES($1,$2,2,'new-private',$3,1)",[randomUUID(),a.source.volcadoId,a.source.sourceSha256]).then(x=>{done=true;return x;});
      await sleep(160);assert.equal(done,false);await c.query("COMMIT");await later;
      assert.equal(await check(a.source),"HOLD_REVOKED");
      await pool.query("DELETE FROM volcado_version WHERE volcado_id=$1 AND version=2",[a.source.volcadoId]);
      assert.equal(await check(a.source),"HOLD_REVOKED");
      assert.equal(await check({...a.source,version:2}),"HOLD_IDENTITY");
    }finally{await c.query("ROLLBACK").catch(()=>{});c.release();if(later)await later.catch(()=>{});}
  });
  run("rollback preserves atomic archive/outbox; owner list excludes legacy/revoked and never includes original",async()=>{
    const p=mk("rollback");
    await assert.rejects(()=>tx(async c=>{await save(c,p);throw Error("fixture rollback");}),/fixture rollback/);
    assert.equal(await row(p.intentId),undefined);
    assert.equal((await pool.query("SELECT id FROM volcado WHERE id=$1",[p.volcadoId])).rows.length,0);
    const list=await listPersonalConsents(pool,owner,null);assert.ok(list.items.length>0);
    assert.equal((await listPersonalConsents(pool,"other@example.invalid",null)).items.length,0);
    assert.ok(!list.items.some(x=>["old-modern","old-legacy","revoked","concurrent-revoke"].includes(x.title)));
    for(const item of list.items)assert.deepEqual(Object.keys(item).sort(),["intentId","sessionId","volcadoId","version","sourceSha256","title","archivedAt"].sort());
  });
}else{
  run("actual restart: new and historical consent states preserved; revocation still enforced",async()=>{
    const records=(await pool.query("SELECT h.*,v.titulo FROM integration_handoff h JOIN volcado v ON v.id=h.volcado_id ORDER BY v.titulo")).rows;
    const expected={active:"AUTHORIZED",disabled:"HOLD_DISABLED",revoked:"HOLD_REVOKED","concurrent-revoke":"HOLD_REVOKED","new-revision":"HOLD_REVOKED","old-modern":"HOLD_LEGACY","old-legacy":"HOLD_LEGACY"};
    for(const [title,status] of Object.entries(expected)){
      const r=records.find(x=>x.titulo===title);assert.ok(r,title);
      const source={owner:r.owner,intentId:r.intent_id,sessionId:r.session_id,volcadoId:r.volcado_id,version:r.version,sourceSha256:r.source_sha256,evidenceSha256:r.representations?.capture_evidence?.sha256??"0".repeat(64)};
      assert.equal(await check(source),status,title);
    }
  });
}
