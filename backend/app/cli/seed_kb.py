import argparse
import asyncio
import hashlib
import logging
import re
import uuid
from dataclasses import dataclass
from pathlib import Path

import yaml
from sqlalchemy import delete, func, select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.adapters import get_ai_provider
from app.adapters.base import AIProvider
from app.db import AsyncSessionLocal
from app.models import KBChunk, KBDocument

logger = logging.getLogger(__name__)

SUPPORTED_EXTENSIONS = {".md", ".txt", ".pdf", ".docx"}
CHUNK_TARGET_CHARS = 600
CHUNK_OVERLAP_CHARS = 100


@dataclass
class ParsedSection:
    heading: str
    body: str


@dataclass
class ParsedDocument:
    slug: str
    title: str
    category: str
    product_line: str
    content_hash: str
    sections: list[ParsedSection]


@dataclass
class ChunkPayload:
    chunk_index: int
    content: str
    section: str


def _parse_frontmatter(text: str) -> tuple[dict[str, str], str]:
    match = re.match(r"^---\s*\n(.*?)\n---\s*\n(.*)$", text, re.DOTALL)
    if not match:
        return {}, text
    meta = yaml.safe_load(match.group(1)) or {}
    if not isinstance(meta, dict):
        meta = {}
    return {str(k): str(v) for k, v in meta.items()}, match.group(2)


def _split_markdown_sections(body: str, fallback_title: str) -> list[ParsedSection]:
    sections: list[ParsedSection] = []
    current_heading = fallback_title
    current_lines: list[str] = []

    for line in body.splitlines():
        heading_match = re.match(r"^#{1,3}\s+(.+)$", line.strip())
        if heading_match:
            joined = "\n".join(current_lines).strip()
            if joined:
                sections.append(ParsedSection(heading=current_heading, body=joined))
            current_heading = heading_match.group(1).strip()
            current_lines = []
        else:
            current_lines.append(line)

    joined = "\n".join(current_lines).strip()
    if joined:
        sections.append(ParsedSection(heading=current_heading, body=joined))
    return sections


def _extract_raw_text(path: Path, raw_bytes: bytes) -> str:
    ext = path.suffix.lower()
    if ext in {".md", ".txt"}:
        return raw_bytes.decode("utf-8")
    if ext == ".pdf":
        from pypdf import PdfReader
        import io

        reader = PdfReader(io.BytesIO(raw_bytes))
        return "\n\n".join(page.extract_text() or "" for page in reader.pages)
    if ext == ".docx":
        from docx import Document
        import io

        doc = Document(io.BytesIO(raw_bytes))
        return "\n\n".join(p.text for p in doc.paragraphs if p.text.strip())
    raise ValueError(f"Unsupported file extension: {ext}")


def parse_kb_file(path: Path) -> ParsedDocument:
    """Parse a knowledge base file into metadata, content hash, and sections."""
    raw_bytes = path.read_bytes()
    content_hash = hashlib.sha256(raw_bytes).hexdigest()
    raw_text = _extract_raw_text(path, raw_bytes)

    meta, body = _parse_frontmatter(raw_text)
    slug = path.stem.lower()
    title = meta.get("title") or slug.replace("_", " ").title()
    category = meta.get("category") or "general"
    product_line = meta.get("product_line") or "general"

    sections = _split_markdown_sections(body, fallback_title=title)
    if not sections and body.strip():
        sections = [ParsedSection(heading=title, body=body.strip())]

    return ParsedDocument(
        slug=slug,
        title=title,
        category=category,
        product_line=product_line,
        content_hash=content_hash,
        sections=sections,
    )


def chunk_document(doc: ParsedDocument) -> list[ChunkPayload]:
    """Split document sections into overlapping chunks prefixed with document and section titles."""
    chunks: list[ChunkPayload] = []
    chunk_index = 0

    for section in doc.sections:
        prefix = f"[{doc.title} — {section.heading}]\n"
        text = section.body.strip()
        if not text:
            continue

        start = 0
        while start < len(text):
            end = min(start + CHUNK_TARGET_CHARS, len(text))
            if end < len(text):
                split_at = text.rfind(" ", start + CHUNK_TARGET_CHARS // 2, end)
                if split_at > start:
                    end = split_at

            slice_text = text[start:end].strip()
            if slice_text:
                chunks.append(
                    ChunkPayload(
                        chunk_index=chunk_index,
                        content=f"{prefix}{slice_text}",
                        section=section.heading,
                    )
                )
                chunk_index += 1

            if end >= len(text):
                break
            start = max(end - CHUNK_OVERLAP_CHARS, start + 1)

    return chunks


async def seed_document(
    session: AsyncSession,
    doc: ParsedDocument,
    ai_provider: AIProvider,
) -> str:
    """Seed a single parsed document if its content_hash changed. Returns 'skipped' or 'seeded'."""
    existing = await session.execute(
        select(KBDocument.id, KBDocument.content_hash).where(KBDocument.slug == doc.slug)
    )
    row = existing.first()
    if row is not None and row.content_hash == doc.content_hash:
        return "skipped"

    chunks = chunk_document(doc)
    embeddings = await ai_provider.embed([c.content for c in chunks]) if chunks else []

    async with session.begin():
        upsert_stmt = (
            pg_insert(KBDocument)
            .values(
                id=uuid.uuid4(),
                slug=doc.slug,
                title=doc.title,
                category=doc.category,
                product_line=doc.product_line,
                content_hash=doc.content_hash,
            )
            .on_conflict_do_update(
                index_elements=[KBDocument.slug],
                set_={
                    "title": doc.title,
                    "category": doc.category,
                    "product_line": doc.product_line,
                    "content_hash": doc.content_hash,
                    "updated_at": func.now(),
                },
            )
            .returning(KBDocument.id)
        )
        doc_id = (await session.execute(upsert_stmt)).scalar_one()

        await session.execute(delete(KBChunk).where(KBChunk.document_id == doc_id))

        for chunk, vector in zip(chunks, embeddings, strict=True):
            session.add(
                KBChunk(
                    id=uuid.uuid4(),
                    document_id=doc_id,
                    chunk_index=chunk.chunk_index,
                    content=chunk.content,
                    search_tsv=func.to_tsvector("english", chunk.content),
                    embedding=vector,
                    chunk_metadata={
                        "doc_slug": doc.slug,
                        "title": doc.title,
                        "section": chunk.section,
                    },
                )
            )

    return "seeded"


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
