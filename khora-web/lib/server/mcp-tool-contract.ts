import { z } from "zod";
import type { McpResourceScope } from "../mcp-access-policy";

// Preserve the existing per-tool OAuth metadata. Effective dependencies are
// documented separately: substantive tools also need a norm:turn cycle.
export const MCP_TOOL_SCOPES = {
  khora_custodia_catalogo: ["custodia:metadata:read"],
  khora_custodia_archivos: ["custodia:metadata:read"],
  khora_custodia_revisiones: ["custodia:metadata:read"],
  khora_custodia_leer_recuperacion: ["custodia:content:read"],
  khora_custodia_leer_archivo: ["custodia:content:read"],
  khora_custodia_leer_audio: ["custodia:content:read"],
  khora_custodia_verificar_integridad: ["custodia:integrity:verify"],
  khora_listar_audios: ["volcados:read"],
  khora_leer_audio: ["volcados:read"],
  khora_resumen: ["volcados:read"],
  khora_listar_volcados: ["volcados:read"],
  khora_leer_volcado: ["volcados:read"],
  khora_buscar_volcados: ["volcados:read"],
  khora_versiones_volcado: ["volcados:read"],
  khora_ui_review: ["volcados:read"],
  khora_observacion_instantanea: ["runtime:read"],
  khora_eventos_desde: ["runtime:read"],
  khora_estado_vivo: ["runtime:read"],
  khora_eventos_recientes: ["runtime:read"],
  khora_mcp_health: ["volcados:read", "runtime:read", "norm:turn"],
  khora_norm_open_turn: ["norm:turn"],
  khora_norm_apply_principle: ["norm:turn"],
  khora_norm_verify_turn: ["norm:turn"],
  khora_norm_release_turn: ["norm:turn"],
  jules_list_sources: ["jules:read"],
  jules_list_sessions: ["jules:read"],
  jules_get_session: ["jules:read"],
  jules_list_activities: ["jules:read"],
  jules_create_session: ["jules:write"],
  jules_send_message: ["jules:write"],
  jules_approve_plan: ["jules:write"],
} as const satisfies Record<string, readonly McpResourceScope[]>;

export type McpToolName = keyof typeof MCP_TOOL_SCOPES;

// These are historical names for the same business operation, with their original
// schemas and authorization preserved. Only suppress an alias from discovery
// when its preferred counterpart is ALREADY visible to the same credential.
export const MCP_DISCOVERY_ALIASES = {
  khora_leer_volcado: "khora_custodia_leer_archivo",
  khora_leer_audio: "khora_custodia_leer_audio",
  khora_estado_vivo: "khora_observacion_instantanea",
} as const satisfies Partial<Record<McpToolName, McpToolName>>;

export function preferCanonicalMcpTools<T extends { name: string }>(visible: readonly T[]): T[] {
  const names = new Set(visible.map(tool => tool.name));
  return visible.filter(tool => {
    const canonical = Object.hasOwn(MCP_DISCOVERY_ALIASES, tool.name)
      ? MCP_DISCOVERY_ALIASES[tool.name as keyof typeof MCP_DISCOVERY_ALIASES] : undefined;
    return canonical === undefined || !names.has(canonical);
  });
}
// Deliberate allowlist; future Custodia tools cannot silently inherit Dictado access.
export const DICTADO_MCP_TOOLS: readonly McpToolName[] = [
  "khora_custodia_catalogo", "khora_custodia_archivos", "khora_custodia_revisiones",
  "khora_custodia_leer_recuperacion", "khora_custodia_leer_archivo",
  "khora_custodia_leer_audio", "khora_custodia_verificar_integridad",
];

export function describeMcpTool(
  name: McpToolName,
  description: string,
  shape: z.ZodRawShape,
  scopeOverride?: readonly string[],
) {
  const schema = z.toJSONSchema(z.object(shape), { target: "draft-7", io: "input" });
  // Keep the historical published top-level unknown-key policy. SDK input
  // parsing still strips unknown top-level keys; receipt extras are preserved.
  const { $schema: _dialect, ...inputSchema } = schema;
  return {
    name,
    description,
    inputSchema: { ...inputSchema, type: "object" as const, additionalProperties: false },
    securitySchemes: [{ type: "oauth2" as const, scopes: [...(scopeOverride ?? MCP_TOOL_SCOPES[name])] }],
  };
}
