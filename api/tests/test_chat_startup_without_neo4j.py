from __future__ import annotations

import importlib
import sys

from fastapi.testclient import TestClient


def test_service_lifespan_survives_missing_neo4j_and_chat_isolated(monkeypatch):
    for name in ("NEO4J_URI", "NEO4J_USER", "NEO4J_PASSWORD"):
        monkeypatch.delenv(name, raising=False)
    monkeypatch.setenv("KHORA_CHAT_ENABLED", "1")
    monkeypatch.setenv("KHORA_API_KEY", "test-key-" + ("k" * 48))

    main = importlib.import_module("api.main")
    main = importlib.reload(main)

    with TestClient(main.app) as client:
        live = client.get("/health/live")
        assert live.status_code == 200
        assert live.json() == {"ok": True}
        graph = client.get("/health/graph", headers={"X-Khora-Key": "test-key-" + ("k" * 48)})
        assert graph.status_code == 503
        direct_chat = client.get("/khora-chat/api/version")
        assert direct_chat.status_code == 401


def test_chat_only_service_rejects_every_non_chat_api_path(monkeypatch):
    for name in ("NEO4J_URI", "NEO4J_USER", "NEO4J_PASSWORD", "KHORA_API_KEY"):
        monkeypatch.delenv(name, raising=False)
    monkeypatch.setenv("KHORA_CHAT_ONLY", "1")
    monkeypatch.setenv("KHORA_CHAT_ENABLED", "1")
    monkeypatch.setenv("KHORA_CHAT_API_KEY", "chat-key-" + ("c" * 48))

    main = importlib.reload(importlib.import_module("api.main"))
    with TestClient(main.app) as client:
        assert client.get("/health/live").status_code == 200
        unrelated = client.get("/api/v1/ingesta")
        assert unrelated.status_code == 404
        chat = client.get("/khora-chat/api/version", headers={
            "X-Khora-Key": "chat-key-" + ("c" * 48),
        })
        assert chat.status_code == 503
