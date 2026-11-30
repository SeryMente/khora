from __future__ import annotations

import asyncio
import time

from api.chat_security import ChatIdentityGuard, signature

KEY = "test-key-" + ("k" * 48)
ORIGIN = "https://khora-web.vercel.app"
SUBJECT = "a" * 64 + "@khora.invalid"


async def invoke(guard, *, method="GET", path="/api/v1/chats", query=b"", body=b"", headers=None):
    captured = []
    messages = [{"type": "http.request", "body": body, "more_body": False}]

    async def receive():
        if messages:
            return messages.pop(0)
        return {"type": "http.disconnect"}

    async def send(message):
        captured.append(message)

    scope = {
        "type": "http",
        "asgi": {"version": "3.0"},
        "http_version": "1.1",
        "method": method,
        "scheme": "https",
        "path": path,
        "raw_path": path.encode(),
        "root_path": "/khora-chat",
        "query_string": query,
        "headers": [(k.lower().encode(), v.encode()) for k, v in (headers or {}).items()],
        "server": ("khora-zy70.onrender.com", 443),
        "client": ("127.0.0.1", 12345),
    }
    await guard(scope, receive, send)
    return captured


def signed_headers(method, path, query=b"", body=b"", *, timestamp=None, nonce=None, origin=ORIGIN):
    timestamp = str(timestamp or int(time.time()))
    nonce = nonce or "11111111-2222-4333-8444-555555555555"
    path_query = "/khora-chat" + path + (("?" + query.decode()) if query else "")
    mac = signature(KEY, method, path_query, SUBJECT, timestamp, nonce, origin, body)
    return {
        "x-khora-key": KEY,
        "x-khora-chat-subject": SUBJECT,
        "x-khora-chat-origin": origin,
        "x-khora-chat-timestamp": timestamp,
        "x-khora-chat-nonce": nonce,
        "x-khora-chat-signature": mac,
        "origin": origin,
    }


def status(messages):
    return next(message["status"] for message in messages if message["type"] == "http.response.start")


def test_unsigned_direct_render_access_is_rejected():
    async def app(scope, receive, send):
        await send({"type": "http.response.start", "status": 200, "headers": []})
        await send({"type": "http.response.body", "body": b"ok"})

    guard = ChatIdentityGuard(app, key=KEY, allowed_origin=ORIGIN)
    messages = asyncio.run(invoke(guard))
    assert status(messages) == 401


def test_valid_signature_is_accepted_once_and_binds_origin_body_and_path():
    seen = {}

    async def app(scope, receive, send):
        seen["scope"] = scope
        await send({"type": "http.response.start", "status": 200, "headers": []})
        await send({"type": "http.response.body", "body": b"ok"})

    guard = ChatIdentityGuard(app, key=KEY, allowed_origin=ORIGIN)
    body = b'{"messages":[]}'
    headers = signed_headers("POST", "/api/v1/chats", b"sort=recent", body)
    first = asyncio.run(invoke(guard, method="POST", query=b"sort=recent", body=body, headers=headers))
    assert status(first) == 200
    forwarded = dict(seen["scope"]["headers"])
    assert forwarded[b"x-khora-chat-email"] == SUBJECT.encode()
    assert forwarded[b"x-khora-chat-role"] == b"user"
    assert b"cookie" not in forwarded
    assert b"x-forwarded-user" not in forwarded


def test_signature_nonce_cannot_be_replayed():
    async def app(scope, receive, send):
        await send({"type": "http.response.start", "status": 200, "headers": []})
        await send({"type": "http.response.body", "body": b"ok"})

    guard = ChatIdentityGuard(app, key=KEY, allowed_origin=ORIGIN)
    headers = signed_headers("GET", "/api/v1/chats")
    first = asyncio.run(invoke(guard, headers=headers))
    second = asyncio.run(invoke(guard, headers=headers))
    assert status(first) == 200
    assert status(second) == 401


def test_stale_or_altered_signature_is_rejected():
    async def app(scope, receive, send):
        await send({"type": "http.response.start", "status": 200, "headers": []})
        await send({"type": "http.response.body", "body": b"ok"})

    guard = ChatIdentityGuard(app, key=KEY, allowed_origin=ORIGIN)
    stale = signed_headers("GET", "/api/v1/chats", timestamp=int(time.time()) - 120)
    altered = signed_headers("POST", "/api/v1/chats", body=b"original")
    assert status(asyncio.run(invoke(guard, headers=stale))) == 401
    assert status(asyncio.run(invoke(guard, method="POST", body=b"tampered", headers=altered))) == 401


def test_wrong_origin_and_duplicate_authority_headers_are_rejected():
    async def app(scope, receive, send):
        await send({"type": "http.response.start", "status": 200, "headers": []})
        await send({"type": "http.response.body", "body": b"ok"})

    guard = ChatIdentityGuard(app, key=KEY, allowed_origin=ORIGIN)
    wrong = signed_headers("GET", "/api/v1/chats", origin="https://evil.test")
    assert status(asyncio.run(invoke(guard, headers=wrong))) == 401

    headers = signed_headers("GET", "/api/v1/chats")
    headers["x-khora-key"] = "another"
    assert status(asyncio.run(invoke(guard, headers=headers))) == 401


def test_socket_io_rejects_websocket_upgrade_and_non_polling_transport():
    async def app(scope, receive, send):
        await send({"type": "http.response.start", "status": 200, "headers": []})
        await send({"type": "http.response.body", "body": b"ok"})

    guard = ChatIdentityGuard(app, key=KEY, allowed_origin=ORIGIN)
    headers = signed_headers("GET", "/ws/socket.io", b"EIO=3&transport=polling")
    rejected = asyncio.run(invoke(
        guard, method="GET", path="/ws/socket.io",
        query=b"EIO=3&transport=polling", headers=headers,
    ))
    assert status(rejected) == 403
