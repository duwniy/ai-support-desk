import hashlib
import re
import uuid
from dataclasses import dataclass
from typing import Any

import yaml
from sqlalchemy import delete, func, select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.adapters.base import AIProvider
from app.models import KBChunk, KBDocument
from app.tenants import SHOP_TENANT_ID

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


def parse_frontmatter(text: str) -> tuple[dict[str, str], str]:
    match = re.match(r"^---\s*\n(.*?)\n---\s*\n(.*)$", text, re.DOTALL)
    if not match:
        return {}, text
    meta = yaml.safe_load(match.group(1)) or {}
    if not isinstance(meta, dict):
        meta = {}
    return {str(k): str(v) for k, v in meta.items()}, match.group(2)


def split_markdown_sections(body: str, fallback_title: str) -> list[ParsedSection]:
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


def parse_kb_text(
    *,
    slug: str,
    raw_text: str,
    title: str | None = None,
    category: str | None = None,
    product_line: str | None = None,
    content_hash: str | None = None,
) -> ParsedDocument:
    meta, body = parse_frontmatter(raw_text)
    resolved_slug = slug.lower()
    resolved_title = (title or "").strip() or meta.get("title") or resolved_slug.replace("_", " ").replace("-", " ").title()
    resolved_category = (category or "").strip() or meta.get("category") or "general"
    resolved_product_line = (product_line or "").strip() or meta.get("product_line") or "general"
    resolved_hash = content_hash or hashlib.sha256(raw_text.encode("utf-8")).hexdigest()

    sections = split_markdown_sections(body, fallback_title=resolved_title)
    if not sections and body.strip():
        sections = [ParsedSection(heading=resolved_title, body=body.strip())]

    return ParsedDocument(
        slug=resolved_slug,
        title=resolved_title,
        category=resolved_category,
        product_line=resolved_product_line,
        content_hash=resolved_hash,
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


async def upsert_parsed_document(
    session: AsyncSession,
    doc: ParsedDocument,
    ai_provider: AIProvider,
    *,
    tenant_id: uuid.UUID = SHOP_TENANT_ID,
    skip_if_unchanged: bool = True,
    manage_transaction: bool = True,
) -> dict[str, Any]:
    """Chunk, embed, and upsert a ParsedDocument into kb_documents + kb_chunks scoped to tenant_id."""
    if skip_if_unchanged:
        existing = await session.execute(
            select(KBDocument.id, KBDocument.content_hash).where(
                KBDocument.tenant_id == tenant_id,
                KBDocument.slug == doc.slug,
            )
        )
        row = existing.first()
        if row is not None and row.content_hash == doc.content_hash:
            return {
                "status": "skipped",
                "id": str(row.id),
                "tenant_id": str(tenant_id),
                "slug": doc.slug,
                "title": doc.title,
                "category": doc.category,
                "product_line": doc.product_line,
                "chunk_count": 0,
            }

    chunks = chunk_document(doc)
    embeddings = await ai_provider.embed([c.content for c in chunks]) if chunks else []

    async def _write() -> uuid.UUID:
        upsert_stmt = (
            pg_insert(KBDocument)
            .values(
                id=uuid.uuid4(),
                tenant_id=tenant_id,
                slug=doc.slug,
                title=doc.title,
                category=doc.category,
                product_line=doc.product_line,
                content_hash=doc.content_hash,
            )
            .on_conflict_do_update(
                index_elements=[KBDocument.tenant_id, KBDocument.slug],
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
                    tenant_id=tenant_id,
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
        return doc_id

    if manage_transaction:
        if getattr(session, "in_transaction", lambda: False)():
            await session.rollback()
        async with session.begin():
            doc_id = await _write()
    else:
        doc_id = await _write()

    return {
        "status": "seeded",
        "id": str(doc_id),
        "tenant_id": str(tenant_id),
        "slug": doc.slug,
        "title": doc.title,
        "category": doc.category,
        "product_line": doc.product_line,
        "chunk_count": len(chunks),
    }


async def ingest_kb_document(
    db: AsyncSession,
    ai_provider: AIProvider,
    slug: str,
    title: str | None,
    content: str,
    category: str = "general",
    product_line: str = "general",
    tenant_id: uuid.UUID = SHOP_TENANT_ID,
) -> dict[str, Any]:
    """Reusable tenant-scoped KB ingestion helper for API uploads and CLI seeding."""
    doc = parse_kb_text(
        slug=slug,
        raw_text=content,
        title=title,
        category=category,
        product_line=product_line,
    )
    return await upsert_parsed_document(
        db,
        doc,
        ai_provider,
        tenant_id=tenant_id,
        skip_if_unchanged=False,
        manage_transaction=False,
    )
