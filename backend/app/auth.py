from datetime import datetime, timedelta, timezone
import uuid

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.db import AsyncSessionLocal
from app.models import Tenant
from app.tenants import SHOP_TENANT_ID, TenantSeedSpec, get_tenant_specs

_bearer_scheme = HTTPBearer(auto_error=False)


class CustomerContext(BaseModel):
    """Authenticated customer identity & tenant extracted strictly from a verified Host JWT."""

    tenant_id: uuid.UUID = SHOP_TENANT_ID
    tenant_slug: str = "shop"
    customer_id: str
    customer_name: str | None = None


async def resolve_tenant_auth_info(
    slug: str,
    session: AsyncSession | None = None,
) -> TenantSeedSpec | None:
    """Resolve tenant metadata and widget_jwt_secret by slug (DB first when session given, fallback to specs)."""
    clean_slug = slug.strip().lower()
    if session is not None:
        try:
            row = (
                await session.execute(select(Tenant).where(Tenant.slug == clean_slug))
            ).scalar_one_or_none()
            if isinstance(row, Tenant):
                return TenantSeedSpec(
                    id=row.id,
                    slug=row.slug,
                    name=row.name,
                    brand_color=row.brand_color,
                    system_prompt=row.system_prompt,
                    widget_jwt_secret=row.widget_jwt_secret,
                    host_api_base_url=row.host_api_base_url,
                )
        except Exception:
            pass

    return get_tenant_specs().get(clean_slug)


def create_widget_jwt(
    customer_id: str,
    customer_name: str | None = None,
    ttl_seconds: int | None = None,
    *,
    tenant_slug: str = "shop",
    tenant_id: uuid.UUID | None = None,
    secret: str | None = None,
) -> str:
    """Create an HS256-signed widget JWT scoped to a specific tenant."""
    specs = get_tenant_specs()
    spec = specs.get(tenant_slug)
    resolved_tid = tenant_id or (spec.id if spec else SHOP_TENANT_ID)
    resolved_secret = secret or (spec.widget_jwt_secret if spec else settings.WIDGET_JWT_SECRET)

    now = datetime.now(timezone.utc)
    ttl = ttl_seconds if ttl_seconds is not None else settings.WIDGET_JWT_TTL_SECONDS
    payload: dict[str, object] = {
        "sub": customer_id,
        "customer_id": customer_id,
        "name": customer_name,
        "tenant_slug": tenant_slug,
        "tenant_id": str(resolved_tid),
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(seconds=ttl)).timestamp()),
    }
    return jwt.encode(payload, resolved_secret, algorithm="HS256")


def decode_widget_jwt(
    token: str,
    *,
    tenant_spec_override: TenantSeedSpec | None = None,
) -> CustomerContext:
    """Verify HS256 signature using the claimed tenant's widget_jwt_secret and return CustomerContext."""
    try:
        unverified = jwt.decode(token, options={"verify_signature": False})
    except jwt.InvalidTokenError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authentication token",
        ) from exc

    # Reject staff/admin tokens immediately if someone passes them to client endpoints
    if unverified.get("role") in ("admin", "operator"):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Staff token cannot be used on client endpoints",
        )

    claimed_slug = str(unverified.get("tenant_slug") or "shop").strip().lower()
    spec = tenant_spec_override or get_tenant_specs().get(claimed_slug)
    if spec is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Unknown tenant in token",
        )

    try:
        payload = jwt.decode(token, spec.widget_jwt_secret, algorithms=["HS256"])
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

    raw_tid = payload.get("tenant_id")
    try:
        resolved_tid = uuid.UUID(str(raw_tid)) if raw_tid else spec.id
    except ValueError:
        resolved_tid = spec.id

    customer_name = payload.get("name")
    return CustomerContext(
        tenant_id=resolved_tid,
        tenant_slug=spec.slug,
        customer_id=customer_id.strip(),
        customer_name=customer_name if isinstance(customer_name, str) else None,
    )


async def get_current_customer(
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer_scheme),
) -> CustomerContext:
    """FastAPI dependency extracting (tenant_id, tenant_slug, customer_id) from Bearer Host JWT."""
    if credentials is None or credentials.scheme.lower() != "bearer" or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing or invalid Authorization header",
        )

    token = credentials.credentials
    spec_override: TenantSeedSpec | None = None
    try:
        unverified = jwt.decode(token, options={"verify_signature": False})
        claimed_slug = str(unverified.get("tenant_slug") or "shop").strip().lower()
        if claimed_slug not in get_tenant_specs():
            async with AsyncSessionLocal() as session:
                spec_override = await resolve_tenant_auth_info(claimed_slug, session=session)
    except Exception:
        pass

    return decode_widget_jwt(token, tenant_spec_override=spec_override)
