from typing import Any

import httpx
from langchain_core.runnables import RunnableConfig
from pydantic import BaseModel, Field

from app.config import settings


class OrderLookupInput(BaseModel):
    """Strict input validation for read-only order lookup tools."""

    order_id: str | None = Field(default=None, min_length=1, max_length=64)


def extract_customer_id(config: RunnableConfig) -> str:
    """Extract customer_id strictly from RunnableConfig['configurable'], never from LLM args."""
    configurable = config.get("configurable", {})
    customer_id = configurable.get("customer_id")
    if not isinstance(customer_id, str) or not customer_id.strip():
        raise ValueError("Missing customer_id in RunnableConfig")
    return customer_id.strip()


async def get_customer_orders(
    customer_id: str,
    transport: httpx.AsyncBaseTransport | None = None,
) -> dict[str, Any]:
    """Fetch all orders belonging to customer_id from the Demo Host API."""
    base_url = settings.HOST_ORDERS_API_URL.rstrip("/")
    async with httpx.AsyncClient(timeout=5.0, transport=transport) as client:
        response = await client.get(
            f"{base_url}/api/host/orders",
            params={"customer_id": customer_id},
            headers={"X-Host-Service-Key": settings.HOST_SERVICE_KEY},
        )
        response.raise_for_status()
        return response.json()


async def get_order_by_id(
    customer_id: str,
    order_id: str,
    transport: httpx.AsyncBaseTransport | None = None,
) -> dict[str, Any]:
    """Fetch a single order by order_id scoped strictly to customer_id."""
    validated = OrderLookupInput(order_id=order_id)
    base_url = settings.HOST_ORDERS_API_URL.rstrip("/")
    async with httpx.AsyncClient(timeout=5.0, transport=transport) as client:
        response = await client.get(
            f"{base_url}/api/host/orders/{validated.order_id}",
            params={"customer_id": customer_id},
            headers={"X-Host-Service-Key": settings.HOST_SERVICE_KEY},
        )
        if response.status_code == 404:
            return {
                "found": False,
                "order_id": validated.order_id,
                "reason": "Order not found for current customer",
            }
        response.raise_for_status()
        return {"found": True, "order": response.json()}


async def lookup_orders_from_config(
    config: RunnableConfig,
    order_id: str | None = None,
    transport: httpx.AsyncBaseTransport | None = None,
) -> dict[str, Any]:
    """Read-only order tool entry point enforcing customer_id from RunnableConfig."""
    customer_id = extract_customer_id(config)
    if order_id:
        return await get_order_by_id(customer_id=customer_id, order_id=order_id, transport=transport)
    return await get_customer_orders(customer_id=customer_id, transport=transport)
