from __future__ import annotations

import importlib
import logging

import pytest
from fastapi.testclient import TestClient


def test_general_api_preserves_required_neo4j_startup_credentials(monkeypatch):
    for name in ("NEO4J_URI", "NEO4J_USER", "NEO4J_PASSWORD", "KHORA_CHAT_ONLY"):
        monkeypatch.delenv(name, raising=False)
    monkeypatch.setenv("KHORA_CHAT_ENABLED", "0")

    main = importlib.reload(importlib.import_module("api.main"))
    with pytest.raises(RuntimeError, match="Missing required Neo4j environment variables"):
        with TestClient(main.app):
            pass


def test_general_api_preserves_neo4j_connectivity_fail_fast(monkeypatch):
    monkeypatch.setenv("KHORA_CHAT_ONLY", "0")
    monkeypatch.setenv("NEO4J_URI", "bolt://neo4j.invalid:7687")
    monkeypatch.setenv("NEO4J_USER", "synthetic")
    monkeypatch.setenv("NEO4J_PASSWORD", "synthetic-not-a-secret")

    main = importlib.reload(importlib.import_module("api.main"))

    class BrokenDriver:
        def verify_connectivity(self):
            raise OSError("synthetic connection failure")

        def close(self):
            pass

    monkeypatch.setattr(main.GraphDatabase, "driver", lambda *args, **kwargs: BrokenDriver())
    with pytest.raises(RuntimeError, match="Neo4j connection failed on startup"):
        with TestClient(main.app):
            pass


def test_chat_only_service_starts_without_neo4j_and_rejects_other_routes(monkeypatch):
    for name in ("NEO4J_URI", "NEO4J_USER", "NEO4J_PASSWORD", "KHORA_API_KEY"):
        monkeypatch.delenv(name, raising=False)
    monkeypatch.setenv("KHORA_CHAT_ONLY", "1")
    monkeypatch.setenv("KHORA_CHAT_ENABLED", "1")
    monkeypatch.setenv("KHORA_CHAT_API_KEY", "chat-key-" + ("c" * 48))

    main = importlib.reload(importlib.import_module("api.main"))
    with TestClient(main.app) as client:
        assert client.get("/health/live").status_code == 200
        assert client.get("/api/v1/ingesta").status_code == 404
        chat = client.get("/khora-chat/api/version", headers={
            "X-Khora-Key": "chat-key-" + ("c" * 48),
        })
        assert chat.status_code == 503


def test_chat_runtime_startup_failure_does_not_log_dsn_or_traceback(monkeypatch, caplog):
    for name in ("NEO4J_URI", "NEO4J_USER", "NEO4J_PASSWORD", "KHORA_API_KEY"):
        monkeypatch.delenv(name, raising=False)
    monkeypatch.setenv("KHORA_CHAT_ONLY", "1")
    monkeypatch.setenv("KHORA_CHAT_ENABLED", "1")
    monkeypatch.setenv("KHORA_CHAT_API_KEY", "chat-key-" + ("c" * 48))

    main = importlib.reload(importlib.import_module("api.main"))

    class BrokenChatRuntime:
        def __init__(self):
            raise RuntimeError("postgresql://private-user:private-password@db.invalid/khora")

    import api.chat_runtime
    monkeypatch.setattr(api.chat_runtime, "NativeChatRuntime", BrokenChatRuntime)

    with caplog.at_level(logging.ERROR):
        with TestClient(main.app) as client:
            assert client.get("/health/live").status_code == 200

    assert "RuntimeError" in caplog.text
    assert "private-password" not in caplog.text
    assert "db.invalid" not in caplog.text
    assert "Traceback" not in caplog.text
