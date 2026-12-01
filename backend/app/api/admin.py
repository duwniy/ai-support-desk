from datetime import datetime, timedelta, timezone
from pathlib import Path
import re
import secrets
from typing import Any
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
from app.models import Conversation, KBChunk, KBDocument, Message

router = APIRouter(prefix="/api/admin", tags=["admin"])

_admin_bearer = HTTPBearer(auto_error=False)
_MAX_KB_UPLOAD_BYTES = 2 * 1024 * 1024  # 2 MB
_ALLOWED_KB_EXTENSIONS = {".md", ".txt"}


class AdminLoginRequest(BaseModel):
    email: str
    password: str


class AdminLoginResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    email: str


class AdminContext(BaseModel):
    email: str
    role: str = "admin"


def create_admin_jwt(email: str, ttl_seconds: int = 86400) -> str:
    now = datetime.now(timezone.utc)
    payload: dict[str, Any] = {
        "sub": email,
        "email": email,
        "role": "admin",
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(seconds=ttl_seconds)).timestamp()),
    }
    return jwt.encode(payload, settings.ADMIN_JWT_SECRET, algorithm="HS256")


async def require_admin(
    credentials: HTTPAuthorizationCredentials | None = Depends(_admin_bearer),
) -> AdminContext:
    """Strictly verify Admin JWT signed with ADMIN_JWT_SECRET and role == 'admin'."""
    if credentials is None or credentials.scheme.lower() != "bearer" or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing or invalid admin authorization header",
        )
    try:
        payload = jwt.decode(
            credentials.credentials,
            settings.ADMIN_JWT_SECRET,
            algorithms=["HS256"],
        )
    except jwt.ExpiredSignatureError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Admin token has expired",
        ) from exc
    except jwt.InvalidTokenError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid admin token",
        ) from exc

    if payload.get("role") != "admin" or not isinstance(payload.get("email"), str):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Insufficient admin privileges",
        )
    return AdminContext(email=payload["email"], role="admin")


def _slugify_filename(filename: str) -> str:
    stem = Path(filename).stem.lower()
    cleaned = re.sub(r"[^a-z0-9]+", "_", stem).strip("_")
    return cleaned or "document"


@router.post("/auth/login", response_model=AdminLoginResponse)
async def admin_login(body: AdminLoginRequest) -> AdminLoginResponse:
    """Authenticate admin credentials and issue an isolated Admin HS256 JWT."""
    email_ok = secrets.compare_digest(body.email.strip().lower(), settings.ADMIN_EMAIL.strip().lower())
    password_ok = secrets.compare_digest(body.password, settings.ADMIN_PASSWORD)
    if not (email_ok and password_ok):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid admin email or password",
        )
    token = create_admin_jwt(settings.ADMIN_EMAIL)
    return AdminLoginResponse(access_token=token, token_type="bearer", email=settings.ADMIN_EMAIL)


@router.get("/kb/documents")
async def list_kb_documents(
    _admin: AdminContext = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
) -> list[dict[str, Any]]:
    """List all knowledge base documents with their chunk counts."""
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
    _admin: AdminContext = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
    ai_provider: AIProvider = Depends(get_ai_provider),
) -> dict[str, Any]:
    """Upload and ingest a UTF-8 .md or .txt knowledge base document into pgvector."""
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
    _admin: AdminContext = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    """Delete a KB document and its chunks."""
    doc = (await db.execute(select(KBDocument).where(KBDocument.id == document_id))).scalar_one_or_none()
    if doc is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="KB document not found")

    await db.execute(delete(KBChunk).where(KBChunk.document_id == document_id))
    await db.execute(delete(KBDocument).where(KBDocument.id == document_id))
    await db.commit()
    return {"deleted": True, "id": str(document_id)}


@router.get("/metrics")
async def get_admin_metrics(
    _admin: AdminContext = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
) -> dict[str, int]:
    """Return live aggregate metrics from PostgreSQL."""
    total_conversations = int((await db.execute(select(func.count(Conversation.id)))).scalar_one() or 0)
    msg_row = (
        await db.execute(
            select(
                func.count(Message.id).label("total_messages"),
                func.coalesce(func.sum(case((Message.role == "user", 1), else_=0)), 0).label("user_messages"),
                func.coalesce(func.sum(case((Message.role == "assistant", 1), else_=0)), 0).label("assistant_messages"),
                func.coalesce(func.sum(case((Message.input_mode == "voice", 1), else_=0)), 0).label("voice_messages"),
                func.coalesce(func.sum(case((Message.outcome == "honest_refusal", 1), else_=0)), 0).label("honest_refusals"),
            )
        )
    ).one()
    kb_documents = int((await db.execute(select(func.count(KBDocument.id)))).scalar_one() or 0)
    kb_chunks = int((await db.execute(select(func.count(KBChunk.id)))).scalar_one() or 0)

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
    _admin: AdminContext = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
) -> list[dict[str, Any]]:
    """List all customer conversations ordered by latest activity."""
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
            Conversation.created_at,
            Conversation.updated_at,
            func.count(Message.id).label("message_count"),
            last_msg_subq.label("last_message_preview"),
        )
        .outerjoin(Message, Message.conversation_id == Conversation.id)
        .group_by(Conversation.id)
        .order_by(Conversation.updated_at.desc())
    )
    rows = (await db.execute(stmt)).all()
    return [
        {
            "id": str(row.id),
            "customer_id": row.customer_id,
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
    _admin: AdminContext = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
) -> list[dict[str, Any]]:
    """Return chronological messages for a given conversation."""
    conv = (
        await db.execute(select(Conversation.id).where(Conversation.id == conversation_id))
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
