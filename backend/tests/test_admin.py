from datetime import datetime, timezone
from types import SimpleNamespace
import uuid

import httpx

from app.adapters import get_ai_provider
from app.adapters.mock import MockAIProvider
from app.api.admin import create_admin_jwt
from app.auth import create_widget_jwt
from app.config import settings
from app.db import get_db
from app.main import app
from app.models import KBChunk, Message


async def test_admin_login_valid_and_invalid():
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        ok = await client.post(
            "/api/admin/auth/login",
            json={"email": settings.ADMIN_EMAIL, "password": settings.ADMIN_PASSWORD},
        )
        assert ok.status_code == 200
        data = ok.json()
        assert data["token_type"] == "bearer"
        assert data["email"] == settings.ADMIN_EMAIL
        assert data["access_token"]

        bad = await client.post(
            "/api/admin/auth/login",
            json={"email": settings.ADMIN_EMAIL, "password": "wrong-password"},
        )
        assert bad.status_code == 401


async def test_admin_and_client_jwt_role_isolation():
    client_jwt = create_widget_jwt("cust_101", "Alice Mercer")
    admin_jwt = create_admin_jwt(settings.ADMIN_EMAIL)

    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        # Missing token -> 401
        r_missing = await client.get("/api/admin/metrics")
        assert r_missing.status_code == 401

        # Client JWT on admin endpoint -> 401
        r_client_on_admin = await client.get(
            "/api/admin/metrics",
            headers={"Authorization": f"Bearer {client_jwt}"},
        )
        assert r_client_on_admin.status_code == 401

        # Admin JWT on client endpoint -> 401
        r_admin_on_client = await client.get(
            "/api/client/history",
            headers={"Authorization": f"Bearer {admin_jwt}"},
        )
        assert r_admin_on_client.status_code == 401


async def test_admin_kb_upload_list_and_delete():
    docs: dict[uuid.UUID, dict] = {}
    chunks: list[KBChunk] = []

    class FakeSession:
        def add(self, obj):
            if isinstance(obj, KBChunk):
                chunks.append(obj)

        async def commit(self):
            pass

        async def execute(self, stmt):
            sql = str(stmt)
            if "INSERT INTO kb_documents" in sql:
                params = stmt.compile().params
                doc_id = params.get("id") or uuid.uuid4()
                docs[doc_id] = {
                    "id": doc_id,
                    "slug": params["slug"],
                    "title": params["title"],
                    "category": params["category"],
                    "product_line": params["product_line"],
                    "updated_at": datetime.now(timezone.utc),
                }
                return SimpleNamespace(scalar_one=lambda: doc_id)
            if "DELETE FROM kb_chunks" in sql:
                params = stmt.compile().params
                target_id = next(iter(params.values()), None)
                chunks[:] = [c for c in chunks if c.document_id != target_id]
                return SimpleNamespace()
            if "DELETE FROM kb_documents" in sql:
                params = stmt.compile().params
                target_id = next(iter(params.values()), None)
                docs.pop(target_id, None)
                return SimpleNamespace()
            if "FROM kb_documents LEFT OUTER JOIN kb_chunks" in sql:
                rows = [
                    SimpleNamespace(
                        id=d["id"],
                        slug=d["slug"],
                        title=d["title"],
                        category=d["category"],
                        product_line=d["product_line"],
                        updated_at=d["updated_at"],
                        chunk_count=sum(1 for c in chunks if c.document_id == d["id"]),
                    )
                    for d in docs.values()
                ]
                return SimpleNamespace(all=lambda: rows)
            if "FROM kb_documents" in sql:
                params = stmt.compile().params
                target_id = next(iter(params.values()), None)
                found = docs.get(target_id)
                return SimpleNamespace(scalar_one_or_none=lambda: found)
            return SimpleNamespace()

    async def override_get_db():
        yield FakeSession()

    app.dependency_overrides[get_db] = override_get_db
    app.dependency_overrides[get_ai_provider] = lambda: MockAIProvider()
    admin_jwt = create_admin_jwt(settings.ADMIN_EMAIL)
    headers = {"Authorization": f"Bearer {admin_jwt}"}
    transport = httpx.ASGITransport(app=app)

    try:
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
            md_content = (
                "---\ntitle: Holiday Shipping\ncategory: shipping\n---\n"
                "## Express Cutoff\nOrders placed before Dec 20 arrive by Dec 24.\n"
            ).encode("utf-8")

            upload = await client.post(
                "/api/admin/kb/upload",
                headers=headers,
                files={"file": ("holiday-shipping.md", md_content, "text/markdown")},
                data={"category": "shipping", "product_line": "general"},
            )
            assert upload.status_code == 200
            uploaded = upload.json()
            assert uploaded["slug"] == "holiday_shipping"
            assert uploaded["chunk_count"] > 0
            doc_id = uploaded["id"]

            listed = await client.get("/api/admin/kb/documents", headers=headers)
            assert listed.status_code == 200
            items = listed.json()
            assert len(items) == 1
            assert items[0]["id"] == doc_id
            assert items[0]["chunk_count"] > 0

            deleted = await client.delete(f"/api/admin/kb/documents/{doc_id}", headers=headers)
            assert deleted.status_code == 200
            assert deleted.json() == {"deleted": True, "id": doc_id}

            after_delete = await client.get("/api/admin/kb/documents", headers=headers)
            assert after_delete.status_code == 200
            assert after_delete.json() == []

            missing = await client.delete(f"/api/admin/kb/documents/{uuid.uuid4()}", headers=headers)
            assert missing.status_code == 404
    finally:
        app.dependency_overrides.clear()


async def test_admin_metrics_and_readonly_conversations():
    conv_id = uuid.uuid4()
    now = datetime(2026, 12, 1, 12, 0, 0, tzinfo=timezone.utc)
    msg1 = Message(
        id=uuid.uuid4(),
        conversation_id=conv_id,
        client_message_id=uuid.uuid4(),
        role="user",
        input_mode="voice",
        content="Where is my order?",
        citations=[],
        outcome=None,
        created_at=now,
    )
    msg2 = Message(
        id=uuid.uuid4(),
        conversation_id=conv_id,
        client_message_id=uuid.uuid4(),
        role="assistant",
        input_mode="text",
        content="Your order ORD-1042 is in transit.",
        citations=[{"doc_slug": "shipping_policy", "title": "Shipping", "section": "Tracking", "snippet": "...", "score": 0.9}],
        outcome="answered",
        created_at=now,
    )

    class FakeSession:
        async def execute(self, stmt):
            sql = str(stmt)
            if "count(conversations.id)" in sql:
                return SimpleNamespace(scalar_one=lambda: 2)
            if "count(messages.id)" in sql and "honest_refusals" in sql:
                return SimpleNamespace(
                    one=lambda: SimpleNamespace(
                        total_messages=10,
                        user_messages=5,
                        assistant_messages=5,
                        voice_messages=2,
                        honest_refusals=1,
                    )
                )
            if "count(kb_documents.id)" in sql:
                return SimpleNamespace(scalar_one=lambda: 5)
            if "count(kb_chunks.id)" in sql:
                return SimpleNamespace(scalar_one=lambda: 18)
            if "FROM conversations LEFT OUTER JOIN messages" in sql:
                return SimpleNamespace(
                    all=lambda: [
                        SimpleNamespace(
                            id=conv_id,
                            customer_id="cust_101",
                            created_at=now,
                            updated_at=now,
                            message_count=2,
                            last_message_preview="Your order ORD-1042 is in transit.",
                        )
                    ]
                )
            if "SELECT conversations.id" in sql:
                params = stmt.compile().params
                target_id = next(iter(params.values()), None)
                return SimpleNamespace(scalar_one_or_none=lambda: conv_id if target_id == conv_id else None)
            if "FROM messages" in sql:
                return SimpleNamespace(scalars=lambda: SimpleNamespace(all=lambda: [msg1, msg2]))
            return SimpleNamespace()

    async def override_get_db():
        yield FakeSession()

    app.dependency_overrides[get_db] = override_get_db
    admin_jwt = create_admin_jwt(settings.ADMIN_EMAIL)
    headers = {"Authorization": f"Bearer {admin_jwt}"}
    transport = httpx.ASGITransport(app=app)

    try:
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
            m_resp = await client.get("/api/admin/metrics", headers=headers)
            assert m_resp.status_code == 200
            assert m_resp.json() == {
                "total_conversations": 2,
                "total_messages": 10,
                "user_messages": 5,
                "assistant_messages": 5,
                "voice_messages": 2,
                "honest_refusals": 1,
                "kb_documents": 5,
                "kb_chunks": 18,
            }

            c_resp = await client.get("/api/admin/conversations", headers=headers)
            assert c_resp.status_code == 200
            convs = c_resp.json()
            assert len(convs) == 1
            assert convs[0]["id"] == str(conv_id)
            assert convs[0]["customer_id"] == "cust_101"
            assert convs[0]["message_count"] == 2

            msgs_resp = await client.get(f"/api/admin/conversations/{conv_id}/messages", headers=headers)
            assert msgs_resp.status_code == 200
            msgs = msgs_resp.json()
            assert len(msgs) == 2
            assert msgs[0]["role"] == "user"
            assert msgs[0]["input_mode"] == "voice"
            assert msgs[1]["role"] == "assistant"
            assert msgs[1]["outcome"] == "answered"

            missing_conv = await client.get(f"/api/admin/conversations/{uuid.uuid4()}/messages", headers=headers)
            assert missing_conv.status_code == 404
    finally:
        app.dependency_overrides.clear()
