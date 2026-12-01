import asyncio
import logging
from typing import Any
import uuid

from pydantic import BaseModel
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.adapters.base import AIProvider
from app.models import KBChunk, KBDocument
from app.tenants import SHOP_TENANT_ID

logger = logging.getLogger(__name__)


class RetrievedChunk(BaseModel):
    """A retrieved knowledge base chunk with source metadata and relevance score."""

    chunk_id: str
    doc_slug: str
    title: str
    section: str
    content: str
    score: float


def reciprocal_rank_fusion(
    vec_ids: list[str],
    fts_ids: list[str],
    k: int = 60,
) -> list[tuple[str, float]]:
    """Combine vector and FTS ranked ID lists using Reciprocal Rank Fusion."""
    scores: dict[str, float] = {}
    for rank, chunk_id in enumerate(vec_ids, start=1):
        scores[chunk_id] = scores.get(chunk_id, 0.0) + 1.0 / (k + rank)
    for rank, chunk_id in enumerate(fts_ids, start=1):
        scores[chunk_id] = scores.get(chunk_id, 0.0) + 1.0 / (k + rank)
    return sorted(scores.items(), key=lambda item: item[1], reverse=True)


class HybridRetriever:
    """Hybrid pgvector cosine + PostgreSQL FTS retriever with RRF and reranker fallback."""

    def __init__(self, ai_provider: AIProvider, rerank_timeout: float = 3.0) -> None:
        self.ai_provider = ai_provider
        self.rerank_timeout = rerank_timeout

    async def retrieve(
        self,
        session: AsyncSession,
        query: str,
        filters: dict[str, str] | None = None,
        top_k: int = 4,
        *,
        tenant_id: uuid.UUID = SHOP_TENANT_ID,
    ) -> list[RetrievedChunk]:
        if not query.strip():
            return []

        q_vec = (await self.ai_provider.embed([query]))[0]
        filters = filters or {}
        category = filters.get("category")
        product_line = filters.get("product_line")

        base_conditions: list[Any] = [
            KBChunk.tenant_id == tenant_id,
            KBDocument.tenant_id == tenant_id,
        ]
        if category:
            base_conditions.append(KBDocument.category == category)
        if product_line:
            base_conditions.append(KBDocument.product_line == product_line)

        vec_stmt = (
            select(KBChunk, KBDocument)
            .join(KBDocument, KBChunk.document_id == KBDocument.id)
            .where(*base_conditions)
            .order_by(KBChunk.embedding.cosine_distance(q_vec))
            .limit(20)
        )
        vec_rows = (await session.execute(vec_stmt)).all()

        ts_query = func.plainto_tsquery("english", query)
        fts_stmt = (
            select(KBChunk, KBDocument)
            .join(KBDocument, KBChunk.document_id == KBDocument.id)
            .where(*base_conditions, KBChunk.search_tsv.op("@@")(ts_query))
            .order_by(func.ts_rank_cd(KBChunk.search_tsv, ts_query).desc())
            .limit(20)
        )
        fts_rows = (await session.execute(fts_stmt)).all()

        chunk_map: dict[str, tuple[KBChunk, KBDocument]] = {}
        vec_ids: list[str] = []
        for chunk, doc in vec_rows:
            cid = str(chunk.id)
            chunk_map[cid] = (chunk, doc)
            vec_ids.append(cid)

        fts_ids: list[str] = []
        for chunk, doc in fts_rows:
            cid = str(chunk.id)
            chunk_map[cid] = (chunk, doc)
            fts_ids.append(cid)

        if not chunk_map:
            return []

        fused = reciprocal_rank_fusion(vec_ids, fts_ids)[:10]
        candidates: list[RetrievedChunk] = []
        for cid, rrf_score in fused:
            chunk, doc = chunk_map[cid]
            meta = chunk.chunk_metadata or {}
            candidates.append(
                RetrievedChunk(
                    chunk_id=cid,
                    doc_slug=meta.get("doc_slug", doc.slug),
                    title=meta.get("title", doc.title),
                    section=meta.get("section", doc.title),
                    content=chunk.content,
                    score=rrf_score,
                )
            )

        try:
            reranked = await asyncio.wait_for(
                self.ai_provider.rerank(query, [c.content for c in candidates], top_n=top_k),
                timeout=self.rerank_timeout,
            )
            results: list[RetrievedChunk] = []
            for idx, rerank_score in reranked:
                if 0 <= idx < len(candidates):
                    item = candidates[idx].model_copy(update={"score": float(rerank_score)})
                    results.append(item)
            if results:
                return results[:top_k]
        except Exception as exc:
            logger.warning("Reranker failed or timed out (%s); falling back to RRF top-%d", exc, top_k)

        return candidates[:top_k]
