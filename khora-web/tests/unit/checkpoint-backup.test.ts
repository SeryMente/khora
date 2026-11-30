import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { gzipSync } from "node:zlib";
import { cifrarStream, descifrarStream, descifrarBytes } from "../../lib/server/cripto";
import { putEncryptedObjectStream } from "../../lib/server/object-storage";
import { verifyCheckpointBackupReadback } from "../../lib/server/checkpoint-backup";

async function collect(source: AsyncIterable<Uint8Array>): Promise<Buffer> {
  const parts: Buffer[] = [];
  for await (const chunk of source) parts.push(Buffer.from(chunk));
  return Buffer.concat(parts);
}

test("KHC2 stream encrypt/decrypt round-trips without changing plaintext", async () => {
  const previous = process.env.X_KHORA_KEY;
  process.env.X_KHORA_KEY = "synthetic-checkpoint-backup-key";
  try {
    const plaintext = Buffer.from(JSON.stringify({
      revision_id: "00000000-0000-4000-8000-000000000001",
      texto: "contenido de prueba",
      snapshot: { texto: "preservación exacta" },
    }));
    async function* fragments() {
      yield plaintext.subarray(0, 7);
      yield plaintext.subarray(7, 19);
      yield plaintext.subarray(19);
    }
    const encrypted = await collect(cifrarStream(fragments()));
    assert.equal(encrypted.subarray(0, 4).toString("ascii"), "KHC2");
    assert.deepEqual(descifrarBytes(encrypted), plaintext);

    async function* encryptedFragments() {
      for (let offset = 0; offset < encrypted.length; offset += 5) {
        yield encrypted.subarray(offset, Math.min(offset + 5, encrypted.length));
      }
    }
    assert.deepEqual(await collect(descifrarStream(encryptedFragments())), plaintext);
    const damaged = Buffer.from(encrypted);
    damaged[damaged.length - 1] ^= 1;
    assert.throws(() => descifrarBytes(damaged));
  } finally {
    if (previous === undefined) delete process.env.X_KHORA_KEY;
    else process.env.X_KHORA_KEY = previous;
  }
});


test("checkpoint archive readback verifies KHC2, gzip, manifest, rows and plaintext SHA-256", async () => {
  const previous = process.env.X_KHORA_KEY;
  process.env.X_KHORA_KEY = "synthetic-checkpoint-backup-key";
  try {
    const first = "00000000-0000-4000-8000-000000000001";
    const last = "00000000-0000-4000-8000-000000000002";
    const oldest = "2026-10-17T18:38:45.451Z";
    const newest = "2026-11-13T23:25:51.849Z";
    const row = (revision_id: string, texto: string) => ({
      revision_id,
      session_id: "session-test",
      usuario: "test@example.invalid",
      client_at: oldest,
      texto,
      sha256: null,
      snapshot: null,
      creado_en: oldest,
    });
    const records = [
      {
        type: "manifest",
        format: "khora-dictado-checkpoint-jsonl-v1",
        source_table: "public.dictado_checkpoint",
        exported_at: "2026-11-29T12:00:00.000Z",
        row_count: "2",
        min_revision_id: first,
        max_revision_id: last,
        oldest,
        newest,
        columns: ["revision_id", "session_id", "usuario", "client_at", "texto", "sha256", "snapshot", "creado_en"],
      },
      { type: "checkpoint", data: row(first, "primera fila") },
      { type: "checkpoint", data: row(last, "segunda fila") },
      { type: "end", exported_rows: 2 },
    ];
    const plaintext = Buffer.from(records.map((record) => JSON.stringify(record) + "\n").join(""));
    const compressed = gzipSync(plaintext);
    async function* compressedSource() { yield compressed; }
    const encrypted = await collect(cifrarStream(compressedSource()));
    async function* encryptedSource() { yield encrypted; }

    const expected = {
      rows: "2",
      minRevisionId: first,
      maxRevisionId: last,
      oldest,
      newest,
    };
    const stats = {
      rows: 2,
      bytes: plaintext.length,
      plaintextSha256: createHash("sha256").update(plaintext).digest("hex"),
    };

    await verifyCheckpointBackupReadback(encryptedSource(), expected, stats);

    const damaged = Buffer.from(encrypted);
    damaged[damaged.length - 1] ^= 1;
    async function* damagedSource() { yield damaged; }
    await assert.rejects(() =>
      verifyCheckpointBackupReadback(damagedSource(), expected, stats),
    );

    async function* validAgain() { yield encrypted; }
    await assert.rejects(
      () => verifyCheckpointBackupReadback(
        validAgain(),
        expected,
        { ...stats, plaintextSha256: "0".repeat(64) },
      ),
      /checkpoint_backup_readback_plaintext_sha256_mismatch/,
    );
  } finally {
    if (previous === undefined) delete process.env.X_KHORA_KEY;
    else process.env.X_KHORA_KEY = previous;
  }
});
test("B2 checkpoint archive uses multipart upload and physical SHA-256 read-back", async () => {
  const previousKey = process.env.X_KHORA_KEY;
  process.env.X_KHORA_KEY = "synthetic-checkpoint-backup-key";
  const names = [
    "KHORA_B2_MASTER_APPLICATION_KEY_ID",
    "KHORA_B2_MASTER_APPLICATION_KEY",
    "KHORA_B2_BUCKET_NAME",
    "KHORA_B2_BUCKET_ID",
    "KHORA_B2_REGION",
    "KHORA_OBJECT_STORAGE",
  ];
  const before = Object.fromEntries(names.map((key) => [key, process.env[key]]));
  const originalFetch = globalThis.fetch;
  const uploaded = new Map<number, Buffer>();
  const uploadedSha1: string[] = [];
  let finishedKey = "";
  let finishCalled = false;
  let logicalReadbackBytes = 0;
  const logicalReadbackHash = createHash('sha256');

  try {
    process.env.KHORA_B2_MASTER_APPLICATION_KEY_ID = "master-id";
    process.env.KHORA_B2_MASTER_APPLICATION_KEY = "synthetic-master-secret";
    process.env.KHORA_B2_BUCKET_NAME = "khora-test-private";
    process.env.KHORA_B2_BUCKET_ID = "bucket-123";
    process.env.KHORA_B2_REGION = "us-east-005";
    process.env.KHORA_OBJECT_STORAGE = "b2";

    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const headers = new Headers(init?.headers);

      if (url.endsWith("/b2api/v4/b2_authorize_account")) {
        return new Response(JSON.stringify({
          accountId: "master-id",
          authorizationToken: "synthetic-account-token",
          apiInfo: {
            storageApi: {
              apiUrl: "https://api.test.b2",
              downloadUrl: "https://f001.test.b2",
              allowed: {
                capabilities: ["listBuckets", "listFiles", "readFiles", "writeFiles", "deleteFiles"],
                buckets: null,
                namePrefix: null,
              },
            },
          },
        }), { status: 200 });
      }

      if (url.endsWith("/b2api/v4/b2_list_buckets")) {
        return new Response(JSON.stringify({
          buckets: [{
            accountId: "master-id",
            bucketId: "bucket-123",
            bucketName: "khora-test-private",
            bucketType: "allPrivate",
            defaultServerSideEncryption: {
              isClientAuthorizedToRead: true,
              value: { mode: "SSE-B2", algorithm: "AES256" },
            },
          }],
        }), { status: 200 });
      }

      if (url.endsWith("/b2api/v4/b2_start_large_file")) {
        const body = JSON.parse(String(init?.body || "{}"));
        finishedKey = String(body.fileName);
        return new Response(JSON.stringify({ fileId: "large-file-123" }), { status: 200 });
      }

      if (url.endsWith("/b2api/v4/b2_get_upload_part_url")) {
        return new Response(JSON.stringify({
          fileId: "large-file-123",
          uploadUrl: "https://pod.test.b2/b2api/v4/b2_upload_part",
          authorizationToken: "part-upload-token",
        }), { status: 200 });
      }

      if (url === "https://pod.test.b2/b2api/v4/b2_upload_part") {
        assert.equal(headers.get("Authorization"), "part-upload-token");
        const partNumber = Number(headers.get("X-Bz-Part-Number"));
        const body = Buffer.from(init?.body as Uint8Array);
        uploaded.set(partNumber, body);
        const digest = createHash("sha1").update(body).digest("hex");
        uploadedSha1[partNumber - 1] = digest;
        return new Response(JSON.stringify({
          fileId: "large-file-123",
          partNumber,
          contentLength: body.length,
          contentSha1: digest,
        }), { status: 200 });
      }

      if (url.endsWith("/b2api/v4/b2_finish_large_file")) {
        const body = JSON.parse(String(init?.body || "{}"));
        assert.deepEqual(body.partSha1Array, uploadedSha1);
        finishCalled = true;
        return new Response(JSON.stringify({ fileId: "large-file-123", action: "upload" }), { status: 200 });
      }

      if (url.startsWith("https://f001.test.b2/file/")) {
        assert.equal(headers.get("Authorization"), "synthetic-account-token");
        const full = Buffer.concat([...uploaded.entries()].sort((a, b) => a[0] - b[0]).map((entry) => entry[1]));
        return new Response(new Uint8Array(full), { status: 200 });
      }

      throw new Error("unexpected B2 request: " + url);
    }) as typeof fetch;

    const plaintext = Buffer.alloc(5 * 1024 * 1024 + 37, 0x61);
    async function* input() {
      yield* cifrarStream((async function* () { yield plaintext; })());
    }

    const stored = await putEncryptedObjectStream(
      "backups/dictado_checkpoint/checkpoints_backup_historico-test.jsonl.gz.khc",
      input(),
      {
        partSize: 5 * 1024 * 1024,
        verifyReadback: async (readback) => {
          for await (const chunk of readback) {
            logicalReadbackHash.update(Buffer.from(chunk));
            logicalReadbackBytes += chunk.byteLength;
          }
        },
      },
    );

    assert.equal(finishCalled, true);
    assert.equal(uploaded.size, 2);
    assert.equal(stored.readbackVerified, true);
    assert.equal(stored.logicalReadbackVerified, true);
    assert.equal(logicalReadbackBytes, stored.bytes);
    assert.equal(logicalReadbackHash.digest('hex'), stored.sha256);
    assert.equal(stored.bytes, [...uploaded.values()].reduce((total, part) => total + part.length, 0));
    assert.equal(stored.sha256, createHash("sha256").update(Buffer.concat([...uploaded.entries()].sort((a, b) => a[0] - b[0]).map((entry) => entry[1]))).digest("hex"));
    assert.equal(stored.pathname, finishedKey.slice("khora/".length));
  } finally {
    globalThis.fetch = originalFetch;
    for (const key of names) {
      if (before[key] === undefined) delete process.env[key];
      else process.env[key] = before[key];
    }
    if (previousKey === undefined) delete process.env.X_KHORA_KEY;
    else process.env.X_KHORA_KEY = previousKey;
  }
});
