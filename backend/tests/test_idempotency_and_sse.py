import asyncio
from types import SimpleNamespace
import uuid
from unittest.mock import AsyncMock

import httpx
import pytest

from app.auth import create_widget_jwt
from app.db import get_db
from app.main import app
from app.models import Conversation, EventLog
from app.sse import SSEBroadcaster, SSEEvent


class _FakeResult:
    def __init__(self, scalar=None, scalars_list=None):
        self._scalar = scalar
        self._scalars_list = scalars_list or []

    def scalar_one(self):
        return self._scalar

    def scalar_one_or_none(self):
        return self._scalar

    def scalars(self):
        return self

    def all(self):
        return self._scalars_list


async def test_post_message_uuid_idempotency(monkeypatch: pytest.MonkeyPatch):
    conv_id = uuid.uuid4()
    conv = Conversation(id=conv_id, customer_id="cust_101", customer_name="Alice Mercer", status="active")
    existing_user_msg_id = uuid.uuid4()
    existing_assistant_msg_id = uuid.uuid4()
    client_msg_id = uuid.uuid4()

    call_count = {"insert": 0}

    class FakeSession:
        def add(self, obj):
            pass

        async def commit(self):
            pass

        async def rollback(self):
            pass

        async def execute(self, stmt):
            sql_str = str(stmt)
            if "INSERT INTO conversations" in sql_str:
                return _FakeResult(scalar=conv_id)
            if "FROM conversations" in sql_str:
                return _FakeResult(scalar=conv)
            if "INSERT INTO messages" in sql_str:
                call_count["insert"] += 1
                if call_count["insert"] == 1:
                    return _FakeResult(scalar=existing_user_msg_id)
                return _FakeResult(scalar=None)
            if "FROM messages" in sql_str:
                if "messages.role =" in sql_str or "messages.role=" in sql_str:
                    return _FakeResult(scalar=existing_assistant_msg_id)
                return _FakeResult(
                    scalar=SimpleNamespace(
                        id=existing_user_msg_id,
                        created_at=SimpleNamespace(),
                    )
                )
            return _FakeResult()

    async def override_get_db():
        yield FakeSession()

    monkeypatch.setattr("app.routes.client.sse_broadcaster.emit_event", AsyncMock())
    app.dependency_overrides[get_db] = override_get_db
    app.state.support_graph = None

    token = create_widget_jwt("cust_101", "Alice Mercer")
    transport = httpx.ASGITransport(app=app)
    try:
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
            r1 = await client.post(
                "/api/client/messages",
                json={"client_message_id": str(client_msg_id), "text": "Hello"},
                headers={"Authorization": f"Bearer {token}"},
            )
            assert r1.status_code == 202
            assert r1.json()["status"] == "accepted"

            r2 = await client.post(
                "/api/client/messages",
                json={"client_message_id": str(client_msg_id), "text": "Hello"},
                headers={"Authorization": f"Bearer {token}"},
            )
            assert r2.status_code == 200
            assert r2.json()["status"] == "duplicate"
            assert r2.json()["user_message_id"] == str(existing_user_msg_id)
    finally:
        app.dependency_overrides.clear()


async def test_sse_last_event_id_replay_and_heartbeat():
    conv_id = uuid.uuid4()
    broadcaster = SSEBroadcaster()

    replayed_rows = [
        EventLog(id=2, conversation_id=conv_id, event_type="token", payload={"delta": "Hello "}),
        EventLog(id=3, conversation_id=conv_id, event_type="token", payload={"delta": "world"}),
    ]

    class FakeSession:
        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            pass

        async def execute(self, stmt):
            return _FakeResult(scalars_list=replayed_rows)

    gen = broadcaster.stream_events(
        conversation_id=conv_id,
        last_event_id=1,
        session_factory=lambda: FakeSession(),
        heartbeat_seconds=0.05,
    )

    connected = await anext(gen)
    assert connected == ": connected\n\n"
    frame1 = await anext(gen)
    frame2 = await anext(gen)
    assert "id: 2\nevent: token\n" in frame1
    assert "id: 3\nevent: token\n" in frame2

    # Duplicate id <= 3 should be ignored; id=4 should be delivered; timeout yields heartbeat
    broadcaster.publish(conv_id, SSEEvent(id=3, event_type="token", payload={"delta": "dup"}))
    broadcaster.publish(conv_id, SSEEvent(id=4, event_type="message_done", payload={"outcome": "answered"}))

    frame3 = await anext(gen)
    assert "id: 4\nevent: message_done\n" in frame3

    heartbeat = await anext(gen)
    assert heartbeat == ": heartbeat\n\n"
    await gen.aclose()


async def test_history_returns_latest_messages_when_exceeding_limit():
    from datetime import datetime, timedelta, timezone

    from app.models import Message
    from app.routes.client import HISTORY_LIMIT

    conv_id = uuid.uuid4()
    conv = Conversation(id=conv_id, customer_id="cust_101", customer_name="Alice Mercer", status="active")
    base_time = datetime(2026, 12, 1, 10, 0, 0, tzinfo=timezone.utc)
    all_messages = [
        Message(
            id=uuid.uuid4(),
            conversation_id=conv_id,
            client_message_id=uuid.uuid4(),
            role="user" if i % 2 == 0 else "assistant",
            input_mode="text",
            content=f"msg-{i}",
            citations=[],
            created_at=base_time + timedelta(seconds=i),
        )
        for i in range(HISTORY_LIMIT + 5)
    ]

    captured_sql: list[str] = []

    class FakeSession:
        async def commit(self):
            pass

        async def execute(self, stmt):
            sql_str = str(stmt)
            if "INSERT INTO conversations" in sql_str:
                return _FakeResult(scalar=conv_id)
            if "FROM conversations" in sql_str:
                return _FakeResult(scalar=conv)
            if "FROM messages" in sql_str:
                captured_sql.append(sql_str)
                # Simulate ORDER BY created_at DESC, id DESC LIMIT HISTORY_LIMIT
                desc_slice = list(reversed(all_messages))[:HISTORY_LIMIT]
                return _FakeResult(scalars_list=desc_slice)
            return _FakeResult()

    async def override_get_db():
        yield FakeSession()

    app.dependency_overrides[get_db] = override_get_db
    token = create_widget_jwt("cust_101", "Alice Mercer")
    transport = httpx.ASGITransport(app=app)
    try:
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
            resp = await client.get("/api/client/history", headers={"Authorization": f"Bearer {token}"})
            assert resp.status_code == 200
            msgs = resp.json()["messages"]
            assert len(msgs) == HISTORY_LIMIT
            assert "messages.created_at DESC" in captured_sql[0]
            assert "messages.id DESC" in captured_sql[0]
            # Returned chronologically (oldest of latest window -> newest)
            assert msgs[0]["content"] == "msg-5"
            assert msgs[-1]["content"] == f"msg-{HISTORY_LIMIT + 4}"
    finally:
        app.dependency_overrides.clear()
