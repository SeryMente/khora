// Public policy shared by browser, issuance, OAuth discovery and MCP admission.
export const DICTADO_MANUAL_SCOPE = "dictado:read" as const;
export const CUSTODIA_READ_SCOPES = ["custodia:metadata:read", "custodia:content:read", "custodia:integrity:verify"] as const;
export const MCP_RESOURCE_SCOPES = [...CUSTODIA_READ_SCOPES, "runtime:read", "volcados:read", "norm:turn", "jules:read", "jules:write"] as const;
export const MCP_OAUTH_SCOPES = [...MCP_RESOURCE_SCOPES, "offline_access"] as const;
export const MANUAL_MCP_SCOPES = [DICTADO_MANUAL_SCOPE, ...MCP_RESOURCE_SCOPES] as const;
export type McpResourceScope = (typeof MCP_RESOURCE_SCOPES)[number];
export type ManualMcpScope = (typeof MANUAL_MCP_SCOPES)[number];

// Presentation only: permissions are capabilities, not OCP/front assignments.
// Wire scopes, owner restrictions and previously issued grants remain unchanged.
const MANUAL_SCOPE_LABELS = {
  "dictado:read": "Solo registros de voz (lectura)",
  "custodia:metadata:read": "Metadatos e inventarios",
  "custodia:content:read": "Lectura de texto y audio",
  "custodia:integrity:verify": "Verificación de integridad",
  "runtime:read": "Estado y eventos del sistema",
  "volcados:read": "Consulta y búsqueda integral de registros",
  "norm:turn": "Ciclo de verificación",
  "jules:read": "Agentes externos: consulta",
  "jules:write": "Agentes externos: operación",
} as const satisfies Record<ManualMcpScope, string>;

export function manualScopeLabel(scope: string): string {
  return Object.hasOwn(MANUAL_SCOPE_LABELS, scope)
    ? MANUAL_SCOPE_LABELS[scope as ManualMcpScope] : scope;
}
export function hasCompleteManualAccess(scopes: readonly string[]): boolean {
  return scopes.length === MCP_RESOURCE_SCOPES.length &&
    MCP_RESOURCE_SCOPES.every(scope => scopes.includes(scope));
}
export function completeManualAccessScopes(): McpResourceScope[] {
  return [...MCP_RESOURCE_SCOPES];
}
// Additional identities retain only these existing grants; future scopes default to owner-only.
const ADDITIONAL_SUBJECT_SCOPES = new Set<string>(["norm:turn", "jules:read", "jules:write"]);
const OWNER_READ_SCOPES = new Set<string>(MANUAL_MCP_SCOPES.filter(scope => !ADDITIONAL_SUBJECT_SCOPES.has(scope)));
export const hasOwnerReadScope = (scopes: readonly string[]) => scopes.some(scope => OWNER_READ_SCOPES.has(scope));

export const SECONDS_PER_DAY = 86400;
export const MANUAL_MCP_DEFAULT_EXPIRY_DAYS = 90;
export const MANUAL_MCP_DEFAULT_EXPIRY_SECONDS = MANUAL_MCP_DEFAULT_EXPIRY_DAYS * SECONDS_PER_DAY;
export const MANUAL_MCP_MAX_EXPIRY_SECONDS = 365 * SECONDS_PER_DAY;
export const DICTADO_MANUAL_MAX_EXPIRY_SECONDS = SECONDS_PER_DAY;
const SHORT_PRESETS = [{ seconds: 300, label: "5 minutos" }, { seconds: 1800, label: "30 minutos" }, { seconds: 3600, label: "1 hora" }, { seconds: 4 * 3600, label: "4 horas" }, { seconds: 8 * 3600, label: "8 horas" }] as const;
const LONG_PRESETS = [{ seconds: SECONDS_PER_DAY, label: "1 día" }, { seconds: 7 * SECONDS_PER_DAY, label: "1 semana" }, { seconds: 30 * SECONDS_PER_DAY, label: "30 días" }, { seconds: MANUAL_MCP_DEFAULT_EXPIRY_SECONDS, label: "90 días" }, { seconds: MANUAL_MCP_MAX_EXPIRY_SECONDS, label: "365 días" }] as const;
export function manualExpiryPolicy(dictadoOnly: boolean) {
  return {min_seconds:1,max_seconds:dictadoOnly?DICTADO_MANUAL_MAX_EXPIRY_SECONDS:MANUAL_MCP_MAX_EXPIRY_SECONDS,default_seconds:dictadoOnly?DICTADO_MANUAL_MAX_EXPIRY_SECONDS:MANUAL_MCP_DEFAULT_EXPIRY_SECONDS};
}
export function manualExpiryPresets(dictadoOnly: boolean) {
  return [...SHORT_PRESETS, ...(dictadoOnly ? [{ seconds: DICTADO_MANUAL_MAX_EXPIRY_SECONDS, label: "24 horas" }] : LONG_PRESETS)];
}
export function validManualExpirySeconds(value: unknown, dictadoOnly: boolean): value is number {
  const p=manualExpiryPolicy(dictadoOnly);
  return typeof value==="number" && Number.isSafeInteger(value) && value>=p.min_seconds && value<=p.max_seconds;
}
// Preserve old callers, reject ambiguous or invalid explicit durations.
export function resolveManualExpirySeconds(params: {expiresInDays?:unknown;expiresInSeconds?:unknown}, dictadoOnly:boolean):number {
  const {expiresInDays:days,expiresInSeconds:seconds}=params;
  const hasDays=days!==undefined&&days!==null&&days!=="";
  if(seconds!==undefined){
    if(hasDays||!validManualExpirySeconds(seconds,dictadoOnly))throw new Error("MANUAL_TOKEN_EXPIRY_INVALID");
    return seconds;
  }
  if(!hasDays)return manualExpiryPolicy(dictadoOnly).default_seconds;
  if(typeof days!=="number"&&typeof days!=="string")throw new Error("MANUAL_TOKEN_EXPIRY_INVALID");
  const legacyDays=Number(days);
  if(dictadoOnly?(days!==1&&days!=="1"):![30,90,365].includes(legacyDays))throw new Error("MANUAL_TOKEN_EXPIRY_INVALID");
  return legacyDays*SECONDS_PER_DAY;
}
