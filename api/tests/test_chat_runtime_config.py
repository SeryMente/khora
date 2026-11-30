from __future__ import annotations

import asyncio
import os
from api.chat_runtime import ChatRuntimeMount, _configure_environment


def test_chat_runtime_uses_groq_and_disables_local_heavy_features(monkeypatch):
    monkeypatch.setenv("KHORA_CHAT_API_KEY", "k" * 48)
    monkeypatch.setenv("KHORA_CHAT_WEBUI_SECRET", "s" * 48)
    monkeypatch.setenv("KHORA_WEB_ORIGIN", "https://khora-web.vercel.app")
    monkeypatch.setenv("KHORA_CHAT_WEBUI_DATABASE_URL", "postgresql://u:p@localhost:5432/khora")
    monkeypatch.setenv("GROQ_API_KEY", "g" * 40)

    key, origin = _configure_environment()

    assert key == "k" * 48
    assert origin == "https://khora-web.vercel.app"
    assert os.environ.get("OPENAI_API_BASE_URL") == "https://api.groq.com/openai/v1"
    assert os.environ.get("OPENAI_API_KEY") == "g" * 40
    assert os.environ.get("ENABLE_OPENAI_API") == "true"
    assert os.environ.get("ENABLE_OLLAMA_API") == "false"
    assert os.environ.get("ENABLE_PERSISTENT_CONFIG") == "false"
    assert os.environ.get("ENABLE_DB_MIGRATIONS") == "false"
    assert os.environ.get("RAG_EMBEDDING_ENGINE") is None
    assert os.environ.get("RAG_RERANKING_ENGINE") is None
    for name in (
        "ENABLE_WEB_SEARCH", "ENABLE_CODE_EXECUTION", "ENABLE_CODE_INTERPRETER",
        "ENABLE_TOOLS", "ENABLE_MEMORIES", "ENABLE_WEBSOCKET_SUPPORT",
    ):
        assert os.environ.get(name) == "false", name
    assert os.environ.get("ENABLE_PLUGINS") == "true"
    assert os.environ.get("ENABLE_FUNCTIONS") == "true"
    assert os.environ.get("ENABLE_TOOL_SERVERS") == "true"
    assert os.environ.get("ENABLE_PIP_INSTALL_FRONTMATTER_REQUIREMENTS") == "false"
    assert os.environ.get("USER_PERMISSIONS_FEATURES_DIRECT_TOOL_SERVERS") == "false"
    assert os.environ.get("OFFLINE_MODE") == "true"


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


def test_chat_runtime_does_not_fall_back_to_the_general_khora_api_key(monkeypatch):
    import pytest
    monkeypatch.setenv("KHORA_API_KEY", "general-api-key-" + ("x" * 40))
    monkeypatch.delenv("KHORA_CHAT_API_KEY", raising=False)
    monkeypatch.setenv("KHORA_CHAT_WEBUI_SECRET", "s" * 48)
    monkeypatch.setenv("KHORA_WEB_ORIGIN", "https://khora-web.vercel.app")
    monkeypatch.setenv("KHORA_CHAT_WEBUI_DATABASE_URL", "postgresql://u:p@localhost:5432/khora")
    monkeypatch.setenv("GROQ_API_KEY", "g" * 40)
    with pytest.raises(RuntimeError, match="KHORA_CHAT_API_KEY"):
        _configure_environment()
