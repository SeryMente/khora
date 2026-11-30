import { createHash, createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { openWebUIPath } from "../chat-routes";

const MAX_BODY = 1024 * 1024;
const MAX_DURATION_MS = 270_000;
const RENDER_ORIGIN = "https://khora-zy70.onrender.com";
const PROTOCOL = "khora-openwebui-proxy-v2";

export type ChatProxyConfig = {
  enabled: boolean;
  apiUrl?: string;
  apiKey?: string;
  webOrigin?: string;
};

function failure(status: number, error: string): Response {
  return Response.json({ error }, {
    status,
    headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
  });
}

export function chatSubject(email: string, key: string): string {
  const normalized = email.trim().toLowerCase();
  return createHmac("sha256", key)
    .update("khora-openwebui-user-v2\n" + normalized)
    .digest("hex") + "@khora.invalid";
}

export function chatSignature(
  key: string,
  method: string,
  pathAndQuery: string,
  subject: string,
  timestamp: string,
  nonce: string,
  origin: string,
  body: Uint8Array,
): string {
  const bodyDigest = createHash("sha256").update(body).digest("hex");
  const canonical = [
    PROTOCOL,
    method.toUpperCase(),
    pathAndQuery,
    subject,
    timestamp,
    nonce,
    origin,
    bodyDigest,
  ].join("\n");
  return createHmac("sha256", key).update(canonical).digest("hex");
}

function isExpectedOrigin(raw: string | undefined, expected: string): boolean {
  if (!raw) return false;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === "https:" &&
      parsed.origin === expected &&
      parsed.pathname === "/" &&
      !parsed.username &&
      !parsed.password &&
      !parsed.search &&
      !parsed.hash;
  } catch {
    return false;
  }
}

function signatureHex(value: string): boolean {
  return /^[0-9a-f]{64}$/.test(value);
}

/**
 * The caller supplies identity from auth(); no client identity header or
 * browser-selected upstream is trusted. The function never buffers a response.
 */
export async function proxyOpenWebUI(
  request: Request,
  email: string | null | undefined,
  config: ChatProxyConfig,
  upstream: typeof fetch = fetch,
): Promise<Response> {
  if (!config.enabled) return failure(404, "Not found");
  if (typeof email !== "string" || !email.trim() || !email.includes("@")) {
    return failure(401, "Auth required");
  }
  if (!config.apiKey || config.apiKey.length < 32) {
    return failure(503, "Chat runtime unavailable");
  }

  let source: URL;
  try {
    source = new URL(request.url);
  } catch {
    return failure(400, "Invalid request");
  }

  const expectedOrigin = config.webOrigin;
  if (!isExpectedOrigin(expectedOrigin, expectedOrigin || "") ||
      source.origin !== expectedOrigin) {
    return failure(403, "Origin rejected");
  }

  const rawPath = source.searchParams.get("path");
  if (!rawPath || !openWebUIPath(rawPath, request.method)) {
    return failure(404, "Not found");
  }
  if (!["GET", "HEAD", "POST", "PATCH", "DELETE"].includes(request.method)) {
    return failure(405, "Method not allowed");
  }
  if (request.method !== "GET" && request.method !== "HEAD" &&
      request.headers.get("origin") !== expectedOrigin) {
    return failure(403, "Origin required");
  }

  let renderBase: URL;
  try {
    if (!config.apiUrl) return failure(503, "Chat runtime unavailable");
    renderBase = new URL(config.apiUrl);
    if (renderBase.origin !== RENDER_ORIGIN ||
        renderBase.protocol !== "https:" ||
        renderBase.pathname !== "/" ||
        renderBase.username ||
        renderBase.password ||
        renderBase.search ||
        renderBase.hash) {
      return failure(503, "Chat runtime unavailable");
    }
  } catch {
    return failure(503, "Chat runtime unavailable");
  }

  const declaredLength = Number(request.headers.get("content-length") || 0);
  if (Number.isFinite(declaredLength) && declaredLength > MAX_BODY) {
    return failure(413, "Request too large");
  }

  let body = new Uint8Array();
  if (request.method !== "GET" && request.method !== "HEAD") {
    try {
      body = new Uint8Array(await request.arrayBuffer());
    } catch {
      return failure(400, "Invalid request body");
    }
    if (body.byteLength > MAX_BODY) return failure(413, "Request too large");
  }

  const target = new URL(renderBase.origin);
  target.pathname = "/khora-chat" + (rawPath === "/" ? "/" : rawPath);
  const query = new URLSearchParams(source.searchParams);
  query.delete("path");
  query.sort();
  const queryString = query.toString();
  target.search = queryString ? "?" + queryString : "";

  if ((rawPath === "/ws/socket.io" || rawPath === "/ws/socket.io/") &&
      (query.get("transport") !== "polling" || query.get("EIO") !== "4")) {
    return failure(403, "Transport unavailable");
  }

  const nonce = randomUUID();
  const timestamp = Math.floor(Date.now() / 1000).toString();
  const subject = chatSubject(email, config.apiKey);
  const signature = chatSignature(
    config.apiKey,
    request.method,
    target.pathname + target.search,
    subject,
    timestamp,
    nonce,
    expectedOrigin,
    body,
  );

  const headers = new Headers();
  for (const name of ["accept", "accept-language", "content-type", "last-event-id"]) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  const bearer = request.headers.get("authorization");
  if (bearer) {
    if (!/^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(bearer)) {
      return failure(401, "Invalid session");
    }
    headers.set("Authorization", bearer);
  }
  headers.set("Origin", expectedOrigin);
  headers.set("X-Khora-Key", config.apiKey);
  headers.set("X-Khora-Chat-Subject", subject);
  headers.set("X-Khora-Chat-Origin", expectedOrigin);
  headers.set("X-Khora-Chat-Timestamp", timestamp);
  headers.set("X-Khora-Chat-Nonce", nonce);
  headers.set("X-Khora-Chat-Signature", signature);

  let signal: AbortSignal;
  try {
    signal = AbortSignal.any([request.signal, AbortSignal.timeout(MAX_DURATION_MS)]);
  } catch {
    signal = AbortSignal.timeout(MAX_DURATION_MS);
  }

  try {
    // Wake Render Free before the chat request. The same 270 s budget covers
    // cold start and the streamed response; the POST itself is never retried.
    const health = await upstream(new URL("/health/live", renderBase.origin), {
      method: "GET",
      headers: { accept: "application/json" },
      redirect: "manual",
      cache: "no-store",
      signal,
    });
    if (!health.ok) return failure(503, "Chat runtime unavailable");

    const response = await upstream(target, {
      method: request.method,
      headers,
      body: body.byteLength ? body : undefined,
      redirect: "manual",
      cache: "no-store",
      signal,
    });
    if (response.status >= 300 && response.status < 400) {
      return failure(502, "Upstream redirect rejected");
    }
    if (response.status >= 400) {
      return failure(response.status, "Chat request failed");
    }

    const output = new Headers({
      "Cache-Control": "no-store",
      "Vary": "Cookie",
      "X-Content-Type-Options": "nosniff",
    });
    for (const name of ["content-type", "content-language", "retry-after"]) {
      const value = response.headers.get(name);
      if (value) output.set(name, value);
    }
    return new Response(request.method === "HEAD" ? null : response.body, {
      status: response.status,
      headers: output,
    });
  } catch (error) {
    if (error instanceof Error && error.name === "TimeoutError") {
      return failure(504, "Chat runtime timeout");
    }
    if (error instanceof Error && error.name === "AbortError") {
      return failure(499, "Request cancelled");
    }
    return failure(502, "Chat runtime unavailable");
  }
}
