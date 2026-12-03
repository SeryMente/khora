import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { REQUIRED_OUTPUT_FORMAT_VERSION } from "../../lib/server/normative-runtime";
import { describeMcpTool, MCP_TOOL_SCOPES, type McpToolName } from "../../lib/server/mcp-tool-contract";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const runtimeTools = ["khora_observacion_instantanea", "khora_eventos_desde", "khora_estado_vivo", "khora_eventos_recientes"] as const;
const dataTools = ["khora_resumen", "khora_listar_volcados", "khora_leer_volcado", "khora_buscar_volcados", "khora_versiones_volcado", "khora_ui_review", "khora_listar_audios", "khora_leer_audio"] as const;
const custodyMetadataTools = ["khora_custodia_catalogo", "khora_custodia_archivos", "khora_custodia_revisiones"] as const;
const custodyContentTools = ["khora_custodia_leer_recuperacion", "khora_custodia_leer_archivo", "khora_custodia_leer_audio"] as const;
const custodyIntegrityTools = ["khora_custodia_verificar_integridad"] as const;
const normTools = ["khora_norm_open_turn", "khora_norm_apply_principle", "khora_norm_verify_turn", "khora_norm_release_turn"] as const;
const julesReadTools = ["jules_list_sources", "jules_list_sessions", "jules_get_session", "jules_list_activities"] as const;
const julesWriteTools = ["jules_create_session", "jules_send_message", "jules_approve_plan"] as const;

test("MCP preserves root securitySchemes for all thirty-one tools", () => {
  assert.equal(Object.keys(MCP_TOOL_SCOPES).length, 31);
  for (const [names, scopes] of [[runtimeTools, ["runtime:read"]], [dataTools, ["volcados:read"]], [custodyMetadataTools, ["custodia:metadata:read"]], [custodyContentTools, ["custodia:content:read"]], [custodyIntegrityTools, ["custodia:integrity:verify"]], [normTools, ["norm:turn"]], [julesReadTools, ["jules:read"]], [julesWriteTools, ["jules:write"]]] as const) {
    for (const name of names) {
      assert.deepEqual(describeMcpTool(name as McpToolName, "test", {}).securitySchemes, [{ type: "oauth2", scopes: [...scopes] }]);
    }
  }
  assert.deepEqual(describeMcpTool("khora_mcp_health", "health", {}).securitySchemes[0].scopes, ["volcados:read", "runtime:read", "norm:turn"]);
});

test("route publishes derived schemas and retains authentication and normative gate", () => {
  const route = fs.readFileSync(path.join(root, "app/api/mcp/route.ts"), "utf8");
  assert.match(route, /setRequestHandler\(ListToolsRequestSchema/);
  assert.match(route, /toolsList\.push\(describeMcpTool\(name, description, inputSchema\)\)/);
  assert.match(route, /toolsList\.push\(describeMcpTool\(name, description, effectiveSchema\)\)/);
  assert.match(route, /const effectiveSchema = withNormTurn\(inputSchema\)/);
  assert.match(route, /observedHandler\(args, true\)/);
  assert.match(route, /mcp\/www_authenticate/);
  assert.match(route, /error="insufficient_scope"/);
  assert.match(route, /await assertNormativeTurnOpen/);
  assert.match(route, /requiredScopes\.every\(\(scope\) => scopes\.includes\(scope\)\)/);
  assert.match(route, /MCP_GLOBAL_READ_OWNER_REQUIRED/);
  assert.match(route, /const custodiaReadTool =/);
  const custodyWrapper = route.slice(route.indexOf("const custodiaReadTool"), route.indexOf("// Herramienta 1: khora_resumen"));
  assert.doesNotMatch(custodyWrapper, /withNormTurn|assertNormativeTurnOpen/);
  assert.match(route, /requiresNormativeTurn \|\| scopes\.includes\("norm:turn"\)/);
  assert.match(route, /tokenGeneration !== currentGen/);
  assert.doesNotMatch(route, /const toolsList = \[/);
});

test("one canonical document covers the exact tool catalog and current output version", () => {
  const document = fs.readFileSync(path.join(root, "docs/normative-check.md"), "utf8");
  const normalizedDocument = document.replace(/\r\n?/g, "\n");
  const readme = fs.readFileSync(path.join(root, "../README.md"), "utf8");
  const documented = [...document.matchAll(/^\| `((?:khora|jules)_[a-z_]+)`/gm)].map(match => match[1]);
  assert.equal(documented.length, 31);
  assert.deepEqual(documented.sort(), Object.keys(MCP_TOOL_SCOPES).sort());
  for (const heading of ["Conexión", "Catálogo", "Contratos", "Ciclo normativo", "Autorización y configuración", "Datos y efectos", "Diagnóstico", "Compatibilidad", "Pruebas y mantenimiento"]) {
    assert.equal(normalizedDocument.split("\n## " + heading + "\n").length, 2, heading);
  }
  assert.ok(document.includes("**" + REQUIRED_OUTPUT_FORMAT_VERSION + "**"));
  assert.equal(readme.split("(./khora-web/docs/normative-check.md)").length, 2);
  assert.match(normalizedDocument, /^# Servidor MCP de Khora — documento canónico\n/m);
});


test("Jules scopes flow through OAuth metadata, consent, token exchange, manual tokens and UI", () => {
  const checks: Array<[string, string]> = [
    ["app/.well-known/oauth-authorization-server/route.ts", "jules:read"],
    ["app/.well-known/oauth-authorization-server/route.ts", "jules:write"],
    ["app/.well-known/oauth-authorization-server/route.ts", "custodia:metadata:read"],
    ["app/.well-known/oauth-authorization-server/route.ts", "custodia:content:read"],
    ["app/.well-known/oauth-authorization-server/route.ts", "custodia:integrity:verify"],
    ["app/oauth/authorize/page.tsx", "jules:read"],
    ["app/oauth/authorize/page.tsx", "jules:write"],
    ["app/oauth/authorize/page.tsx", "custodia:metadata:read"],
    ["app/oauth/authorize/page.tsx", "custodia:content:read"],
    ["app/oauth/authorize/page.tsx", "custodia:integrity:verify"],
    ["app/api/oauth/token/route.ts", "jules:read"],
    ["app/api/oauth/token/route.ts", "jules:write"],
    ["app/api/oauth/token/route.ts", "custodia:metadata:read"],
    ["app/api/oauth/token/route.ts", "custodia:content:read"],
    ["app/api/oauth/token/route.ts", "custodia:integrity:verify"],
    ["lib/server/mcp-config.ts", "jules:read"],
    ["lib/server/mcp-config.ts", "jules:write"],
    ["lib/server/mcp-config.ts", "custodia:metadata:read"],
    ["lib/server/mcp-config.ts", "custodia:content:read"],
    ["lib/server/mcp-config.ts", "custodia:integrity:verify"],
    ["lib/server/mcp-manual-token.ts", "jules:read"],
    ["lib/server/mcp-manual-token.ts", "jules:write"],
    ["lib/server/mcp-manual-token.ts", "custodia:metadata:read"],
    ["lib/server/mcp-manual-token.ts", "custodia:content:read"],
    ["lib/server/mcp-manual-token.ts", "custodia:integrity:verify"],
    ["app/sistema/mcp/page.tsx", "jules:read"],
    ["app/sistema/mcp/page.tsx", "jules:write"],
    ["app/sistema/mcp/page.tsx", "custodia:metadata:read"],
    ["app/sistema/mcp/page.tsx", "custodia:content:read"],
    ["app/sistema/mcp/page.tsx", "custodia:integrity:verify"],
  ];
  for (const [relative, scope] of checks) {
    const content = fs.readFileSync(path.join(root, relative), "utf8");
    assert.ok(content.includes(scope), `${relative} must support ${scope}`);
  }
  const page = fs.readFileSync(path.join(root, "app/sistema/mcp/page.tsx"), "utf8");
  assert.ok(page.includes('const DEFAULT_SCOPES = ["custodia:metadata:read", "custodia:content:read", "custodia:integrity:verify"] as const;'));
  const route = fs.readFileSync(path.join(root, "app/api/mcp/route.ts"), "utf8");
  assert.match(route, /const julesTool = \(/);
  assert.doesNotMatch(route, /gatedTool\("jules_/);
});

test("local recovery inventory and synchronization require explicit browser consent and preserve originals",()=>{
  const page=fs.readFileSync(path.join(root,"app/sistema/mcp/page.tsx"),"utf8");
  assert.ok(page.includes("onClick={cargarInventarioLocal}"));
  assert.ok(page.includes("onClick={()=>sincronizarSeleccionLocal(item)}"));
  assert.ok(page.includes("Consultar únicamente el inventario"));
  assert.ok(page.includes("Sincronizar únicamente esta selección"));
  assert.match(page,/owner!==localOwner/);
  assert.match(page,/receipt.sha256!==expected/);
  assert.ok(!page.includes("await confirmarAudioLocal(") && !page.includes("await cerrarSnapshotLocal("));
  assert.match(page,/No se enviará texto ni audio/);
});

test("local synchronization separates unbound session audio from historical revisions and preserves source ids",()=>{
  const page=fs.readFileSync(path.join(root,"app/sistema/mcp/page.tsx"),"utf8");
  assert.ok(page.includes('let revision=snap'));
  assert.ok(page.includes('sourceRevision:snap.revisionId'));
  assert.ok(page.includes('revision={...snap,revisionId:derived'));
  assert.ok(page.includes('receipt.revisionId!==revision.revisionId'));
  assert.ok(page.includes('selected.has(p.part)'));
  assert.ok(page.includes('sessionId+":audio"'));
});
