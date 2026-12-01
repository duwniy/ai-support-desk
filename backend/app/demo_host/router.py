from typing import Any

from fastapi import APIRouter, Header, HTTPException, Query, status
from pydantic import BaseModel

from app.auth import create_widget_jwt, resolve_tenant_auth_info
from app.config import settings
from app.demo_host.data import (
    MOCK_BANK_ACCOUNTS,
    MOCK_BANK_CUSTOMERS,
    MOCK_CLINIC_APPOINTMENTS,
    MOCK_CLINIC_CUSTOMERS,
    MOCK_CUSTOMERS,
    MOCK_ORDERS,
)

router = APIRouter(prefix="/api/host", tags=["demo_host"])

_TENANT_CUSTOMERS: dict[str, dict[str, dict[str, str]]] = {
    "shop": MOCK_CUSTOMERS,
    "bank": MOCK_BANK_CUSTOMERS,
    "clinic": MOCK_CLINIC_CUSTOMERS,
}


class HostTokenRequest(BaseModel):
    customer_id: str = "cust_101"
    tenant_slug: str = "shop"
    invalid: bool = False


class HostTokenResponse(BaseModel):
    token: str
    customer: dict[str, str]
    tenant_slug: str = "shop"


def _verify_host_service_key(x_host_service_key: str | None) -> None:
    if not x_host_service_key or x_host_service_key != settings.HOST_SERVICE_KEY:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or missing X-Host-Service-Key",
        )


@router.post("/token", response_model=HostTokenResponse)
async def issue_host_token(body: HostTokenRequest) -> HostTokenResponse:
    """Issue a signed Widget JWT for a demo customer scoped to tenant_slug."""
    slug = body.tenant_slug.strip().lower() or "shop"
    tenant_info = await resolve_tenant_auth_info(slug)
    if tenant_info is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Unknown tenant '{slug}'")

    customer_catalog = _TENANT_CUSTOMERS.get(slug, {})
    customer = customer_catalog.get(body.customer_id)
    if customer is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Unknown demo customer")

    if body.invalid:
        return HostTokenResponse(
            token="invalid.jwt.token",
            customer=customer,
            tenant_slug=slug,
        )

    token = create_widget_jwt(
        customer_id=customer["id"],
        customer_name=customer["name"],
        tenant_slug=tenant_info.slug,
        tenant_id=tenant_info.id,
        secret=tenant_info.widget_jwt_secret,
    )
    return HostTokenResponse(token=token, customer=customer, tenant_slug=tenant_info.slug)


@router.get("/orders")
async def list_host_orders(
    customer_id: str = Query(..., min_length=1),
    x_host_service_key: str | None = Header(default=None, alias="X-Host-Service-Key"),
) -> dict[str, Any]:
    """Return all Demo Shop orders for the specified customer_id."""
    _verify_host_service_key(x_host_service_key)
    orders = MOCK_ORDERS.get(customer_id, [])
    return {"customer_id": customer_id, "orders": orders}


@router.get("/orders/{order_id}")
async def get_host_order(
    order_id: str,
    customer_id: str = Query(..., min_length=1),
    x_host_service_key: str | None = Header(default=None, alias="X-Host-Service-Key"),
) -> dict[str, Any]:
    """Return a single Demo Shop order only if it belongs to customer_id."""
    _verify_host_service_key(x_host_service_key)
    orders = MOCK_ORDERS.get(customer_id, [])
    for order in orders:
        if order["order_id"].upper() == order_id.upper():
            return order
    raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Order not found")


@router.get("/bank/accounts")
async def get_host_bank_accounts(
    customer_id: str = Query(..., min_length=1),
    x_host_service_key: str | None = Header(default=None, alias="X-Host-Service-Key"),
) -> dict[str, Any]:
    """Read-only Demo Bank endpoint returning cards, balances, deposits, and recent transactions."""
    _verify_host_service_key(x_host_service_key)
    account = MOCK_BANK_ACCOUNTS.get(customer_id)
    if account is None:
        return {"customer_id": customer_id, "cards": [], "deposits": [], "recent_transactions": []}
    return account


@router.get("/clinic/appointments")
async def get_host_clinic_appointments(
    customer_id: str = Query(..., min_length=1),
    x_host_service_key: str | None = Header(default=None, alias="X-Host-Service-Key"),
) -> dict[str, Any]:
    """Read-only Demo Clinic endpoint returning upcoming doctor visits and lab test readiness."""
    _verify_host_service_key(x_host_service_key)
    record = MOCK_CLINIC_APPOINTMENTS.get(customer_id)
    if record is None:
        return {"customer_id": customer_id, "upcoming_appointments": [], "lab_results": []}
    return record
