from __future__ import annotations

import os
from urllib.parse import parse_qs, urlsplit

from api.migrate_openwebui import prepare_migration_environment


def test_migration_environment_selects_schema_and_never_changes_runtime_dsn(monkeypatch):
    raw = "postgresql://migrator:pw@ep-example.neon.tech:5432/khora"
    monkeypatch.setenv("KHORA_CHAT_MIGRATOR_DATABASE_URL", raw)
    monkeypatch.setenv("KHORA_CHAT_WEBUI_DATABASE_URL", "postgresql://runtime:pw@ep-runtime.neon.tech:5432/khora")
    prepare_migration_environment()

    parsed = urlsplit(os.environ["DATABASE_URL"])
    query = parse_qs(parsed.query)
    assert query["options"] == ["-c search_path=khora_openwebui"]
    assert query["sslmode"] == ["verify-full"]
    assert os.environ["DATABASE_SCHEMA"] == "khora_openwebui"
    assert os.environ["ENABLE_DB_MIGRATIONS"] == "true"
    assert os.environ["ENABLE_PERSISTENT_CONFIG"] == "false"
    assert os.environ["KHORA_CHAT_WEBUI_DATABASE_URL"].endswith("ep-runtime.neon.tech:5432/khora")
