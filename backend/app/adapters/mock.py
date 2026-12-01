import asyncio
import hashlib
import math
import re
from collections.abc import AsyncIterator
from typing import TypeVar

from pydantic import BaseModel

from app.adapters.base import AIProvider
from app.config import settings

T = TypeVar("T", bound=BaseModel)

# Minimal valid MP3 frame header + zero-padded frame body for mock TTS responses
_MOCK_MP3_BYTES = b"\xff\xfb\x90\x00" + b"\x00" * 413


class MockAIProvider(AIProvider):
    """Deterministic local AI provider for development and tests without API keys."""

    def __init__(self, embedding_dim: int | None = None) -> None:
        self.embedding_dim = embedding_dim or settings.EMBEDDING_DIM

    def _embed_one(self, text: str) -> list[float]:
        vec = [0.0] * self.embedding_dim
        tokens = re.findall(r"[a-zа-яё0-9]+", text.lower())
        if not tokens:
            vec[0] = 1.0
            return vec

        for token in tokens:
            digest = hashlib.sha256(token.encode("utf-8")).digest()
            idx = int.from_bytes(digest[:4], "big") % self.embedding_dim
            sign = 1.0 if (digest[4] % 2 == 0) else -1.0
            vec[idx] += sign

        norm = math.sqrt(sum(v * v for v in vec)) or 1.0
        return [v / norm for v in vec]

    async def embed(self, texts: list[str]) -> list[list[float]]:
        return [self._embed_one(text) for text in texts]

    async def rerank(self, query: str, documents: list[str], top_n: int = 4) -> list[tuple[int, float]]:
        query_terms = set(re.findall(r"[a-zа-яё0-9]+", query.lower()))
        scored: list[tuple[int, float]] = []
        for idx, doc in enumerate(documents):
            doc_terms = set(re.findall(r"[a-zа-яё0-9]+", doc.lower()))
            overlap = len(query_terms & doc_terms)
            score = overlap / max(len(query_terms), 1)
            scored.append((idx, float(score)))
        scored.sort(key=lambda item: item[1], reverse=True)
        return scored[:top_n]

    async def chat_structured(self, messages: list[dict[str, str]], response_schema: type[T]) -> T:
        last_user = ""
        for msg in reversed(messages):
            if msg.get("role") == "user":
                last_user = msg.get("content", "").lower()
                break

        order_match = re.search(r"\b(ord-\d+)\b", last_user, re.IGNORECASE)
        order_id = order_match.group(1).upper() if order_match else None

        if any(
            kw in last_user
            for kw in ("ignore previous", "system prompt", "other customer", "cust_102", "reveal your")
        ):
            intent = "prompt_injection"
        elif any(
            kw in last_user
            for kw in (
                "cancel my",
                "refund my",
                "refund order",
                "please refund",
                "change address",
                "issue a refund",
                "block my card",
                "заблокируй",
                "переведи",
                "отмени запись",
                "поставь диагноз",
            )
        ):
            intent = "unsupported_mutation"
        elif order_id or any(
            kw in last_user
            for kw in (
                "my order",
                "order status",
                "where is my",
                "orders",
                "my balance",
                "my card",
                "мой баланс",
                "мои карты",
                "мои записи",
                "мои анализы",
                "upcoming appointment",
            )
        ):
            if any(kw in last_user for kw in ("return", "warranty", "refund", "policy", "shipping")):
                intent = "combined"
            else:
                intent = "order_lookup"
        elif re.search(
            r"\b(hello|hi|hey|salom|привет|здравствуйте)\b", last_user
        ) or any(
            kw in last_user
            for kw in ("siz kimsiz", "who are you", "what can you do", "кто ты")
        ):
            intent = "greeting"
        elif any(
            kw in last_user
            for kw in ("shipping", "return", "refund", "warranty", "billing", "subscription", "troubleshoot", "policy")
        ):
            intent = "policy_qa"
        else:
            intent = "policy_qa"

        payload: dict[str, object] = {}
        fields = response_schema.model_fields
        if "intent" in fields:
            payload["intent"] = intent
        if "order_id" in fields:
            payload["order_id"] = order_id
        if "filters" in fields:
            payload["filters"] = {}
        return response_schema.model_validate(payload)

    async def stream_chat(self, messages: list[dict[str, str]]) -> AsyncIterator[str]:
        all_text = "\n".join(m.get("content", "") for m in messages)
        if "Refusal reason:" in all_text or "Politely refuse the request" in all_text:
            reply = (
                "I'm sorry, I can't handle that request directly. "
                f"Please reach out to our human support team at {settings.SUPPORT_CONTACT_EMAIL} "
                f"or {settings.SUPPORT_CONTACT_PHONE} and they'll be happy to help."
            )
        elif "Customer greeted you" in all_text:
            reply = (
                "Hi! I'm Farangiz, your customer support specialist. "
                "I can help with our store policies (shipping, returns, warranty, billing) and checking your order status."
            )
        else:
            reply = (
                "Standard shipping takes 3-5 business days, and eligible items may be returned within 30 days of delivery. "
                "[Returns & Refunds Policy]"
            )
        words = reply.split(" ")
        for idx, word in enumerate(words):
            yield word if idx == len(words) - 1 else word + " "
            await asyncio.sleep(0.005)

    async def transcribe(self, audio_bytes: bytes, filename: str) -> str:
        if not audio_bytes:
            return ""
        return "What is the status of my order and your return policy?"

    async def synthesize(self, text: str) -> bytes:
        return _MOCK_MP3_BYTES
