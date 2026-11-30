from __future__ import annotations

import asyncio
import json

from api.chat_polling import NativePollingGate


def test_polling_requires_transport_protocol_and_bounded_session_identity():
    async def resolve(_token):
        return None

    gate = NativePollingGate(resolve, limit=1, ttl=30)
    base = {"type": "http", "method": "GET", "query_string": b"EIO=4&transport=polling"}
    assert asyncio.run(gate.authorize(base, "subject-a", b"")) is True
    assert len(gate.sessions) == 0  # handshake is registered only after native response
    bad = {**base, "query_string": b"EIO=3&transport=polling"}
    assert asyncio.run(gate.authorize(bad, "subject-a", b"")) is False
    websocket = {**base, "query_string": b"EIO=4&transport=websocket"}
    assert asyncio.run(gate.authorize(websocket, "subject-a", b"")) is False


def test_polling_rejects_unknown_or_cross_subject_sessions():
    async def resolve(_token):
        return None

    gate = NativePollingGate(resolve, ttl=30)
    gate.sessions["session-a"] = ("subject-a", 9999999999)
    good = {"type": "http", "method": "GET", "query_string": b"EIO=4&transport=polling&sid=session-a"}
    wrong = {"type": "http", "method": "GET", "query_string": b"EIO=4&transport=polling&sid=session-b"}
    assert asyncio.run(gate.authorize(good, "subject-a", b"")) is True
    assert asyncio.run(gate.authorize(good, "subject-b", b"")) is False
    assert asyncio.run(gate.authorize(wrong, "subject-a", b"")) is False


def test_polling_post_accepts_only_known_event_packets():
    async def resolve(_token):
        return None

    gate = NativePollingGate(resolve, ttl=30)
    gate.sessions["session-a"] = ("subject-a", 9999999999)
    scope = {"type": "http", "method": "POST", "query_string": b"EIO=4&transport=polling&sid=session-a"}
    good = "42[\"heartbeat\",{}]"
    bad = "42[\"admin\",{}]"
    assert asyncio.run(gate.authorize(scope, "subject-a", good.encode())) is True
    assert asyncio.run(gate.authorize(scope, "subject-a", bad.encode())) is False
