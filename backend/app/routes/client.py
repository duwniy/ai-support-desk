import asyncio
import re
import uuid
from pathlib import Path
from typing import Any

import aiofiles
from fastapi import APIRouter, Depends, File, Form, Header, HTTPException, Query, Request, Response, UploadFile, status
from fastapi.responses import JSONResponse, StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy import func, or_, select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.adapters import get_ai_provider
from app.adapters.base import AIProvider
from app.agent.graph import run_agent_turn_safe
from app.auth import CustomerContext, get_current_customer, resolve_tenant_auth_info
from app.config import settings
from app.db import AsyncSessionLocal, get_db
from app.models import Conversation, Message
from app.sse import sse_broadcaster
from app.voice.pipeline import (
    ALLOWED_VOICE_MIME_TYPES,
    MAX_VOICE_BYTES,
    delete_media_file,
    get_or_create_tts,
    save_voice_note,
    transcribe_voice_note,
)

router = APIRouter(prefix="/api/client", tags=["client"])

_SAFE_MEDIA_FILENAME_RE = re.compile(r"^[a-zA-Z0-9_-]+\.(webm|mp3)$")
HISTORY_LIMIT = 100


class SendMessageRequest(BaseModel):
    client_message_id: uuid.UUID
    text: str = Field(..., min_length=1, max_length=4000)


async def _get_or_create_conversation(session: AsyncSession, customer: CustomerContext) -> Conversation:
    stmt = (
        pg_insert(Conversation)
        .values(
            id=uuid.uuid4(),
            tenant_id=customer.tenant_id,
            customer_id=customer.customer_id,
            customer_name=customer.customer_name,
            status="active",
            control_mode="ai",
        )
        .on_conflict_do_update(
            index_elements=[Conversation.tenant_id, Conversation.customer_id],
            set_={"updated_at": func.now()},
        )
        .returning(Conversation.id)
    )
    conv_id = (await session.execute(stmt)).scalar_one()
    await session.commit()
    return (await session.execute(select(Conversation).where(Conversation.id == conv_id))).scalar_one()


@router.get("/tenant-config")
async def get_tenant_config(
    tenant: str = Query(default="shop", min_length=1),
    session: AsyncSession = Depends(get_db),
) -> dict[str, str]:
    """Public endpoint returning {slug, name, brand_color} for widget theming."""
    info = await resolve_tenant_auth_info(tenant, session=session)
    if info is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Unknown tenant '{tenant}'")
    return {
        "slug": info.slug,
        "name": info.name,
        "brand_color": info.brand_color,
    }


def _serialize_message(msg: Message) -> dict[str, Any]:
    return {
        "id": str(msg.id),
        "client_message_id": str(msg.client_message_id),
        "role": msg.role,
        "input_mode": msg.input_mode,
        "content": msg.content,
        "voice_audio_url": f"/api/client/media/{msg.voice_audio_path}" if msg.voice_audio_path else None,
        "tts_audio_url": f"/api/client/media/{msg.tts_audio_path}" if msg.tts_audio_path else None,
        "citations": msg.citations or [],
        "outcome": msg.outcome,
        "created_at": msg.created_at.isoformat() if msg.created_at else None,
    }


@router.get("/history")
async def get_history(
    customer: CustomerContext = Depends(get_current_customer),
    session: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    """Get or create the customer's conversation and return its message history."""
    conv = await _get_or_create_conversation(session, customer)
    stmt = (
        select(Message)
        .where(Message.conversation_id == conv.id)
        .order_by(Message.created_at.desc(), Message.id.desc())
        .limit(HISTORY_LIMIT)
    )
    messages = list(reversed((await session.execute(stmt)).scalars().all()))
    return {
        "conversation_id": str(conv.id),
        "customer": {"id": customer.customer_id, "name": customer.customer_name or conv.customer_name},
        "messages": [_serialize_message(m) for m in messages],
    }


@router.post("/messages")
async def post_message(
    body: SendMessageRequest,
    request: Request,
    customer: CustomerContext = Depends(get_current_customer),
    session: AsyncSession = Depends(get_db),
) -> JSONResponse:
    """Idempotently accept a text message and launch the background LangGraph turn."""
    clean_text = body.text.strip()
    if not clean_text:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Message text cannot be empty")

    conv = await _get_or_create_conversation(session, customer)

    user_msg_id = uuid.uuid4()
    insert_stmt = (
        pg_insert(Message)
        .values(
            id=user_msg_id,
            conversation_id=conv.id,
            client_message_id=body.client_message_id,
            role="user",
            input_mode="text",
            content=clean_text,
        )
        .on_conflict_do_nothing(index_elements=[Message.client_message_id])
        .returning(Message.id)
    )
    inserted_id = (await session.execute(insert_stmt)).scalar_one_or_none()
    if inserted_id is None:
        await session.rollback()
        existing = (
            await session.execute(
                select(Message).where(
                    Message.client_message_id == body.client_message_id,
                    Message.conversation_id == conv.id,
                )
            )
        ).scalar_one_or_none()
        if existing is None:
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Duplicate client_message_id")
        next_assistant = (
            await session.execute(
                select(Message.id)
                .where(
                    Message.conversation_id == conv.id,
                    Message.role == "assistant",
                    Message.created_at >= existing.created_at,
                )
                .order_by(Message.created_at.asc())
                .limit(1)
            )
        ).scalar_one_or_none()
        return JSONResponse(
            status_code=status.HTTP_200_OK,
            content={
                "status": "duplicate",
                "user_message_id": str(existing.id),
                "assistant_message_id": str(next_assistant) if next_assistant else str(existing.id),
            },
        )

    assistant_msg_id = uuid.uuid4()
    session.add(
        Message(
            id=assistant_msg_id,
            conversation_id=conv.id,
            client_message_id=uuid.uuid4(),
            role="assistant",
            input_mode="text",
            content="",
        )
    )
    await session.commit()

    await sse_broadcaster.emit_event(
        session,
        conv.id,
        "status",
        {"message_id": str(assistant_msg_id), "step": "triage", "label": "Processing request..."},
        message_id=assistant_msg_id,
    )

    graph = getattr(request.app.state, "support_graph", None)
    if graph is not None and getattr(conv, "control_mode", "ai") == "ai":
        asyncio.create_task(
            run_agent_turn_safe(
                conversation_id=conv.id,
                customer_id=customer.customer_id,
                assistant_message_id=assistant_msg_id,
                user_text=clean_text,
                graph=graph,
                tenant_id=customer.tenant_id,
                tenant_slug=customer.tenant_slug,
            )
        )

    return JSONResponse(
        status_code=status.HTTP_202_ACCEPTED,
        content={
            "status": "accepted",
            "user_message_id": str(inserted_id),
            "assistant_message_id": str(assistant_msg_id),
        },
    )


@router.get("/stream")
async def stream_events(
    customer: CustomerContext = Depends(get_current_customer),
    last_event_id: str | None = Header(default=None, alias="Last-Event-ID"),
) -> StreamingResponse:
    """Open an SSE stream for the customer's conversation with Last-Event-ID replay."""
    # Use a short-lived session so the DB connection is returned to the pool
    # immediately before the long-lived StreamingResponse begins.
    async with AsyncSessionLocal() as session:
        conv = await _get_or_create_conversation(session, customer)
        conv_id = conv.id

    cursor: int | None = None
    if last_event_id is not None and last_event_id.isdigit():
        cursor = int(last_event_id)

    return StreamingResponse(
        sse_broadcaster.stream_events(
            conversation_id=conv_id,
            last_event_id=cursor,
            session_factory=AsyncSessionLocal,
        ),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache, no-store, must-revalidate",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@router.post("/voice")
async def post_voice(
    request: Request,
    file: UploadFile = File(...),
    client_message_id: uuid.UUID = Form(...),
    customer: CustomerContext = Depends(get_current_customer),
    session: AsyncSession = Depends(get_db),
    ai_provider: AIProvider = Depends(get_ai_provider),
) -> JSONResponse:
    """Upload a .webm voice note, transcribe via STT, and launch the background agent turn."""
    content_type = (file.content_type or "").split(";")[0].strip().lower()
    if content_type and content_type not in ALLOWED_VOICE_MIME_TYPES:
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail=f"Unsupported audio MIME type: {content_type}",
        )

    audio_bytes = await file.read()
    if len(audio_bytes) > MAX_VOICE_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail="Voice file exceeds 15 MB limit",
        )

    conv = await _get_or_create_conversation(session, customer)

    existing = (
        await session.execute(
            select(Message).where(
                Message.client_message_id == client_message_id,
                Message.conversation_id == conv.id,
            )
        )
    ).scalar_one_or_none()
    if existing is not None:
        next_assistant = (
            await session.execute(
                select(Message.id)
                .where(
                    Message.conversation_id == conv.id,
                    Message.role == "assistant",
                    Message.created_at >= existing.created_at,
                )
                .order_by(Message.created_at.asc())
                .limit(1)
            )
        ).scalar_one_or_none()
        return JSONResponse(
            status_code=status.HTTP_200_OK,
            content={
                "status": "duplicate",
                "user_message_id": str(existing.id),
                "assistant_message_id": str(next_assistant) if next_assistant else str(existing.id),
                "transcript": existing.content,
                "voice_audio_url": (
                    f"/api/client/media/{existing.voice_audio_path}" if existing.voice_audio_path else None
                ),
            },
        )

    rel_path = await save_voice_note(audio_bytes)
    transcript = await transcribe_voice_note(ai_provider, audio_bytes, file.filename or "voice.webm")
    if not transcript:
        await delete_media_file(rel_path)
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Could not recognize speech in audio",
        )

    user_msg_id = uuid.uuid4()
    assistant_msg_id = uuid.uuid4()
    session.add(
        Message(
            id=user_msg_id,
            conversation_id=conv.id,
            client_message_id=client_message_id,
            role="user",
            input_mode="voice",
            content=transcript,
            voice_audio_path=rel_path,
        )
    )
    session.add(
        Message(
            id=assistant_msg_id,
            conversation_id=conv.id,
            client_message_id=uuid.uuid4(),
            role="assistant",
            input_mode="text",
            content="",
        )
    )
    await session.commit()

    await sse_broadcaster.emit_event(
        session,
        conv.id,
        "status",
        {"message_id": str(assistant_msg_id), "step": "triage", "label": "Processing voice request..."},
        message_id=assistant_msg_id,
    )

    graph = getattr(request.app.state, "support_graph", None)
    if graph is not None and getattr(conv, "control_mode", "ai") == "ai":
        asyncio.create_task(
            run_agent_turn_safe(
                conversation_id=conv.id,
                customer_id=customer.customer_id,
                assistant_message_id=assistant_msg_id,
                user_text=transcript,
                graph=graph,
                tenant_id=customer.tenant_id,
                tenant_slug=customer.tenant_slug,
            )
        )

    return JSONResponse(
        status_code=status.HTTP_202_ACCEPTED,
        content={
            "status": "accepted",
            "user_message_id": str(user_msg_id),
            "assistant_message_id": str(assistant_msg_id),
            "transcript": transcript,
            "voice_audio_url": f"/api/client/media/{rel_path}",
        },
    )


@router.post("/messages/{message_id}/tts")
async def synthesize_message_tts(
    message_id: uuid.UUID,
    customer: CustomerContext = Depends(get_current_customer),
    session: AsyncSession = Depends(get_db),
    ai_provider: AIProvider = Depends(get_ai_provider),
) -> dict[str, Any]:
    """Generate or return cached MP3 TTS audio for an assistant message owned by the customer."""
    stmt = (
        select(Message)
        .join(Conversation, Message.conversation_id == Conversation.id)
        .where(
            Message.id == message_id,
            Conversation.tenant_id == customer.tenant_id,
            Conversation.customer_id == customer.customer_id,
            Message.role == "assistant",
        )
    )
    msg = (await session.execute(stmt)).scalar_one_or_none()
    if msg is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Message not found")

    audio_url, cached = await get_or_create_tts(session, ai_provider, msg)
    return {"audio_url": audio_url, "cached": cached}


@router.get("/media/{kind}/{filename}")
async def get_media_file(
    kind: str,
    filename: str,
    range_header: str | None = Header(default=None, alias="Range"),
    customer: CustomerContext = Depends(get_current_customer),
    session: AsyncSession = Depends(get_db),
) -> Response:
    """Serve voice or TTS audio with strict ownership check and HTTP Range (206) support."""
    if kind not in ("voice", "tts"):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Invalid media kind")
    if not _SAFE_MEDIA_FILENAME_RE.fullmatch(filename):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid media filename")

    rel_path = f"{kind}/{filename}"
    stmt = (
        select(Message.id)
        .join(Conversation, Message.conversation_id == Conversation.id)
        .where(
            Conversation.tenant_id == customer.tenant_id,
            Conversation.customer_id == customer.customer_id,
            or_(
                Message.voice_audio_path == rel_path,
                Message.tts_audio_path == rel_path,
            ),
        )
        .limit(1)
    )
    owned = (await session.execute(stmt)).scalar_one_or_none()
    if owned is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Media not found")

    file_path = Path(settings.MEDIA_ROOT) / rel_path
    if not file_path.is_file():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Media file missing")

    file_size = file_path.stat().st_size
    media_type = "audio/mpeg" if filename.endswith(".mp3") else "audio/webm"

    if range_header:
        match = re.match(r"^bytes=(\d*)-(\d*)$", range_header.strip())
        if not match:
            raise HTTPException(status_code=status.HTTP_416_RANGE_NOT_SATISFIABLE, detail="Invalid Range header")
        start_str, end_str = match.groups()
        start = int(start_str) if start_str else 0
        end = int(end_str) if end_str else file_size - 1
        end = min(end, file_size - 1)
        if start > end or start >= file_size:
            raise HTTPException(status_code=status.HTTP_416_RANGE_NOT_SATISFIABLE, detail="Range out of bounds")

        length = end - start + 1
        async with aiofiles.open(file_path, "rb") as f:
            await f.seek(start)
            data = await f.read(length)

        return Response(
            content=data,
            status_code=status.HTTP_206_PARTIAL_CONTENT,
            media_type=media_type,
            headers={
                "Content-Range": f"bytes {start}-{end}/{file_size}",
                "Accept-Ranges": "bytes",
                "Content-Length": str(length),
            },
        )

    async with aiofiles.open(file_path, "rb") as f:
        data = await f.read()

    return Response(
        content=data,
        status_code=status.HTTP_200_OK,
        media_type=media_type,
        headers={
            "Accept-Ranges": "bytes",
            "Content-Length": str(file_size),
        },
    )
