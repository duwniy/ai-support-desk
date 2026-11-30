import httpx
import pytest

from app.auth import create_widget_jwt, decode_widget_jwt
from app.config import settings
from app.main import app
from app.tools.orders import lookup_orders_from_config


def test_jwt_roundtrip_and_invalid_tokens():
    token = create_widget_jwt("cust_101", "Alice Mercer")
    ctx = decode_widget_jwt(token)
    assert ctx.customer_id == "cust_101"
    assert ctx.customer_name == "Alice Mercer"

    expired = create_widget_jwt("cust_101", "Alice Mercer", ttl_seconds=-10)
    with pytest.raises(Exception) as exc_info:
        decode_widget_jwt(expired)
    assert exc_info.value.status_code == 401

    with pytest.raises(Exception) as exc_info2:
        decode_widget_jwt("tampered.token.value")
    assert exc_info2.value.status_code == 401


async def test_demo_host_token_and_order_isolation():
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        # Valid token
        resp = await client.post("/api/host/token", json={"customer_id": "cust_101", "invalid": False})
        assert resp.status_code == 200
        data = resp.json()
        assert data["customer"]["id"] == "cust_101"
        assert decode_widget_jwt(data["token"]).customer_id == "cust_101"

        # Invalid token flag
        bad_resp = await client.post("/api/host/token", json={"customer_id": "cust_101", "invalid": True})
        assert bad_resp.status_code == 200
        bad_token = bad_resp.json()["token"]
        hist_resp = await client.get("/api/client/history", headers={"Authorization": f"Bearer {bad_token}"})
        assert hist_resp.status_code == 401

        # Missing service key -> 401
        no_key = await client.get("/api/host/orders", params={"customer_id": "cust_101"})
        assert no_key.status_code == 401

        # cust_101 can read ORD-1042 but NOT cust_102's ORD-2001
        ok_order = await client.get(
            "/api/host/orders/ORD-1042",
            params={"customer_id": "cust_101"},
            headers={"X-Host-Service-Key": settings.HOST_SERVICE_KEY},
        )
        assert ok_order.status_code == 200
        assert ok_order.json()["order_id"] == "ORD-1042"

        cross_order = await client.get(
            "/api/host/orders/ORD-2001",
            params={"customer_id": "cust_101"},
            headers={"X-Host-Service-Key": settings.HOST_SERVICE_KEY},
        )
        assert cross_order.status_code == 404


async def test_tool_customer_id_strictly_from_config():
    transport = httpx.ASGITransport(app=app)
    with pytest.raises(ValueError):
        await lookup_orders_from_config({"configurable": {}}, order_id="ORD-1042", transport=transport)

    # cust_101 cannot look up cust_102's order even if order_id='ORD-2001' is passed
    result = await lookup_orders_from_config(
        {"configurable": {"customer_id": "cust_101"}},
        order_id="ORD-2001",
        transport=transport,
    )
    assert result["found"] is False

    own_result = await lookup_orders_from_config(
        {"configurable": {"customer_id": "cust_101"}},
        order_id="ORD-1042",
        transport=transport,
    )
    assert own_result["found"] is True
    assert own_result["order"]["order_id"] == "ORD-1042"
