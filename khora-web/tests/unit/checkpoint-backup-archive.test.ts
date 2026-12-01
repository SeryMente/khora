import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { gzipSync } from "node:zlib";
import { cifrarStream } from "../../lib/server/cripto";
import { verifyCheckpointBackupArchive } from "../../lib/server/checkpoint-backup";

const FIRST = "00000000-0000-4000-8000-000000000001";
const LAST = "00000000-0000-4000-8000-000000000002";
const OLDEST = "2026-10-17T18:38:45.451Z";
const NEWEST = "2026-11-13T23:25:51.849Z";
const EXPECTED = {
  rows: "2",
  minRevisionId: FIRST,
  maxRevisionId: LAST,
  oldest: OLDEST,
  newest: NEWEST,
};

async function collect(source: AsyncIterable<Uint8Array>) {
  const chunks: Buffer[] = [];
  for await (const chunk of source) chunks.push(Buffer.from(chunk));
  return Buffer.concat(chunks);
}

function makeRows(newestCreatedAt = NEWEST) {
  const columns = [
    "revision_id",
    "session_id",
    "usuario",
    "client_at",
    "texto",
    "sha256",
    "snapshot",
    "creado_en",
  ];
  const row = (revision_id: string, creado_en: string) => ({
    revision_id,
    session_id: "session-fixture",
    usuario: "fixture@example.invalid",
    client_at: 1790000000000,
    texto: "fixture",
    sha256: null,
    snapshot: null,
    creado_en,
  });
  return [
    {
      type: "manifest",
      format: "khora-dictado-checkpoint-jsonl-v1",
      source_table: "public.dictado_checkpoint",
      exported_at: "2026-12-01T00:00:00.000Z",
      row_count: "2",
      min_revision_id: FIRST,
      max_revision_id: LAST,
      oldest: OLDEST,
      newest: NEWEST,
      columns,
    },
    { type: "checkpoint", data: row(FIRST, OLDEST) },
    { type: "checkpoint", data: row(LAST, newestCreatedAt) },
    { type: "end", exported_rows: 2 },
  ];
}

async function encryptedArchive(records: unknown[]) {
  const plaintext = Buffer.from(records.map((record) => JSON.stringify(record) + "\n").join(""));
  async function* fragments() {
    for (let offset = 0; offset < plaintext.length; offset += 17) {
      yield plaintext.subarray(offset, Math.min(offset + 17, plaintext.length));
    }
  }
  const compressed = gzipSync(plaintext);
  const encrypted = await collect(cifrarStream((async function* () { yield compressed; })()));
  return { plaintext, encrypted };
}

test("independent historical archive verifier authenticates KHC2/GCM, gzip, JSONL, count, UUID and date boundaries", async () => {
  const previous = process.env.X_KHORA_KEY;
  process.env.X_KHORA_KEY = "synthetic-historical-archive-key";
  try {
    const records = makeRows();
    const { plaintext, encrypted } = await encryptedArchive(records);
    async function* source() {
      for (let offset = 0; offset < encrypted.length; offset += 13) {
        yield encrypted.subarray(offset, Math.min(offset + 13, encrypted.length));
      }
    }

    const verified = await verifyCheckpointBackupArchive(source(), EXPECTED);
    assert.equal(verified.rows, 2);
    assert.equal(verified.plaintextBytes, plaintext.length);
    assert.equal(verified.plaintextSha256, createHash("sha256").update(plaintext).digest("hex"));
    assert.equal(verified.oldest, OLDEST);
    assert.equal(verified.newest, NEWEST);
    assert.equal(verified.firstRevisionId, FIRST);
    assert.equal(verified.lastRevisionId, LAST);

    const damaged = Buffer.from(encrypted);
    damaged[damaged.length - 1] ^= 1;
    await assert.rejects(
      () => verifyCheckpointBackupArchive((async function* () { yield damaged; })(), EXPECTED),
    );
  } finally {
    if (previous === undefined) delete process.env.X_KHORA_KEY;
    else process.env.X_KHORA_KEY = previous;
  }
});

test("independent historical archive verifier rejects row dates outside the declared manifest boundary", async () => {
  const previous = process.env.X_KHORA_KEY;
  process.env.X_KHORA_KEY = "synthetic-historical-archive-key";
  try {
    const { encrypted } = await encryptedArchive(makeRows("2026-11-14T00:00:00.000Z"));
    await assert.rejects(
      () => verifyCheckpointBackupArchive((async function* () { yield encrypted; })(), EXPECTED),
      /checkpoint_backup_archive_created_at_bounds_mismatch/,
    );
  } finally {
    if (previous === undefined) delete process.env.X_KHORA_KEY;
    else process.env.X_KHORA_KEY = previous;
  }
});
