import asyncio
from pathlib import Path
from types import SimpleNamespace
import uuid

from app.adapters.mock import MockAIProvider
from app.cli.seed_kb import chunk_document, parse_kb_file, seed_document
from app.rag.retriever import HybridRetriever, reciprocal_rank_fusion


def test_parse_and_chunk_kb_document(tmp_path: Path):
    md_file = tmp_path / "shipping_policy.md"
    md_file.write_text(
        "---\ntitle: Shipping Policy\ncategory: shipping\nproduct_line: general\n---\n"
        "## Domestic Shipping\nStandard shipping takes 3-5 business days.\n",
        encoding="utf-8",
    )
    doc = parse_kb_file(md_file)
    assert doc.slug == "shipping_policy"
    assert doc.title == "Shipping Policy"
    assert doc.category == "shipping"
    assert len(doc.content_hash) == 64

    chunks = chunk_document(doc)
    assert len(chunks) == 1
    assert chunks[0].content.startswith("[Shipping Policy — Domestic Shipping]")


async def test_seed_document_sha256_deduplication(tmp_path: Path):
    md_file = tmp_path / "returns.md"
    md_file.write_text(
        "---\ntitle: Returns\ncategory: returns\n---\n## Window\n30 days.\n",
        encoding="utf-8",
    )
    doc = parse_kb_file(md_file)

    embed_calls = 0

    class CountingMockProvider(MockAIProvider):
        async def embed(self, texts: list[str]) -> list[list[float]]:
            nonlocal embed_calls
            embed_calls += 1
            return await super().embed(texts)

    stored_hashes: dict[str, str] = {}
    doc_id = uuid.uuid4()

    class FakeSession:
        def begin(self):
            return self

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            pass

        def add(self, obj):
            pass

        async def execute(self, stmt):
            sql = str(stmt)
            if "SELECT kb_documents.id" in sql:
                if doc.slug in stored_hashes:
                    return SimpleNamespace(first=lambda: SimpleNamespace(id=doc_id, content_hash=stored_hashes[doc.slug]))
                return SimpleNamespace(first=lambda: None)
            if "INSERT INTO kb_documents" in sql:
                stored_hashes[doc.slug] = doc.content_hash
                return SimpleNamespace(scalar_one=lambda: doc_id)
            return SimpleNamespace()

    provider = CountingMockProvider()
    session = FakeSession()

    status1 = await seed_document(session, doc, provider)
    assert status1 == "seeded"
    assert embed_calls == 1

    # Second run with identical content_hash -> skipped, 0 embed calls
    status2 = await seed_document(session, doc, provider)
    assert status2 == "skipped"
    assert embed_calls == 1


def test_reciprocal_rank_fusion():
    fused = reciprocal_rank_fusion(["c1", "c2", "c3"], ["c2", "c4", "c1"])
    ids = [cid for cid, _ in fused]
    # c1 (ranks 1 and 3) and c2 (ranks 2 and 1) should top c3 and c4
    assert set(ids[:2]) == {"c1", "c2"}


async def test_hybrid_retriever_rerank_and_timeout_fallback():
    doc = SimpleNamespace(slug="shipping_policy", title="Shipping Policy")
    c1 = SimpleNamespace(
        id=uuid.uuid4(),
        content="[Shipping Policy — Domestic] Standard shipping takes 3-5 business days.",
        chunk_metadata={"doc_slug": "shipping_policy", "title": "Shipping Policy", "section": "Domestic"},
    )
    c2 = SimpleNamespace(
        id=uuid.uuid4(),
        content="[Shipping Policy — Overnight] Overnight express takes 1 business day.",
        chunk_metadata={"doc_slug": "shipping_policy", "title": "Shipping Policy", "section": "Overnight"},
    )

    class FakeSession:
        async def execute(self, stmt):
            return SimpleNamespace(all=lambda: [(c1, doc), (c2, doc)])

    class FailingRerankProvider(MockAIProvider):
        async def rerank(self, query: str, documents: list[str], top_n: int = 4):
            await asyncio.sleep(0.2)
            raise RuntimeError("Reranker unavailable")

    retriever = HybridRetriever(FailingRerankProvider(), rerank_timeout=0.05)
    results = await retriever.retrieve(FakeSession(), "shipping business days", top_k=2)
    assert len(results) == 2
    assert results[0].doc_slug == "shipping_policy"
