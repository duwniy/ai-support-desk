import asyncio
import json
import logging
import uuid
from collections import defaultdict
from collections.abc import AsyncIterator, Callable
from dataclasses import dataclass
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import AsyncSessionLocal
from app.models import EventLog

logger = logging.getLogger(__name__)


@dataclass
class SSEEvent:
    """In-memory representation of a persisted SSE event."""

    id: int
    event_type: str
    payload: dict[str, Any]


def format_sse_frame(event: SSEEvent) -> str:
    """Format an SSEEvent into a wire-format Server-Sent Events frame."""
    return f"id: {event.id}\nevent: {event.event_type}\ndata: {json.dumps(event.payload)}\n\n"


class SSEBroadcaster:
    """In-memory asyncio.Queue pub-sub broker per conversation_id with Last-Event-ID replay."""

    def __init__(self, queue_maxsize: int = 256) -> None:
        self._subscribers: dict[uuid.UUID, set[asyncio.Queue[SSEEvent]]] = defaultdict(set)
        self._queue_maxsize = queue_maxsize

    def subscribe(self, conversation_id: uuid.UUID) -> asyncio.Queue[SSEEvent]:
        queue: asyncio.Queue[SSEEvent] = asyncio.Queue(maxsize=self._queue_maxsize)
        self._subscribers[conversation_id].add(queue)
        return queue

    def unsubscribe(self, conversation_id: uuid.UUID, queue: asyncio.Queue[SSEEvent]) -> None:
        queues = self._subscribers.get(conversation_id)
        if not queues:
            return
        queues.discard(queue)
        if not queues:
            self._subscribers.pop(conversation_id, None)

    def publish(self, conversation_id: uuid.UUID, event: SSEEvent) -> None:
        queues = self._subscribers.get(conversation_id)
        if not queues:
            return
        for queue in list(queues):
            if queue.full():
                try:
                    queue.get_nowait()
                except asyncio.QueueEmpty:
                    pass
            try:
                queue.put_nowait(event)
            except asyncio.QueueFull:
                logger.warning("SSE subscriber queue full for conversation %s", conversation_id)

    async def emit_event(
        self,
        session: AsyncSession,
        conversation_id: uuid.UUID,
        event_type: str,
        payload: dict[str, Any],
        message_id: uuid.UUID | None = None,
    ) -> SSEEvent:
        """Persist an event to event_log and broadcast it to live subscribers."""
        row = EventLog(
            conversation_id=conversation_id,
            message_id=message_id,
            event_type=event_type,
            payload=payload,
        )
        session.add(row)
        await session.commit()
        await session.refresh(row)

        event = SSEEvent(id=row.id, event_type=row.event_type, payload=row.payload)
        self.publish(conversation_id, event)
        return event

    async def stream_events(
        self,
        conversation_id: uuid.UUID,
        last_event_id: int | None = None,
        session_factory: Callable[[], AsyncSession] = AsyncSessionLocal,
        heartbeat_seconds: float = 15.0,
    ) -> AsyncIterator[str]:
        """Subscribe-before-replay SSE generator with deduplication and periodic heartbeat."""
        queue = self.subscribe(conversation_id)
        last_sent_id = last_event_id or 0
        try:
            # Flush SSE response headers immediately so fetch() resolves without waiting for first event/heartbeat
            yield ": connected\n\n"

            if last_sent_id > 0:
                async with session_factory() as session:
                    stmt = (
                        select(EventLog)
                        .where(
                            EventLog.conversation_id == conversation_id,
                            EventLog.id > last_sent_id,
                        )
                        .order_by(EventLog.id.asc())
                    )
                    rows = (await session.execute(stmt)).scalars().all()
                    for row in rows:
                        event = SSEEvent(id=row.id, event_type=row.event_type, payload=row.payload)
                        last_sent_id = max(last_sent_id, event.id)
                        yield format_sse_frame(event)

            while True:
                try:
                    event = await asyncio.wait_for(queue.get(), timeout=heartbeat_seconds)
                except TimeoutError:
                    yield ": heartbeat\n\n"
                    continue

                if event.id == 0:
                    yield format_sse_frame(event)
                elif event.id > last_sent_id:
                    last_sent_id = event.id
                    yield format_sse_frame(event)
        finally:
            self.unsubscribe(conversation_id, queue)


sse_broadcaster = SSEBroadcaster()
