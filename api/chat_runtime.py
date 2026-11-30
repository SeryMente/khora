"""Opt-in Open WebUI 0.12.3 runtime, isolated from Khora's graph subsystem.

The module is inert at import time. FastAPI lifespan creates the Open WebUI app
only when KHORA_CHAT_ENABLED=1. It never initializes Neo4j, a KHORA Kernel Pipe,
Kernel history or a migration runner. Admin-managed Open WebUI Functions/Pipes
and remote MCP tool servers may be enabled explicitly; arbitrary Tools, direct
user-managed MCP connections and frontmatter package installation remain disabled.
"""
from __future__ import annotations

import os
from contextlib import asynccontextmanager
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

from api.chat_security import ChatIdentityGuard

OPEN_WEBUI_VERSION = "0.12.3"
GROQ_API_BASE = "https://api.groq.com/openai/v1"


def _configure_environment():
    api_key = os.getenv("KHORA_CHAT_API_KEY", "")
    webui_secret = os.getenv("KHORA_CHAT_WEBUI_SECRET", "")
    web_origin = os.getenv("KHORA_WEB_ORIGIN", "")
    database_url = os.getenv("KHORA_CHAT_WEBUI_DATABASE_URL", "")
    groq_key = os.getenv("GROQ_API_KEY", "")

    if len(api_key) < 32 or len(webui_secret) < 32:
        raise RuntimeError("KHORA_CHAT_API_KEY and KHORA_CHAT_WEBUI_SECRET require at least 32 characters.")
    if not web_origin.startswith("https://"):
        raise RuntimeError("KHORA_WEB_ORIGIN must be an HTTPS origin.")
    if not groq_key:
        raise RuntimeError("GROQ_API_KEY is required before enabling Chat.")
    if not database_url:
        raise RuntimeError("KHORA_CHAT_WEBUI_DATABASE_URL is required before enabling Chat.")

    parsed = urlsplit(database_url)
    if parsed.scheme not in {"postgres", "postgresql"} or not parsed.hostname or not parsed.path.strip("/"):
        raise RuntimeError("KHORA_CHAT_WEBUI_DATABASE_URL must be a PostgreSQL DSN.")
    if parsed.hostname not in {"localhost", "127.0.0.1", "::1"}:
        query = dict(parse_qsl(parsed.query, keep_blank_values=True))
        query["sslmode"] = "verify-full"
        if query.get("sslrootcert", "") in {"", "system"}:
            import certifi
            query["sslrootcert"] = certifi.where()
        query["options"] = "-c search_path=khora_openwebui"
        database_url = urlunsplit(parsed._replace(query=urlencode(query)))

    settings = {
        "DATABASE_URL": database_url,
        "DATABASE_SCHEMA": "khora_openwebui",
        "WEBUI_SECRET_KEY": webui_secret,
        "WEBUI_AUTH": "true",
        "WEBUI_AUTH_TRUSTED_EMAIL_HEADER": "X-Khora-Chat-Email",
        "WEBUI_AUTH_TRUSTED_ROLE_HEADER": "X-Khora-Chat-Role",
        "DEFAULT_USER_ROLE": "user",
        "ENABLE_SIGNUP": "false",
        "ENABLE_LOGIN_FORM": "false",
        "ENABLE_PASSWORD_AUTH": "true",
        "ENABLE_API_KEYS": "false",
        "ENABLE_ADMIN_CHAT_ACCESS": "false",
        "ENABLE_DIRECT_CONNECTIONS": "false",
        "CORS_ALLOW_ORIGIN": web_origin.rstrip("/"),
        "ENABLE_PERSISTENT_CONFIG": "false",
        "ENABLE_DB_MIGRATIONS": "false",
        "ENABLE_OPENAI_API": "true",
        "ENABLE_OLLAMA_API": "false",
        "OPENAI_API_BASE_URL": GROQ_API_BASE,
        "OPENAI_API_KEY": groq_key,
        "ENABLE_WEB_SEARCH": "false",
        "ENABLE_SEARCH_QUERY_GENERATION": "false",
        "ENABLE_CODE_EXECUTION": "false",
        "ENABLE_CODE_INTERPRETER": "false",
        "ENABLE_PLUGINS": "true",
        "ENABLE_FUNCTIONS": "true",
        "ENABLE_TOOLS": "false",
        "ENABLE_TOOL_SERVERS": "true",
        "ENABLE_PIP_INSTALL_FRONTMATTER_REQUIREMENTS": "false",
        "USER_PERMISSIONS_FEATURES_DIRECT_TOOL_SERVERS": "false",
        "ENABLE_MEMORIES": "false",
        "ENABLE_IMAGE_GENERATION": "false",
        "ENABLE_WEBSOCKET_SUPPORT": "false",
        "OFFLINE_MODE": "true",
        "HF_HUB_OFFLINE": "1",
        "ENABLE_VERSION_UPDATE_CHECK": "false",
        "AUDIO_STT_ENGINE": "web",
        "DATABASE_POOL_SIZE": "2",
        "DATABASE_POOL_MAX_OVERFLOW": "0",
        "DATABASE_POOL_TIMEOUT": "8",
    }
    for name, value in settings.items():
        os.environ[name] = value
    return api_key, web_origin.rstrip("/")


class ChatRuntimeMount:
    """Stable ASGI mount that is unavailable until its optional child is ready."""

    def __init__(self):
        self.target = None
        self.enabled = False

    def set_target(self, target):
        self.target = target

    async def __call__(self, scope, receive, send):
        if not self.enabled:
            status = 404
        elif self.target is None:
            status = 503
        else:
            return await self.target(scope, receive, send)
        body = b'{"error":"Chat runtime unavailable"}'
        await send({
            "type": "http.response.start",
            "status": status,
            "headers": [(b"content-type", b"application/json"), (b"cache-control", b"no-store")],
        })
        await send({"type": "http.response.body", "body": body})


class NativeChatRuntime:
    def __init__(self):
        self.key, self.origin = _configure_environment()
        from open_webui.main import app as native_app
        self.native_app = native_app
        from api.chat_polling import NativePollingGate
        from open_webui.utils.auth import get_verified_user_by_token

        async def resolve_token(token):
            return await get_verified_user_by_token(token, getattr(native_app.state, "redis", None))

        polling = NativePollingGate(resolve_token)
        self.asgi_app = ChatIdentityGuard(
            native_app,
            key=self.key,
            allowed_origin=self.origin,
            polling=polling,
        )

    @asynccontextmanager
    async def lifespan(self):
        async with self.native_app.router.lifespan_context(self.native_app):
            yield
