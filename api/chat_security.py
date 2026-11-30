"""HMAC-authenticated boundary for the mounted Open WebUI application."""
from __future__ import annotations
import hashlib
import hmac
import json
import re
import threading
import time
from collections import OrderedDict

PROTOCOL = "khora-openwebui-proxy-v2"
MAX_BODY = 1024 * 1024
MAX_CLOCK_SKEW_SECONDS = 60
MAX_NONCES = 4096
NONCE_TTL_SECONDS = 120
UUID_RE = re.compile(r"^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$")
SUBJECT_RE = re.compile(r"^[0-9a-f]{64}@khora\.invalid$")


def signature(key, method, path_query, subject, timestamp, nonce, origin, body):
    digest = hashlib.sha256(body).hexdigest()
    payload = "\n".join([PROTOCOL, method.upper(), path_query, subject, timestamp, nonce, origin, digest])
    return hmac.new(key.encode("utf-8"), payload.encode("utf-8"), hashlib.sha256).hexdigest()


def _allowed_path(path, method):
    if not isinstance(path, str) or not path.startswith("/") or path.startswith("//"):
        return False
    if "%" in path or "\\" in path or any(ord(ch) < 32 or ord(ch) == 127 for ch in path):
        return False
    if any(part in {".", ".."} for part in path.split("/")):
        return False
    verb = method.upper()
    exact = {
        "/": {"GET", "HEAD"},
        "/api/version": {"GET", "HEAD"},
        "/manifest.json": {"GET", "HEAD"},
        "/user.png": {"GET", "HEAD"},
        "/favicon.png": {"GET", "HEAD"},
        "/api/config": {"GET", "HEAD"},
        "/api/models": {"GET", "HEAD"},
        "/api/v1/models": {"GET", "HEAD"},
        "/api/v1/configs/banners": {"GET", "HEAD"},
        "/api/v1/auths/signin": {"POST"},
        "/api/v1/auths/signout": {"POST"},
        "/api/v1/auths": {"GET"},
        "/api/v1/auths/": {"GET"},
        "/api/chat/completions": {"POST"},
        "/api/chat/completed": {"POST"},
        "/ws/socket.io": {"GET", "POST"},
        "/ws/socket.io/": {"GET", "POST"},
    }
    if path in exact:
        return verb in exact[path]
    if path.startswith(("/_app/", "/static/", "/assets/", "/licenses/", "/c/")):
        return verb in {"GET", "HEAD"}
    if re.fullmatch(r"/api/v1/chats/?", path):
        return verb in {"GET", "POST"}
    if re.fullmatch(r"/api/v1/chats/[A-Za-z0-9_-]{1,128}(?:/messages)?/?", path):
        return verb in {"GET", "POST", "PATCH", "DELETE"}
    if re.fullmatch(r"/api/v1/folders/?", path):
        return verb in {"GET", "POST"}
    if re.fullmatch(r"/api/v1/folders/[A-Za-z0-9_-]{1,128}/?", path):
        return verb in {"GET", "PATCH", "DELETE"}
    if re.fullmatch(r"/api/v1/users/user/[A-Za-z0-9_-]{1,128}/?", path):
        return verb in {"GET", "PATCH"}
    if re.fullmatch(r"/api/tasks/chat/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(?:/stop)?", path):
        return verb in {"GET", "POST", "DELETE"}
    return False


class ChatIdentityGuard:
    def __init__(self, app, *, key, allowed_origin, clock=time.time, polling=None):
        if not isinstance(key, str) or len(key) < 32:
            raise ValueError("KHORA_API_KEY debe contener al menos 32 caracteres.")
        if not isinstance(allowed_origin, str) or not allowed_origin.startswith("https://"):
            raise ValueError("KHORA_WEB_ORIGIN HTTPS es obligatorio.")
        self.app = app
        self.key = key
        self.allowed_origin = allowed_origin.rstrip("/")
        self.clock = clock
        self.polling = polling
        self._nonces = OrderedDict()
        self._nonce_lock = threading.Lock()

    async def _fail(self, send, status):
        body = json.dumps({"error": "Chat access denied"}).encode("utf-8")
        await send({
            "type": "http.response.start",
            "status": status,
            "headers": [
                (b"content-type", b"application/json"),
                (b"cache-control", b"no-store"),
                (b"x-content-type-options", b"nosniff"),
            ],
        })
        await send({"type": "http.response.body", "body": body})

    def _claim_nonce(self, nonce, now):
        with self._nonce_lock:
            expired = [item for item, deadline in self._nonces.items() if deadline < now]
            for item in expired:
                self._nonces.pop(item, None)
            if nonce in self._nonces:
                return False
            if len(self._nonces) >= MAX_NONCES:
                return False
            self._nonces[nonce] = now + NONCE_TTL_SECONDS
            return True

    async def __call__(self, scope, receive, send):
        if scope["type"] == "lifespan":
            return await self.app(scope, receive, send)
        if scope["type"] == "websocket":
            return await send({"type": "websocket.close", "code": 1008})
        if scope["type"] != "http":
            return await self._fail(send, 404)

        headers = {}
        sensitive = {
            "x-khora-key", "x-khora-chat-subject", "x-khora-chat-origin",
            "x-khora-chat-timestamp", "x-khora-chat-nonce",
            "x-khora-chat-signature", "authorization", "origin",
        }
        for raw_name, raw_value in scope.get("headers", []):
            name = raw_name.decode("latin1").lower()
            if name in headers and name in sensitive:
                return await self._fail(send, 401)
            headers[name] = raw_value.decode("latin1")

        supplied_key = headers.get("x-khora-key", "")
        subject = headers.get("x-khora-chat-subject", "")
        origin = headers.get("x-khora-chat-origin", "")
        timestamp = headers.get("x-khora-chat-timestamp", "")
        nonce = headers.get("x-khora-chat-nonce", "")
        supplied_mac = headers.get("x-khora-chat-signature", "")
        request_origin = headers.get("origin", "")

        if not hmac.compare_digest(supplied_key, self.key):
            return await self._fail(send, 401)
        if origin != self.allowed_origin or request_origin != self.allowed_origin:
            return await self._fail(send, 401)
        if not SUBJECT_RE.fullmatch(subject):
            return await self._fail(send, 401)
        if not timestamp.isdecimal() or len(timestamp) > 12:
            return await self._fail(send, 401)
        now = self.clock()
        if abs(now - int(timestamp)) > MAX_CLOCK_SKEW_SECONDS:
            return await self._fail(send, 401)
        if not UUID_RE.fullmatch(nonce):
            return await self._fail(send, 401)
        if not re.fullmatch(r"[0-9a-f]{64}", supplied_mac):
            return await self._fail(send, 401)

        authorization = headers.get("authorization", "")
        if authorization and not re.fullmatch(r"Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+", authorization):
            return await self._fail(send, 401)

        method = scope.get("method", "GET").upper()
        path = scope.get("path", "/")
        if not _allowed_path(path, method):
            return await self._fail(send, 404)

        raw_query = scope.get("query_string", b"")
        if path.rstrip("/") == "/ws/socket.io":
            from urllib.parse import parse_qs
            query_values = parse_qs(raw_query.decode("ascii", "ignore"))
            if query_values.get("EIO") != ["4"] or query_values.get("transport") != ["polling"]:
                return await self._fail(send, 403)

        body = bytearray()
        while True:
            message = await receive()
            if message["type"] == "http.disconnect":
                return
            if message["type"] != "http.request":
                return await self._fail(send, 400)
            body.extend(message.get("body", b""))
            if len(body) > MAX_BODY:
                return await self._fail(send, 413)
            if not message.get("more_body", False):
                break

        root_path = str(scope.get("root_path", "") or "").rstrip("/")
        path_query = (root_path + path) if root_path and not path.startswith(root_path + "/") else path
        if raw_query:
            try:
                path_query += "?" + raw_query.decode("ascii")
            except UnicodeDecodeError:
                return await self._fail(send, 400)
        expected = signature(self.key, method, path_query, subject, timestamp, nonce, origin, bytes(body))
        if not hmac.compare_digest(expected, supplied_mac):
            return await self._fail(send, 401)
        if not self._claim_nonce(nonce, now):
            return await self._fail(send, 401)

        is_polling = path.rstrip("/") == "/ws/socket.io"
        if is_polling:
            if self.polling is None or not await self.polling.authorize(scope, subject, bytes(body)):
                return await self._fail(send, 403)

        filtered = [
            (name, value) for name, value in scope.get("headers", [])
            if not name.lower().startswith((b"x-khora", b"x-openwebui", b"x-forwarded", b"remote-user"))
            and name.lower() not in {b"cookie", b"host"}
        ]
        filtered.extend([
            (b"origin", self.allowed_origin.encode("ascii")),
            (b"x-khora-chat-email", subject.encode("ascii")),
            (b"x-khora-chat-role", b"user"),
        ])
        child = {**scope, "headers": filtered, "state": {
            **scope.get("state", {}), "khora_chat_subject": subject,
        }}
        delivered = False

        async def replay_body():
            nonlocal delivered
            if not delivered:
                delivered = True
                return {"type": "http.request", "body": bytes(body), "more_body": False}
            return await receive()

        if is_polling:
            return await self.polling.run(self.app, child, replay_body, send, subject)
        return await self.app(child, replay_body, send)
