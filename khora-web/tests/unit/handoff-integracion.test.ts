import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { construirEvidenciaCronica, leerEvidenciaCronica } from "../../lib/server/cronica-evidencia.js";
import { persistirHandoffIntegracion, type HandoffQueryable } from "../../lib/server/handoff-integracion.js";

const input = {
  intentId: "10dc7a9e-563c-4bd2-84a6-9e68f67c21fb",
  sessionId: "d3f2357e-2364-44cf-973f-f7f2b24643ab",
  volcadoId: "8ac26f30-df72-45c9-8d9a-e34f7c45d75a",
  version: 1,
  sourceSha256: "a".repeat(64),
  eventTime: "Hoy a las 09:30",
  capturedAt: "2026-11-15T17:30:00.000Z",
  owner: "authenticated-owner@example.invalid",
  autoPublish: true,
};

function fakeDatabase(): { client: HandoffQueryable; rows: any[]; inserts: number } {
  const rows: any[] = [];
  let inserts = 0;
  const client: HandoffQueryable = {
    async query(sql: string, values: any[] = []) {
      if (sql.includes("INSERT INTO integration_handoff")) {
        inserts += 1;
        const [intent_id, session_id, volcado_id, version, source_sha256, event_time, captured_at, state,
          auto_publish, publication_authorized, mode, representations, destinations, owner, publication_contract=null, consent_checkpoint_revision=null] = values;
        const existing = rows.find(row => row.intent_id === intent_id && row.session_id === session_id);
        if (existing) return { rows: [], rowCount: 0 };
        if (rows.some(row => row.session_id === session_id && row.volcado_id === volcado_id &&
          row.version === version && row.source_sha256 === source_sha256)) {
          const error: any = new Error("unique_source_version");
          error.code = "23505";
          throw error;
        }
        rows.push({
          intent_id, session_id, volcado_id, version, source_sha256, event_time,
          captured_at: new Date(captured_at), state, auto_publish, publication_authorized,
          mode, representations: JSON.parse(representations), destinations, owner, publication_contract, consent_checkpoint_revision,
        });
        return { rows: [{ intent_id }], rowCount: 1 };
      }
      if (sql.includes("SELECT intent_id")) {
        const row = rows.find(item => item.intent_id === values[0] && item.session_id === values[1]);
        return { rows: row ? [row] : [], rowCount: row ? 1 : 0 };
      }
      throw new Error("unexpected_query");
    },
  };
  return { client, rows, get inserts() { return inserts; } };
}

test("checkmark activo crea handoff queued con autorización y destinos exactos", async () => {
  const db = fakeDatabase();
  const receipt = await persistirHandoffIntegracion(db.client, input);
  assert.equal(receipt.state, "queued");
  assert.equal(receipt.autoPublish, true);
  assert.equal(receipt.publicationAuthorized, true);
  assert.equal(receipt.owner, input.owner);
  assert.equal(receipt.eventTime, input.eventTime);
  assert.equal(receipt.capturedAt, input.capturedAt);
  assert.deepEqual(db.rows[0].representations, {
    cronica_sobria: true,
    microblog: { requested: true, max_characters: 280 },
  });
  assert.deepEqual(db.rows[0].destinations, ["github_blog", "facebook", "x", "tiktok"]);
});

test("checkmark desactivado asienta disabled y no autoriza ni encola publicación", async () => {
  const db = fakeDatabase();
  const receipt = await persistirHandoffIntegracion(db.client, { ...input, autoPublish: false });
  assert.equal(receipt.state, "disabled");
  assert.equal(receipt.autoPublish, false);
  assert.equal(receipt.publicationAuthorized, false);
  assert.deepEqual(db.rows[0].destinations, []);
  assert.deepEqual(db.rows[0].representations, {
    cronica_sobria: false,
    microblog: { requested: false, max_characters: 280 },
  });
});

test("reintento con intent_id + session_id devuelve el mismo asiento sin duplicarlo", async () => {
  const db = fakeDatabase();
  const first = await persistirHandoffIntegracion(db.client, input);
  const retry = await persistirHandoffIntegracion(db.client, input);
  assert.deepEqual(retry, first);
  assert.equal(db.rows.length, 1);
  assert.equal(db.inserts, 2);
});

test("una repetición no puede cambiar la autorización ya asentada", async () => {
  const db = fakeDatabase();
  await persistirHandoffIntegracion(db.client, input);
  await assert.rejects(
    () => persistirHandoffIntegracion(db.client, { ...input, autoPublish: false }),
    /integration_handoff_idempotency_conflict/,
  );
  assert.equal(db.rows.length, 1);
});

test("el mismo volcado/versión/SHA no acepta una intención alternativa duplicada", async () => {
  const db = fakeDatabase();
  await persistirHandoffIntegracion(db.client, input);
  await assert.rejects(
    () => persistirHandoffIntegracion(db.client, { ...input, intentId: "2dff89b6-6504-4e43-b6f2-9c5dbf26f2a4" }),
    /integration_handoff_persist_failed/,
  );
  assert.equal(db.rows.length, 1);
});

test("valida intención UUID, SHA de origen y capturedAt", async () => {
  const db = fakeDatabase();
  await assert.rejects(() => persistirHandoffIntegracion(db.client, { ...input, intentId: "bad-id" }), /invalid_intent_id/);
  await assert.rejects(() => persistirHandoffIntegracion(db.client, { ...input, sourceSha256: "bad" }), /invalid_source_sha256/);
  await assert.rejects(() => persistirHandoffIntegracion(db.client, { ...input, capturedAt: "yesterday" }), /invalid_captured_at/);
  assert.equal(db.rows.length, 0);
});

test("Crónica v1: evidencia privada cifrada, SHA real, destino exclusivo de página y reintento estable", async () => {
  const previous=process.env.X_KHORA_KEY;process.env.X_KHORA_KEY="a".repeat(64);
  try{
    const db=fakeDatabase(), originalText="Hoy a las 09:30 estuve en la biblioteca.";
    const identity={...input,sourceSha256:createHash("sha256").update(originalText).digest("hex")};
    const evidence=construirEvidenciaCronica({
      intentId:identity.intentId,sessionId:identity.sessionId,volcadoId:identity.volcadoId,version:identity.version,sourceSha256:identity.sourceSha256,owner:identity.owner,
      originalText,capturedAt:input.capturedAt,eventTime:input.eventTime,timeContext:{timeZone:"America/Mexico_City",utcOffsetMinutes:-360},
      checkpoint:{revisionId:"a8732c39-8566-4f11-879c-b358cc701e75",clientAt:123,receivedAt:"2026-11-15T17:31:00.000Z"},
      capturePlace:{name:"Lugar privado sintético",position:{source:"device",observedAt:input.capturedAt,latitude:20.123456,longitude:-100.654321,accuracyM:8,altitudeM:1800},address:{value:"Calle privada sintética 44",source:"manual"}},
      durationSeconds:23,inputSource:"microfono",
    });
    const first=await persistirHandoffIntegracion(db.client,{...identity,evidence});
    assert.match(first.evidenceSha256!,/^[0-9a-f]{64}$/);
    assert.deepEqual(db.rows[0].destinations,["facebook_page"]);
    const representation=db.rows[0].representations;
    assert.equal(representation.microblog.max_characters,280);
    assert.equal(representation.microblog.private_evidence,"never_publish");
    assert.equal(JSON.stringify(representation).includes("Calle privada"),false);
    assert.equal(JSON.stringify(representation).includes("20.123456"),false);
    assert.deepEqual(leerEvidenciaCronica(representation.capture_evidence,{intentId:identity.intentId,sessionId:identity.sessionId,volcadoId:identity.volcadoId,version:identity.version,sourceSha256:identity.sourceSha256,owner:identity.owner}),evidence);
    assert.deepEqual(await persistirHandoffIntegracion(db.client,{...identity,evidence,replayOnly:true}),first);
    assert.equal(db.rows.length,1);
    await assert.rejects(()=>persistirHandoffIntegracion(db.client,{...identity,evidence:{...evidence,durationSeconds:24},replayOnly:true}),/idempotency_conflict/);
    representation.capture_evidence.sha256="0".repeat(64);
    await assert.rejects(()=>persistirHandoffIntegracion(db.client,{...identity,evidence,replayOnly:true}),/evidence_invalid/);
  }finally{if(previous===undefined)delete process.env.X_KHORA_KEY;else process.env.X_KHORA_KEY=previous;}
});

test("Crónica v1: relectura de un asiento histórico no lo reclasifica ni crea otra publicación",async()=>{
  const previous=process.env.X_KHORA_KEY;process.env.X_KHORA_KEY="a".repeat(64);
  try{
    const db=fakeDatabase(),originalText="Registro histórico.";
    const identity={...input,sourceSha256:createHash("sha256").update(originalText).digest("hex")};
    const first=await persistirHandoffIntegracion(db.client,identity);
    const evidence=construirEvidenciaCronica({intentId:identity.intentId,sessionId:identity.sessionId,volcadoId:identity.volcadoId,version:identity.version,sourceSha256:identity.sourceSha256,owner:identity.owner,originalText,capturedAt:input.capturedAt,eventTime:input.eventTime,timeContext:null,checkpoint:null,capturePlace:null,durationSeconds:null,inputSource:"texto"});
    assert.deepEqual(await persistirHandoffIntegracion(db.client,{...identity,evidence,replayOnly:true}),first);
    assert.equal(db.rows.length,1);
    assert.equal(db.rows[0].representations.capture_evidence,undefined);
    const empty=fakeDatabase();
    await assert.rejects(()=>persistirHandoffIntegracion(empty.client,{...identity,evidence,replayOnly:true}),/readback_missing/);
    assert.equal(empty.rows.length,0);
  }finally{if(previous===undefined)delete process.env.X_KHORA_KEY;else process.env.X_KHORA_KEY=previous;}
});

function personalInput(autoPublish=true){
  const originalText="Registro sintético de una decisión material.";
  const identity={...input,sourceSha256:createHash("sha256").update(originalText).digest("hex")};
  const {autoPublish:ignored,...evidenceIdentity}=identity;
  const evidence=construirEvidenciaCronica({...evidenceIdentity,originalText,timeContext:null,
    checkpoint:{revisionId:"a8732c39-8566-4f11-879c-b358cc701e75",clientAt:123,receivedAt:"2026-11-15T17:31:00.000Z"},
    capturePlace:null,durationSeconds:null,inputSource:"texto"});
  return {...identity,autoPublish,publicationContract:"personal_dual_v1" as const,evidence};
}
test("Personal: explicit versioned consent produces both destinations; exact replay never changes the row",async()=>{
  const previous=process.env.X_KHORA_KEY;process.env.X_KHORA_KEY="b".repeat(64);
  try{
    const db=fakeDatabase(),p=personalInput(),first=await persistirHandoffIntegracion(db.client,p);
    assert.equal(first.publicationContract,"personal_dual_v1");
    assert.equal(first.publicationAuthorized,true);
    assert.deepEqual(db.rows[0].destinations,["ogp_microblog","facebook_page"]);
    assert.equal(db.rows[0].publication_contract,"personal_dual_v1");
    assert.equal(db.rows[0].consent_checkpoint_revision,p.evidence.checkpoint?.revisionId);
    assert.deepEqual(db.rows[0].representations.microblog.targets,db.rows[0].destinations);
    assert.equal(db.rows[0].representations.microblog.private_evidence,"never_publish");
    const serialized=JSON.stringify(db.rows[0]);
    assert.deepEqual(await persistirHandoffIntegracion(db.client,{...p,replayOnly:true}),first);
    assert.equal(JSON.stringify(db.rows[0]),serialized);
    await assert.rejects(()=>persistirHandoffIntegracion(db.client,{...p,autoPublish:false,replayOnly:true}),/idempotency_conflict/);
    await assert.rejects(()=>persistirHandoffIntegracion(db.client,{...p,publicationContract:undefined,replayOnly:true}),/idempotency_conflict/);
    const legacy=fakeDatabase();
    const firstLegacy=await persistirHandoffIntegracion(legacy.client,{...p,publicationContract:undefined});
    assert.deepEqual(legacy.rows[0].destinations,["facebook_page"]);
    await assert.rejects(()=>persistirHandoffIntegracion(legacy.client,{...p,replayOnly:true}),/idempotency_conflict/);
    assert.deepEqual(await persistirHandoffIntegracion(legacy.client,{...p,publicationContract:undefined,replayOnly:true}),firstLegacy);
  }finally{if(previous===undefined)delete process.env.X_KHORA_KEY;else process.env.X_KHORA_KEY=previous;}
});
test("Personal: opt-out archives privately; missing evidence or checkpoint cannot queue",async()=>{
  const previous=process.env.X_KHORA_KEY;process.env.X_KHORA_KEY="b".repeat(64);
  try{
    const db=fakeDatabase(),p=personalInput(false),r=await persistirHandoffIntegracion(db.client,p);
    assert.equal(r.state,"disabled");
    assert.equal(r.publicationAuthorized,false);
    assert.deepEqual(db.rows[0].destinations,[]);
    assert.equal(db.rows[0].consent_checkpoint_revision,null);
    assert.deepEqual(await persistirHandoffIntegracion(db.client,{...p,replayOnly:true}),r);
    const denied=fakeDatabase(),active=personalInput();
    await assert.rejects(()=>persistirHandoffIntegracion(denied.client,{...active,evidence:undefined}),/personal_evidence_required/);
    await assert.rejects(()=>persistirHandoffIntegracion(denied.client,{...active,evidence:{...active.evidence,checkpoint:null}}),/personal_checkpoint_required/);
    assert.equal(denied.rows.length,0);
  }finally{if(previous===undefined)delete process.env.X_KHORA_KEY;else process.env.X_KHORA_KEY=previous;}
});
