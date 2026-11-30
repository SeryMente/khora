import test from "node:test";
import assert from "node:assert/strict";
import { PUT, GET } from "../../app/api/ocp/context/route";
import { resetDbForTesting, setDbForTesting } from "../../lib/server/neon";

const input = {
  frontId: "chat",
  projectId: "ocp20",
  boc: { objective: "Test persistence", phase: "1A" },
  ipz: "IPZ v0.7",
  sourceHashes: ["b".repeat(64)],
  chatId: "chat-id-1",
  expectedVersion: 0,
};

test("PUT OCP context derives owner from auth, persists and returns safe read-back", async () => {
  let saved: Record<string, unknown> | null = null;
  let capturedOwner = "";
  setDbForTesting({
    async query(sql: string, values: unknown[] = []) {
      if (sql.includes("INSERT INTO public.ocp_working_context")) {
        capturedOwner = String(values[0]);
        saved = {
          owner_email: capturedOwner,
          front_id: values[1],
          project_id: values[2],
          boc: JSON.parse(String(values[3])),
          ipz: values[4],
          source_hashes: JSON.parse(String(values[5])),
          chat_id: values[6],
          version: 1,
          updated_at: "2026-11-30T00:00:00.000Z",
        };
        return { rows: [saved], rowCount: 1 };
      }
      throw new Error("Unexpected SQL");
    },
  });

  try {
    const response = await PUT(new Request("https://khora.example.test/api/ocp/context", {
      method: "PUT",
      headers: {
        origin: "https://khora.example.test",
        "content-type": "application/json",
      },
      body: JSON.stringify({ ...input, ownerEmail: "attacker@example.test" }),
    }));
    assert.equal(response.status, 200);
    const payload = await response.json();
    assert.equal(capturedOwner, "test@example.com");
    assert.equal(payload.context.ownerEmail, "test@example.com");
    assert.equal(payload.context.version, 1);
    assert.equal(payload.context.boc.objective, input.boc.objective);
    assert.equal(payload.ownerEmail, undefined);
  } finally {
    resetDbForTesting();
  }
});

test("PUT OCP context rejects cross-origin or missing-origin mutations before DB access", async () => {
  let queried = false;
  setDbForTesting({
    async query() {
      queried = true;
      return { rows: [], rowCount: 0 };
    },
  });
  try {
    for (const origin of [undefined, "https://evil.example"]) {
      const headers = new Headers({ "content-type": "application/json" });
      if (origin) headers.set("origin", origin);
      const response = await PUT(new Request("https://khora.example.test/api/ocp/context", {
        method: "PUT",
        headers,
        body: JSON.stringify(input),
      }));
      assert.equal(response.status, 403);
    }
    assert.equal(queried, false);
  } finally {
    resetDbForTesting();
  }
});

test("GET OCP context scopes the query to the authenticated owner", async () => {
  let owner = "";
  setDbForTesting({
    async query(_sql: string, values: unknown[] = []) {
      owner = String(values[0]);
      return {
        rows: [{
          owner_email: owner,
          front_id: "chat",
          project_id: "ocp20",
          boc: { objective: "Read-back" },
          ipz: "IPZ v0.7",
          source_hashes: [],
          chat_id: null,
          version: 2,
          updated_at: "2026-11-30T00:00:00.000Z",
        }],
        rowCount: 1,
      };
    },
  });
  try {
    const response = await GET(new Request("https://khora.example.test/api/ocp/context?frontId=chat&projectId=ocp20"));
    assert.equal(response.status, 200);
    const payload = await response.json();
    assert.equal(owner, "test@example.com");
    assert.equal(payload.context.version, 2);
  } finally {
    resetDbForTesting();
  }
});
