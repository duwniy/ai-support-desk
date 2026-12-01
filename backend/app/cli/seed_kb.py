import argparse
import asyncio
import hashlib
import logging
from pathlib import Path

from sqlalchemy.ext.asyncio import AsyncSession

from app.adapters import get_ai_provider
from app.adapters.base import AIProvider
from app.db import AsyncSessionLocal
from app.kb.ingest import (
    ChunkPayload,
    ParsedDocument,
    ParsedSection,
    chunk_document,
    parse_kb_text,
    upsert_parsed_document,
)

logger = logging.getLogger(__name__)

SUPPORTED_EXTENSIONS = {".md", ".txt", ".pdf", ".docx"}

__all__ = [
    "ChunkPayload",
    "ParsedDocument",
    "ParsedSection",
    "chunk_document",
    "parse_kb_file",
    "seed_document",
    "seed_directory",
    "main",
]


def _extract_raw_text(path: Path, raw_bytes: bytes) -> str:
    ext = path.suffix.lower()
    if ext in {".md", ".txt"}:
        return raw_bytes.decode("utf-8")
    if ext == ".pdf":
        import io
        from pypdf import PdfReader

        reader = PdfReader(io.BytesIO(raw_bytes))
        return "\n\n".join(page.extract_text() or "" for page in reader.pages)
    if ext == ".docx":
        import io
        from docx import Document

        doc = Document(io.BytesIO(raw_bytes))
        return "\n\n".join(p.text for p in doc.paragraphs if p.text.strip())
    raise ValueError(f"Unsupported file extension: {ext}")


def parse_kb_file(path: Path) -> ParsedDocument:
    """Parse a knowledge base file into metadata, content hash, and sections."""
    raw_bytes = path.read_bytes()
    content_hash = hashlib.sha256(raw_bytes).hexdigest()
    raw_text = _extract_raw_text(path, raw_bytes)
    return parse_kb_text(slug=path.stem, raw_text=raw_text, content_hash=content_hash)


async def seed_document(
    session: AsyncSession,
    doc: ParsedDocument,
    ai_provider: AIProvider,
) -> str:
    """Seed a single parsed document if its content_hash changed. Returns 'skipped' or 'seeded'."""
    result = await upsert_parsed_document(
        session,
        doc,
        ai_provider,
        skip_if_unchanged=True,
        manage_transaction=True,
    )
    return str(result["status"])


async def seed_directory(kb_dir: Path, ai_provider: AIProvider | None = None) -> dict[str, int]:
    """Scan kb_dir and seed all supported documents into PostgreSQL."""
    provider = ai_provider or get_ai_provider()
    files = sorted(p for p in kb_dir.iterdir() if p.is_file() and p.suffix.lower() in SUPPORTED_EXTENSIONS)

    stats = {"seeded": 0, "skipped": 0}
    async with AsyncSessionLocal() as session:
        for file_path in files:
            doc = await asyncio.to_thread(parse_kb_file, file_path)
            status = await seed_document(session, doc, provider)
            stats[status] += 1
            logger.info("KB %s: %s (%s)", status, doc.slug, file_path.name)

    return stats


def _resolve_default_kb_dir() -> Path:
    for candidate in (Path("/app/knowledge_base"), Path("knowledge_base"), Path("../knowledge_base")):
        if candidate.is_dir():
            return candidate
    return Path("knowledge_base")


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    parser = argparse.ArgumentParser(description="Seed knowledge_base documents into PostgreSQL.")
    parser.add_argument("--dir", type=Path, default=_resolve_default_kb_dir(), help="Path to knowledge_base directory")
    args = parser.parse_args()

    stats = asyncio.run(seed_directory(args.dir))
    print(f"KB seeding complete: seeded={stats['seeded']}, skipped={stats['skipped']}")


if __name__ == "__main__":
    main()
