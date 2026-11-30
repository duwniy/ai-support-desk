from typing import Any

from fastapi import APIRouter, Header, HTTPException, Query, status
from pydantic import BaseModel

from app.auth import create_widget_jwt
from app.config import settings
from app.demo_host.data import MOCK_CUSTOMERS, MOCK_ORDERS

router = APIRouter(prefix="/api/host", tags=["demo_host"])


class HostTokenRequest(BaseModel):
    customer_id: str = "cust_101"
    invalid: bool = False


class HostTokenResponse(BaseModel):
    token: str
    customer: dict[str, str]


def _verify_host_service_key(x_host_service_key: str | None) -> None:
    if not x_host_service_key or x_host_service_key != settings.HOST_SERVICE_KEY:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or missing X-Host-Service-Key",
        )


@router.post("/token", response_model=HostTokenResponse)
async def issue_host_token(body: HostTokenRequest) -> HostTokenResponse:
    """Issue a signed Widget JWT for a demo customer (or an invalid token when invalid=true)."""
    customer = MOCK_CUSTOMERS.get(body.customer_id)
    if customer is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Unknown demo customer")

    if body.invalid:
        return HostTokenResponse(
            token="invalid.jwt.token",
            customer=customer,
        )

    token = create_widget_jwt(customer_id=customer["id"], customer_name=customer["name"])
    return HostTokenResponse(token=token, customer=customer)


@router.get("/orders")
async def list_host_orders(
    customer_id: str = Query(..., min_length=1),
    x_host_service_key: str | None = Header(default=None, alias="X-Host-Service-Key"),
) -> dict[str, Any]:
    """Return all orders for the specified customer_id."""
    _verify_host_service_key(x_host_service_key)
    orders = MOCK_ORDERS.get(customer_id, [])
    return {"customer_id": customer_id, "orders": orders}


@router.get("/orders/{order_id}")
async def get_host_order(
    order_id: str,
    customer_id: str = Query(..., min_length=1),
    x_host_service_key: str | None = Header(default=None, alias="X-Host-Service-Key"),
) -> dict[str, Any]:
    """Return a single order only if it belongs to customer_id."""
    _verify_host_service_key(x_host_service_key)
    orders = MOCK_ORDERS.get(customer_id, [])
    for order in orders:
        if order["order_id"].upper() == order_id.upper():
            return order
    raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Order not found")
