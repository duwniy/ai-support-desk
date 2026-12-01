from datetime import datetime, timezone
from types import SimpleNamespace
import uuid

import httpx
import jwt

from app.adapters import get_ai_provider
from app.adapters.mock import MockAIProvider
from app.api.admin import create_admin_jwt, create_staff_jwt
from app.auth import create_widget_jwt, decode_widget_jwt
from app.config import settings
from app.db import get_db
from app.main import app
from app.models import KBChunk, Message, StaffUser, Tenant
from app.rag.retriever import HybridRetriever
from app.tenants import (
    BANK_TENANT_ID,
    CLINIC_TENANT_ID,
    SHOP_TENANT_ID,
    STAFF_SEED_SPECS,
    get_tenant_specs,
    hash_password,
)
from app.tools.domain import lookup_domain_data_from_config


def _build_seeded_staff_and_tenants() -> tuple[dict[str, Tenant], dict[str, StaffUser]]:
    pw_hash = hash_password("password123")
    tenants = {
        slug: Tenant(
            id=spec.id,
            slug=spec.slug,
            name=spec.name,
            brand_color=spec.brand_color,
            system_prompt=spec.system_prompt,
            widget_jwt_secret=spec.widget_jwt_secret,
            host_api_base_url=spec.host_api_base_url,
        )
        for slug, spec in get_tenant_specs().items()
    }
    staff_by_email = {
        s.email: StaffUser(
            id=s.id,
            tenant_id=tenants[s.tenant_slug].id,
            email=s.email,
            password_hash=pw_hash,
            role=s.role,
        )
        for s in STAFF_SEED_SPECS
    }
    return tenants, staff_by_email


async def test_staff_login_multi_tenant_and_invalid():
    tenants, staff_by_email = _build_seeded_staff_and_tenants()

    class FakeLoginSession:
        async def execute(self, stmt):
            params = stmt.compile().params
            email_val = next((str(v).lower() for v in params.values()), "")
            staff = staff_by_email.get(email_val)
            if staff is None:
                return SimpleNamespace(first=lambda: None)
            tenant = next(t for t in tenants.values() if t.id == staff.tenant_id)
            return SimpleNamespace(first=lambda: (staff, tenant))

    async def override_get_db():
        yield FakeLoginSession()

    app.dependency_overrides[get_db] = override_get_db
    transport = httpx.ASGITransport(app=app)
    try:
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
            ok = await client.post(
                "/api/admin/auth/login",
                json={"email": "admin@bank.uz", "password": "password123"},
            )
            assert ok.status_code == 200
            data = ok.json()
            assert data["token_type"] == "bearer"
            assert data["email"] == "admin@bank.uz"
            assert data["role"] == "admin"
            assert data["tenant_slug"] == "bank"
            assert data["tenant_id"] == str(BANK_TENANT_ID)

            op = await client.post(
                "/api/admin/auth/login",
                json={"email": "operator@clinic.uz", "password": "password123"},
            )
            assert op.status_code == 200
            assert op.json()["role"] == "operator"
            assert op.json()["tenant_slug"] == "clinic"

            bad = await client.post(
                "/api/admin/auth/login",
                json={"email": "admin@bank.uz", "password": "wrong-password"},
            )
            assert bad.status_code == 401
    finally:
        app.dependency_overrides.clear()


async def test_admin_and_client_jwt_role_and_tenant_secret_isolation():
    shop_client_jwt = create_widget_jwt("cust_101", "Alice Mercer", tenant_slug="shop")
    bank_client_jwt = create_widget_jwt("bank_cust_1", "Азиз Рахимов", tenant_slug="bank")
    admin_jwt = create_admin_jwt("admin@shop.uz")

    # Verified bank client context
    bank_ctx = decode_widget_jwt(bank_client_jwt)
    assert bank_ctx.tenant_id == BANK_TENANT_ID
    assert bank_ctx.tenant_slug == "bank"
    assert bank_ctx.customer_id == "bank_cust_1"

    # Forged token signed with SHOP secret claiming tenant_slug='bank' MUST fail verification
    forged_bank_jwt = jwt.encode(
        {
            "sub": "bank_cust_1",
            "customer_id": "bank_cust_1",
            "tenant_slug": "bank",
            "tenant_id": str(BANK_TENANT_ID),
        },
        settings.WIDGET_JWT_SECRET,
        algorithm="HS256",
    )

    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        assert (await client.get("/api/admin/metrics")).status_code == 401
        assert (
            await client.get("/api/admin/metrics", headers={"Authorization": f"Bearer {shop_client_jwt}"})
        ).status_code == 401
        assert (
            await client.get("/api/client/history", headers={"Authorization": f"Bearer {admin_jwt}"})
        ).status_code == 401
        assert (
            await client.get("/api/client/history", headers={"Authorization": f"Bearer {forged_bank_jwt}"})
        ).status_code == 401


async def test_operator_rbac_forbids_kb_upload_and_delete():
    operator_jwt = create_staff_jwt(
        staff_id=uuid.UUID("00000000-0000-0000-0000-000000000202"),
        email="operator@shop.uz",
        role="operator",
        tenant_id=SHOP_TENANT_ID,
        tenant_slug="shop",
        tenant_name="Demo Shop",
    )
    headers = {"Authorization": f"Bearer {operator_jwt}"}
    transport = httpx.ASGITransport(app=app)

    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        upload_resp = await client.post(
            "/api/admin/kb/upload",
            headers=headers,
            files={"file": ("doc.md", b"# Policy\nBody", "text/markdown")},
        )
        assert upload_resp.status_code == 403

        del_resp = await client.delete(f"/api/admin/kb/documents/{uuid.uuid4()}", headers=headers)
        assert del_resp.status_code == 403


async def test_admin_kb_upload_list_delete_and_cross_tenant_isolation():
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
            params = stmt.compile().params
            if "INSERT INTO kb_documents" in sql:
                doc_id = params.get("id") or uuid.uuid4()
                docs[doc_id] = {
                    "id": doc_id,
                    "tenant_id": params["tenant_id"],
                    "slug": params["slug"],
                    "title": params["title"],
                    "category": params["category"],
                    "product_line": params["product_line"],
                    "updated_at": datetime.now(timezone.utc),
                }
                return SimpleNamespace(scalar_one=lambda: doc_id)
            if "DELETE FROM kb_chunks" in sql:
                target_doc_id = params.get("document_id_1")
                target_tid = params.get("tenant_id_1")
                chunks[:] = [
                    c for c in chunks if not (c.document_id == target_doc_id and c.tenant_id == target_tid)
                ]
                return SimpleNamespace()
            if "DELETE FROM kb_documents" in sql:
                target_doc_id = params.get("id_1")
                target_tid = params.get("tenant_id_1")
                existing = docs.get(target_doc_id)
                if existing and existing["tenant_id"] == target_tid:
                    docs.pop(target_doc_id, None)
                return SimpleNamespace()
            if "FROM kb_documents LEFT OUTER JOIN kb_chunks" in sql:
                filter_tid = next((v for k, v in params.items() if "tenant_id" in k), None)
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
                    if d["tenant_id"] == filter_tid
                ]
                return SimpleNamespace(all=lambda: rows)
            if "FROM kb_documents" in sql:
                target_doc_id = params.get("id_1")
                target_tid = params.get("tenant_id_1")
                found = docs.get(target_doc_id)
                if found and found["tenant_id"] == target_tid:
                    return SimpleNamespace(scalar_one_or_none=lambda: found)
                return SimpleNamespace(scalar_one_or_none=lambda: None)
            return SimpleNamespace()

    async def override_get_db():
        yield FakeSession()

    app.dependency_overrides[get_db] = override_get_db
    app.dependency_overrides[get_ai_provider] = lambda: MockAIProvider()

    shop_admin_headers = {
        "Authorization": f"Bearer {create_admin_jwt('admin@shop.uz', tenant_id=SHOP_TENANT_ID, tenant_slug='shop')}"
    }
    bank_admin_headers = {
        "Authorization": f"Bearer {create_admin_jwt('admin@bank.uz', tenant_id=BANK_TENANT_ID, tenant_slug='bank', tenant_name='Demo Bank')}"
    }
    transport = httpx.ASGITransport(app=app)

    try:
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
            md_content = (
                "---\ntitle: Holiday Shipping\ncategory: shipping\n---\n"
                "## Express Cutoff\nOrders placed before Dec 20 arrive by Dec 24.\n"
            ).encode("utf-8")

            upload = await client.post(
                "/api/admin/kb/upload",
                headers=shop_admin_headers,
                files={"file": ("holiday-shipping.md", md_content, "text/markdown")},
                data={"category": "shipping", "product_line": "general"},
            )
            assert upload.status_code == 200
            doc_id = upload.json()["id"]

            # Shop admin sees it
            shop_list = await client.get("/api/admin/kb/documents", headers=shop_admin_headers)
            assert len(shop_list.json()) == 1

            # Bank admin CANNOT see or delete Shop's KB doc!
            bank_list = await client.get("/api/admin/kb/documents", headers=bank_admin_headers)
            assert bank_list.status_code == 200
            assert bank_list.json() == []

            cross_del = await client.delete(f"/api/admin/kb/documents/{doc_id}", headers=bank_admin_headers)
            assert cross_del.status_code == 404

            # Shop admin deletes it cleanly
            deleted = await client.delete(f"/api/admin/kb/documents/{doc_id}", headers=shop_admin_headers)
            assert deleted.status_code == 200
            assert deleted.json() == {"deleted": True, "id": doc_id}
    finally:
        app.dependency_overrides.clear()


async def test_cross_tenant_rag_and_conversation_isolation():
    shop_doc = SimpleNamespace(slug="shipping_policy", title="Shipping Policy", tenant_id=SHOP_TENANT_ID)
    bank_doc = SimpleNamespace(slug="cards_and_tariffs", title="Карты и тарифы", tenant_id=BANK_TENANT_ID)

    shop_chunk = SimpleNamespace(
        id=uuid.uuid4(),
        tenant_id=SHOP_TENANT_ID,
        content="[Shipping Policy — Domestic] Free shipping over 75 dollars.",
        chunk_metadata={"doc_slug": "shipping_policy", "title": "Shipping Policy", "section": "Domestic"},
    )
    bank_chunk = SimpleNamespace(
        id=uuid.uuid4(),
        tenant_id=BANK_TENANT_ID,
        content="[Карты и тарифы — Выпуск] Карта Humo выпускается бесплатно.",
        chunk_metadata={"doc_slug": "cards_and_tariffs", "title": "Карты и тарифы", "section": "Выпуск"},
    )
    all_rows = [(shop_chunk, shop_doc), (bank_chunk, bank_doc)]

    class TenantFilteringRAGSession:
        async def execute(self, stmt):
            sql = str(stmt)
            assert "kb_chunks.tenant_id =" in sql
            assert "kb_documents.tenant_id =" in sql
            params = stmt.compile().params
            tid = next((v for k, v in params.items() if "tenant_id" in k), None)
            if isinstance(tid, str):
                tid = uuid.UUID(tid)
            filtered = [(c, d) for (c, d) in all_rows if c.tenant_id == tid and d.tenant_id == tid]
            return SimpleNamespace(all=lambda: filtered)

    retriever = HybridRetriever(MockAIProvider())
    bank_results = await retriever.retrieve(
        TenantFilteringRAGSession(),
        "shipping policy карты humo",
        tenant_id=BANK_TENANT_ID,
    )
    assert len(bank_results) == 1
    assert bank_results[0].doc_slug == "cards_and_tariffs"
    assert all(r.doc_slug != "shipping_policy" for r in bank_results)


async def test_admin_metrics_conversations_and_host_domain_endpoints():
    shop_conv_id = uuid.uuid4()
    now = datetime(2026, 12, 1, 12, 0, 0, tzinfo=timezone.utc)
    msg1 = Message(
        id=uuid.uuid4(),
        conversation_id=shop_conv_id,
        client_message_id=uuid.uuid4(),
        role="user",
        input_mode="voice",
        content="Where is my order?",
        citations=[],
        outcome=None,
        created_at=now,
    )

    class FakeSession:
        async def execute(self, stmt):
            sql = str(stmt)
            params = stmt.compile().params
            tid = next((v for k, v in params.items() if "tenant_id" in k), None)
            if "FROM tenants" in sql:
                return SimpleNamespace(scalar_one_or_none=lambda: None)
            if "count(conversations.id)" in sql:
                return SimpleNamespace(scalar_one=lambda: 1 if tid == SHOP_TENANT_ID else 0)
            if "count(messages.id)" in sql and "honest_refusals" in sql:
                if tid == SHOP_TENANT_ID:
                    return SimpleNamespace(
                        one=lambda: SimpleNamespace(
                            total_messages=2,
                            user_messages=1,
                            assistant_messages=1,
                            voice_messages=1,
                            honest_refusals=0,
                        )
                    )
                return SimpleNamespace(
                    one=lambda: SimpleNamespace(
                        total_messages=0,
                        user_messages=0,
                        assistant_messages=0,
                        voice_messages=0,
                        honest_refusals=0,
                    )
                )
            if "count(kb_documents.id)" in sql:
                return SimpleNamespace(scalar_one=lambda: 9 if tid == SHOP_TENANT_ID else 4)
            if "count(kb_chunks.id)" in sql:
                return SimpleNamespace(scalar_one=lambda: 35 if tid == SHOP_TENANT_ID else 12)
            if "FROM conversations LEFT OUTER JOIN messages" in sql:
                if tid != SHOP_TENANT_ID:
                    return SimpleNamespace(all=lambda: [])
                return SimpleNamespace(
                    all=lambda: [
                        SimpleNamespace(
                            id=shop_conv_id,
                            customer_id="cust_101",
                            control_mode="ai",
                            assigned_operator_id=None,
                            created_at=now,
                            updated_at=now,
                            message_count=1,
                            last_message_preview="Where is my order?",
                        )
                    ]
                )
            if "SELECT conversations.id" in sql:
                target_cid = params.get("id_1")
                if target_cid == shop_conv_id and tid == SHOP_TENANT_ID:
                    return SimpleNamespace(scalar_one_or_none=lambda: shop_conv_id)
                return SimpleNamespace(scalar_one_or_none=lambda: None)
            if "FROM messages" in sql:
                return SimpleNamespace(scalars=lambda: SimpleNamespace(all=lambda: [msg1]))
            return SimpleNamespace()

    async def override_get_db():
        yield FakeSession()

    app.dependency_overrides[get_db] = override_get_db
    shop_headers = {
        "Authorization": f"Bearer {create_admin_jwt('admin@shop.uz', tenant_id=SHOP_TENANT_ID, tenant_slug='shop')}"
    }
    bank_headers = {
        "Authorization": f"Bearer {create_admin_jwt('admin@bank.uz', tenant_id=BANK_TENANT_ID, tenant_slug='bank', tenant_name='Demo Bank')}"
    }
    transport = httpx.ASGITransport(app=app)

    try:
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
            # Public tenant theming endpoint
            tc = await client.get("/api/client/tenant-config", params={"tenant": "bank"})
            assert tc.status_code == 200
            assert tc.json() == {"slug": "bank", "name": "Demo Bank", "brand_color": "#0F766E"}

            # Bank admin cannot see Shop conversations or messages
            bank_convs = await client.get("/api/admin/conversations", headers=bank_headers)
            assert bank_convs.status_code == 200
            assert bank_convs.json() == []

            cross_msgs = await client.get(
                f"/api/admin/conversations/{shop_conv_id}/messages", headers=bank_headers
            )
            assert cross_msgs.status_code == 404

            # Shop admin sees Shop conversations & metrics
            shop_convs = await client.get("/api/admin/conversations", headers=shop_headers)
            assert len(shop_convs.json()) == 1
            assert shop_convs.json()[0]["control_mode"] == "ai"

            # Host Bank & Clinic domain tools routed strictly by tenant_slug
            bank_data = await lookup_domain_data_from_config(
                {"configurable": {"customer_id": "bank_cust_1", "tenant_slug": "bank"}},
                transport=transport,
            )
            assert bank_data["customer_id"] == "bank_cust_1"
            assert len(bank_data["cards"]) == 2

            clinic_data = await lookup_domain_data_from_config(
                {"configurable": {"customer_id": "clinic_cust_1", "tenant_slug": "clinic"}},
                transport=transport,
            )
            assert clinic_data["customer_id"] == "clinic_cust_1"
            assert len(clinic_data["upcoming_appointments"]) == 2
    finally:
        app.dependency_overrides.clear()
