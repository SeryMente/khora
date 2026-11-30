import test from "node:test";
import assert from "node:assert/strict";
import { openWebUIPath } from "../../lib/chat-routes";
import { chatSignature, chatSubject, proxyOpenWebUI } from "../../lib/server/chat-proxy";

const key = "k".repeat(48);
const config = {
  enabled: true,
  apiUrl: "https://khora-chat-ocp20.onrender.com",
  apiKey: key,
  webOrigin: "https://khora-web.vercel.app",
};
const makeRequest = (path = "/", method = "GET", headers: Record<string, string> = {}) =>
  new Request("https://khora-web.vercel.app/api/khora-chat/proxy?path=" + encodeURIComponent(path), {
    method,
    headers,
  });
const failFetch = (async () => { throw new Error("unexpected upstream request"); }) as typeof fetch;

test("Chat allowlist is deny-by-default and leaves Khora routes outside the runtime", () => {
  const allowed: Array<[string, string]> = [
    ["/", "GET"], ["/api/version", "GET"], ["/api/config", "GET"],
    ["/api/v1/models", "GET"], ["/api/v1/chats", "GET"],
    ["/api/v1/chats/new", "POST"], ["/api/v1/auths/signin", "POST"],
    ["/static/app.js", "GET"],
  ];
  for (const [path, method] of allowed) assert.equal(openWebUIPath(path, method), true, path);
  for (const path of ["/sistema/consulta", "/api/consulta", "/api/chat", "/api/ingesta", "/api/v1/functions", "/api/v1/memories", "/api/v1/files", "/api/v1/auths/signup", "/api/v1/users/admin", "/../private", "/%2e%2e/private", "//evil.test"]) {
    assert.equal(openWebUIPath(path), false, path);
  }
});

test("Chat proxy is disabled and unauthenticated requests fail closed", async () => {
  assert.equal((await proxyOpenWebUI(makeRequest(), null, config, failFetch)).status, 401);
  assert.equal((await proxyOpenWebUI(makeRequest(), "owner@example.test", { ...config, enabled: false }, failFetch)).status, 404);
});

test("Chat proxy refuses non-HTTPS or non-origin Render targets", async () => {
  for (const apiUrl of [
    "http://khora-zy70.onrender.com",
    "https://khora-chat-ocp20.onrender.com/else",
    "https://user:pass@khora-zy70.onrender.com",
    "https://evil.example",
    "https://khora-zy70.onrender.com",
    "https://khora-chat-ocp20.onrender.com/?key=secret",
  ]) {
    assert.equal(
      (await proxyOpenWebUI(makeRequest(), "owner@example.test", { ...config, apiUrl }, failFetch)).status,
      503,
      apiUrl,
    );
  }
});

test("signed proxy binds canonical target, principal, origin, timestamp, nonce and body digest", async () => {
  let capturedUrl = "";
  let capturedHeaders: Headers | undefined;
  let capturedBody: BodyInit | null | undefined;
  const upstream = (async (input: URL | RequestInfo, init?: RequestInit) => {
    capturedUrl = String(input);
    capturedHeaders = new Headers(init?.headers);
    capturedBody = init?.body;
    return new Response(new ReadableStream({
      start(controller) { controller.enqueue(new TextEncoder().encode("data: chunk-1\n\n")); controller.close(); },
    }), { headers: { "content-type": "text/event-stream", "set-cookie": "upstream=secret", "x-khora-key": "hidden" } });
  }) as typeof fetch;
  const payload = JSON.stringify({ messages: [{ role: "user", content: "hello" }] });
  const request = makeRequest("/api/chat/completions", "POST", {
    origin: config.webOrigin,
    "content-type": "application/json",
    "x-khora-chat-subject": "forged",
    "x-khora-key": "forged",
    cookie: "private=browser",
  });
  const response = await proxyOpenWebUI(
    new Request(request, { body: payload, method: "POST", headers: request.headers }),
    "Owner@Example.test",
    config,
    upstream,
  );
  assert.equal(response.status, 200);
  assert.equal(capturedUrl, "https://khora-chat-ocp20.onrender.com/khora-chat/api/chat/completions");
  assert.equal(capturedHeaders?.get("x-khora-key"), key);
  assert.equal(capturedHeaders?.get("cookie"), null);
  assert.equal(capturedHeaders?.get("x-khora-chat-subject"), chatSubject("owner@example.test", key));
  assert.equal(capturedHeaders?.get("x-khora-chat-origin"), config.webOrigin);
  assert.match(capturedHeaders?.get("x-khora-chat-nonce") || "", /^[0-9a-f-]{36}$/i);
  const timestamp = capturedHeaders?.get("x-khora-chat-timestamp") || "";
  const nonce = capturedHeaders?.get("x-khora-chat-nonce") || "";
  const subject = chatSubject("owner@example.test", key);
  const pathAndQuery = "/khora-chat/api/chat/completions";
  const expected = chatSignature(key, "POST", pathAndQuery, subject, timestamp, nonce, config.webOrigin, new TextEncoder().encode(payload));
  assert.equal(capturedHeaders?.get("x-khora-chat-signature"), expected);
  assert.ok(capturedBody);
  assert.equal(response.headers.get("set-cookie"), null);
  assert.equal(response.headers.get("x-khora-key"), null);
  assert.match(await response.text(), /data: chunk-1/);
});

test("mutating requests require exact same-origin, unknown route and method are denied", async () => {
  assert.equal((await proxyOpenWebUI(makeRequest("/api/v1/chats/new", "POST"), "owner@example.test", config, failFetch)).status, 403);
  assert.equal((await proxyOpenWebUI(makeRequest("/api/v1/chats/new", "POST", { origin: "https://evil.test" }), "owner@example.test", config, failFetch)).status, 403);
  assert.equal((await proxyOpenWebUI(makeRequest("/api/v1/functions", "GET"), "owner@example.test", config, failFetch)).status, 404);
  assert.equal((await proxyOpenWebUI(makeRequest("/", "OPTIONS"), "owner@example.test", config, failFetch)).status, 405);
});

test("signature changes when any authority or payload field changes", () => {
  const body = new TextEncoder().encode("a");
  const subject = chatSubject("owner@example.test", key);
  const sig = chatSignature(key, "POST", "/khora-chat/api/v1/chats", subject, "100", "nonce-a", config.webOrigin, body);
  assert.notEqual(sig, chatSignature(key, "POST", "/khora-chat/api/v1/chats", subject, "100", "nonce-b", config.webOrigin, body));
  assert.notEqual(sig, chatSignature(key, "POST", "/khora-chat/api/v1/chats", subject, "100", "nonce-a", "https://evil.test", body));
  assert.notEqual(sig, chatSignature(key, "POST", "/khora-chat/api/v1/chats", subject, "100", "nonce-a", config.webOrigin, new TextEncoder().encode("b")));
});
