import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  CUSTODIA_BLOB_READ_BUDGET,
  verifyMcpArchiveText,
  dictadoArchivePredicate, dictadoUiContract,
  toolKhoraCustodiaCatalogo,
  toolKhoraCustodiaArchivos,
  toolKhoraCustodiaLeerRecuperacion,
  toolKhoraCustodiaRevisiones,
  toolKhoraCustodiaVerificarIntegridad,
} from "../../lib/server/mcp-custodia";
import { cifrarBytes, cifrarTexto } from "../../lib/server/cripto";
import { leerBlobVerificado } from "../../lib/server/audio-mp3";
import { toolKhoraLeerAudio } from "../../lib/server/mcp-audios";
import { encodeStereoMasterWav } from "../../lib/dialogo/audio";
import { setLegacyBlobReaderForTesting } from "../../lib/server/object-storage";

process.env.X_KHORA_KEY = "synthetic-custodia-test-key-never-for-production";
process.env.MCP_JWT_SECRET = "synthetic-custodia-cursor-secret-never-for-production-32-bytes";

const ACTOR = "owner@example.test";
const SESSION = "session-1";
const REVISION_1 = "00000000-0000-4000-8000-000000000001";
const REVISION_2 = "00000000-0000-4000-8000-000000000002";
const FP_A = "a".repeat(32);
const FP_B = "b".repeat(32);

function mockDb(handler: (sql: string, params?: any[]) => any) {
  const calls: Array<{ sql: string; params?: any[] }> = [];
  return {
    calls,
    query: async (sql: string, params?: any[]) => {
      calls.push({ sql, params });
      if (sql.includes("custodia_readonly_role_guard")) return { rows: [{ is_superuser: false, bypasses_rls: false, has_unsafe_role_attributes: false, member_of_custodia_reader: true, custodia_role_safe: true, has_required_select: true, has_no_extra_select: true, has_no_dml: true }] };
      if (sql.includes("SELECT s.session_id FROM dictado_session") && params?.[1] === ACTOR) return { rows: [sessionOwnerRow()] };
      return (await handler(sql, params)) ?? { rows: [] };
    },
  };
}

function enableLegacyBlobReadsForTest() {
  const previous = process.env.KHORA_LEGACY_BLOB_READS_ENABLED;
  process.env.KHORA_LEGACY_BLOB_READS_ENABLED = "true";
  return () => {
    if (previous === undefined) delete process.env.KHORA_LEGACY_BLOB_READS_ENABLED;
    else process.env.KHORA_LEGACY_BLOB_READS_ENABLED = previous;
  };
}

function sessionOwnerRow() {
  return { session_id: SESSION };
}

function catalogRow(sessionId: string, activity: string) {
  return {
    session_id: sessionId,
    estado: "uploading",
    total_partes: 3,
    creado_en: activity,
    actualizado_en: activity,
    cerrado_en: null,
    volcado_id: null,
    folio: null,
    effective_owner: ACTOR,
    actividad: activity,
    revision_id: null,
    revision_en: null,
    revision_sha256: null,
    revisiones: 0,
    revision_signature: "e".repeat(32),
    partes: 0,
    verificadas: 0,
    pendientes: 0,
    bytes: "0",
    part_signature: "f".repeat(32),
    mp3_estado: null,
    captura_completa: null,
    source_parts: null,
    mp3_en: null,
  };
}

function checkpoint(snapshot: unknown, createdAt = "2026-10-30T11:00:00.000Z", clientAt: number | null = 1793358000000) {
  return {
    revision_id: REVISION_1,
    creado_en: createdAt,
    client_at: clientAt,
    snapshot: cifrarTexto(JSON.stringify(snapshot)),
  };
}

function partRow(index: number, options: Partial<Record<"bytes" | "sha256" | "blob_url" | "estado_verificacion", any>> = {}) {
  return {
    part_index: index,
    stored_part_index: index,
    bytes: 5,
    sha256: createHash("sha256").update("part-" + index).digest("hex"),
    blob_url: "https://private-" + index + ".blob.vercel-storage.com/object",
    estado_verificacion: "pendiente",
    ...options,
  };
}

test("catalog pages owner universe with signed actor-bound cursor and drift fingerprint", async () => {
  const db = mockDb((_sql, params) => {
    assert.equal(params?.[0], ACTOR);
    const cursorActivity = params?.[1];
    if (!cursorActivity) {
      return { rows: [
        { total: 2, fingerprint: FP_A, ...catalogRow("session-a", "2026-10-30T12:00:00.000Z") },
        { total: 2, fingerprint: FP_A, ...catalogRow("session-b", "2026-10-30T11:00:00.000Z") },
      ] };
    }
    assert.equal(params?.[2], "session-a");
    return { rows: [
      { total: 2, fingerprint: FP_A, ...catalogRow("session-b", "2026-10-30T11:00:00.000Z") },
    ] };
  });
  const first = await toolKhoraCustodiaCatalogo(ACTOR, { limite: 1 }, db);
  assert.equal(first.items.length, 1);
  assert.equal(first.items[0].sessionId, "session-a");
  assert.equal(first.page.totalItems, 2);
  assert.equal(first.page.hasMore, true);
  assert.equal(first.page.fingerprintPinned, true);
  assert.ok(first.page.nextCursor?.includes("."));
  const second = await toolKhoraCustodiaCatalogo(ACTOR, { limite: 1, cursor: first.page.nextCursor! }, db);
  assert.equal(second.items[0].sessionId, "session-b");
  assert.equal(second.page.hasMore, false);
  assert.equal(second.page.nextCursor, null);
  const query = db.calls.find((call) => call.sql.includes("WITH owned AS"))!.sql;
  assert.match(query, /COALESCE\(s\.custodia_owner,s\.checkpoint_usuario,v\.usuario\)=\$1/);
  assert.match(query, /WITH owned AS/);
  assert.match(query, /summary AS/);
  assert.match(query, /page AS/);
  assert.match(query, /ORDER BY actividad DESC,session_id DESC/);
  assert.equal(db.calls.filter((call) => !call.sql.includes("custodia_readonly_role_guard")).length, 2);
});

test("catalog rejects a cursor tampered or transferred to another actor before database access", async () => {
  const db = mockDb(() => ({ rows: [
    { total: 2, fingerprint: FP_A, ...catalogRow("session-a", "2026-10-30T12:00:00.000Z") },
    { total: 2, fingerprint: FP_A, ...catalogRow("session-b", "2026-10-30T11:00:00.000Z") },
  ] }));
  const first = await toolKhoraCustodiaCatalogo(ACTOR, { limite: 1 }, db);
  const token = first.page.nextCursor!;
  assert.ok(token.includes("."));
  const otherDb = mockDb(() => ({ rows: [] }));
  await assert.rejects(toolKhoraCustodiaCatalogo("other@example.test", { cursor: token }, otherDb), /cursor_invalido/);
  assert.equal(otherDb.calls.length, 0);
  const tampered = token.slice(0, -1) + (token.endsWith("x") ? "y" : "x");
  await assert.rejects(toolKhoraCustodiaCatalogo(ACTOR, { cursor: tampered }, otherDb), /cursor_invalido/);
  assert.equal(otherDb.calls.length, 0);
});

test("catalog detects metadata drift between pages rather than claiming a stable snapshot", async () => {
  const db = mockDb((_sql, params) => {
    if (!params?.[1]) return { rows: [
      { total: 2, fingerprint: FP_A, ...catalogRow("session-a", "2026-10-30T12:00:00.000Z") },
      { total: 2, fingerprint: FP_A, ...catalogRow("session-b", "2026-10-30T11:00:00.000Z") },
    ] };
    return { rows: [{ total: 2, fingerprint: FP_B, ...catalogRow("session-b", "2026-10-30T11:00:00.000Z") }] };
  });
  const page = await toolKhoraCustodiaCatalogo(ACTOR, { limite: 1 }, db);
  await assert.rejects(
    toolKhoraCustodiaCatalogo(ACTOR, { limite: 1, cursor: page.page.nextCursor! }, db),
    /catalogo_cambio_durante_paginacion/,
  );
});

test("catalog rejects invalid page sizes without a database query", async () => {
  const db = mockDb(() => ({ rows: [] }));
  for (const limite of [0, 101, 1.5, "20" as any]) {
    await assert.rejects(toolKhoraCustodiaCatalogo(ACTOR, { limite }, db), /limite_invalido/);
  }
  assert.equal(db.calls.length, 0);
});

test("revision metadata compares declared parts to table rows and distinguishes persisted vs client time", async () => {
  const savedAt = "2026-10-30T11:00:00.000Z";
  const db = mockDb((sql) => {
    if (sql.includes("SELECT s.session_id FROM dictado_session")) return { rows: [sessionOwnerRow()] };
    if (sql.includes("WITH revisions AS")) return { rows: [{
      total: 1, fingerprint: FP_A, revision_id: REVISION_1, creado_en: savedAt,
      client_at: 1793358000000, snapshot: checkpoint({ corteAudio: { hastaParte: 3 } }).snapshot,
    }] };
    if (sql.includes("count(*) OVER() AS total_rows")) return { rows: [
      { part_index: 1, estado_verificacion: "verificado", total_rows: 2 },
      { part_index: 3, estado_verificacion: "pendiente", total_rows: 2 },
    ] };
    return { rows: [] };
  });
  const result = await toolKhoraCustodiaRevisiones(ACTOR, { session_id: SESSION }, db);
  assert.equal(result.items.length, 1);
  assert.equal(result.items[0].savedAt, savedAt);
  assert.equal(result.items[0].savedAtSemantics, "hora de persistencia/recepción del servidor");
  assert.equal(result.items[0].clientAt, new Date(1793358000000).toISOString());
  assert.equal(result.items[0].manifest.declaredParts, 3);
  assert.equal(result.items[0].storedParts, 2);
  assert.equal(result.items[0].recordedVerifiedParts, 1);
  assert.equal(result.items[0].missingPartsFromTable, 1);
  assert.equal(result.items[0].syncStatus, "PARTS_MISSING_FROM_TABLE");
  assert.equal(result.items[0].recordedVerificationSemantics.includes("no implica relectura"), true);
  const serialized = JSON.stringify(result);
  for (const blocked of ["private-title", "transcript", "{\"corteAudio\":", "\"audioPartes\":", "https://private"]) {
    assert.equal(serialized.includes(blocked), false, blocked);
  }
  assert.ok(result.items.every((item: any) => item.snapshotContentsReturned === false));
});

test("revision page cursors bind to actor and session and detect a changed revision set", async () => {
  const db = mockDb((sql, params) => {
    if (sql.includes("SELECT s.session_id FROM dictado_session")) return { rows: [sessionOwnerRow()] };
    if (sql.includes("WITH revisions AS")) {
      const cursor = params?.[2];
      return { rows: cursor ? [
        { total: 2, fingerprint: FP_A, revision_id: REVISION_2, creado_en: "2026-10-29T11:00:00.000Z", client_at: 1, snapshot: checkpoint({audioPartes: []}).snapshot },
      ] : [
        { total: 2, fingerprint: FP_A, revision_id: REVISION_1, creado_en: "2026-10-30T11:00:00.000Z", client_at: 1, snapshot: checkpoint({audioPartes: []}).snapshot },
        { total: 2, fingerprint: FP_A, revision_id: REVISION_2, creado_en: "2026-10-29T11:00:00.000Z", client_at: 1, snapshot: checkpoint({audioPartes: []}).snapshot },
      ] };
    }
    if (sql.includes("count(*) OVER() AS total_rows")) return { rows: [] };
    return { rows: [] };
  });
  const first = await toolKhoraCustodiaRevisiones(ACTOR, { session_id: SESSION, limite: 1 }, db);
  assert.equal(first.page.hasMore, true);
  const second = await toolKhoraCustodiaRevisiones(ACTOR, { session_id: SESSION, limite: 1, cursor: first.page.nextCursor! }, db);
  assert.equal(second.items[0].revisionId, REVISION_2);
  assert.equal(second.page.hasMore, false);
  await assert.rejects(
    toolKhoraCustodiaRevisiones("different@example.test", { session_id: SESSION, cursor: first.page.nextCursor! }, db),
    /cursor_invalido/,
  );
});

test("revisions deny session belonging to another actor without reading its snapshots", async () => {
  const db = mockDb((_sql, params) => params?.[1] === ACTOR ? { rows: [sessionOwnerRow()] } : { rows: [] });
  await assert.rejects(toolKhoraCustodiaRevisiones("other@example.test", { session_id: SESSION }, db), /sesion_no_encontrada_o_no_autorizada/);
  const ownershipCheck = db.calls.find((call) => call.sql.includes("SELECT s.session_id FROM dictado_session"))!;
  assert.deepEqual(ownershipCheck.params, [SESSION, "other@example.test"]);
  assert.match(ownershipCheck.sql, /COALESCE\(s\.custodia_owner,s\.checkpoint_usuario,v\.usuario\)=\$2/);
  assert.equal(db.calls.filter((call) => !call.sql.includes("custodia_readonly_role_guard")).length, 1);
});

test("integrity compares the declared 1-based manifest with table rows and verifies actual Blob bytes", async () => {
  const payload1 = Buffer.from("part-1");
  const payload3 = Buffer.from("part-3");
  const db = mockDb((sql, params) => {
    if (sql.includes("SELECT s.session_id FROM dictado_session")) return { rows: [sessionOwnerRow()] };
    if (sql.includes("SELECT revision_id::text,creado_en,snapshot")) return { rows: [checkpoint({ corteAudio: { hastaParte: 4 } })] };
    if (sql.includes("WITH expected AS")) {
      const start = params?.[2];
      const end = params?.[3];
      const rows: any[] = [{ owner_rows: 1, stored_total: 3, invalid_indexes: 0, extra_parts: 0 }];
      for (let index = start; index <= end; index++) {
        if (index === 1) rows.push({ stored_total: 3, invalid_indexes: 0, extra_parts: 0, part_index: 1, stored_part_index: 1, bytes: payload1.length, sha256: createHash("sha256").update(payload1).digest("hex"), blob_url: "https://one.blob.vercel-storage.com/o", estado_verificacion: "verificado" });
        else if (index === 2) rows.push({ stored_total: 3, invalid_indexes: 0, extra_parts: 0, part_index: 2, stored_part_index: null, bytes: null, sha256: null, blob_url: null, estado_verificacion: null });
        else if (index === 3) rows.push({ stored_total: 3, invalid_indexes: 0, extra_parts: 0, part_index: 3, stored_part_index: 3, bytes: payload3.length, sha256: "f".repeat(64), blob_url: "https://three.blob.vercel-storage.com/o", estado_verificacion: "pendiente" });
        else rows.push({ stored_total: 3, invalid_indexes: 0, extra_parts: 0, part_index: 4, stored_part_index: 4, bytes: 0, sha256: null, blob_url: "", estado_verificacion: "pendiente" });
      }
      return { rows };
    }
    return { rows: [] };
  });
  const seen: string[] = [];
  const result = await toolKhoraCustodiaVerificarIntegridad(ACTOR, { session_id: SESSION, limite: 2 }, db, async (url, bytes, sha) => {
    seen.push(url);
    if (url.includes("three")) throw new Error("audio_integridad_rota");
    return payload1;
  });
  assert.equal(result.manifest.status, "DECLARED");
  assert.equal(result.manifest.declaredParts, 4);
  assert.deepEqual(result.items.map((item: any) => item.partIndex), [1, 2]);
  assert.equal(result.items[0].status, "VERIFIED");
  assert.equal(result.items[0].registration, "REGISTERED");
  assert.equal(result.items[1].status, "MISSING");
  assert.equal(result.items[1].registration, "ABSENT_FROM_TABLE");
  assert.equal(result.page.hasMore, true);
  assert.equal(result.page.nextAfterPart, 2);
  assert.deepEqual(seen, ["https://one.blob.vercel-storage.com/o"]);
  const next = await toolKhoraCustodiaVerificarIntegridad(ACTOR, { session_id: SESSION, limite: 2, despues_de_parte: 2 }, db, async (url) => {
    if (url.includes("three")) throw new Error("audio_integridad_rota");
    throw new Error("blob_inaccesible");
  });
  assert.deepEqual(next.items.map((item: any) => item.partIndex), [3, 4]);
  assert.equal(next.items[0].status, "MISMATCH");
  assert.equal(next.items[1].status, "MISSING");
  assert.equal(next.items[1].reason, "BLOB_REFERENCE_MISSING");
  assert.equal(next.page.hasMore, false);
  assert.equal(next.summary.registeredPartsTotal, 3);
  assert.equal(next.summary.unexpectedStoredParts, 0);
  const serialized = JSON.stringify([result, next]);
  for (const blocked of ["https://one.blob.vercel-storage.com", "https://three.blob.vercel-storage.com", "synthetic-private-session", "part-1", "part-3"]) {
    assert.equal(serialized.includes(blocked), false, blocked);
  }
  payload1.fill(0);
  payload3.fill(0);
});

test("integrity distinguishes transient Blob failures from missing and mismatched objects", async () => {
  const db = mockDb((sql) => {
    if (sql.includes("SELECT s.session_id FROM dictado_session")) return { rows: [sessionOwnerRow()] };
    if (sql.includes("SELECT revision_id::text,creado_en,snapshot")) return { rows: [checkpoint({ corteAudio: { hastaParte: 1 } })] };
    if (sql.includes("WITH expected AS")) return { rows: [
      { owner_rows: 1, stored_total: 1, invalid_indexes: 0, extra_parts: 0, part_index: 1, stored_part_index: 1, bytes: 10, sha256: "c".repeat(64), blob_url: "https://one.blob.vercel-storage.com/o", estado_verificacion: "pendiente" },
    ] };
    return { rows: [] };
  });
  const result = await toolKhoraCustodiaVerificarIntegridad(ACTOR, { session_id: SESSION }, db, async () => { throw new Error("blob_inaccesible"); });
  assert.equal(result.items[0].status, "UNVERIFIABLE");
  assert.equal(result.items[0].reason, "BLOB_ACCESS_UNAVAILABLE_OR_TRANSIENT");
  assert.equal(result.items[0].blobRead, "FAILED");
});

test("integrity applies one cumulative Blob byte budget across all parts in a page", async () => {
  assert.deepEqual(CUSTODIA_BLOB_READ_BUDGET, { maxBytes: 32 * 1024 * 1024, maxMs: 45_000 });
  const clear = Buffer.from("x");
  const sha = createHash("sha256").update(clear).digest("hex");
  const db = mockDb((sql) => {
    if (sql.includes("SELECT revision_id::text,creado_en,snapshot")) {
      return { rows: [checkpoint({ corteAudio: { hastaParte: 2 } })] };
    }
    if (sql.includes("WITH expected AS")) {
      return { rows: [
        { owner_rows: 1, stored_total: 2, invalid_indexes: 0, extra_parts: 0 },
        partRow(1, { bytes: clear.length, sha256: sha, blob_url: "https://one.blob.vercel-storage.com/o" }),
        partRow(2, { bytes: 5, sha256: sha, blob_url: "https://two.blob.vercel-storage.com/o" }),
      ] };
    }
    return { rows: [] };
  });
  const seen: string[] = [];
  const result = await toolKhoraCustodiaVerificarIntegridad(
    ACTOR,
    { session_id: SESSION, limite: 2 },
    db,
    async (url, _bytes, _sha, options) => {
      seen.push(url);
      options?.onBytesRead?.(4);
      return Buffer.from(clear);
    },
    { maxBytes: 8, maxMs: 10_000 },
  );
  assert.deepEqual(seen, ["https://one.blob.vercel-storage.com/o"]);
  assert.equal(result.items[0].status, "VERIFIED");
  assert.equal(result.items[1].status, "UNVERIFIABLE");
  assert.equal(result.items[1].reason, "CUMULATIVE_BLOB_BYTE_BUDGET_EXCEEDED");
  assert.equal(result.items[1].blobRead, "NOT_ATTEMPTED");
  assert.equal(result.summary.blobReadBudget.responseBytesRead, 4);
  assert.equal(result.summary.blobReadBudget.maxResponseBytes, 8);
  assert.equal(result.summary.blobReadBudget.exhausted, true);
  clear.fill(0);
});

test("integrity applies one cumulative Blob wall-clock budget across all parts in a page", async () => {
  const clear = Buffer.from("x");
  const sha = createHash("sha256").update(clear).digest("hex");
  const db = mockDb((sql) => {
    if (sql.includes("SELECT revision_id::text,creado_en,snapshot")) {
      return { rows: [checkpoint({ corteAudio: { hastaParte: 2 } })] };
    }
    if (sql.includes("WITH expected AS")) {
      return { rows: [
        { owner_rows: 1, stored_total: 2, invalid_indexes: 0, extra_parts: 0 },
        partRow(1, { bytes: clear.length, sha256: sha, blob_url: "https://one.blob.vercel-storage.com/o" }),
        partRow(2, { bytes: clear.length, sha256: sha, blob_url: "https://two.blob.vercel-storage.com/o" }),
      ] };
    }
    return { rows: [] };
  });
  const seen: string[] = [];
  const result = await toolKhoraCustodiaVerificarIntegridad(
    ACTOR,
    { session_id: SESSION, limite: 2 },
    db,
    async (url, _bytes, _sha, options) => {
      seen.push(url);
      options?.onBytesRead?.(1);
      await new Promise((resolve) => setTimeout(resolve, 1100));
      return Buffer.from(clear);
    },
    { maxBytes: 1024, maxMs: 1000 },
  );
  assert.deepEqual(seen, ["https://one.blob.vercel-storage.com/o"]);
  assert.equal(result.items[0].status, "UNVERIFIABLE");
  assert.equal(result.items[0].reason, "CUMULATIVE_BLOB_TIME_BUDGET_EXCEEDED");
  assert.equal(result.items[1].reason, "CUMULATIVE_BLOB_TIME_BUDGET_EXCEEDED");
  assert.equal(result.items[1].blobRead, "NOT_ATTEMPTED");
  assert.ok(result.summary.blobReadBudget.elapsedMs >= 1000);
  clear.fill(0);
});

test("integrity will not invent declared part count when snapshot is unreadable", async () => {
  const db = mockDb((sql) => {
    if (sql.includes("SELECT s.session_id FROM dictado_session")) return { rows: [sessionOwnerRow()] };
    if (sql.includes("SELECT revision_id::text,creado_en,snapshot")) return { rows: [{ snapshot: "khc1.corrupt" }] };
    if (sql.includes("SELECT p.part_index,p.part_index AS stored_part_index")) return { rows: [
      { part_index: 1, stored_part_index: 1, bytes: 10, sha256: "d".repeat(64), blob_url: "https://one.blob.vercel-storage.com/o", estado_verificacion: "verificado", total_rows: 1 },
    ] };
    if (sql.includes("SELECT count(p.part_index) FILTER(WHERE p.part_index<1)")) return { rows: [{ invalid_indexes: 0 }] };
    return { rows: [] };
  });
  const result = await toolKhoraCustodiaVerificarIntegridad(ACTOR, { session_id: SESSION }, db, async () => { throw new Error("blob_inaccesible"); });
  assert.equal(result.manifest.status, "UNREADABLE");
  assert.equal(result.manifest.declaredParts, null);
  assert.equal(result.page.basis, "registered_rows");
  assert.equal(result.items.length, 1);
  assert.equal(result.items[0].status, "UNVERIFIABLE");
});

test("integrity rejects continuation beyond explicit declared manifest", async () => {
  const db = mockDb((sql) => {
    if (sql.includes("SELECT s.session_id FROM dictado_session")) return { rows: [sessionOwnerRow()] };
    if (sql.includes("SELECT revision_id::text,creado_en,snapshot")) return { rows: [checkpoint({ corteAudio: { hastaParte: 2 } })] };
    return { rows: [] };
  });
  await assert.rejects(toolKhoraCustodiaVerificarIntegridad(ACTOR, { session_id: SESSION, despues_de_parte: 3 }, db), /cursor_fuera_de_rango/);
});

test("Blob reader uses the canonical Vercel Blob store and verifies SHA-256", async () => {
  const restoreLegacyBlobReads = enableLegacyBlobReadsForTest();
  const clear = Buffer.from("synthetic Blob bytes");
  const encrypted = cifrarBytes(clear);
  const digest = createHash("sha256").update(clear).digest("hex");
  const requests: Array<{ pathname: string; access: string; signal: AbortSignal }> = [];
  setLegacyBlobReaderForTesting(async (pathname, access, signal) => {
    requests.push({ pathname, access, signal });
    return new Response(Buffer.from(encrypted), { status: 200, headers: { "content-length": String(encrypted.length) } });
  });
  try {
    const result = await leerBlobVerificado("https://0123456789abcdef.public.blob.vercel-storage.com/audio", clear.length, digest);
    assert.deepEqual(result, clear);
    assert.deepEqual(requests[0] && { pathname: requests[0].pathname, access: requests[0].access }, { pathname: "audio", access: "public" });
    assert.ok(requests[0]?.signal instanceof AbortSignal);
    assert.equal(requests[0]?.signal.aborted, false);
    result.fill(0);
  } finally {
    setLegacyBlobReaderForTesting(null);
    restoreLegacyBlobReads();
    encrypted.fill(0);
    clear.fill(0);
  }
});

test("Blob reader enforces per-call response-byte caps before decrypting", async () => {
  const restoreLegacyBlobReads = enableLegacyBlobReadsForTest();
  const clear = Buffer.from("synthetic oversized Blob");
  const encrypted = cifrarBytes(clear);
  const sha = createHash("sha256").update(clear).digest("hex");
  try {
    setLegacyBlobReaderForTesting(async () => new Response(Buffer.from(encrypted), {
      status: 200,
      headers: { "content-length": String(encrypted.length) },
    }));
    let bytesRead = 0;
    await assert.rejects(
      leerBlobVerificado(
        "https://0123456789abcdef.public.blob.vercel-storage.com/oversized",
        clear.length,
        sha,
        { maxResponseBytes: encrypted.length - 1, onBytesRead: (bytes) => { bytesRead += bytes; } },
      ),
      /audio_custodia_byte_budget_exceeded/,
    );
    assert.equal(bytesRead, 0, "known oversize response must be rejected before body bytes are read");

    setLegacyBlobReaderForTesting(async () => new Response(new ReadableStream({
      start(controller) {
        controller.enqueue(new Uint8Array(encrypted));
        controller.close();
      },
    }), { status: 200 }));
    await assert.rejects(
      leerBlobVerificado(
        "https://0123456789abcdef.public.blob.vercel-storage.com/chunked",
        clear.length,
        sha,
        { maxResponseBytes: encrypted.length - 1, onBytesRead: (bytes) => { bytesRead += bytes; } },
      ),
      /audio_custodia_byte_budget_exceeded/,
    );
    assert.equal(bytesRead, encrypted.length, "an oversized delivered chunk is accounted before stream cancellation");
  } finally {
    setLegacyBlobReaderForTesting(null);
    restoreLegacyBlobReads();
    encrypted.fill(0);
    clear.fill(0);
  }
});

test("Blob reader rejects disallowed hosts and maps provider 404 separately from transient failures", async () => {
  const restoreLegacyBlobReads = enableLegacyBlobReadsForTest();
  let calls = 0;
  setLegacyBlobReaderForTesting(async () => {
    calls++;
    return new Response(null, { status: 404 });
  });
  try {
    await assert.rejects(leerBlobVerificado("http://evil.example/object", 4, "e".repeat(64)), /blob_host_no_permitido/);
    assert.equal(calls, 0);
    await assert.rejects(leerBlobVerificado("https://0123456789abcdef.public.blob.vercel-storage.com/object", 4, "e".repeat(64)), /blob_no_encontrado/);
    assert.equal(calls, 1);
  } finally {
    setLegacyBlobReaderForTesting(null);
    restoreLegacyBlobReads();
  }
});


test("archive inventory is paginated and SQL-owner-bound", async () => {
  const db = mockDb((sql) => {
    if (sql.includes("SELECT count(*)::int AS total FROM volcado")) return { rows: [{ total: 2 }] };
    if (sql.includes("FROM volcado WHERE usuario=$1 ORDER BY recibido_en DESC,id DESC")) return {
      rows: [
        { id: "archive-1", folio: 1, titulo: "Synthetic", estado: "en_revision", recibido_en: "2026-11-30T10:00:00Z", chars: 12, sha256: "a".repeat(64), audio_url: null, audio_bytes: null },
        { id: "archive-2", folio: 2, titulo: "Synthetic 2", estado: "archivado", recibido_en: "2026-11-29T10:00:00Z", chars: 15, sha256: "b".repeat(64), audio_url: "hidden", audio_bytes: 512 },
      ],
    };
    return { rows: [] };
  });
  const result = await toolKhoraCustodiaArchivos(ACTOR, { limite: 1, offset: 0 }, db as any);
  assert.equal(result.items.length, 1);
  assert.equal(result.page.totalItems, 2);
  assert.equal(result.page.hasMore, true);
  assert.equal(result.page.nextOffset, 1);
  assert.equal(result.items[0].id, "archive-1");
  assert.equal("audio_url" in result.items[0], false);
  const pageQuery = db.calls.find(call => call.sql.includes("FROM volcado WHERE usuario=$1 ORDER BY recibido_en DESC,id DESC"));
  assert.deepEqual(pageQuery?.params, [ACTOR, 2, 0]);
});

test("remote recovery text is owner-bound, SHA-verified and excludes local IndexedDB", async () => {
  const clearText = "synthetic remote checkpoint text";
  const sha = createHash("sha256").update(clearText, "utf8").digest("hex");
  const snapshot = {
    sessionId: SESSION,
    revisionId: REVISION_1,
    texto: clearText,
    parcial: "",
    audioPartes: [],
  };
  const db = mockDb((sql) => {
    if (sql.includes("SELECT s.session_id,s.estado,s.checkpoint_text")) {
      return { rows: [{
        session_id: SESSION,
        estado: "checkpoint",
        checkpoint_text: cifrarTexto(clearText),
        checkpoint_sha256: sha,
        checkpoint_en: "2026-11-30T10:00:00Z",
        revision_id: REVISION_1,
        creado_en: "2026-11-30T10:00:00Z",
        client_at: 1796032800000,
        texto: cifrarTexto(clearText),
        sha256: sha,
        snapshot: cifrarTexto(JSON.stringify(snapshot)),
      }] };
    }
    if (sql.includes("SELECT count(*)::int AS stored_parts")) return { rows: [{ stored_parts: 0 }] };
    return { rows: [] };
  });
  const result = await toolKhoraCustodiaLeerRecuperacion(ACTOR, { session_id: SESSION }, db as any);
  assert.equal(result.text, clearText);
  assert.equal(result.integrity.textSha256, "VERIFIED");
  assert.equal(result.integrity.snapshot, "VERIFIED_AGAINST_CHECKPOINT_TEXT");
  assert.equal(result.localBrowserRecovery.visible, false);
  assert.equal(result.audio.physicalBytesVerified, false);
  assert.equal("snapshot" in result, false);
  const readQuery = db.calls.find(call => call.sql.includes("SELECT s.session_id,s.estado,s.checkpoint_text"));
  assert.deepEqual(readQuery?.params, [SESSION, ACTOR]);
});

test("Dictado archive enumeration constrains both count and page by owned linked dictado_session", async () => {
  const db=mockDb(sql=>sql.includes("COUNT")||sql.includes("count(")?{rows:[{total:0}]}:{rows:[]});
  const result=await toolKhoraCustodiaArchivos(ACTOR,{limite:1},db as any,true);
  const queries=db.calls.filter(c=>c.sql.includes("FROM volcado WHERE usuario=$1"));
  assert.equal(queries.length,2);
  assert.ok(queries.every(c=>c.sql.includes("EXISTS")&&c.sql.includes("dictado_session")&&c.params?.[0]===ACTOR));
  assert.equal(result.items.length,0);
});

test("archive integrity verifies real SHA-256 and rejects unrecorded, wrong and unreadable text",()=>{
  const text="synthetic archived text",sha=createHash("sha256").update(text).digest("hex");
  assert.equal(verifyMcpArchiveText(text,sha),"VERIFIED");
  assert.equal(verifyMcpArchiveText(text+"!",sha),"MISMATCH");
  assert.equal(verifyMcpArchiveText(text,null),"NOT_RECORDED");
  assert.equal(verifyMcpArchiveText(text,sha,true),"UNREADABLE");
});
test("Dictado catalog filters signed source pages, preserves unknown modality and rejects filter drift",async()=>{
  const a={total:2,fingerprint:FP_A,...catalogRow("session-a","2026-10-30T12:00:00.000Z"),revision_id:REVISION_1};
  const b={total:2,fingerprint:FP_A,...catalogRow("session-b","2026-10-30T11:00:00.000Z"),revision_id:REVISION_2};
  const db=mockDb((sql,params)=>{
    if(sql.includes("WITH owned AS"))return {rows:params?.[1]?[b]:[a,b]};
    if(sql.includes("revision_id::text=ANY"))return {rows:(params?.[1] as string[]).includes(REVISION_1)?
      [{session_id:"session-a",revision_id:REVISION_1,snapshot:cifrarTexto(JSON.stringify({sessionId:"session-a",revisionId:REVISION_1,mode:"cronica",texto:"not returned"}))}]:[]};
    return {rows:[]};
  });
  const first=await toolKhoraCustodiaCatalogo(ACTOR,{limite:1,modalidad:"cronica",estado:"uploading",desde:"2026-10-30T00:00:00Z"},db,true);
  assert.equal(first.items[0].modality,"cronica");
  assert.equal(first.page.scannedItems,1);assert.equal(first.page.totalItems,2);
  assert.equal(first.page.hasMore,true);
  assert.ok(!JSON.stringify(first).includes("not returned"));
  const args={limite:1,modalidad:"cronica" as const,estado:"uploading",desde:"2026-10-30T00:00:00Z",cursor:first.page.nextCursor!};
  const second=await toolKhoraCustodiaCatalogo(ACTOR,args,db,true);
  assert.equal(second.items.length,0);assert.equal(second.page.unknownModalities,1);
  assert.equal(second.page.scannedItems,1);assert.equal(second.page.hasMore,false);
  await assert.rejects(toolKhoraCustodiaCatalogo(ACTOR,{...args,modalidad:"dictado"},db,true),/cursor_invalido/);
  await assert.rejects(toolKhoraCustodiaCatalogo(ACTOR,{cursor:args.cursor},db),/cursor_invalido/);
});
function remoteRecoveryFixture(snapshot:any,text:string) {
  const sha=createHash("sha256").update(text).digest("hex");
  return {session_id:snapshot.sessionId,estado:"checkpoint",checkpoint_text:cifrarTexto(text),checkpoint_sha256:sha,
    checkpoint_en:"2026-11-30T10:00:00Z",revision_id:snapshot.revisionId,creado_en:"2026-11-30T10:00:00Z",
    client_at:1796032800000,texto:cifrarTexto(text),sha256:sha,snapshot:cifrarTexto(JSON.stringify(snapshot))};
}
test("Dictado Crónica distinguishes event/capture/save times, intent, real handoff, and filtered remote telemetry",async()=>{
  const text="Hoy por la mañana en casa sentí tranquilidad.";
  const snapshot={sessionId:SESSION,revisionId:REVISION_1,texto:text,parcial:"",audioPartes:[],mode:"cronica",
    eventTime:"Hoy por la mañana",capturedAt:"2026-11-30T09:00:00Z",autoPublish:true,publicationIntentId:REVISION_2};
  let denied=false,disabled=false,differentRevision=false;
  const db=mockDb((sql,params)=>{
    if(sql.includes("SELECT s.session_id,s.estado,s.checkpoint_text"))return {rows:[remoteRecoveryFixture(snapshot,text)]};
    if(sql.includes("FROM integration_handoff")){
      assert.deepEqual(params,[ACTOR,SESSION,REVISION_2]);
      if(denied)throw {code:"42501"};
      return {rows:[{state:disabled?"disabled":"queued",auto_publish:!disabled,publication_authorized:!disabled,
        version:1,source_sha256:createHash("sha256").update(differentRevision?text+" posterior":text).digest("hex"),event_time:snapshot.eventTime,
        captured_at:snapshot.capturedAt,created_at:"2026-11-30T10:01:00Z",representations:{secret:"not returned"}}]};
    }
    if(sql.includes("FROM eventos_sistema e")){
      assert.deepEqual(params,[ACTOR,SESSION]);assert.match(sql,/e.fase='dictado'/);
      return {rows:[{id:"1",event_id:"DICTADO_DETENIDO",fase:"dictado",outcome:"SUCCESS",detalle:"never returned",metrics:{private:"never returned"}}]};
    }
    return {rows:[]};
  });
  let r=await toolKhoraCustodiaLeerRecuperacion(ACTOR,{session_id:SESSION},db,true);
  assert.equal(r.capture?.eventTime,snapshot.eventTime);assert.equal(r.capture?.capturedAt,snapshot.capturedAt);
  assert.equal(r.capture?.cronicaContext?.tracks.find(t=>t.id==="lugar")?.resolved,true);
  const timeTrack=r.capture?.cronicaContext?.tracks.find(t=>t.id==="fecha_hora");
  assert.equal(timeTrack?.source,"captura");assert.equal(timeTrack?.evidence,snapshot.capturedAt);assert.equal(timeTrack?.reportedEvidence,snapshot.eventTime);
  assert.equal(r.capture?.publicationIntent?.handoff?.status,"RECORDED");
  assert.equal((r.capture?.publicationIntent?.handoff as any)?.state,"queued");
  assert.equal(r.observability?.status,"READ");assert.equal(r.observability?.items[0].eventId,"DICTADO_DETENIDO");
  assert.ok(!JSON.stringify(r).includes("never returned"));assert.ok(!JSON.stringify(r).includes("not returned"));
  disabled=true;r=await toolKhoraCustodiaLeerRecuperacion(ACTOR,{session_id:SESSION},db,true);
  assert.equal((r.capture?.publicationIntent?.handoff as any)?.state,"disabled");
  differentRevision=true;r=await toolKhoraCustodiaLeerRecuperacion(ACTOR,{session_id:SESSION},db,true);
  assert.equal(r.capture?.publicationIntent?.handoff?.status,"RECORDED_DIFFERENT_REVISION");
  assert.ok(!("publicationAuthorized" in (r.capture?.publicationIntent?.handoff??{})));
  differentRevision=false;
  denied=true;r=await toolKhoraCustodiaLeerRecuperacion(ACTOR,{session_id:SESSION},db,true);
  assert.equal(r.capture?.publicationIntent?.handoff?.status,"UNAVAILABLE_READ_GRANT");
});
test("restricted recovery refuses unrecorded text and metadata while legacy remains compatible",async()=>{
  const text="synthetic",snapshot={sessionId:SESSION,revisionId:REVISION_1,texto:text,parcial:"",audioPartes:[],mode:"dictado"};
  const db=mockDb(sql=>sql.includes("SELECT s.session_id,s.estado,s.checkpoint_text")?
    {rows:[{...remoteRecoveryFixture(snapshot,text),sha256:null,checkpoint_sha256:null}]}:{rows:[]});
  const r=await toolKhoraCustodiaLeerRecuperacion(ACTOR,{session_id:SESSION},db,true);
  assert.equal(r.text,null);assert.equal(r.capture,null);assert.equal(r.integrity.textSha256,"NOT_RECORDED");
  const legacy=await toolKhoraCustodiaLeerRecuperacion(ACTOR,{session_id:SESSION},db);
  assert.equal(legacy.text,text);
});
test("Dictado audio source, master WAV, continuation and original bytes are verified end to end using synthetic objects",async()=>{
  const restore=enableLegacyBlobReadsForTest();
  const left=Buffer.alloc(320);for(let i=0;i<left.length;i+=2)left.writeInt16LE(1000,i);
  const right=Buffer.alloc(320);for(let i=0;i<right.length;i+=2)right.writeInt16LE(-1000,i);
  const originals=[encodeStereoMasterWav(left,left),encodeStereoMasterWav(right,right)];
  const sha=originals.map(b=>createHash("sha256").update(b).digest("hex"));
  const manifest=originals.map((b,i)=>({part_index:i+1,bytes:b.length,sha256:sha[i],estado_verificacion:"verificado",
    mime_type:"audio/wav",original_name:"synthetic.wav",blob_url:"https://0123456789abcdef.public.blob.vercel-storage.com/audio"+(i+1)}));
  const snapshot={sessionId:SESSION,revisionId:REVISION_1,texto:"synthetic dialogue",parcial:"",fuenteEntrada:"dialogo",
    audioPartes:manifest.map((p,i)=>({parte:p.part_index,bytes:p.bytes,sha256:p.sha256,fuenteAudio:i===0?"microphone":"chrome_tab",start_ms:0,end_ms:10,url:p.blob_url})),
    dialogo:{version:1,estado:"detenido",organizarComoDialogo:true,etiquetas:{microphone:"User",chrome_tab:"Chrome"},partesEsperadas:2,
      turnos:[{fuente:"microphone",start_ms:0,end_ms:10,texto:"synthetic dialogue"}],segmentosRaw:[]}};
  const db=mockDb((sql,params)=>{
    if(sql.includes("SELECT s.session_id,s.estado,s.total_partes,v.id AS"))return params?.[1]===ACTOR?{rows:[{session_id:SESSION,estado:"complete",total_partes:2}]}:{rows:[]};
    if(sql.includes("SELECT s.session_id,s.estado,s.checkpoint_text"))return {rows:[remoteRecoveryFixture(snapshot,snapshot.texto)]};
    if(sql.includes("SELECT part_index,bytes,sha256,mime_type"))return {rows:manifest.map(({blob_url,...p})=>p)};
    if(sql.includes("SELECT blob_url,bytes,sha256"))return {rows:[manifest[Number(params?.[1])-1]]};
    return {rows:[]};
  });
  setLegacyBlobReaderForTesting(async pathname=>new Response(Buffer.from(cifrarBytes(originals[Number(pathname.slice(-1))-1])),{status:200}));
  try{
    const orig=await toolKhoraLeerAudio(ACTOR,{id:SESSION,parte:1,fuente:"microphone",limite_bytes:262144},true,db as any);
    assert.ok(orig.audio_base64);assert.deepEqual(Buffer.from(orig.audio_base64,"base64"),originals[0]);
    assert.equal((orig as any).sourceEvidence.source,"microphone");
    await assert.rejects(toolKhoraLeerAudio(ACTOR,{id:SESSION,parte:1,fuente:"chrome_tab"},true,db as any),/fuente_no_verificable/);
    await assert.rejects(toolKhoraLeerAudio(ACTOR,{id:SESSION,parte:1,offset_bytes:1},true,db as any),/huella_requerida/);
    await assert.rejects(toolKhoraLeerAudio("other@example.test",{id:SESSION},true,db as any),/audio_no_encontrado/);
    const master=await toolKhoraLeerAudio(ACTOR,{id:SESSION,formato:"master_wav",limite_bytes:262144},true,db as any);
    assert.ok(master.audio_base64);const wav=Buffer.from(master.audio_base64,"base64");
    assert.equal(wav.toString("ascii",0,4),"RIFF");assert.equal(wav.readUInt16LE(22),2);
    assert.equal(createHash("sha256").update(wav).digest("hex"),(master as any).sha256);
    const tail=await toolKhoraLeerAudio(ACTOR,{id:SESSION,formato:"master_wav",offset_bytes:44,sha256_esperado:(master as any).sha256},true,db as any);
    assert.deepEqual(Buffer.from(tail.audio_base64!,"base64"),wav.subarray(44));
    await assert.rejects(toolKhoraLeerAudio(ACTOR,{id:SESSION,formato:"master_wav",offset_bytes:44,sha256_esperado:"0".repeat(64)},true,db as any),/revision_audio_no_disponible/);
    assert.equal(createHash("sha256").update(originals[0]).digest("hex"),sha[0]);
    assert.equal(createHash("sha256").update(originals[1]).digest("hex"),sha[1]);
  }finally{setLegacyBlobReaderForTesting(null);restore()}
});

test("Dictado legacy admission is explicit voice provenance only and denies conflicting linked sessions",()=>{
  const predicate=dictadoArchivePredicate("volcado","$1");
  assert.ok(predicate.includes("volcado.session_id IS NULL"));
  assert.ok(predicate.includes("volcado.origen='web'"));
  assert.ok(predicate.includes("volcado.fuente='dictado'"));
  assert.ok(predicate.includes("NOT EXISTS (SELECT 1 FROM dictado_session linked WHERE linked.volcado_id=volcado.id)"));
  assert.ok(!predicate.includes("fuente='texto'"));
});
test("Dictado UI projection is the canonical Ingreso scenario contract, never global corpus or live browser state",()=>{
  const ui=dictadoUiContract();
  assert.equal(ui.screen,"ingreso");assert.equal(ui.status,"STATIC_CONTRACT");
  assert.equal(ui.browserState,"NOT_OBSERVED");
  assert.deepEqual(ui.modalities,["dictado","cronica"]);
  assert.ok(ui.scenarios.some(s=>s.scenario==="cronica"&&s.uiIds.includes("ingreso.cronica-checklist")));
  assert.ok(ui.scenarios.some(s=>s.scenario==="dialogo_chrome"));
  assert.equal(ui.recovery.button,"Recuperar capturas");
  assert.ok(ui.scenarios.every(s=>s.uiIds.every(id=>id.startsWith("ingreso."))));
});
test("Dialogo and telemetry pagination are bounded, revision-pinned and keep exact bigint cursor",async()=>{
  const text="synthetic",
    turns=Array.from({length:401},(_,i)=>({fuente:"microphone",start_ms:i,end_ms:i+1,texto:"segment-"+i})),
    snapshot={sessionId:SESSION,revisionId:REVISION_1,texto:text,parcial:"",fuenteEntrada:"dialogo",audioPartes:[],
      dialogo:{version:1,estado:"detenido",etiquetas:{microphone:"Mic",chrome_tab:"Chrome"},partesEsperadas:0,turnos:turns,segmentosRaw:turns.map((t,i)=>({...t,sequence:i+1}))}};
  const db=mockDb((sql,params)=>{
    if(sql.includes("SELECT s.session_id,s.estado,s.checkpoint_text"))return {rows:[remoteRecoveryFixture(snapshot,text)]};
    if(sql.includes("FROM eventos_sistema e")){
      if(params?.[2]){assert.equal(params[2],"9007199254740995");assert.ok(sql.includes("e.id<$3::bigint"));return {rows:[{id:"9007199254740994",fase:"dictado",event_id:"DICTADO_DETENIDO"}]};}
      return {rows:[{id:"9007199254740996",fase:"dictado"},{id:"9007199254740995",fase:"dictado"},{id:"9007199254740994",fase:"dictado"}]};
    }
    return {rows:[]};
  });
  const first=await toolKhoraCustodiaLeerRecuperacion(ACTOR,{session_id:SESSION,observacion_limite:2},db,true);
  assert.equal(first.capture?.dialogo?.turns.length,200);
  assert.equal(first.capture?.dialogo?.turnsPage.nextOffset,200);
  assert.equal(first.observability?.nextBeforeId,"9007199254740995");
  await assert.rejects(toolKhoraCustodiaLeerRecuperacion(ACTOR,{session_id:SESSION,turno_offset:200},db,true),/revision_requerida/);
  const page=await toolKhoraCustodiaLeerRecuperacion(ACTOR,{session_id:SESSION,revision_id:REVISION_1,turno_offset:200,segmento_offset:400,observacion_antes_de:"9007199254740995",observacion_limite:2},db,true);
  assert.equal(page.capture?.dialogo?.turns[0].text,"segment-200");
  assert.equal(page.capture?.dialogo?.turnsPage.nextOffset,400);
  assert.equal(page.capture?.dialogo?.rawSegments.length,1);
  assert.equal(page.capture?.dialogo?.rawSegmentsPage.nextOffset,null);
  assert.equal(page.observability?.items[0].id,"9007199254740994");
  assert.equal(page.observability?.hasMore,false);
});
test("Absent handoff table is a diagnosed schema dependency, not a confirmed empty record",async()=>{
  const text="synthetic",snapshot={sessionId:SESSION,revisionId:REVISION_1,texto:text,parcial:"",audioPartes:[],mode:"cronica",autoPublish:true,publicationIntentId:REVISION_2};
  const db=mockDb(sql=>{
    if(sql.includes("SELECT s.session_id,s.estado,s.checkpoint_text"))return {rows:[remoteRecoveryFixture(snapshot,text)]};
    if(sql.includes("FROM integration_handoff"))throw {code:"42P01"};
    return {rows:[]};
  });
  const result=await toolKhoraCustodiaLeerRecuperacion(ACTOR,{session_id:SESSION},db,true);
  assert.equal(result.capture?.publicationIntent?.handoff?.status,"SCHEMA_UNAVAILABLE");
});

test("explicit normal capture checkpoints enter Dictado catalog; ambiguous historical snapshots do not",async()=>{
  const a={total:2,fingerprint:FP_A,...catalogRow("session-a","2026-10-30T12:00:00.000Z"),revision_id:REVISION_1};
  const b={total:2,fingerprint:FP_A,...catalogRow("session-b","2026-10-30T11:00:00.000Z"),revision_id:REVISION_2};
  const actualCaptureShape={sessionId:"session-a",revisionId:REVISION_1,clientAt:1793361600000,texto:"synthetic",parcial:"",titulo:"",fuenteEntrada:"microfono",duracionSeg:5,audioPartes:[],mode:"dictado"};
  const legacy={...actualCaptureShape,sessionId:"session-b",revisionId:REVISION_2,mode:undefined};
  const db=mockDb(sql=>{
    if(sql.includes("WITH owned AS"))return {rows:[a,b]};
    if(sql.includes("revision_id::text=ANY"))return {rows:[actualCaptureShape,legacy].map(x=>({session_id:x.sessionId,revision_id:x.revisionId,snapshot:cifrarTexto(JSON.stringify(x))}))};
    return {rows:[]};
  });
  const result=await toolKhoraCustodiaCatalogo(ACTOR,{limite:2,modalidad:"dictado"},db,true);
  assert.deepEqual(result.items.map(x=>[x.sessionId,x.modality]),[["session-a","dictado"]]);
  assert.equal(result.page.unknownModalities,1);
  assert.ok(!JSON.stringify(result).includes("synthetic"));
});
