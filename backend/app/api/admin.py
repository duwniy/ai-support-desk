from datetime import datetime, timedelta, timezone
from pathlib import Path
import re
from typing import Any, Literal
import uuid

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
import jwt
from pydantic import BaseModel
from sqlalchemy import case, delete, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.adapters import get_ai_provider
from app.adapters.base import AIProvider
from app.config import settings
from app.db import get_db
from app.kb.ingest import ingest_kb_document
from app.models import Conversation, KBChunk, KBDocument, Message, StaffUser, Tenant
from app.tenants import SHOP_TENANT_ID, get_tenant_specs, verify_password

router = APIRouter(prefix="/api/admin", tags=["admin"])

_staff_bearer = HTTPBearer(auto_error=False)
_MAX_KB_UPLOAD_BYTES = 2 * 1024 * 1024  # 2 MB
_ALLOWED_KB_EXTENSIONS = {".md", ".txt"}


class StaffLoginRequest(BaseModel):
    email: str
    password: str


class StaffLoginResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    email: str
    role: Literal["admin", "operator"]
    tenant_id: str
    tenant_slug: str
    tenant_name: str


class StaffContext(BaseModel):
    """Authenticated tenant-scoped staff user ('admin' | 'operator')."""

    id: uuid.UUID
    email: str
    role: Literal["admin", "operator"]
    tenant_id: uuid.UUID
    tenant_slug: str
    tenant_name: str


# Keep AdminContext alias for compatibility
AdminContext = StaffContext


def create_staff_jwt(
    *,
    staff_id: uuid.UUID,
    email: str,
    role: Literal["admin", "operator"],
    tenant_id: uuid.UUID,
    tenant_slug: str,
    tenant_name: str,
    ttl_seconds: int = 86400,
) -> str:
    """Create an HS256 JWT signed with STAFF_JWT_SECRET for a tenant-scoped staff user."""
    now = datetime.now(timezone.utc)
    payload: dict[str, Any] = {
        "sub": str(staff_id),
        "email": email,
        "role": role,
        "tenant_id": str(tenant_id),
        "tenant_slug": tenant_slug,
        "tenant_name": tenant_name,
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(seconds=ttl_seconds)).timestamp()),
    }
    return jwt.encode(payload, settings.STAFF_JWT_SECRET, algorithm="HS256")


def create_admin_jwt(
    email: str = "admin@shop.uz",
    ttl_seconds: int = 86400,
    *,
    staff_id: uuid.UUID | None = None,
    role: Literal["admin", "operator"] = "admin",
    tenant_id: uuid.UUID = SHOP_TENANT_ID,
    tenant_slug: str = "shop",
    tenant_name: str = "Demo Shop",
) -> str:
    """Convenience helper creating a tenant-scoped staff JWT (defaults to Demo Shop admin)."""
    return create_staff_jwt(
        staff_id=staff_id or uuid.UUID("00000000-0000-0000-0000-000000000201"),
        email=email,
        role=role,
        tenant_id=tenant_id,
        tenant_slug=tenant_slug,
        tenant_name=tenant_name,
        ttl_seconds=ttl_seconds,
    )


async def require_staff(
    credentials: HTTPAuthorizationCredentials | None = Depends(_staff_bearer),
) -> StaffContext:
    """Verify Staff JWT strictly with STAFF_JWT_SECRET; allows both 'admin' and 'operator'."""
    if credentials is None or credentials.scheme.lower() != "bearer" or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing or invalid staff authorization header",
        )
    try:
        payload = jwt.decode(
            credentials.credentials,
            settings.STAFF_JWT_SECRET,
            algorithms=["HS256"],
        )
    except jwt.ExpiredSignatureError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Staff token has expired",
        ) from exc
    except jwt.InvalidTokenError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid staff token",
        ) from exc

    role = payload.get("role")
    email = payload.get("email")
    raw_tid = payload.get("tenant_id")
    raw_sub = payload.get("sub")
    tenant_slug = payload.get("tenant_slug")
    tenant_name = payload.get("tenant_name")

    if role not in ("admin", "operator") or not isinstance(email, str) or not raw_tid:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid staff token claims",
        )

    try:
        tenant_id = uuid.UUID(str(raw_tid))
        staff_id = uuid.UUID(str(raw_sub)) if raw_sub else uuid.uuid4()
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Malformed UUID in staff token",
        ) from exc

    resolved_slug = str(tenant_slug or "shop")
    resolved_name = str(tenant_name or get_tenant_specs().get(resolved_slug, get_tenant_specs()["shop"]).name)
    return StaffContext(
        id=staff_id,
        email=email,
        role=role,
        tenant_id=tenant_id,
        tenant_slug=resolved_slug,
        tenant_name=resolved_name,
    )


async def require_admin(staff: StaffContext = Depends(require_staff)) -> StaffContext:
    """Enforce role == 'admin' (403 Forbidden for operators)."""
    if staff.role != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Admin role required",
        )
    return staff


async def require_operator(staff: StaffContext = Depends(require_staff)) -> StaffContext:
    """Enforce role == 'operator' (403 Forbidden for admins)."""
    if staff.role != "operator":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Operator role required",
        )
    return staff


def _slugify_filename(filename: str) -> str:
    stem = Path(filename).stem.lower()
    cleaned = re.sub(r"[^a-z0-9]+", "_", stem).strip("_")
    return cleaned or "document"


@router.post("/auth/login", response_model=StaffLoginResponse)
async def staff_login(
    body: StaffLoginRequest,
    db: AsyncSession = Depends(get_db),
) -> StaffLoginResponse:
    """Authenticate against staff_users and issue a tenant-scoped Staff HS256 JWT."""
    normalized_email = body.email.strip().lower()
    stmt = (
        select(StaffUser, Tenant)
        .join(Tenant, StaffUser.tenant_id == Tenant.id)
        .where(func.lower(StaffUser.email) == normalized_email)
    )
    row = (await db.execute(stmt)).first()
    if row is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid staff email or password",
        )

    staff_user, tenant = row
    if not verify_password(body.password, staff_user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid staff email or password",
        )

    role: Literal["admin", "operator"] = "operator" if staff_user.role == "operator" else "admin"
    token = create_staff_jwt(
        staff_id=staff_user.id,
        email=staff_user.email,
        role=role,
        tenant_id=tenant.id,
        tenant_slug=tenant.slug,
        tenant_name=tenant.name,
    )
    return StaffLoginResponse(
        access_token=token,
        token_type="bearer",
        email=staff_user.email,
        role=role,
        tenant_id=str(tenant.id),
        tenant_slug=tenant.slug,
        tenant_name=tenant.name,
    )


@router.get("/kb/documents")
async def list_kb_documents(
    staff: StaffContext = Depends(require_staff),
    db: AsyncSession = Depends(get_db),
) -> list[dict[str, Any]]:
    """List KB documents scoped strictly to staff.tenant_id (read-only for operator, full for admin)."""
    stmt = (
        select(
            KBDocument.id,
            KBDocument.slug,
            KBDocument.title,
            KBDocument.category,
            KBDocument.product_line,
            KBDocument.updated_at,
            func.count(KBChunk.id).label("chunk_count"),
        )
        .outerjoin(KBChunk, KBChunk.document_id == KBDocument.id)
        .where(KBDocument.tenant_id == staff.tenant_id)
        .group_by(KBDocument.id)
        .order_by(KBDocument.updated_at.desc())
    )
    rows = (await db.execute(stmt)).all()
    return [
        {
            "id": str(row.id),
            "slug": row.slug,
            "title": row.title,
            "category": row.category,
            "product_line": row.product_line,
            "chunk_count": int(row.chunk_count or 0),
            "updated_at": row.updated_at.isoformat() if row.updated_at else None,
        }
        for row in rows
    ]


@router.post("/kb/upload")
async def upload_kb_document(
    file: UploadFile = File(...),
    title: str | None = Form(default=None),
    category: str = Form(default="general"),
    product_line: str = Form(default="general"),
    admin: StaffContext = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
    ai_provider: AIProvider = Depends(get_ai_provider),
) -> dict[str, Any]:
    """Admin-only: upload and ingest a UTF-8 .md or .txt KB document into admin.tenant_id."""
    filename = file.filename or "document.md"
    ext = Path(filename).suffix.lower()
    if ext not in _ALLOWED_KB_EXTENSIONS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only .md and .txt files are supported",
        )

    raw_bytes = await file.read()
    if len(raw_bytes) > _MAX_KB_UPLOAD_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail="File exceeds 2 MB limit",
        )
    if not raw_bytes.strip():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded file is empty",
        )

    try:
        content = raw_bytes.decode("utf-8")
    except UnicodeDecodeError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="File must be valid UTF-8 text",
        ) from exc

    slug = _slugify_filename(filename)
    result = await ingest_kb_document(
        db=db,
        ai_provider=ai_provider,
        slug=slug,
        title=title,
        content=content,
        category=category or "general",
        product_line=product_line or "general",
        tenant_id=admin.tenant_id,
    )
    await db.commit()
    return {
        "id": result["id"],
        "slug": result["slug"],
        "title": result["title"],
        "category": result["category"],
        "product_line": result["product_line"],
        "chunk_count": result["chunk_count"],
    }


@router.delete("/kb/documents/{document_id}")
async def delete_kb_document(
    document_id: uuid.UUID,
    admin: StaffContext = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    """Admin-only: delete a KB document belonging strictly to admin.tenant_id."""
    doc = (
        await db.execute(
            select(KBDocument).where(
                KBDocument.id == document_id,
                KBDocument.tenant_id == admin.tenant_id,
            )
        )
    ).scalar_one_or_none()
    if doc is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="KB document not found")

    await db.execute(
        delete(KBChunk).where(
            KBChunk.document_id == document_id,
            KBChunk.tenant_id == admin.tenant_id,
        )
    )
    await db.execute(
        delete(KBDocument).where(
            KBDocument.id == document_id,
            KBDocument.tenant_id == admin.tenant_id,
        )
    )
    await db.commit()
    return {"deleted": True, "id": str(document_id)}


@router.get("/metrics")
async def get_admin_metrics(
    staff: StaffContext = Depends(require_staff),
    db: AsyncSession = Depends(get_db),
) -> dict[str, int]:
    """Return live aggregate metrics strictly scoped to staff.tenant_id."""
    tid = staff.tenant_id
    total_conversations = int(
        (
            await db.execute(
                select(func.count(Conversation.id)).where(Conversation.tenant_id == tid)
            )
        ).scalar_one()
        or 0
    )
    msg_row = (
        await db.execute(
            select(
                func.count(Message.id).label("total_messages"),
                func.coalesce(func.sum(case((Message.role == "user", 1), else_=0)), 0).label("user_messages"),
                func.coalesce(func.sum(case((Message.role == "assistant", 1), else_=0)), 0).label("assistant_messages"),
                func.coalesce(func.sum(case((Message.input_mode == "voice", 1), else_=0)), 0).label("voice_messages"),
                func.coalesce(func.sum(case((Message.outcome == "honest_refusal", 1), else_=0)), 0).label("honest_refusals"),
            )
            .join(Conversation, Message.conversation_id == Conversation.id)
            .where(Conversation.tenant_id == tid)
        )
    ).one()
    kb_documents = int(
        (
            await db.execute(
                select(func.count(KBDocument.id)).where(KBDocument.tenant_id == tid)
            )
        ).scalar_one()
        or 0
    )
    kb_chunks = int(
        (
            await db.execute(
                select(func.count(KBChunk.id)).where(KBChunk.tenant_id == tid)
            )
        ).scalar_one()
        or 0
    )

    return {
        "total_conversations": total_conversations,
        "total_messages": int(msg_row.total_messages or 0),
        "user_messages": int(msg_row.user_messages or 0),
        "assistant_messages": int(msg_row.assistant_messages or 0),
        "voice_messages": int(msg_row.voice_messages or 0),
        "honest_refusals": int(msg_row.honest_refusals or 0),
        "kb_documents": kb_documents,
        "kb_chunks": kb_chunks,
    }


@router.get("/conversations")
async def list_admin_conversations(
    staff: StaffContext = Depends(require_staff),
    db: AsyncSession = Depends(get_db),
) -> list[dict[str, Any]]:
    """List customer conversations strictly scoped to staff.tenant_id."""
    last_msg_subq = (
        select(Message.content)
        .where(Message.conversation_id == Conversation.id)
        .order_by(Message.created_at.desc(), Message.id.desc())
        .limit(1)
        .correlate(Conversation)
        .scalar_subquery()
    )
    stmt = (
        select(
            Conversation.id,
            Conversation.customer_id,
            Conversation.control_mode,
            Conversation.assigned_operator_id,
            Conversation.created_at,
            Conversation.updated_at,
            func.count(Message.id).label("message_count"),
            last_msg_subq.label("last_message_preview"),
        )
        .outerjoin(Message, Message.conversation_id == Conversation.id)
        .where(Conversation.tenant_id == staff.tenant_id)
        .group_by(Conversation.id)
        .order_by(Conversation.updated_at.desc())
    )
    rows = (await db.execute(stmt)).all()
    return [
        {
            "id": str(row.id),
            "customer_id": row.customer_id,
            "control_mode": getattr(row, "control_mode", "ai") or "ai",
            "assigned_operator_id": (
                str(row.assigned_operator_id) if getattr(row, "assigned_operator_id", None) else None
            ),
            "message_count": int(row.message_count or 0),
            "last_message_preview": (row.last_message_preview or "")[:120],
            "created_at": row.created_at.isoformat() if row.created_at else None,
            "updated_at": row.updated_at.isoformat() if row.updated_at else None,
        }
        for row in rows
    ]


@router.get("/conversations/{conversation_id}/messages")
async def get_admin_conversation_messages(
    conversation_id: uuid.UUID,
    staff: StaffContext = Depends(require_staff),
    db: AsyncSession = Depends(get_db),
) -> list[dict[str, Any]]:
    """Return chronological messages for a conversation owned by staff.tenant_id."""
    conv = (
        await db.execute(
            select(Conversation.id).where(
                Conversation.id == conversation_id,
                Conversation.tenant_id == staff.tenant_id,
            )
        )
    ).scalar_one_or_none()
    if conv is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Conversation not found")

    stmt = (
        select(Message)
        .where(Message.conversation_id == conversation_id)
        .order_by(Message.created_at.asc(), Message.id.asc())
    )
    messages = (await db.execute(stmt)).scalars().all()
    return [
        {
            "id": str(m.id),
            "role": m.role,
            "content": m.content,
            "input_mode": m.input_mode,
            "outcome": m.outcome,
            "citations": m.citations or [],
            "created_at": m.created_at.isoformat() if m.created_at else None,
        }
        for m in messages
    ]
