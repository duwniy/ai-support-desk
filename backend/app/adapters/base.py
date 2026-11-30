from abc import ABC, abstractmethod
from collections.abc import AsyncIterator
from typing import TypeVar

from pydantic import BaseModel

T = TypeVar("T", bound=BaseModel)


class AIProvider(ABC):
    """Abstract interface for LLM, Embeddings, Reranker, STT, and TTS providers."""

    @abstractmethod
    async def embed(self, texts: list[str]) -> list[list[float]]:
        """Generate embedding vectors for a batch of input texts."""

    @abstractmethod
    async def rerank(self, query: str, documents: list[str], top_n: int = 4) -> list[tuple[int, float]]:
        """Rerank candidate documents for a query, returning (index, score) pairs."""

    @abstractmethod
    async def chat_structured(self, messages: list[dict[str, str]], response_schema: type[T]) -> T:
        """Execute a non-streaming chat completion returning a validated Pydantic model."""

    @abstractmethod
    def stream_chat(self, messages: list[dict[str, str]]) -> AsyncIterator[str]:
        """Stream chat completion text deltas."""

    @abstractmethod
    async def transcribe(self, audio_bytes: bytes, filename: str) -> str:
        """Transcribe audio bytes to text (STT)."""

    @abstractmethod
    async def synthesize(self, text: str) -> bytes:
        """Synthesize text into MP3 audio bytes (TTS)."""
