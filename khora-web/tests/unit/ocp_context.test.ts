import test from "node:test";
import assert from "node:assert/strict";
import {
  OcpContextConflictError,
  parseOcpContextInput,
  saveOcpWorkingContext,
  getOcpWorkingContext,
  type OcpContextQueryable,
} from "../../lib/server/ocp-context";

const input = {
  frontId: "chat",
  projectId: "ocp20",
  boc: { objective: "Maintain the active working context", constraints: ["No production writes"] },
  ipz: "IPZ v0.7",
  sourceHashes: ["a".repeat(64)],
  chatId: "chat-123",
  expectedVersion: 0,
};

test("BOC is not capped by the IPZ limit and still rejects secret-like fields", () => {
  assert.equal(parseOcpContextInput(input).frontId, "chat");
  assert.doesNotThrow(() => parseOcpContextInput({ ...input, boc: { working_notes: "x".repeat(6000) } }));
  assert.throws(() => parseOcpContextInput({ ...input, ipz: "x".repeat(1501) }), /IPZ_INVALID/);
  assert.throws(() => parseOcpContextInput({ ...input, boc: { api_key: "secret-value" } }), /BOC_FORBIDDEN_FIELD/);
  assert.throws(() => parseOcpContextInput({ ...input, sourceHashes: ["not-a-sha"] }), /SOURCE_HASH_INVALID/);
  assert.throws(() => parseOcpContextInput({ ...input, projectId: "../private" }), /PROJECT_ID_INVALID/);
  assert.throws(() => parseOcpContextInput({ ...input, chatId: "x".repeat(129) }), /CHAT_ID_INVALID/);
});

test("BOC upsert uses authenticated owner and optimistic version, then reads back persisted values", async () => {
  let state: Record<string, unknown> | null = null;
  const db: OcpContextQueryable = {
    async query(sql, values = []) {
      if (sql.includes("INSERT INTO public.ocp_working_context")) {
        const [owner, front, project, boc, ipz, hashes, chat, expected] = values;
        if (state && Number(state.version) !== expected) return { rows: [], rowCount: 0 };
        if (!state && expected !== 0) return { rows: [], rowCount: 0 };
        state = {
          owner_email: owner, front_id: front, project_id: project,
          boc: Object.fromEntries(Object.entries(JSON.parse(String(boc))).sort(([a], [b]) => a.localeCompare(b))), ipz, source_hashes: JSON.parse(String(hashes)),
          chat_id: chat, version: state ? Number(state.version) + 1 : 1,
          updated_at: "2026-11-30T00:00:00.000Z",
        };
        return { rows: [state], rowCount: 1 };
      }
      if (sql.includes("SELECT version")) {
        return { rows: state ? [{ version: state.version }] : [], rowCount: state ? 1 : 0 };
      }
      if (sql.includes("SELECT owner_email")) {
        return { rows: state ? [state] : [], rowCount: state ? 1 : 0 };
      }
      throw new Error("Unexpected SQL: " + sql);
    },
  };

  const saved = await saveOcpWorkingContext(db, "OWNER@example.test", input);
  assert.equal(saved.ownerEmail, "owner@example.test");
  assert.equal(saved.version, 1);
  assert.equal(saved.boc.objective, input.boc.objective);
  assert.deepEqual(saved.sourceHashes, input.sourceHashes);

  const next = await saveOcpWorkingContext(db, "owner@example.test", { ...input, expectedVersion: 1, ipz: "IPZ v0.8" });
  assert.equal(next.version, 2);
  assert.equal(next.ipz, "IPZ v0.8");
});

test("stale BOC version is rejected without overwriting current context", async () => {
  let state = { version: 2, owner_email: "owner@example.test" } as Record<string, unknown>;
  const db: OcpContextQueryable = {
    async query(sql, values = []) {
      if (sql.includes("INSERT INTO public.ocp_working_context")) return { rows: [], rowCount: 0 };
      if (sql.includes("SELECT version")) return { rows: [{ version: state.version }], rowCount: 1 };
      throw new Error("Unexpected SQL: " + sql);
    },
  };
  await assert.rejects(
    () => saveOcpWorkingContext(db, "owner@example.test", { ...input, expectedVersion: 1 }),
    (error: unknown) => error instanceof OcpContextConflictError && error.currentVersion === 2,
  );
});

test("context read is scoped by owner, front and project", async () => {
  let captured: unknown[] = [];
  const db: OcpContextQueryable = {
    async query(sql, values = []) {
      if (sql.includes("SELECT owner_email")) captured = values;
      return { rows: [], rowCount: 0 };
    },
  };
  assert.equal(await getOcpWorkingContext(db, "OWNER@example.test", "chat", "ocp20"), null);
  assert.deepEqual(captured, ["owner@example.test", "chat", "ocp20"]);
});


test("BOC read-back comparison is independent of JSON object key ordering", async () => {
  const db: OcpContextQueryable = {
    async query(sql, values = []) {
      if (sql.includes("INSERT INTO public.ocp_working_context")) {
        return {
          rows: [{
            owner_email: values[0],
            front_id: values[1],
            project_id: values[2],
            boc: { constraints: ["No production writes"], objective: "Maintain the active working context" },
            ipz: values[4],
            source_hashes: JSON.parse(String(values[5])),
            chat_id: values[6],
            version: 1,
            updated_at: "2026-11-30T00:00:00.000Z",
          }],
          rowCount: 1,
        };
      }
      throw new Error("Unexpected SQL: " + sql);
    },
  };
  const saved = await saveOcpWorkingContext(db, "owner@example.test", input);
  assert.equal(saved.version, 1);
});


test("IPZ uses a 1500-character limit and BOC supports Unicode and larger content", () => {
  assert.doesNotThrow(() => parseOcpContextInput({ ...input, ipz: "🙂".repeat(1500), boc: { objective: "x".repeat(9000) } }));
  assert.throws(() => parseOcpContextInput({ ...input, ipz: "🙂".repeat(1501) }), /IPZ_INVALID/);
});
