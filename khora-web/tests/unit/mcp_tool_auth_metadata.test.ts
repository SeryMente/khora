import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { REQUIRED_OUTPUT_FORMAT_VERSION } from "../../lib/server/normative-runtime";
import { describeMcpTool, MCP_TOOL_SCOPES, MCP_DISCOVERY_ALIASES, preferCanonicalMcpTools, type McpToolName } from "../../lib/server/mcp-tool-contract";
import { CUSTODIA_READ_SCOPES, DICTADO_MANUAL_SCOPE, MCP_RESOURCE_SCOPES, MCP_OAUTH_SCOPES, MANUAL_MCP_SCOPES, hasOwnerReadScope, manualScopeLabel, hasCompleteManualAccess, completeManualAccessScopes } from "../../lib/mcp-access-policy";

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
  assert.match(route, /toolsList\.push\(describeMcpTool\(name, description, inputSchema, scopeOverride\)\)/);
  assert.equal([...route.matchAll(/toolsList\.push\(describeMcpTool/g)].length, 1);
  assert.match(route, /registerTool\(name, description, effectiveSchema/);
  assert.match(route, /const effectiveSchema = withNormTurn\(inputSchema\)/);
  assert.match(route, /requireNormativeTurn\(actor, args\._norm_turn_token/);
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


test("shared scope policy covers every tool and both credential types without broadening grants", () => {
  assert.deepEqual(MCP_RESOURCE_SCOPES, ["custodia:metadata:read","custodia:content:read","custodia:integrity:verify","runtime:read","volcados:read","norm:turn","jules:read","jules:write"]);
  assert.deepEqual(MCP_OAUTH_SCOPES, [...MCP_RESOURCE_SCOPES,"offline_access"]);
  assert.deepEqual(MANUAL_MCP_SCOPES, [DICTADO_MANUAL_SCOPE,...MCP_RESOURCE_SCOPES]);
  assert.deepEqual(CUSTODIA_READ_SCOPES, ["custodia:metadata:read","custodia:content:read","custodia:integrity:verify"]);
  for (const scopes of Object.values(MCP_TOOL_SCOPES)) assert.ok(scopes.every(scope=>MCP_RESOURCE_SCOPES.includes(scope)));
  for (const scope of MANUAL_MCP_SCOPES) assert.equal(hasOwnerReadScope([scope]), !["jules:read","jules:write","norm:turn"].includes(scope));
  const usages = [
    ["app/.well-known/oauth-authorization-server/route.ts","MCP_OAUTH_SCOPES"],
    ["app/oauth/authorize/page.tsx","MCP_OAUTH_SCOPES"],
    ["app/api/oauth/token/route.ts","MCP_OAUTH_SCOPES"],
    ["lib/server/mcp-config.ts","MCP_RESOURCE_SCOPES"],
    ["lib/server/mcp-manual-token.ts","MANUAL_MCP_SCOPES"],
    ["app/sistema/mcp/page.tsx","MANUAL_MCP_SCOPES"],
  ];
  for (const [relative, symbol] of usages) assert.ok(fs.readFileSync(path.join(root, relative),"utf8").includes(symbol), relative);
  const page = fs.readFileSync(path.join(root,"app/sistema/mcp/page.tsx"),"utf8");
  assert.ok(page.includes("useState<string[]>([...CUSTODIA_READ_SCOPES])"));
  const route = fs.readFileSync(path.join(root,"app/api/mcp/route.ts"),"utf8");
  assert.match(route, /const julesTool = \(/);
  assert.doesNotMatch(route, /gatedTool\("jules_/);
  assert.ok(route.includes("MCP_TOOL_SCOPES[name]"));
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


test("complete access is an explicit selection of all existing general scopes, never the exclusive profile", () => {
  const complete = completeManualAccessScopes();
  assert.deepEqual(complete, MCP_RESOURCE_SCOPES);
  assert.equal(hasCompleteManualAccess(complete), true);
  assert.equal(hasCompleteManualAccess(CUSTODIA_READ_SCOPES), false);
  assert.equal(hasCompleteManualAccess([...complete, DICTADO_MANUAL_SCOPE]), false);
  assert.equal(hasCompleteManualAccess([...complete.slice(1), complete[1]]), false);
  assert.equal(complete.includes(DICTADO_MANUAL_SCOPE as never), false);
  assert.equal(hasOwnerReadScope(complete), true);
  assert.equal(new Set(MANUAL_MCP_SCOPES.map(manualScopeLabel)).size, MANUAL_MCP_SCOPES.length);
  complete.pop();
  assert.equal(completeManualAccessScopes().length, 8);
  const page = fs.readFileSync(path.join(root, "app/sistema/mcp/page.tsx"), "utf8");
  assert.match(page, /onClick=\{seleccionarAccesoCompleto\}/);
  assert.match(page, /setSelectedScopes\(completeManualAccessScopes\(\)\)/);
  assert.match(page, /manualScopeLabel\(scope\)/);
  assert.ok(page.includes("useState<string[]>([...CUSTODIA_READ_SCOPES])"));
});

test("canonical discovery removes only redundant names when replacement is already authorized", () => {
  const allNames = Object.keys(MCP_TOOL_SCOPES) as McpToolName[];
  assert.equal(Object.keys(MCP_DISCOVERY_ALIASES).length, 3);
  for (let mask = 0; mask < 2 ** MCP_RESOURCE_SCOPES.length; mask++) {
    const granted = new Set<string>(MCP_RESOURCE_SCOPES.filter((_, i) => (mask & (1 << i)) !== 0));
    const authorized = allNames.filter(name => MCP_TOOL_SCOPES[name].every(scope => granted.has(scope)));
    const result = preferCanonicalMcpTools(authorized.map(name => ({ name }))).map(t => t.name);
    for (const name of authorized) {
      const replacement = (MCP_DISCOVERY_ALIASES as Partial<Record<McpToolName, McpToolName>>)[name];
      assert.equal(result.includes(name), !replacement || !authorized.includes(replacement), name + "/" + mask);
    }
    assert.ok(result.every(name => authorized.includes(name)));
  }
  assert.equal(preferCanonicalMcpTools(allNames.map(name => ({ name }))).length, 28);
});
