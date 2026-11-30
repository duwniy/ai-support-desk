from datetime import datetime, timedelta, timezone

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel

from app.config import settings

_bearer_scheme = HTTPBearer(auto_error=False)


class CustomerContext(BaseModel):
    """Authenticated customer identity extracted strictly from the Host JWT."""

    customer_id: str
    customer_name: str | None = None


def create_widget_jwt(
    customer_id: str,
    customer_name: str | None = None,
    ttl_seconds: int | None = None,
) -> str:
    """Create an HS256-signed widget JWT for a customer."""
    now = datetime.now(timezone.utc)
    ttl = ttl_seconds if ttl_seconds is not None else settings.WIDGET_JWT_TTL_SECONDS
    payload: dict[str, object] = {
        "sub": customer_id,
        "customer_id": customer_id,
        "name": customer_name,
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(seconds=ttl)).timestamp()),
    }
    return jwt.encode(payload, settings.WIDGET_JWT_SECRET, algorithm="HS256")


def decode_widget_jwt(token: str) -> CustomerContext:
    """Validate HS256 signature and expiration and return CustomerContext."""
    try:
        payload = jwt.decode(token, settings.WIDGET_JWT_SECRET, algorithms=["HS256"])
    except jwt.ExpiredSignatureError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token has expired",
        ) from exc
    except jwt.InvalidTokenError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authentication token",
        ) from exc

    customer_id = payload.get("customer_id") or payload.get("sub")
    if not isinstance(customer_id, str) or not customer_id.strip():
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token missing customer identity",
        )

    customer_name = payload.get("name")
    return CustomerContext(
        customer_id=customer_id.strip(),
        customer_name=customer_name if isinstance(customer_name, str) else None,
    )


async def get_current_customer(
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer_scheme),
) -> CustomerContext:
    """FastAPI dependency extracting CustomerContext strictly from Authorization: Bearer <JWT>."""
    if credentials is None or credentials.scheme.lower() != "bearer" or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing or invalid Authorization header",
        )
    return decode_widget_jwt(credentials.credentials)
