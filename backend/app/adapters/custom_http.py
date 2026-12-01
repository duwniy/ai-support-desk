import json
from collections.abc import AsyncIterator
from typing import TypeVar

import httpx
from pydantic import BaseModel

from app.adapters.base import AIProvider
from app.config import settings

T = TypeVar("T", bound=BaseModel)


class HttpCustomAIProvider(AIProvider):
    """HTTP client adapter for an OpenAI-compatible Custom AI API + Reranker."""

    def __init__(self) -> None:
        self.base_url = settings.CUSTOM_AI_BASE_URL.rstrip("/")
        self.headers = {
            "Authorization": f"Bearer {settings.CUSTOM_AI_API_KEY}",
        }
        self._short_timeout = httpx.Timeout(5.0, connect=3.0)
        self._long_timeout = httpx.Timeout(60.0, connect=5.0)

    async def embed(self, texts: list[str]) -> list[list[float]]:
        async with httpx.AsyncClient(timeout=self._short_timeout) as client:
            response = await client.post(
                f"{self.base_url}/embeddings",
                headers=self.headers,
                json={"model": settings.EMBEDDING_MODEL, "input": texts},
            )
            response.raise_for_status()
            data = response.json()
        items = sorted(data["data"], key=lambda item: item["index"])
        return [item["embedding"] for item in items]

    async def rerank(self, query: str, documents: list[str], top_n: int = 4) -> list[tuple[int, float]]:
        async with httpx.AsyncClient(timeout=self._short_timeout) as client:
            response = await client.post(
                f"{self.base_url}/rerank",
                headers=self.headers,
                json={
                    "model": settings.RERANK_MODEL,
                    "query": query,
                    "documents": documents,
                    "top_n": top_n,
                },
            )
            response.raise_for_status()
            data = response.json()
        results = data.get("results", [])
        return [(int(r["index"]), float(r["relevance_score"])) for r in results[:top_n]]

    async def chat_structured(self, messages: list[dict[str, str]], response_schema: type[T]) -> T:
        async with httpx.AsyncClient(timeout=self._long_timeout) as client:
            response = await client.post(
                f"{self.base_url}/chat/completions",
                headers=self.headers,
                json={
                    "model": settings.LLM_MODEL,
                    "messages": messages,
                    "temperature": 0,
                    "response_format": {"type": "json_object"},
                },
            )
            response.raise_for_status()
            data = response.json()
        content = data["choices"][0]["message"]["content"].strip()
        if content.startswith("```"):
            lines = content.splitlines()
            if lines and lines[0].startswith("```"):
                lines = lines[1:]
            if lines and lines[-1].strip() == "```":
                lines = lines[:-1]
            content = "\n".join(lines).strip()
        return response_schema.model_validate_json(content)

    async def stream_chat(self, messages: list[dict[str, str]]) -> AsyncIterator[str]:
        async with httpx.AsyncClient(timeout=self._long_timeout) as client:
            async with client.stream(
                "POST",
                f"{self.base_url}/chat/completions",
                headers=self.headers,
                json={
                    "model": settings.LLM_MODEL,
                    "messages": messages,
                    "temperature": 0.2,
                    "stream": True,
                },
            ) as response:
                response.raise_for_status()
                async for line in response.aiter_lines():
                    if not line.startswith("data: "):
                        continue
                    payload = line[6:].strip()
                    if payload == "[DONE]":
                        break
                    chunk = json.loads(payload)
                    delta = chunk["choices"][0].get("delta", {}).get("content")
                    if delta:
                        yield delta

    async def transcribe(self, audio_bytes: bytes, filename: str) -> str:
        async with httpx.AsyncClient(timeout=self._long_timeout) as client:
            response = await client.post(
                f"{self.base_url}/audio/transcriptions",
                headers=self.headers,
                data={"model": settings.STT_MODEL},
                files={"file": (filename, audio_bytes, "audio/webm")},
            )
            response.raise_for_status()
            data = response.json()
        return data.get("text", "").strip()

    async def synthesize(self, text: str) -> bytes:
        async with httpx.AsyncClient(timeout=self._long_timeout) as client:
            response = await client.post(
                f"{self.base_url}/audio/speech",
                headers=self.headers,
                json={
                    "model": settings.TTS_MODEL,
                    "input": text,
                    "voice": settings.TTS_VOICE,
                    "response_format": "mp3",
                },
            )
            response.raise_for_status()
            return response.content
