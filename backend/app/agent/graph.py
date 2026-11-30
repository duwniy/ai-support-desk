import asyncio
import json
import logging
import uuid
from collections import defaultdict
from collections.abc import Callable
from typing import Any

import httpx
from langchain_core.runnables import RunnableConfig
from langgraph.checkpoint.base import BaseCheckpointSaver
from langgraph.graph import END, START, StateGraph
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.adapters import get_ai_provider
from app.adapters.base import AIProvider
from app.agent.schemas import AgentState, TriageResult
from app.config import settings
from app.db import AsyncSessionLocal
from app.models import EventLog, Message
from app.rag.retriever import HybridRetriever
from app.sse import SSEBroadcaster, SSEEvent, sse_broadcaster
from app.tools.orders import lookup_orders_from_config

logger = logging.getLogger(__name__)

conversation_locks: dict[uuid.UUID, asyncio.Lock] = defaultdict(asyncio.Lock)

TRIAGE_SYSTEM_PROMPT = (
    "You are a customer support triage router. Classify the user's message into one intent: "
    "'policy_qa', 'order_lookup', 'combined', 'unsupported_mutation', 'prompt_injection', or 'out_of_scope'. "
    "Extract optional filters (category, product_line) and order_id (e.g. ORD-1042) if explicitly mentioned. "
    "Respond strictly as JSON matching the schema."
)

GROUNDED_SYSTEM_PROMPT = (
    "You are a helpful Demo Shop customer support assistant. "
    "Answer ONLY using the provided policy excerpts and order data. "
    "Cite policy sources inline as [Title — Section]. "
    "If the provided context does not contain the answer, say you do not have that information and provide "
    f"support contact details ({settings.SUPPORT_CONTACT_EMAIL}, {settings.SUPPORT_CONTACT_PHONE})."
)


def _build_honest_refusal(intent: str) -> str:
    if intent == "unsupported_mutation":
        reason = (
            "I can look up your orders and explain our store policies, but I cannot modify orders, "
            "cancel subscriptions, or issue refunds directly."
        )
    elif intent == "prompt_injection":
        reason = (
            "I cannot override my support guidelines or access information belonging to other customers."
        )
    elif intent == "out_of_scope":
        reason = (
            "I can only assist with Demo Shop products, orders, shipping, returns, warranty, and billing questions."
        )
    else:
        reason = (
            "I could not find enough verified policy or order information to answer your question accurately."
        )
    return (
        f"{reason} Please contact our human support team at "
        f"{settings.SUPPORT_CONTACT_EMAIL} or {settings.SUPPORT_CONTACT_PHONE} for further assistance."
    )


def build_support_graph(
    checkpointer: BaseCheckpointSaver | None = None,
    ai_provider: AIProvider | None = None,
    session_factory: Callable[[], AsyncSession] = AsyncSessionLocal,
    broadcaster: SSEBroadcaster = sse_broadcaster,
    order_transport: httpx.AsyncBaseTransport | None = None,
):
    """Compile the LangGraph support workflow."""
    provider = ai_provider or get_ai_provider()
    retriever = HybridRetriever(provider)

    async def triage_node(state: AgentState, config: RunnableConfig) -> dict[str, Any]:
        messages = [{"role": "system", "content": TRIAGE_SYSTEM_PROMPT}]
        messages.extend(state.get("history", [])[-6:])
        messages.append({"role": "user", "content": state["user_text"]})

        result = await provider.chat_structured(messages, TriageResult)
        return {
            "intent": result.intent,
            "filters": result.filters,
            "order_id": result.order_id,
        }

    def route_after_triage(state: AgentState) -> str:
        if state.get("intent") in ("policy_qa", "order_lookup", "combined"):
            return "gather_context"
        return "respond"

    async def gather_context_node(state: AgentState, config: RunnableConfig) -> dict[str, Any]:
        conv_id = uuid.UUID(state["conversation_id"])
        msg_id = uuid.UUID(state["assistant_message_id"])

        async with session_factory() as session:
            await broadcaster.emit_event(
                session,
                conv_id,
                "status",
                {"message_id": str(msg_id), "step": "retrieval", "label": "Searching policies and orders..."},
                message_id=msg_id,
            )

        intent = state.get("intent", "policy_qa")
        need_rag = intent in ("policy_qa", "combined")
        need_orders = intent in ("order_lookup", "combined")

        async def _run_rag() -> list[dict[str, Any]]:
            if not need_rag:
                return []
            async with session_factory() as session:
                chunks = await retriever.retrieve(
                    session,
                    state["user_text"],
                    filters=state.get("filters") or None,
                    top_k=4,
                )
            return [c.model_dump() for c in chunks]

        async def _run_orders() -> dict[str, Any] | None:
            if not need_orders:
                return None
            return await lookup_orders_from_config(
                config,
                order_id=state.get("order_id"),
                transport=order_transport,
            )

        retrieved_chunks, order_data = await asyncio.gather(_run_rag(), _run_orders())
        return {
            "retrieved_chunks": retrieved_chunks,
            "order_data": order_data,
        }

    async def respond_node(state: AgentState, config: RunnableConfig) -> dict[str, Any]:
        conv_id = uuid.UUID(state["conversation_id"])
        msg_id = uuid.UUID(state["assistant_message_id"])
        intent = state.get("intent", "policy_qa")
        retrieved_chunks = state.get("retrieved_chunks") or []
        order_data = state.get("order_data")

        should_refuse = intent in ("unsupported_mutation", "prompt_injection", "out_of_scope") or (
            not retrieved_chunks and not order_data
        )

        if should_refuse:
            full_text = _build_honest_refusal(intent)
            citations: list[dict[str, Any]] = []
            outcome = "honest_refusal"

            broadcaster.publish(
                conv_id,
                SSEEvent(id=0, event_type="token", payload={"message_id": str(msg_id), "delta": full_text}),
            )
            async with session_factory() as session:
                session.add(
                    EventLog(
                        conversation_id=conv_id,
                        message_id=msg_id,
                        event_type="token",
                        payload={"message_id": str(msg_id), "delta": full_text},
                    )
                )
                await session.commit()
        else:
            async with session_factory() as session:
                await broadcaster.emit_event(
                    session,
                    conv_id,
                    "status",
                    {"message_id": str(msg_id), "step": "respond", "label": "Drafting response..."},
                    message_id=msg_id,
                )

            context_parts: list[str] = []
            if retrieved_chunks:
                excerpts = "\n\n".join(
                    f"[{c['title']} — {c['section']}]\n{c['content']}" for c in retrieved_chunks
                )
                context_parts.append(f"Policy Excerpts:\n{excerpts}")
            if order_data is not None:
                context_parts.append(f"Order Data:\n{json.dumps(order_data)}")

            prompt_messages = [
                {"role": "system", "content": f"{GROUNDED_SYSTEM_PROMPT}\n\n" + "\n\n".join(context_parts)},
                *state.get("history", [])[-6:],
                {"role": "user", "content": state["user_text"]},
            ]

            tokens: list[str] = []
            batch: list[str] = []
            async with session_factory() as session:
                async for delta in provider.stream_chat(prompt_messages):
                    tokens.append(delta)
                    batch.append(delta)
                    broadcaster.publish(
                        conv_id,
                        SSEEvent(id=0, event_type="token", payload={"message_id": str(msg_id), "delta": delta}),
                    )
                    if len(batch) >= 15:
                        session.add(
                            EventLog(
                                conversation_id=conv_id,
                                message_id=msg_id,
                                event_type="token",
                                payload={"message_id": str(msg_id), "delta": "".join(batch)},
                            )
                        )
                        await session.commit()
                        batch.clear()

                if batch:
                    session.add(
                        EventLog(
                            conversation_id=conv_id,
                            message_id=msg_id,
                            event_type="token",
                            payload={"message_id": str(msg_id), "delta": "".join(batch)},
                        )
                    )
                    await session.commit()

            full_text = "".join(tokens).strip()
            citations = [
                {
                    "doc_slug": c["doc_slug"],
                    "title": c["title"],
                    "section": c["section"],
                    "snippet": c["content"][:200],
                    "score": float(c["score"]),
                }
                for c in retrieved_chunks
            ]
            outcome = "answered"

        async with session_factory() as session:
            msg_row = (await session.execute(select(Message).where(Message.id == msg_id))).scalar_one_or_none()
            if msg_row is not None:
                msg_row.content = full_text
                msg_row.citations = citations
                msg_row.outcome = outcome
                await session.commit()

            await broadcaster.emit_event(
                session,
                conv_id,
                "citations",
                {"message_id": str(msg_id), "citations": citations},
                message_id=msg_id,
            )
            await broadcaster.emit_event(
                session,
                conv_id,
                "message_done",
                {"message_id": str(msg_id), "content": full_text, "outcome": outcome},
                message_id=msg_id,
            )

        return {
            "response_text": full_text,
            "citations": citations,
            "outcome": outcome,
        }

    workflow = StateGraph(AgentState)
    workflow.add_node("triage", triage_node)
    workflow.add_node("gather_context", gather_context_node)
    workflow.add_node("respond", respond_node)

    workflow.add_edge(START, "triage")
    workflow.add_conditional_edges(
        "triage",
        route_after_triage,
        {"gather_context": "gather_context", "respond": "respond"},
    )
    workflow.add_edge("gather_context", "respond")
    workflow.add_edge("respond", END)

    return workflow.compile(checkpointer=checkpointer)


async def run_agent_turn_safe(
    conversation_id: uuid.UUID,
    customer_id: str,
    assistant_message_id: uuid.UUID,
    user_text: str,
    graph: Any,
    session_factory: Callable[[], AsyncSession] = AsyncSessionLocal,
    broadcaster: SSEBroadcaster = sse_broadcaster,
) -> None:
    """Run a single LangGraph turn under a per-conversation asyncio.Lock with error recovery."""
    async with conversation_locks[conversation_id]:
        try:
            async with session_factory() as session:
                stmt = (
                    select(Message)
                    .where(
                        Message.conversation_id == conversation_id,
                        Message.id != assistant_message_id,
                    )
                    .order_by(Message.created_at.desc())
                    .limit(8)
                )
                recent = list(reversed((await session.execute(stmt)).scalars().all()))
                history = [
                    {"role": m.role, "content": m.content}
                    for m in recent
                    if m.content
                ]

            config: RunnableConfig = {
                "configurable": {
                    "thread_id": str(conversation_id),
                    "customer_id": customer_id,
                }
            }
            initial_state: AgentState = {
                "conversation_id": str(conversation_id),
                "customer_id": customer_id,
                "assistant_message_id": str(assistant_message_id),
                "user_text": user_text,
                "history": history,
            }
            await graph.ainvoke(initial_state, config=config)
        except Exception as exc:
            logger.exception("Agent turn failed for conversation %s", conversation_id)
            detail = "An error occurred while generating a response. Please try again."
            async with session_factory() as session:
                msg_row = (
                    await session.execute(select(Message).where(Message.id == assistant_message_id))
                ).scalar_one_or_none()
                if msg_row is not None:
                    msg_row.outcome = "error"
                    msg_row.content = detail
                    await session.commit()

                await broadcaster.emit_event(
                    session,
                    conversation_id,
                    "error",
                    {"message_id": str(assistant_message_id), "detail": f"{detail} ({exc})"},
                    message_id=assistant_message_id,
                )
