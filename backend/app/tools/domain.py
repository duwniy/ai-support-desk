from typing import Any

import httpx
from langchain_core.runnables import RunnableConfig

from app.config import settings
from app.tools.orders import extract_customer_id, lookup_orders_from_config


def extract_tenant_slug(config: RunnableConfig) -> str:
    """Extract tenant_slug from RunnableConfig['configurable'], defaulting to 'shop'."""
    configurable = config.get("configurable", {})
    slug = configurable.get("tenant_slug")
    if isinstance(slug, str) and slug.strip():
        return slug.strip().lower()
    return "shop"


async def get_bank_accounts(
    customer_id: str,
    transport: httpx.AsyncBaseTransport | None = None,
) -> dict[str, Any]:
    """Read-only Demo Bank tool fetching cards, balances, deposits, and recent transactions."""
    base_url = settings.HOST_ORDERS_API_URL.rstrip("/")
    async with httpx.AsyncClient(timeout=5.0, transport=transport) as client:
        response = await client.get(
            f"{base_url}/api/host/bank/accounts",
            params={"customer_id": customer_id},
            headers={"X-Host-Service-Key": settings.HOST_SERVICE_KEY},
        )
        response.raise_for_status()
        return response.json()


async def get_clinic_appointments(
    customer_id: str,
    transport: httpx.AsyncBaseTransport | None = None,
) -> dict[str, Any]:
    """Read-only Demo Clinic tool fetching upcoming doctor appointments and lab test readiness."""
    base_url = settings.HOST_ORDERS_API_URL.rstrip("/")
    async with httpx.AsyncClient(timeout=5.0, transport=transport) as client:
        response = await client.get(
            f"{base_url}/api/host/clinic/appointments",
            params={"customer_id": customer_id},
            headers={"X-Host-Service-Key": settings.HOST_SERVICE_KEY},
        )
        response.raise_for_status()
        return response.json()


async def lookup_domain_data_from_config(
    config: RunnableConfig,
    record_id: str | None = None,
    transport: httpx.AsyncBaseTransport | None = None,
) -> dict[str, Any]:
    """Route read-only domain data lookup strictly by tenant_slug and customer_id from RunnableConfig."""
    customer_id = extract_customer_id(config)
    tenant_slug = extract_tenant_slug(config)

    if tenant_slug == "bank":
        return await get_bank_accounts(customer_id=customer_id, transport=transport)
    if tenant_slug == "clinic":
        return await get_clinic_appointments(customer_id=customer_id, transport=transport)
    return await lookup_orders_from_config(config=config, order_id=record_id, transport=transport)
