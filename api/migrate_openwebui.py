"""One-shot, schema-scoped Open WebUI database migration runner.

Only KHORA_CHAT_MIGRATOR_DATABASE_URL is accepted. The normal runtime role is
not used for DDL. This command is an operator action and is never run at startup.
"""
from __future__ import annotations

import os
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

SCHEMA = "khora_openwebui"
LOCAL_HOSTS = {"localhost", "127.0.0.1", "::1"}


def schema_scoped_database_url(raw: str) -> str:
    if not isinstance(raw, str) or not raw.strip():
        raise ValueError("MIGRATOR_DATABASE_URL_REQUIRED")
    try:
        parsed = urlsplit(raw.strip())
        host = parsed.hostname
        database = parsed.path.strip("/")
        valid = (
            parsed.scheme in {"postgres", "postgresql"}
            and bool(host)
            and bool(database)
            and bool(parsed.username)
            and not parsed.fragment
        )
    except ValueError:
        valid = False
        parsed = None
        host = None
    if not valid or parsed is None or host is None:
        raise ValueError("MIGRATOR_DATABASE_URL_INVALID")

    query = dict(parse_qsl(parsed.query, keep_blank_values=True))
    if host not in LOCAL_HOSTS:
        query["sslmode"] = "verify-full"
        if query.get("sslrootcert", "") in {"", "system"}:
            import certifi
            query["sslrootcert"] = certifi.where()
    else:
        query.pop("sslmode", None)
        query.pop("sslrootcert", None)
    query["options"] = "-c search_path=" + SCHEMA
    return urlunsplit(parsed._replace(query=urlencode(query)))


def prepare_migration_environment(raw: str | None = None) -> None:
    source = raw if raw is not None else os.getenv("KHORA_CHAT_MIGRATOR_DATABASE_URL", "")
    os.environ["DATABASE_URL"] = schema_scoped_database_url(source)
    os.environ["DATABASE_SCHEMA"] = SCHEMA
    os.environ["ENABLE_PERSISTENT_CONFIG"] = "false"
    os.environ["ENABLE_DB_MIGRATIONS"] = "true"


def main() -> None:
    if not os.getenv("KHORA_CHAT_MIGRATOR_DATABASE_URL"):
        raise SystemExit("KHORA_CHAT_MIGRATOR_DATABASE_URL is required; no migration attempted.")
    try:
        prepare_migration_environment()
        # Open WebUI 0.12.3 runs its packaged Alembic migrations on config import
        # when ENABLE_DB_MIGRATIONS=true. Do not invoke a second migration path.
        import open_webui.config  # noqa: F401
    except Exception as exc:
        # Never print a DSN or database exception; both may contain credentials.
        raise SystemExit("Open WebUI migrations failed. Inspect sanitized runtime logs.") from None
    print("KHORA_OPENWEBUI_MIGRATIONS_APPLIED")


if __name__ == "__main__":
    main()
