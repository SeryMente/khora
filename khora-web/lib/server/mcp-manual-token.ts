import { generateRandomToken, hashString, obtenerGeneracionRevocacion } from "./oauth";
import { getDb } from "./neon";
import { canonicalMcpActor, getMcpConfig } from "./mcp-config";
import { DICTADO_MANUAL_SCOPE, MANUAL_MCP_SCOPES, hasOwnerReadScope, resolveManualExpirySeconds, type ManualMcpScope } from "../mcp-access-policy";
export { DICTADO_MANUAL_SCOPE, MANUAL_MCP_SCOPES, MANUAL_MCP_DEFAULT_EXPIRY_DAYS } from "../mcp-access-policy";

export const MANUAL_MCP_TOKEN_PREFIX = "khora_mcp_v1_";
export interface ManualMcpTokenRecord {
  id: string;
  token_prefix: string;
  usuario: string;
  resource: string;
  scope: string;
  generacion: number;
  etiqueta: string;
  emitido_en: Date;
  expira_en: Date;
  ultimo_uso_en: Date | null;
  revocado_en: Date | null;
}

function normalizeScopes(scopes: unknown): string[] {
  if (scopes === undefined || scopes === null || (Array.isArray(scopes) && scopes.length === 0)) return [];
  if (!Array.isArray(scopes) || scopes.some(scope => typeof scope !== "string" || !scope.trim())) {
    throw new Error("MANUAL_TOKEN_SCOPE_INVALID");
  }
  const requested = scopes.map((scope: string) => scope.trim());
  const unique = new Set(requested);
  if (unique.size !== requested.length) throw new Error("MANUAL_TOKEN_SCOPE_INVALID");
  if (requested.some((scope) => !MANUAL_MCP_SCOPES.includes(scope as ManualMcpScope))) {
    throw new Error("MANUAL_TOKEN_SCOPE_INVALID");
  }
  return MANUAL_MCP_SCOPES.filter((scope) => unique.has(scope));
}

function normalizeLabel(value: unknown): string {
  if (typeof value !== "string") return "MCP manual";
  const label = value.trim().replace(/[\u0000-\u001F\u007F]/g, "");
  return label.slice(0, 80) || "MCP manual";
}

function validActor(actor: unknown): actor is string {
  return typeof actor === "string" && actor.trim().length > 0 && actor.trim().length <= 320;
}

export async function createManualMcpToken(params: {
  usuario: string;
  scopes: unknown;
  expiresInDays?: unknown;
  expiresInSeconds?: unknown;
  label?: unknown;
}) {
  if (!validActor(params.usuario)) throw new Error("MANUAL_TOKEN_ACTOR_INVALID");

  const scopes = normalizeScopes(params.scopes);
  if (scopes.length === 0) throw new Error("MANUAL_TOKEN_SCOPE_REQUIRED");

  const dictadoOnly = scopes.includes(DICTADO_MANUAL_SCOPE);
  if (dictadoOnly && scopes.length !== 1) throw new Error("MANUAL_TOKEN_SCOPE_INVALID");
  const expiresInSeconds = resolveManualExpirySeconds(params, dictadoOnly);
  const config = getMcpConfig();
  if (!config) throw new Error("MCP_CONFIG_MISSING");
  const isOwner = params.usuario.trim().toLowerCase() === config.allowedEmail.trim().toLowerCase();
  if (hasOwnerReadScope(scopes) && !isOwner) {
    throw new Error("MCP_GLOBAL_READ_OWNER_REQUIRED");
  }
  const canonicalActor = canonicalMcpActor(params.usuario, config.allowedEmail);

  const rawToken = MANUAL_MCP_TOKEN_PREFIX + generateRandomToken(32);
  const tokenHash = hashString(rawToken);
  const tokenPrefix = rawToken.slice(0, MANUAL_MCP_TOKEN_PREFIX.length + 8);
  const etiqueta = normalizeLabel(params.label);
  const generacion = await obtenerGeneracionRevocacion(canonicalActor);

  const db = getDb();
  const result = await db.query<ManualMcpTokenRecord>(
    "INSERT INTO mcp_manual_tokens " +
      "(token_hash, token_prefix, usuario, resource, scope, generacion, etiqueta, expira_en) " +
      "VALUES ($1,$2,$3,$4,$5,$6,$7,NOW() + ($8::integer * INTERVAL '1 second')) " +
      "RETURNING id::text AS id, token_prefix, usuario, resource, scope, generacion, etiqueta, emitido_en, expira_en, ultimo_uso_en, revocado_en",
    [tokenHash, tokenPrefix, canonicalActor, config.canonicalUrl, scopes.join(" "), generacion, etiqueta, expiresInSeconds]
  );

  return {
    token: rawToken,
    bearer: "Bearer " + rawToken,
    record: result.rows[0],
  };
}

export async function authenticateManualMcpToken(rawToken: string): Promise<ManualMcpTokenRecord | null> {
  if (typeof rawToken !== "string" || !/^khora_mcp_v1_[0-9a-f]{64}$/.test(rawToken)) return null;

  const db = getDb();
  const tokenHash = hashString(rawToken);
  const result = await db.query<ManualMcpTokenRecord>(
    "SELECT id::text AS id, token_prefix, usuario, resource, scope, generacion, etiqueta, emitido_en, expira_en, ultimo_uso_en, revocado_en " +
      "FROM mcp_manual_tokens " +
      "WHERE token_hash = $1 AND revocado_en IS NULL AND expira_en > NOW() " +
      "LIMIT 1",
    [tokenHash]
  );

  const record = result.rows[0] || null;
  if (!record) return null;

  const live = await db.query(
    "UPDATE mcp_manual_tokens SET ultimo_uso_en = NOW() WHERE id = $1::uuid AND revocado_en IS NULL AND expira_en > NOW()",
    [record.id]
  );
  // Reject a token revoked or expired between the initial lookup and last-use accounting.
  if (live.rowCount !== 1) return null;
  return record;
}

export async function listManualMcpTokens(usuario: string): Promise<ManualMcpTokenRecord[]> {
  if (!validActor(usuario)) throw new Error("MANUAL_TOKEN_ACTOR_INVALID");
  const actor = canonicalMcpActor(usuario);
  const generacion = await obtenerGeneracionRevocacion(actor);
  const db = getDb();
  const result = await db.query<ManualMcpTokenRecord>(
    "SELECT id::text AS id, token_prefix, usuario, resource, scope, generacion, etiqueta, emitido_en, expira_en, ultimo_uso_en, revocado_en " +
      "FROM mcp_manual_tokens " +
      "WHERE usuario = $1 AND revocado_en IS NULL AND expira_en > NOW() AND generacion = $2 " +
      "ORDER BY emitido_en DESC",
    [actor, generacion]
  );
  return result.rows;
}

export async function revokeManualMcpToken(usuario: string, id: string): Promise<boolean> {
  if (!validActor(usuario)) throw new Error("MANUAL_TOKEN_ACTOR_INVALID");
  if (typeof id !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) throw new Error("MANUAL_TOKEN_ID_INVALID");

  const db = getDb();
  const result = await db.query(
    "UPDATE mcp_manual_tokens SET revocado_en = NOW() WHERE id = $1::uuid AND usuario = $2 AND revocado_en IS NULL",
    [id, canonicalMcpActor(usuario)]
  );
  return result.rowCount === 1;
}
