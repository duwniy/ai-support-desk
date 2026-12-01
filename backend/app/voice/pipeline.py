import re
import uuid
from pathlib import Path

import aiofiles
from sqlalchemy.ext.asyncio import AsyncSession

from app.adapters.base import AIProvider
from app.config import settings
from app.models import Message

ALLOWED_VOICE_MIME_TYPES = {
    "audio/webm",
    "audio/ogg",
    "audio/mp4",
    "video/webm",
}
MAX_VOICE_BYTES = 15 * 1024 * 1024  # 15 MB


def ensure_media_dirs(media_root: str | None = None) -> Path:
    """Ensure voice and tts subdirectories exist under MEDIA_ROOT."""
    root = Path(media_root or settings.MEDIA_ROOT)
    (root / "voice").mkdir(parents=True, exist_ok=True)
    (root / "tts").mkdir(parents=True, exist_ok=True)
    return root


def clean_text_for_tts(text: str) -> str:
    """Strip markdown markers, leading bullets, and inline citation brackets before TTS synthesis."""
    # Remove inline source citations like [Returns & Refunds Policy — 30-Day Return Window]
    cleaned = re.sub(r"\[[^\]]+\]", "", text)
    # Remove leading markdown list bullets (- , * ) and heading hashes (# )
    cleaned = re.sub(r"(?m)^\s*(?:[-*]\s+|#+\s*)", "", cleaned)
    # Remove inline markdown formatting markers (**, __, *, `, #, ~, >)
    cleaned = re.sub(r"\*\*|__|[#*_`~>]+", "", cleaned)
    # Collapse extra newlines and whitespace
    cleaned = re.sub(r"\s+", " ", cleaned)
    return cleaned.strip()


strip_markdown_for_tts = clean_text_for_tts


async def save_voice_note(audio_bytes: bytes, media_root: str | None = None) -> str:
    """Save uploaded .webm voice bytes to MEDIA_ROOT/voice/<uuid>.webm and return relative path."""
    root = ensure_media_dirs(media_root)
    rel_path = f"voice/{uuid.uuid4()}.webm"
    abs_path = root / rel_path
    async with aiofiles.open(abs_path, "wb") as f:
        await f.write(audio_bytes)
    return rel_path


async def delete_media_file(rel_path: str, media_root: str | None = None) -> None:
    """Delete a media file relative to MEDIA_ROOT if it exists."""
    root = Path(media_root or settings.MEDIA_ROOT)
    abs_path = root / rel_path
    if abs_path.exists():
        abs_path.unlink()


async def transcribe_voice_note(
    ai_provider: AIProvider,
    audio_bytes: bytes,
    filename: str = "voice.webm",
) -> str:
    """Transcribe voice audio bytes to text using AIProvider."""
    transcript = await ai_provider.transcribe(audio_bytes, filename)
    return transcript.strip()


async def get_or_create_tts(
    session: AsyncSession,
    ai_provider: AIProvider,
    message: Message,
    media_root: str | None = None,
) -> tuple[str, bool]:
    """Return (audio_url, cached) for an assistant message, synthesizing on cache miss."""
    root = ensure_media_dirs(media_root)
    rel_path = f"tts/{message.id}.mp3"
    abs_path = root / rel_path

    if message.tts_audio_path and abs_path.is_file():
        return f"/api/client/media/tts/{message.id}.mp3", True

    clean_text = clean_text_for_tts(message.content)
    mp3_bytes = await ai_provider.synthesize(clean_text or message.content)

    async with aiofiles.open(abs_path, "wb") as f:
        await f.write(mp3_bytes)

    message.tts_audio_path = rel_path
    await session.commit()
    return f"/api/client/media/tts/{message.id}.mp3", False
