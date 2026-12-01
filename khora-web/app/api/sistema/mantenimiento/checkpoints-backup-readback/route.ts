import { auth } from "@/auth";
import {
  fetchB2ObjectVersion,
  inspectB2ObjectVersion,
} from "@/lib/server/object-storage";
import { verifyCheckpointBackupArchive } from "@/lib/server/checkpoint-backup";
import { createHash } from "node:crypto";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const EXPECTED = {
  rows: "11413",
  minRevisionId: "000632d8-0500-4819-9f4e-dfc63d35cb02",
  maxRevisionId: "fffa2e53-d767-4d8d-b69a-e56a9809a088",
  oldest: "2026-10-17T18:38:45.451Z",
  newest: "2026-11-13T23:25:51.849Z",
} as const;

const BACKUP_PATH =
  "backups/dictado_checkpoint/checkpoints_backup_historico-11413-fffa2e53d7674d8db69ae56a9809a088.jsonl.gz.khc";
const EXPECTED_FILE_NAME = "khora/" + BACKUP_PATH;
const EXPECTED_FORMAT = "khora-checkpoint-backup-khc2-jsonl-gzip-v1";

type StreamDigest = {
  bytes: number;
  sha256: ReturnType<typeof createHash>;
  sha1: ReturnType<typeof createHash>;
};

function reply(body: unknown, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: {
      "Cache-Control": "private, no-store",
      Vary: "Cookie",
    },
  });
}

async function operatorSession() {
  const session = await auth();
  const email = String(session?.user?.email || "").trim().toLowerCase();
  const allowed = String(
    process.env.VAULT_AGENT_ALLOWED_EMAIL || process.env.EP_ALLOWED_EMAIL || "",
  )
    .trim()
    .toLowerCase();
  return email && allowed && email === allowed ? email : null;
}

async function* captureEncryptedBody(
  body: ReadableStream<Uint8Array>,
  digest: StreamDigest,
): AsyncGenerator<Buffer> {
  const reader = body.getReader();
  let completed = false;
  try {
    while (true) {
      const part = await reader.read();
      if (part.done) {
        completed = true;
        break;
      }
      const chunk = Buffer.from(part.value);
      digest.bytes += chunk.length;
      digest.sha256.update(chunk);
      digest.sha1.update(chunk);
      yield chunk;
    }
  } finally {
    if (!completed) await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
}

function safeErrorCode(error: unknown): string {
  const message = error instanceof Error ? error.message : "";
  return /^[a-z0-9_]{1,96}$/i.test(message)
    ? message
    : "checkpoint_backup_readback_failed";
}

/**
 * Owner-session-only, strictly read-only verification of the historical B2
 * archive. This route has no POST handler and never accesses Neon.
 */
export async function GET() {
  if (!(await operatorSession())) {
    return reply({ error: "no_autorizado", read_only: true }, 401);
  }

  try {
    const metadata = await inspectB2ObjectVersion(BACKUP_PATH);

    if (
      metadata.fileName !== EXPECTED_FILE_NAME ||
      metadata.bucketPrivate !== true ||
      metadata.sseB2 !== true ||
      metadata.contentType !== "application/octet-stream" ||
      metadata.fileInfo.format !== EXPECTED_FORMAT ||
      metadata.fileInfo.source !== "dictado_checkpoint" ||
      !Number.isSafeInteger(metadata.uploadTimestamp) ||
      metadata.uploadTimestamp <= 0
    ) {
      return reply(
        {
          ok: false,
          error: "checkpoint_backup_b2_metadata_mismatch",
          read_only: true,
          object_found: true,
        },
        409,
      );
    }

    const response = await fetchB2ObjectVersion(metadata.fileId, {
      timeoutMs: 240_000,
    });
    if (!response.ok) {
      await response.body?.cancel().catch(() => undefined);
      return reply(
        {
          ok: false,
          error: "checkpoint_backup_b2_download_failed",
          provider_status: response.status,
          read_only: true,
        },
        502,
      );
    }
    if (!response.body) {
      return reply(
        { ok: false, error: "checkpoint_backup_b2_body_missing", read_only: true },
        502,
      );
    }

    const responseFileId = response.headers.get("x-bz-file-id");
    if (!responseFileId || responseFileId !== metadata.fileId) {
      await response.body.cancel().catch(() => undefined);
      throw new Error("checkpoint_backup_b2_download_file_id_mismatch");
    }

    const responseFileName = response.headers.get("x-bz-file-name");
    let decodedResponseFileName = "";
    try {
      decodedResponseFileName = responseFileName ? decodeURIComponent(responseFileName) : "";
    } catch {
      decodedResponseFileName = "";
    }
    if (!decodedResponseFileName || decodedResponseFileName !== metadata.fileName) {
      await response.body.cancel().catch(() => undefined);
      throw new Error("checkpoint_backup_b2_download_file_name_mismatch");
    }

    const responseEncryption = response.headers.get("x-bz-server-side-encryption");
    if (responseEncryption !== "AES256") {
      await response.body.cancel().catch(() => undefined);
      throw new Error("checkpoint_backup_b2_download_encryption_mismatch");
    }

    const responseSha1 = response.headers.get("x-bz-content-sha1")?.toLowerCase() || null;
    const metadataSha1 = metadata.contentSha1?.toLowerCase() || null;
    if (
      responseSha1 &&
      metadataSha1 &&
      responseSha1 !== metadataSha1
    ) {
      await response.body.cancel().catch(() => undefined);
      throw new Error("checkpoint_backup_b2_sha1_metadata_mismatch");
    }

    const headerLength = response.headers.get("content-length");
    if (
      headerLength !== null &&
      (!/^\d+$/.test(headerLength) || Number(headerLength) !== metadata.contentLength)
    ) {
      await response.body.cancel().catch(() => undefined);
      return reply(
        {
          ok: false,
          error: "checkpoint_backup_b2_content_length_header_mismatch",
          read_only: true,
        },
        502,
      );
    }

    const digest: StreamDigest = {
      bytes: 0,
      sha256: createHash("sha256"),
      sha1: createHash("sha1"),
    };
    const archive = await verifyCheckpointBackupArchive(
      captureEncryptedBody(response.body, digest),
      EXPECTED,
    );

    if (digest.bytes !== metadata.contentLength) {
      throw new Error("checkpoint_backup_b2_content_length_mismatch");
    }

    const encryptedSha256 = digest.sha256.digest("hex");
    const encryptedSha1 = digest.sha1.digest("hex");
    const expectedSha1 =
      responseSha1 || metadataSha1;
    let b2Sha1Status: "verified" | "not_stored" = "not_stored";

    if (expectedSha1 && expectedSha1 !== "none") {
      if (!/^[a-f0-9]{40}$/.test(expectedSha1) || expectedSha1 !== encryptedSha1) {
        throw new Error("checkpoint_backup_b2_content_sha1_mismatch");
      }
      b2Sha1Status = "verified";
    }

    return reply({
      ok: true,
      check: "CUSTODIA-B2-006",
      read_only: true,
      database_touched: false,
      b2_mutated: false,
      bucket: {
        private: metadata.bucketPrivate,
        encryption: "SSE-B2/AES256",
      },
      object: {
        file_name: metadata.fileName,
        file_id: metadata.fileId,
        uploaded_at: new Date(metadata.uploadTimestamp).toISOString(),
        content_type: metadata.contentType,
        bytes: digest.bytes,
        sha256: encryptedSha256,
        b2_sha1: b2Sha1Status,
      },
      archive: {
        envelope: "KHC2",
        aes_256_gcm_authenticated: true,
        gzip_integrity_verified: true,
        jsonl_manifest_verified: true,
        jsonl_rows_verified: archive.rows,
        expected_rows: Number(EXPECTED.rows),
        first_revision_id: archive.firstRevisionId,
        last_revision_id: archive.lastRevisionId,
        oldest_created_at: archive.oldest,
        newest_created_at: archive.newest,
        plaintext_bytes: archive.plaintextBytes,
        plaintext_sha256_calculated: archive.plaintextSha256,
        plaintext_sha256_stored_in_archive: false,
      },
      limitations: [
        "El manifiesto histórico no conserva un SHA-256 esperado del JSONL; el valor plaintext_sha256_calculated es un cálculo independiente del contenido leído, no una comparación contra un digest previo.",
      ],
    });
  } catch (error) {
    const code = safeErrorCode(error);
    console.error("[custodia-b2-readback] verification failed", { code });
    const status = code === "storage_b2_object_not_found" ? 404 : 502;
    return reply(
      {
        ok: false,
        error: code,
        read_only: true,
        database_touched: false,
        b2_mutated: false,
      },
      status,
    );
  }
}
