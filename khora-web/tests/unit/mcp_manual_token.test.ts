// @l0 L0-002 §4 · @req MCP-MANUAL-TOKEN-01/REQ-1
import test from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { canonicalMcpActor, getProtectedResourceMetadata } from "../../lib/server/mcp-config.js";
import { resolveManualExpirySeconds, manualExpiryPolicy, manualExpiryPresets, MANUAL_MCP_MAX_EXPIRY_SECONDS } from "../../lib/mcp-access-policy.js";
import { createManualMcpToken, authenticateManualMcpToken, listManualMcpTokens, revokeManualMcpToken } from "../../lib/server/mcp-manual-token.js";
import { revocarAccesoUsuario, obtenerInfoRevocacionUsuario } from "../../lib/server/oauth.js";
import { setDbForTesting, resetDbForTesting } from "../../lib/server/neon.js";
import { GET as getMcpRoute, POST as postMcpRoute } from "../../app/api/mcp/route.js";

process.env.MCP_OAUTH_CLIENT_ID = "test-client-id";
process.env.MCP_OAUTH_CLIENT_SECRET = "test-client-secret";
process.env.MCP_OAUTH_REDIRECT_URIS = "http://localhost:3000/callback";
process.env.MCP_JWT_SECRET = "test-super-secret-mcp-jwt-key-123456789";
process.env.MCP_ALLOWED_EMAIL = "operador@khora.app";
process.env.MCP_CANONICAL_URL = "https://khora.example.com/api/mcp";
process.env.DATABASE_URL = "postgres://localhost/test";
// The route's production guard runs during Vercel build tests (NODE_ENV=production).
// A test-only placeholder satisfies the configuration gate; getDb() is replaced
// below with an in-memory mock, so no database connection is opened.
process.env.KHORA_READONLY_DATABASE_URL ??= "postgres://unit-test:unit-test@localhost:5432/khora_test";

test("manual Bearer token is high-entropy, scoped, expiring and stored by hash", async () => {
  let inserted: any = null;
  const mockDbPool = {
    query: async (sql: string, params: any[]) => {
      if (sql.includes("SELECT generacion FROM mcp_revocacion")) {
        return { rowCount: 1, rows: [{ generacion: 7 }] };
      }
      if (sql.includes("INSERT INTO mcp_manual_tokens")) {
        assert.match(sql, /NOW\(\) \+ \(\$8::integer \* INTERVAL '1 second'\)/);
        const emitted = new Date();
        inserted = {
          id: "11111111-1111-1111-1111-111111111111",
          token_prefix: params[1],
          usuario: params[2],
          resource: params[3],
          scope: params[4],
          generacion: params[5],
          etiqueta: params[6],
          emitido_en: emitted,
          expira_en: new Date(emitted.getTime() + params[7] * 1000),
          ultimo_uso_en: null,
          revocado_en: null,
        };
        return { rowCount: 1, rows: [inserted] };
      }
      return { rowCount: 0, rows: [] };
    },
  };

  setDbForTesting(mockDbPool);
  try {
    const result = await createManualMcpToken({
      usuario: "operador@khora.app",
      scopes: ["volcados:read", "norm:turn"],
      expiresInDays: 90,
      label: "ChatGPT",
    });

    assert.match(result.token, /^khora_mcp_v1_[0-9a-f]{64}$/);
    assert.equal(result.bearer, "Bearer " + result.token);
    assert.equal(result.record.scope, "volcados:read norm:turn");
    assert.equal(result.record.generacion, 7);
    assert.equal(inserted.token_prefix, result.token.slice(0, 21));
    assert.notEqual(inserted.token_hash, result.token);
    assert.equal(result.record.expira_en.getTime() - result.record.emitido_en.getTime(), 90 * 86400 * 1000);
    for (const seconds of [1, 300, 1800, 3600, 73, MANUAL_MCP_MAX_EXPIRY_SECONDS]) {
      const issued = await createManualMcpToken({usuario:"operador@khora.app", scopes:["runtime:read"], expiresInSeconds:seconds});
      assert.equal(issued.record.expira_en.getTime() - issued.record.emitido_en.getTime(), seconds * 1000);
    }
    const shortDictado = await createManualMcpToken({usuario:"operador@khora.app", scopes:["dictado:read"], expiresInSeconds:300});
    assert.equal(shortDictado.record.expira_en.getTime() - shortDictado.record.emitido_en.getTime(), 300000);
    await assert.rejects(createManualMcpToken({usuario:"operador@khora.app", scopes:["dictado:read"], expiresInSeconds:86401}), /MANUAL_TOKEN_EXPIRY_INVALID/);

    const dictado = await createManualMcpToken({
      usuario: "operador@khora.app", scopes: ["dictado:read"], label: "Dictado",
    });
    assert.equal(dictado.record.scope, "dictado:read");
    assert.ok(dictado.record.expira_en.getTime() - Date.now() <= 86_400_000);
    assert.ok(dictado.record.expira_en.getTime() - Date.now() > 86_390_000);
    await assert.rejects(createManualMcpToken({usuario:"operador@khora.app", scopes:["dictado:read","norm:turn"]}), /MANUAL_TOKEN_SCOPE_INVALID/);
    await assert.rejects(createManualMcpToken({usuario:"operador@khora.app", scopes:["dictado:read"], expiresInDays:30}), /MANUAL_TOKEN_EXPIRY_INVALID/);
    await assert.rejects(createManualMcpToken({usuario:"intruso@example.invalid", scopes:["dictado:read"]}), /MCP_GLOBAL_READ_OWNER_REQUIRED/);

    for (const scopes of [[["norm:turn"]], ["runtime:read", ""], ["runtime:read", 1], ["runtime:read", " runtime:read "], { scope: "runtime:read" }]) {
      await assert.rejects(createManualMcpToken({usuario:"operador@khora.app", scopes, expiresInSeconds:300}), /MANUAL_TOKEN_SCOPE_INVALID/);
    }
    const custodyToken = await createManualMcpToken({
      usuario: "operador@khora.app",
      scopes: ["custodia:metadata:read", "custodia:content:read", "custodia:integrity:verify"],
      expiresInDays: 90,
      label: "Custodia read-only",
    });
    assert.equal(custodyToken.record.scope, "custodia:metadata:read custodia:content:read custodia:integrity:verify");

    await assert.rejects(
      createManualMcpToken({
        usuario: "intruso@example.invalid",
        scopes: ["custodia:metadata:read"],
        expiresInDays: 90,
        label: "not owner",
      }),
      /MCP_GLOBAL_READ_OWNER_REQUIRED/,
    );

    const julesOnlyToken = await createManualMcpToken({
      usuario: "jules-user@example.invalid",
      scopes: ["jules:read", "norm:turn"],
      expiresInDays: 30,
      label: "Jules ACL user",
    });
    assert.equal(julesOnlyToken.record.usuario, "jules-user@example.invalid");
    assert.equal(julesOnlyToken.record.scope, "norm:turn jules:read");

    const julesReadToken = await createManualMcpToken({
      usuario: "operador@khora.app",
      scopes: ["jules:read"],
      expiresInDays: 30,
      label: "Jules read test",
    });
    assert.equal(julesReadToken.record.scope, "jules:read");

    const julesWriteToken = await createManualMcpToken({
      usuario: "operador@khora.app",
      scopes: ["jules:write"],
      expiresInDays: 30,
      label: "Jules write test",
    });
    assert.equal(julesWriteToken.record.scope, "jules:write");

    await assert.rejects(
      createManualMcpToken({
        usuario: "operador@khora.app",
        scopes: [],
        expiresInDays: 90,
      }),
      /MANUAL_TOKEN_SCOPE_REQUIRED/,
    );

    await assert.rejects(
      createManualMcpToken({
        usuario: "operador@khora.app",
        scopes: ["norm:turn", "admin:write"],
        expiresInDays: 90,
      }),
      /MANUAL_TOKEN_SCOPE_INVALID/,
    );
  } finally {
    resetDbForTesting();
  }
});

test("manual Bearer token authentication accepts only live hash-backed tokens", async () => {
  let selected = 0;
  let updated = 0;
  const mockDbPool = {
    query: async (sql: string) => {
      if (sql.includes("FROM mcp_manual_tokens")) {
        selected++;
        return {
          rowCount: 1,
          rows: [{
            id: "11111111-1111-1111-1111-111111111111",
            token_prefix: "khora_mcp_v1_deadbeef",
            usuario: "operador@khora.app",
            resource: "https://khora.example.com/api/mcp",
            scope: "runtime:read norm:turn",
            generacion: 4,
            etiqueta: "test",
            emitido_en: new Date(),
            expira_en: new Date(Date.now() + 86400000),
            ultimo_uso_en: null,
            revocado_en: null,
          }],
        };
      }
      if (sql.includes("UPDATE mcp_manual_tokens")) {
        updated++;
        return { rowCount: 1, rows: [] };
      }
      return { rowCount: 0, rows: [] };
    },
  };

  setDbForTesting(mockDbPool);
  try {
    const record = await authenticateManualMcpToken("khora_mcp_v1_" + "a".repeat(64));
    assert.ok(record);
    assert.equal(record?.usuario, "operador@khora.app");
    assert.equal(updated, 1);
    assert.equal(selected, 1);

    const nonManual = await authenticateManualMcpToken("eyJhbGciOiJub25lIn0.invalid");
    assert.equal(nonManual, null);
  } finally {
    resetDbForTesting();
  }
});

test("canonical MCP accepts a valid manual Bearer token and still enforces global generation revocation", async () => {
  const manualToken = "khora_mcp_v1_" + "b".repeat(64);
  let generation = 8;

  const mockDbPool = {
    query: async (sql: string) => {
      if (sql.includes("FROM mcp_manual_tokens")) {
        return {
          rowCount: 1,
          rows: [{
            id: "22222222-2222-2222-2222-222222222222",
            token_prefix: manualToken.slice(0, 22),
            usuario: "operador@khora.app",
            resource: "https://khora.example.com/api/mcp",
            scope: "volcados:read runtime:read norm:turn",
            generacion: 8,
            etiqueta: "ChatGPT",
            emitido_en: new Date(),
            expira_en: new Date(Date.now() + 86400000),
            ultimo_uso_en: null,
            revocado_en: null,
          }],
        };
      }
      if (sql.includes("UPDATE mcp_manual_tokens")) return { rowCount: 1, rows: [] };
      if (sql.includes("FROM mcp_revocacion")) return { rowCount: 1, rows: [{ generacion: generation }] };
      return { rowCount: 0, rows: [] };
    },
  };

  setDbForTesting(mockDbPool);
  try {
    const req = new NextRequest("https://khora.example.com/api/mcp", {
      headers: { authorization: "Bearer " + manualToken },
    });
    const res = await getMcpRoute(req);
    assert.notEqual(res.status, 401);

    generation = 9;
    const revokedReq = new NextRequest("https://khora.example.com/api/mcp", {
      headers: { authorization: "Bearer " + manualToken },
    });
    const revokedRes = await getMcpRoute(revokedReq);
    assert.equal(revokedRes.status, 401);
  } finally {
    resetDbForTesting();
  }
});

test("exclusive Dictado Bearer advertises only seven read tools and rejects mixed scope or revocation", async () => {
  let generation = 7, scope = "dictado:read", owner = "operador@khora.app", active = true;
  const manualToken = "khora_mcp_v1_" + "c".repeat(64);
  const mockDbPool = {
    query: async (sql: string) => {
      if (sql.includes("FROM mcp_manual_tokens")) return {rowCount:active?1:0,rows:active?[{
        id:"33333333-3333-3333-3333-333333333333",token_prefix:manualToken.slice(0,21),usuario:owner,
        resource:"https://khora.example.com/api/mcp",scope,generacion:7,etiqueta:"Dictado",
        emitido_en:new Date(),expira_en:new Date(Date.now()+1000),ultimo_uso_en:null,revocado_en:null
      }]:[]};
      if (sql.includes("UPDATE mcp_manual_tokens")) return {rowCount:1,rows:[]};
      if (sql.includes("FROM mcp_revocacion")) return {rowCount:1,rows:[{generacion:generation}]};
      return {rowCount:0,rows:[]};
    },
  };
  const call = (method:string,params:unknown={}) => postMcpRoute(new NextRequest("https://khora.example.com/api/mcp",{
    method:"POST",headers:{authorization:"Bearer "+manualToken,accept:"application/json, text/event-stream","content-type":"application/json","mcp-protocol-version":"2025-03-26"},
    body:JSON.stringify({jsonrpc:"2.0",id:1,method,params})
  }));
  const json = async (res:Response) => {
    const body=await res.text();
    const raw=body.trim().startsWith("{")?body:body.split(/\r?\n/).find(l=>l.startsWith("data: "))?.slice(6);
    assert.ok(raw,"expected JSON or MCP SSE response");
    return JSON.parse(raw);
  };
  setDbForTesting(mockDbPool);
  try {
    const res=await call("tools/list");
    assert.equal(res.status,200);
    const tools=(await json(res)).result.tools as Array<{name:string;securitySchemes:Array<{scopes:string[]}>}>;
    assert.equal(tools.length,7);
    assert.ok(tools.every(t=>t.name.startsWith("khora_custodia_")));
    assert.ok(tools.every(t=>t.securitySchemes[0].scopes.join(" ")==="dictado:read"));
    const denied=await json(await call("tools/call",{name:"khora_leer_volcado",arguments:{id:"1"}}));
    assert.ok(denied.error || denied.result?.isError);
    scope="dictado:read norm:turn";assert.equal((await call("tools/list")).status,401);
    scope="dictado:read";owner="intruso@example.invalid";assert.equal((await call("tools/list")).status,403);
    owner="operador@khora.app";generation=8;assert.equal((await call("tools/list")).status,401);
    generation=7;active=false;assert.equal((await call("tools/list")).status,401);
  } finally {resetDbForTesting()}
});

test("discovery advertises restricted manual Bearer separately from OAuth grantable scopes",()=>{
  const metadata=getProtectedResourceMetadata();
  assert.ok(metadata);
  assert.ok(!metadata.scopes_supported.includes("dictado:read"));
  assert.deepEqual(metadata.khora_manual_bearer.profiles,[{scope:"dictado:read",exclusive:true,expires_in_seconds:86400,min_expires_in_seconds:1,max_expires_in_seconds:86400,read_only:true}]);
  assert.equal(metadata.khora_manual_bearer.control_path,"/sistema/mcp");
});

test("manual Dictado credentials fail closed when malformed, expired or revoked between reads",async()=>{
  let selected=0,updated=0,active=true,race=false;
  const mock={
    query:async(sql:string)=>{
      if(sql.includes("FROM mcp_manual_tokens")){
        selected++;assert.match(sql,/revocado_en IS NULL AND expira_en > NOW/);
        return {rowCount:active?1:0,rows:active?[{id:"33333333-3333-3333-3333-333333333333",scope:"dictado:read"}]:[]};
      }
      if(sql.includes("UPDATE mcp_manual_tokens")){
        updated++;assert.match(sql,/revocado_en IS NULL AND expira_en > NOW/);
        return {rowCount:race?0:1,rows:[]};
      }
      throw new Error("Unexpected SQL");
    }
  };
  setDbForTesting(mock);
  try{
    assert.equal(await authenticateManualMcpToken("khora_mcp_v1_bad"),null);assert.equal(selected,0);
    active=false;assert.equal(await authenticateManualMcpToken("khora_mcp_v1_"+"d".repeat(64)),null);assert.equal(updated,0);
    active=true;race=true;assert.equal(await authenticateManualMcpToken("khora_mcp_v1_"+"d".repeat(64)),null);assert.equal(updated,1);
    race=false;assert.ok(await authenticateManualMcpToken("khora_mcp_v1_"+"d".repeat(64)));assert.equal(updated,2);
  }finally{resetDbForTesting()}
});


test("flexible manual lifetime preserves old presets and strict input", () => {
  assert.deepEqual(manualExpiryPresets(false).map(p=>[p.seconds,p.label]), [
    [300,"5 minutos"],[1800,"30 minutos"],[3600,"1 hora"],[14400,"4 horas"],[28800,"8 horas"],
    [86400,"1 día"],[604800,"1 semana"],[2592000,"30 días"],[7776000,"90 días"],[31536000,"365 días"],
  ]);
  assert.deepEqual(manualExpiryPresets(true).map(p=>[p.seconds,p.label]), [
    [300,"5 minutos"],[1800,"30 minutos"],[3600,"1 hora"],[14400,"4 horas"],[28800,"8 horas"],[86400,"24 horas"],
  ]);
  assert.throws(()=>resolveManualExpirySeconds({expiresInSeconds:604800},true),/MANUAL_TOKEN_EXPIRY_INVALID/);
  for (const days of [1,7]) assert.throws(()=>resolveManualExpirySeconds({expiresInDays:days},false),/MANUAL_TOKEN_EXPIRY_INVALID/);
  for (const days of [30,90,365]) assert.equal(resolveManualExpirySeconds({expiresInDays:days},false), days*86400);
  assert.equal(resolveManualExpirySeconds({}, false), 90*86400);
  assert.equal(resolveManualExpirySeconds({}, true), 86400);
  assert.equal(resolveManualExpirySeconds({expiresInDays:"1"}, true), 86400);
  for (const profile of [false,true]) {
    for (const seconds of [1,...manualExpiryPresets(profile).map(p=>p.seconds),manualExpiryPolicy(profile).max_seconds]) assert.equal(resolveManualExpirySeconds({expiresInSeconds:seconds},profile),seconds);
    for (const value of [0,-1,1.5,NaN,Infinity,"300",null,{},[],true,manualExpiryPolicy(profile).max_seconds+1]) assert.throws(()=>resolveManualExpirySeconds({expiresInSeconds:value},profile),/MANUAL_TOKEN_EXPIRY_INVALID/);
    assert.throws(()=>resolveManualExpirySeconds({expiresInDays:30,expiresInSeconds:300},profile),/MANUAL_TOKEN_EXPIRY_INVALID/);
  }
});


test("short Bearer is denied at the expiration boundary and after expiry, including a lookup/use race", async () => {
  let now = 0;
  const expires = 300000;
  let expireDuringUse = false;
  const token = "khora_mcp_v1_" + "e".repeat(64);
  const db = {
    query: async (sql: string) => {
      if (sql.includes("FROM mcp_manual_tokens")) {
        assert.match(sql,/expira_en > NOW\(\)/);
        return {rowCount:now<expires?1:0,rows:now<expires?[{id:"33333333-3333-3333-3333-333333333333",scope:"dictado:read",expira_en:new Date(expires)}]:[]};
      }
      if (sql.includes("UPDATE mcp_manual_tokens")) {
        assert.match(sql,/expira_en > NOW\(\)/);
        if (expireDuringUse) now = expires;
        return {rowCount:now<expires?1:0,rows:[]};
      }
      throw new Error("Unexpected query");
    },
  };
  setDbForTesting(db);
  try {
    now=expires-1; assert.ok(await authenticateManualMcpToken(token));
    now=expires; assert.equal(await authenticateManualMcpToken(token),null);
    now=expires+1; assert.equal(await authenticateManualMcpToken(token),null);
    now=expires-1; expireDuringUse=true; assert.equal(await authenticateManualMcpToken(token),null);
  } finally { resetDbForTesting(); }
});


test("manual management and global revocation use the same owner as issuance", async () => {
  const alias = "OPERADOR@khora.app", owner = "operador@khora.app";
  const id = "33333333-3333-3333-3333-333333333333";
  assert.equal(canonicalMcpActor(alias), owner);
  assert.equal(canonicalMcpActor(" Other@example.test "), "Other@example.test");
  const seen: Array<{sql:string;params:unknown[]}> = [];
  let released = false;
  const query = async (sql: string, params: unknown[] = []) => {
    seen.push({sql,params});
    if (sql.includes("INSERT INTO mcp_revocacion")) return {rowCount:2,rows:[{usuario:alias,generacion:3},{usuario:owner,generacion:8}]};
    if (sql.includes("SELECT generacion FROM mcp_revocacion")) return {rowCount:1,rows:[{generacion:7}]};
    if (sql.includes("FROM mcp_manual_tokens")) return {rowCount:1,rows:[{id}]};
    if (sql.includes("UPDATE mcp_manual_tokens")) return {rowCount:1,rows:[]};
    return {rowCount:0,rows:[]};
  };
  setDbForTesting({query,connect:async()=>({query,release:()=>{released=true}})});
  try {
    assert.equal((await listManualMcpTokens(alias))[0].id,id);
    assert.deepEqual(seen.find(x=>x.sql.includes("FROM mcp_manual_tokens"))?.params,[owner,7]);
    assert.equal(await revokeManualMcpToken(alias,id),true);
    assert.deepEqual(seen.find(x=>x.sql.includes("UPDATE mcp_manual_tokens"))?.params,[id,owner]);
    const before = seen.length;
    await assert.rejects(revokeManualMcpToken(alias,"-".repeat(36)),/MANUAL_TOKEN_ID_INVALID/);
    assert.equal(seen.length,before);
    assert.equal((await obtenerInfoRevocacionUsuario(alias)).generacion,7);
    assert.deepEqual(await revocarAccesoUsuario(alias),{generacion:8});
    const subjects = [alias,owner].sort();
    assert.deepEqual(seen.find(x=>x.sql.includes("INSERT INTO mcp_revocacion"))?.params,[subjects]);
    assert.deepEqual(seen.find(x=>x.sql.includes("DELETE FROM oauth_refresh_tokens"))?.params,[subjects]);
    assert.equal(seen.at(-1)?.sql,"COMMIT");
    assert.equal(released,true);
  } finally { resetDbForTesting(); }
});
