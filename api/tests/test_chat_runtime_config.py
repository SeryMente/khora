from __future__ import annotations

import asyncio
from api.chat_runtime import ChatRuntimeMount, _configure_environment


def test_chat_runtime_uses_groq_and_disables_local_heavy_features(monkeypatch):
    monkeypatch.setenv("KHORA_API_KEY", "k" * 48)
    monkeypatch.setenv("KHORA_CHAT_WEBUI_SECRET", "s" * 48)
    monkeypatch.setenv("KHORA_WEB_ORIGIN", "https://khora-web.vercel.app")
    monkeypatch.setenv("KHORA_CHAT_WEBUI_DATABASE_URL", "postgresql://u:p@localhost:5432/khora")
    monkeypatch.setenv("GROQ_API_KEY", "g" * 40)

    key, origin = _configure_environment()

    assert key == "k" * 48
    assert origin == "https://khora-web.vercel.app"
    assert monkeypatch.getenv("OPENAI_API_BASE_URL") == "https://api.groq.com/openai/v1"
    assert monkeypatch.getenv("OPENAI_API_KEY") == "g" * 40
    assert monkeypatch.getenv("ENABLE_OPENAI_API") == "true"
    assert monkeypatch.getenv("ENABLE_OLLAMA_API") == "false"
    assert monkeypatch.getenv("ENABLE_PERSISTENT_CONFIG") == "false"
    assert monkeypatch.getenv("ENABLE_DB_MIGRATIONS") == "false"
    assert monkeypatch.getenv("RAG_EMBEDDING_ENGINE") == "openai"
    assert monkeypatch.getenv("RAG_RERANKING_ENGINE") == "external"
    for name in (
        "ENABLE_WEB_SEARCH", "ENABLE_CODE_EXECUTION", "ENABLE_CODE_INTERPRETER",
        "ENABLE_PLUGINS", "ENABLE_FUNCTIONS", "ENABLE_TOOLS", "ENABLE_TOOL_SERVERS",
        "ENABLE_MEMORIES", "ENABLE_WEBSOCKET_SUPPORT",
    ):
        assert monkeypatch.getenv(name) == "false", name
    assert monkeypatch.getenv("OFFLINE_MODE") == "true"


def test_chat_mount_fails_closed_before_runtime_is_ready():
    mount = ChatRuntimeMount()
    messages = []

    async def receive():
        return {"type": "http.request", "body": b"", "more_body": False}

    async def send(message):
        messages.append(message)

    scope = {"type": "http", "method": "GET", "path": "/api/version", "headers": []}
    asyncio.run(mount(scope, receive, send))
    assert next(m["status"] for m in messages if m["type"] == "http.response.start") == 404

    mount.enabled = True
    messages.clear()
    asyncio.run(mount(scope, receive, send))
    assert next(m["status"] for m in messages if m["type"] == "http.response.start") == 503
