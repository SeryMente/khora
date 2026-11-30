/**
 * Small, method-aware allowlist for the Open WebUI surface.
 *
 * Khora routes (including /api/chat, /api/consulta and /api/ingesta) are
 * intentionally absent. Unknown or newly-added upstream APIs stay closed.
 */
const EXACT_METHODS: Readonly<Record<string, readonly string[]>> = {
  "/": ["GET", "HEAD"],
  "/api/version": ["GET", "HEAD"],
  "/manifest.json": ["GET", "HEAD"],
  "/user.png": ["GET", "HEAD"],
  "/favicon.png": ["GET", "HEAD"],
  "/api/config": ["GET", "HEAD"],
  "/api/models": ["GET", "HEAD"],
  "/api/v1/models": ["GET", "HEAD"],
  "/api/v1/configs/banners": ["GET", "HEAD"],
  "/api/v1/auths/signin": ["POST"],
  "/api/v1/auths/signout": ["POST"],
  "/api/v1/auths": ["GET"],
  "/api/v1/auths/": ["GET"],
  "/api/chat/completions": ["POST"],
  "/api/chat/completed": ["POST"],
  "/ws/socket.io": ["GET", "POST"],
  "/ws/socket.io/": ["GET", "POST"],
};

const STATIC_PREFIXES = ["/_app/", "/static/", "/assets/", "/licenses/", "/c/"];
const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";

function safePath(path: string): boolean {
  if (!path.startsWith("/") || path.startsWith("//")) return false;
  if (/[\\\u0000-\u001f\u007f]/.test(path) || path.includes("%")) return false;
  if (path.split("/").some((part) => part === "." || part === "..")) return false;
  return true;
}

export function openWebUIPath(path: string, method = "GET"): boolean {
  if (typeof path !== "string" || !safePath(path)) return false;
  const verb = method.toUpperCase();
  const exact = EXACT_METHODS[path];
  if (exact) return exact.includes(verb);

  if (STATIC_PREFIXES.some((prefix) => path.startsWith(prefix))) {
    return ["GET", "HEAD"].includes(verb);
  }

  // User-facing chat data only. Deliberately excludes import/export/share,
  // admin, functions, knowledge, memory, files and provider configuration.
  if (/^\/api\/v1\/chats\/?$/.test(path)) {
    return ["GET", "POST"].includes(verb);
  }
  if (/^\/api\/v1\/chats\/[A-Za-z0-9_-]{1,128}(?:\/messages)?\/?$/.test(path)) {
    return ["GET", "POST", "PATCH", "DELETE"].includes(verb);
  }
  if (/^\/api\/v1\/folders\/?$/.test(path)) {
    return ["GET", "POST"].includes(verb);
  }
  if (/^\/api\/v1\/folders\/[A-Za-z0-9_-]{1,128}\/?$/.test(path)) {
    return ["GET", "PATCH", "DELETE"].includes(verb);
  }
  if (/^\/api\/v1\/users\/user\/[A-Za-z0-9_-]{1,128}\/?$/.test(path)) {
    return ["GET", "PATCH"].includes(verb);
  }
  if (new RegExp("^/api/tasks/chat/" + UUID + "(?:/stop)?$").test(path)) {
    return ["GET", "POST", "DELETE"].includes(verb);
  }

  return false;
}
