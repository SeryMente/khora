import { createHash } from "node:crypto";
import { PassThrough, Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { createGunzip } from "node:zlib";
import { descifrarStream } from "./cripto";

type BackupExpected = {
  rows: string;
  minRevisionId: string;
  maxRevisionId: string;
  oldest: string;
  newest: string;
};

type ExportStats = {
  rows: number;
  bytes: number;
  plaintextSha256: string | null;
};

const COLUMNS = [
  "revision_id",
  "session_id",
  "usuario",
  "client_at",
  "texto",
  "sha256",
  "snapshot",
  "creado_en",
] as const;
const MAX_JSONL_LINE_BYTES = 64 * 1024 * 1024;

function parseRecord(line: Buffer): Record<string, unknown> {
  if (!line.length) throw new Error("checkpoint_backup_readback_empty_line");
  let value: unknown;
  try {
    value = JSON.parse(line.toString("utf8"));
  } catch {
    throw new Error("checkpoint_backup_readback_json_invalid");
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("checkpoint_backup_readback_record_invalid");
  }
  return value as Record<string, unknown>;
}

/**
 * Verifies the complete B2 read-back at the logical layer:
 * KHC2/GCM authentication, gzip integrity, JSONL structure, manifest,
 * ordered row boundaries, exact count and the original plaintext SHA-256.
 */
export async function verifyCheckpointBackupReadback(
  encryptedSource: AsyncIterable<Uint8Array>,
  expected: BackupExpected,
  stats: ExportStats,
): Promise<void> {
  if (
    !stats.plaintextSha256 ||
    !/^[a-f0-9]{64}$/i.test(stats.plaintextSha256) ||
    !Number.isSafeInteger(stats.rows) ||
    stats.rows !== Number(expected.rows) ||
    !Number.isSafeInteger(stats.bytes) ||
    stats.bytes <= 0
  ) {
    throw new Error("checkpoint_backup_readback_export_stats_invalid");
  }

  const input = Readable.from(descifrarStream(encryptedSource));
  const output = new PassThrough();
  const pumping = pipeline(input, createGunzip(), output);
  const digest = createHash("sha256");
  let plaintextBytes = 0;
  let pending = Buffer.alloc(0);
  let rows = 0;
  let previousRevisionId: string | null = null;
  let stage: "manifest" | "rows" | "done" = "manifest";
  let logicalFailure: Error | null = null;

  try {
    for await (const raw of output) {
      const chunk = Buffer.from(raw);
      digest.update(chunk);
      plaintextBytes += chunk.length;

      // Drain the complete stream after a structural error so KHC2/GCM and
      // gzip integrity checks still run to completion.
      if (logicalFailure) continue;

      const combined = pending.length ? Buffer.concat([pending, chunk]) : chunk;
      let cursor = 0;

      while (true) {
        const newline = combined.indexOf(0x0a, cursor);
        if (newline < 0) break;
        const line = combined.subarray(cursor, newline);
        cursor = newline + 1;

        try {
          const record = parseRecord(line);

          if (stage === "manifest") {
            const columns = record.columns;
            const columnsMatch =
              Array.isArray(columns) &&
              columns.length === COLUMNS.length &&
              COLUMNS.every((column, index) => columns[index] === column);

            if (
              record.type !== "manifest" ||
              record.format !== "khora-dictado-checkpoint-jsonl-v1" ||
              record.source_table !== "public.dictado_checkpoint" ||
              record.row_count !== expected.rows ||
              record.min_revision_id !== expected.minRevisionId ||
              record.max_revision_id !== expected.maxRevisionId ||
              record.oldest !== expected.oldest ||
              record.newest !== expected.newest ||
              !columnsMatch
            ) {
              throw new Error("checkpoint_backup_readback_manifest_mismatch");
            }
            stage = "rows";
            continue;
          }

          if (stage === "rows" && record.type === "checkpoint") {
            const data = record.data;
            if (!data || typeof data !== "object" || Array.isArray(data)) {
              throw new Error("checkpoint_backup_readback_row_invalid");
            }
            const row = data as Record<string, unknown>;
            if (
              Object.keys(row).length !== COLUMNS.length ||
              !COLUMNS.every((column) => Object.prototype.hasOwnProperty.call(row, column))
            ) {
              throw new Error("checkpoint_backup_readback_row_columns_mismatch");
            }
            const revisionId = row.revision_id;
            if (typeof revisionId !== "string" || !/^[a-f0-9-]{36}$/i.test(revisionId)) {
              throw new Error("checkpoint_backup_readback_revision_invalid");
            }
            if (previousRevisionId !== null && revisionId <= previousRevisionId) {
              throw new Error("checkpoint_backup_readback_order_invalid");
            }
            if (rows === 0 && revisionId !== expected.minRevisionId) {
              throw new Error("checkpoint_backup_readback_first_revision_mismatch");
            }
            if (rows >= Number(expected.rows)) {
              throw new Error("checkpoint_backup_readback_extra_rows");
            }
            previousRevisionId = revisionId;
            rows += 1;
            continue;
          }

          if (stage === "rows" && record.type === "end") {
            if (
              rows !== Number(expected.rows) ||
              record.exported_rows !== rows ||
              previousRevisionId !== expected.maxRevisionId
            ) {
              throw new Error("checkpoint_backup_readback_trailer_mismatch");
            }
            stage = "done";
            continue;
          }

          throw new Error("checkpoint_backup_readback_record_sequence_invalid");
        } catch (error) {
          logicalFailure = error instanceof Error
            ? error
            : new Error("checkpoint_backup_readback_invalid");
          break;
        }
      }

      pending = logicalFailure ? Buffer.alloc(0) : Buffer.from(combined.subarray(cursor));
      if (pending.length > MAX_JSONL_LINE_BYTES) {
        logicalFailure = new Error("checkpoint_backup_readback_line_too_large");
        pending = Buffer.alloc(0);
      }
    }

    await pumping;
  } catch (error) {
    await pumping.catch(() => undefined);
    throw error;
  }

  if (logicalFailure) throw logicalFailure;
  if (pending.length !== 0) throw new Error("checkpoint_backup_readback_unterminated_line");
  if (stage !== "done" || rows !== Number(expected.rows)) {
    throw new Error("checkpoint_backup_readback_incomplete");
  }
  if (plaintextBytes !== stats.bytes) {
    throw new Error("checkpoint_backup_readback_plaintext_length_mismatch");
  }

  const actualPlaintextSha256 = digest.digest("hex");
  if (actualPlaintextSha256 !== stats.plaintextSha256.toLowerCase()) {
    throw new Error("checkpoint_backup_readback_plaintext_sha256_mismatch");
  }
}


export type CheckpointBackupArchiveVerification = {
  rows: number;
  plaintextBytes: number;
  plaintextSha256: string;
  oldest: string;
  newest: string;
  firstRevisionId: string;
  lastRevisionId: string;
};

/**
 * Independently verifies an existing KHC2 archive without a live database
 * export. It authenticates AES-256-GCM, validates gzip and the JSONL stream,
 * checks the exact historical row/date/revision boundaries, and calculates
 * the plaintext SHA-256. The calculated digest is not compared with a stored
 * digest because the historical manifest does not contain one.
 */
export async function verifyCheckpointBackupArchive(
  encryptedSource: AsyncIterable<Uint8Array>,
  expected: BackupExpected,
): Promise<CheckpointBackupArchiveVerification> {
  const expectedRows = Number(expected.rows);
  const expectedOldest = Date.parse(expected.oldest);
  const expectedNewest = Date.parse(expected.newest);
  if (
    !Number.isSafeInteger(expectedRows) ||
    expectedRows <= 0 ||
    !Number.isFinite(expectedOldest) ||
    !Number.isFinite(expectedNewest) ||
    new Date(expectedOldest).toISOString() !== expected.oldest ||
    new Date(expectedNewest).toISOString() !== expected.newest
  ) {
    throw new Error("checkpoint_backup_archive_expected_values_invalid");
  }

  const input = Readable.from(descifrarStream(encryptedSource));
  const output = new PassThrough();
  const pumping = pipeline(input, createGunzip(), output);
  const digest = createHash("sha256");
  let plaintextBytes = 0;
  let pending = Buffer.alloc(0);
  let rows = 0;
  let previousRevisionId: string | null = null;
  let firstRevisionId = "";
  let lastRevisionId = "";
  let oldestCreatedAt = Number.POSITIVE_INFINITY;
  let newestCreatedAt = Number.NEGATIVE_INFINITY;
  let stage: "manifest" | "rows" | "done" = "manifest";
  let logicalFailure: Error | null = null;

  try {
    for await (const raw of output) {
      const chunk = Buffer.from(raw);
      digest.update(chunk);
      plaintextBytes += chunk.length;

      // Drain after a structural error so GCM authentication and gzip checks
      // still complete before the archive is rejected.
      if (logicalFailure) continue;

      const combined = pending.length ? Buffer.concat([pending, chunk]) : chunk;
      let cursor = 0;

      while (true) {
        const newline = combined.indexOf(0x0a, cursor);
        if (newline < 0) break;
        const line = combined.subarray(cursor, newline);
        cursor = newline + 1;

        try {
          const record = parseRecord(line);

          if (stage === "manifest") {
            const columns = record.columns;
            const columnsMatch =
              Array.isArray(columns) &&
              columns.length === COLUMNS.length &&
              COLUMNS.every((column, index) => columns[index] === column);

            if (
              record.type !== "manifest" ||
              record.format !== "khora-dictado-checkpoint-jsonl-v1" ||
              record.source_table !== "public.dictado_checkpoint" ||
              record.row_count !== expected.rows ||
              record.min_revision_id !== expected.minRevisionId ||
              record.max_revision_id !== expected.maxRevisionId ||
              record.oldest !== expected.oldest ||
              record.newest !== expected.newest ||
              !columnsMatch
            ) {
              throw new Error("checkpoint_backup_archive_manifest_mismatch");
            }
            stage = "rows";
            continue;
          }

          if (stage === "rows" && record.type === "checkpoint") {
            const data = record.data;
            if (!data || typeof data !== "object" || Array.isArray(data)) {
              throw new Error("checkpoint_backup_archive_row_invalid");
            }
            const row = data as Record<string, unknown>;
            if (
              Object.keys(row).length !== COLUMNS.length ||
              !COLUMNS.every((column) => Object.prototype.hasOwnProperty.call(row, column))
            ) {
              throw new Error("checkpoint_backup_archive_columns_mismatch");
            }

            const revisionId = row.revision_id;
            if (
              typeof revisionId !== "string" ||
              !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(revisionId)
            ) {
              throw new Error("checkpoint_backup_archive_revision_invalid");
            }
            const normalizedRevisionId = revisionId.toLowerCase();
            if (previousRevisionId !== null && normalizedRevisionId <= previousRevisionId) {
              throw new Error("checkpoint_backup_archive_revision_order_invalid");
            }
            if (rows === 0 && normalizedRevisionId !== expected.minRevisionId.toLowerCase()) {
              throw new Error("checkpoint_backup_archive_first_revision_mismatch");
            }
            if (rows >= expectedRows) {
              throw new Error("checkpoint_backup_archive_extra_rows");
            }

            const createdAt = row.creado_en;
            if (typeof createdAt !== "string" || !createdAt.trim()) {
              throw new Error("checkpoint_backup_archive_created_at_invalid");
            }
            const createdAtMs = Date.parse(createdAt);
            if (!Number.isFinite(createdAtMs)) {
              throw new Error("checkpoint_backup_archive_created_at_invalid");
            }

            if (rows === 0) firstRevisionId = normalizedRevisionId;
            lastRevisionId = normalizedRevisionId;
            previousRevisionId = normalizedRevisionId;
            oldestCreatedAt = Math.min(oldestCreatedAt, createdAtMs);
            newestCreatedAt = Math.max(newestCreatedAt, createdAtMs);
            rows += 1;
            continue;
          }

          if (stage === "rows" && record.type === "end") {
            if (
              rows !== expectedRows ||
              record.exported_rows !== rows ||
              lastRevisionId !== expected.maxRevisionId.toLowerCase()
            ) {
              throw new Error("checkpoint_backup_archive_trailer_mismatch");
            }
            stage = "done";
            continue;
          }

          throw new Error("checkpoint_backup_archive_record_sequence_invalid");
        } catch (error) {
          logicalFailure = error instanceof Error
            ? error
            : new Error("checkpoint_backup_archive_invalid");
          break;
        }
      }

      pending = logicalFailure ? Buffer.alloc(0) : Buffer.from(combined.subarray(cursor));
      if (pending.length > MAX_JSONL_LINE_BYTES) {
        logicalFailure = new Error("checkpoint_backup_archive_line_too_large");
        pending = Buffer.alloc(0);
      }
    }

    await pumping;
  } catch (error) {
    await pumping.catch(() => undefined);
    throw error;
  }

  if (logicalFailure) throw logicalFailure;
  if (pending.length !== 0) throw new Error("checkpoint_backup_archive_unterminated_line");
  if (stage !== "done" || rows !== expectedRows) {
    throw new Error("checkpoint_backup_archive_incomplete");
  }
  if (
    new Date(oldestCreatedAt).toISOString() !== expected.oldest ||
    new Date(newestCreatedAt).toISOString() !== expected.newest
  ) {
    throw new Error("checkpoint_backup_archive_created_at_bounds_mismatch");
  }

  return {
    rows,
    plaintextBytes,
    plaintextSha256: digest.digest("hex"),
    oldest: new Date(oldestCreatedAt).toISOString(),
    newest: new Date(newestCreatedAt).toISOString(),
    firstRevisionId,
    lastRevisionId,
  };
}
