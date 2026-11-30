from __future__ import annotations

from urllib.parse import parse_qs, urlsplit

import pytest

from api.migrate_openwebui import schema_scoped_database_url


def test_migrator_dsn_is_scoped_to_openwebui_schema_and_never_disables_tls():
    raw = "postgresql://migrator:pw@ep-example.neon.tech:5432/khora?sslmode=require&application_name=ocp"
    result = schema_scoped_database_url(raw)
    parsed = urlsplit(result)
    query = parse_qs(parsed.query)

    assert parsed.scheme == "postgresql"
    assert parsed.hostname == "ep-example.neon.tech"
    assert query["sslmode"] == ["verify-full"]
    assert query["options"] == ["-c search_path=khora_openwebui"]
    assert query["application_name"] == ["ocp"]
    assert query["sslrootcert"][0]


def test_local_migrator_dsn_keeps_local_ssl_disabled_but_sets_schema():
    result = schema_scoped_database_url("postgresql://migrator:pw@localhost:5432/khora")
    parsed = urlsplit(result)
    query = parse_qs(parsed.query)
    assert query["options"] == ["-c search_path=khora_openwebui"]
    assert "sslmode" not in query


@pytest.mark.parametrize("raw", [
    "",
    "https://user:pw@example.test/db",
    "postgresql:///missing-host",
    "postgresql://user@localhost",
    "postgresql://user@localhost:5432/",
])
def test_migrator_rejects_invalid_database_urls(raw):
    with pytest.raises(ValueError):
        schema_scoped_database_url(raw)
