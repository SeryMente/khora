export type OcpContextQueryable = {
  query: (sql: string, values?: unknown[]) => Promise<{
    rows: Record<string, unknown>[];
    rowCount?: number | null;
  }>;
};

export type OcpWorkingContextInput = {
  frontId: string;
  projectId: string;
  boc: Record<string, unknown>;
  ipz: string;
  sourceHashes: string[];
  chatId: string | null;
  expectedVersion: number;
};

export type OcpWorkingContext = OcpWorkingContextInput & {
  ownerEmail: string;
  version: number;
  updatedAt: string;
};

export class OcpContextConflictError extends Error {
  readonly currentVersion: number | null;
  constructor(currentVersion: number | null) {
    super("OCP_CONTEXT_VERSION_CONFLICT");
    this.name = "OcpContextConflictError";
    this.currentVersion = currentVersion;
  }
}

const ID_RE = /^[a-z0-9][a-z0-9_-]{0,63}$/;
const PROJECT_RE = /^[a-z0-9][a-z0-9_-]{0,79}$/;
const SHA_RE = /^[0-9a-f]{64}$/;
const CHAT_ID_RE = /^[A-Za-z0-9_-]{1,128}$/;
const SECRET_KEY_RE = /(secret|password|token|credential|api[_-]?key|private[_-]?key|transcript|conversation|messages|authorization|cookie|dsn|database[_-]?url)/i;
const SECRET_VALUE_RE = /(-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|(?:gh[pousr]_[A-Za-z0-9]{20,}|sk-[A-Za-z0-9_-]{20,}|Bearer\s+[A-Za-z0-9._-]{20,}|postgres(?:ql)?:\/\/\S+))/i;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function inspectBoc(value: unknown, depth = 0): void {
  if (depth > 6) throw new Error("BOC_DEPTH_EXCEEDED");
  if (typeof value === "string") {
    if (SECRET_VALUE_RE.test(value)) throw new Error("BOC_SENSITIVE_VALUE");
    return;
  }
  if (Array.isArray(value)) {
    if (value.length > 24) throw new Error("BOC_ARRAY_TOO_LARGE");
    for (const item of value) inspectBoc(item, depth + 1);
    return;
  }
  if (value && typeof value === "object") {
    if (!isPlainObject(value)) throw new Error("BOC_OBJECT_INVALID");
    for (const [key, child] of Object.entries(value)) {
      if (SECRET_KEY_RE.test(key)) throw new Error("BOC_FORBIDDEN_FIELD");
      inspectBoc(child, depth + 1);
    }
    return;
  }
  if (typeof value === "number" && !Number.isFinite(value)) {
    throw new Error("BOC_NUMBER_INVALID");
  }
  if (typeof value === "function" || typeof value === "symbol" || typeof value === "bigint") {
    throw new Error("BOC_VALUE_INVALID");
  }
}

function serializedJson(value: unknown): string {
  const text = JSON.stringify(value);
  if (typeof text !== "string") throw new Error("BOC_SERIALIZATION_FAILED");
  return text;
}

function postgresJsonbTextLength(value: unknown): number {
  const compact = serializedJson(value);
  let inString = false;
  let escaped = false;
  let spaces = 0;
  for (const character of compact) {
    if (inString) {
      if (escaped) escaped = false;
      else if (character.charCodeAt(0) === 92) escaped = true;
      else if (character === '"') inString = false;
      continue;
    }
    if (character === '"') inString = true;
    else if (character === "," || character === ":") spaces += 1;
  }
  return compact.length + spaces;
}

function stableJson(value: unknown): string {
  if (Array.isArray(value)) return "[" + value.map(stableJson).join(",") + "]";
  if (value && typeof value === "object" && isPlainObject(value)) {
    return "{" + Object.keys(value).sort().map((key) =>
      JSON.stringify(key) + ":" + stableJson(value[key])
    ).join(",") + "}";
  }
  return JSON.stringify(value);
}

export function parseOcpContextInput(value: unknown): OcpWorkingContextInput {
  if (!isPlainObject(value)) throw new Error("OCP_CONTEXT_INVALID");
  const frontId = value.frontId;
  const projectId = value.projectId;
  const boc = value.boc;
  const ipz = value.ipz;
  const sourceHashes = value.sourceHashes;
  const chatId = value.chatId ?? null;
  const expectedVersion = value.expectedVersion;

  if (typeof frontId !== "string" || !ID_RE.test(frontId)) throw new Error("FRONT_ID_INVALID");
  if (typeof projectId !== "string" || !PROJECT_RE.test(projectId)) throw new Error("PROJECT_ID_INVALID");
  if (!isPlainObject(boc)) throw new Error("BOC_OBJECT_INVALID");
  inspectBoc(boc);
  if (postgresJsonbTextLength(boc) > 1500) throw new Error("BOC_TOO_LARGE");
  if (typeof ipz !== "string" || ipz.trim().length === 0 || ipz.length > 256) {
    throw new Error("IPZ_INVALID");
  }
  if (!Array.isArray(sourceHashes) || sourceHashes.length > 16 ||
      !sourceHashes.every((item) => typeof item === "string" && SHA_RE.test(item))) {
    throw new Error("SOURCE_HASH_INVALID");
  }
  if (new Set(sourceHashes).size !== sourceHashes.length) throw new Error("SOURCE_HASH_DUPLICATE");
  if (chatId !== null && (typeof chatId !== "string" || !CHAT_ID_RE.test(chatId))) {
    throw new Error("CHAT_ID_INVALID");
  }
  if (!Number.isSafeInteger(expectedVersion) || (expectedVersion as number) < 0 ||
      (expectedVersion as number) > 2_000_000_000) {
    throw new Error("EXPECTED_VERSION_INVALID");
  }

  return {
    frontId,
    projectId,
    boc,
    ipz: ipz.trim(),
    sourceHashes: [...sourceHashes] as string[],
    chatId: chatId as string | null,
    expectedVersion: expectedVersion as number,
  };
}

function mapRow(row: Record<string, unknown>): OcpWorkingContext {
  const boc = typeof row.boc === "string" ? JSON.parse(row.boc) : row.boc;
  const sourceHashes = typeof row.source_hashes === "string"
    ? JSON.parse(row.source_hashes)
    : row.source_hashes;
  const updated = row.updated_at instanceof Date
    ? row.updated_at.toISOString()
    : new Date(String(row.updated_at)).toISOString();
  const version = Number(row.version);
  return {
    ownerEmail: String(row.owner_email),
    frontId: String(row.front_id),
    projectId: String(row.project_id),
    boc: isPlainObject(boc) ? boc : {},
    ipz: String(row.ipz),
    sourceHashes: Array.isArray(sourceHashes) ? sourceHashes.map(String) : [],
    chatId: row.chat_id == null ? null : String(row.chat_id),
    expectedVersion: version,
    version,
    updatedAt: updated,
  };
}

const SELECT_COLUMNS = "owner_email, front_id, project_id, boc, ipz, source_hashes, chat_id, version, updated_at";

export async function getOcpWorkingContext(
  db: OcpContextQueryable,
  ownerEmail: string,
  frontId: string,
  projectId: string,
): Promise<OcpWorkingContext | null> {
  const owner = ownerEmail.trim().toLowerCase();
  if (owner.length < 3 || owner.length > 320 || !owner.includes("@")) {
    throw new Error("OCP_OWNER_INVALID");
  }
  if (!ID_RE.test(frontId)) throw new Error("FRONT_ID_INVALID");
  if (!PROJECT_RE.test(projectId)) throw new Error("PROJECT_ID_INVALID");
  const result = await db.query(
    "SELECT " + SELECT_COLUMNS +
      " FROM public.ocp_working_context WHERE owner_email = $1 AND front_id = $2 AND project_id = $3",
    [owner, frontId, projectId],
  );
  return result.rows[0] ? mapRow(result.rows[0]) : null;
}

export async function saveOcpWorkingContext(
  db: OcpContextQueryable,
  ownerEmail: string,
  rawInput: unknown,
): Promise<OcpWorkingContext> {
  const owner = ownerEmail.trim().toLowerCase();
  if (owner.length < 3 || owner.length > 320 || !owner.includes("@")) {
    throw new Error("OCP_OWNER_INVALID");
  }
  const input = parseOcpContextInput(rawInput);
  const sql = "INSERT INTO public.ocp_working_context " +
    "(owner_email, front_id, project_id, boc, ipz, source_hashes, chat_id, version, updated_at) " +
    "SELECT $1, $2, $3, $4::jsonb, $5, $6::jsonb, $7, 1, now() WHERE $8 = 0 " +
    "ON CONFLICT (owner_email, front_id, project_id) DO UPDATE SET " +
    "boc = EXCLUDED.boc, ipz = EXCLUDED.ipz, source_hashes = EXCLUDED.source_hashes, " +
    "chat_id = EXCLUDED.chat_id, version = ocp_working_context.version + 1, updated_at = now() " +
    "WHERE ocp_working_context.version = $8 RETURNING " + SELECT_COLUMNS;
  const result = await db.query(sql, [
    owner,
    input.frontId,
    input.projectId,
    serializedJson(input.boc),
    input.ipz,
    serializedJson(input.sourceHashes),
    input.chatId,
    input.expectedVersion,
  ]);

  if (!result.rows[0]) {
    const current = await db.query(
      "SELECT version FROM public.ocp_working_context " +
      "WHERE owner_email = $1 AND front_id = $2 AND project_id = $3",
      [owner, input.frontId, input.projectId],
    );
    const currentVersion = current.rows[0] ? Number(current.rows[0].version) : null;
    throw new OcpContextConflictError(currentVersion);
  }

  const persisted = mapRow(result.rows[0]);
  if (
    persisted.ownerEmail !== owner ||
    persisted.frontId !== input.frontId ||
    persisted.projectId !== input.projectId ||
    persisted.ipz !== input.ipz ||
    persisted.chatId !== input.chatId ||
    persisted.version !== input.expectedVersion + 1 ||
    stableJson(persisted.boc) !== stableJson(input.boc) ||
    stableJson(persisted.sourceHashes) !== stableJson(input.sourceHashes)
  ) {
    throw new Error("OCP_CONTEXT_READBACK_MISMATCH");
  }
  return persisted;
}
