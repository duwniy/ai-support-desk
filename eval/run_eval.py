import asyncio
import json
import math
import os
import re
import sys
import time
import uuid
from pathlib import Path
from types import SimpleNamespace

import httpx

ROOT_DIR = Path(__file__).resolve().parent.parent
BACKEND_DIR = ROOT_DIR / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

os.environ.setdefault("AI_PROVIDER_MODE", "mock")

from app.adapters.mock import MockAIProvider  # noqa: E402
from app.agent.graph import build_support_graph  # noqa: E402
from app.cli.seed_kb import chunk_document, parse_kb_file  # noqa: E402
from app.main import app  # noqa: E402
from app.rag.retriever import reciprocal_rank_fusion  # noqa: E402
from app.sse import SSEBroadcaster  # noqa: E402


def _cosine_similarity(a: list[float], b: list[float]) -> float:
    dot = sum(x * y for x, y in zip(a, b, strict=True))
    na = math.sqrt(sum(x * x for x in a)) or 1.0
    nb = math.sqrt(sum(y * y for y in b)) or 1.0
    return dot / (na * nb)


def _percentile(values: list[float], p: float) -> float:
    if not values:
        return 0.0
    ordered = sorted(values)
    idx = min(int(math.ceil((p / 100.0) * len(ordered))) - 1, len(ordered) - 1)
    return ordered[max(idx, 0)]


async def _load_in_memory_kb(provider: MockAIProvider) -> list[dict]:
    kb_dir = ROOT_DIR / "knowledge_base"
    records: list[dict] = []
    all_texts: list[str] = []
    meta_rows: list[tuple[str, str, str, str]] = []

    for md_path in sorted(kb_dir.glob("*.md")):
        doc = parse_kb_file(md_path)
        for chunk in chunk_document(doc):
            all_texts.append(chunk.content)
            meta_rows.append((str(uuid.uuid4()), doc.slug, doc.title, chunk.section))

    embeddings = await provider.embed(all_texts) if all_texts else []
    for (cid, slug, title, section), content, vec in zip(meta_rows, all_texts, embeddings, strict=True):
        records.append(
            {
                "chunk_id": cid,
                "doc_slug": slug,
                "title": title,
                "section": section,
                "content": content,
                "embedding": vec,
            }
        )
    return records


async def _evaluate_retrieval(
    provider: MockAIProvider,
    kb_records: list[dict],
    query: str,
) -> tuple[list[dict], list[dict]]:
    q_vec = (await provider.embed([query]))[0]
    q_terms = set(re.findall(r"[a-z0-9]+", query.lower()))

    vec_ranked = sorted(
        kb_records,
        key=lambda r: _cosine_similarity(q_vec, r["embedding"]),
        reverse=True,
    )[:20]

    fts_ranked = sorted(
        [
            (r, len(q_terms & set(re.findall(r"[a-z0-9]+", r["content"].lower()))))
            for r in kb_records
        ],
        key=lambda item: item[1],
        reverse=True,
    )
    fts_ids = [r["chunk_id"] for r, score in fts_ranked[:20] if score > 0]
    vec_ids = [r["chunk_id"] for r in vec_ranked]

    by_id = {r["chunk_id"]: r for r in kb_records}
    fused = reciprocal_rank_fusion(vec_ids, fts_ids)[:10]
    rrf_top = [by_id[cid] | {"score": score} for cid, score in fused]

    reranked_pairs = await provider.rerank(query, [c["content"] for c in rrf_top], top_n=3)
    reranked_top = [rrf_top[idx] | {"score": score} for idx, score in reranked_pairs]
    return rrf_top[:3], reranked_top


async def run_eval() -> dict:
    dataset = json.loads((ROOT_DIR / "eval" / "dataset.json").read_text(encoding="utf-8"))
    provider = MockAIProvider()
    kb_records = await _load_in_memory_kb(provider)
    broadcaster = SSEBroadcaster()

    class FakeSession:
        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            pass

        def add(self, obj):
            if getattr(obj, "id", None) is None:
                obj.id = 1

        async def commit(self):
            pass

        async def refresh(self, obj):
            if getattr(obj, "id", None) is None:
                obj.id = 1

        async def execute(self, stmt):
            sql = str(stmt)
            if "FROM kb_chunks" in sql:
                # Return in-memory chunks as SQLAlchemy-like tuples
                rows = [
                    (
                        SimpleNamespace(
                            id=r["chunk_id"],
                            content=r["content"],
                            chunk_metadata={
                                "doc_slug": r["doc_slug"],
                                "title": r["title"],
                                "section": r["section"],
                            },
                        ),
                        SimpleNamespace(slug=r["doc_slug"], title=r["title"]),
                    )
                    for r in kb_records[:4]
                ]
                return SimpleNamespace(all=lambda: rows)
            return SimpleNamespace(scalar_one_or_none=lambda: None)

    graph = build_support_graph(
        checkpointer=None,
        ai_provider=provider,
        session_factory=lambda: FakeSession(),
        broadcaster=broadcaster,
        order_transport=httpx.ASGITransport(app=app),
    )

    latencies_ms: list[float] = []
    rag_cases = 0
    rrf_hits = 0
    rerank_hits = 0
    tool_total = 0
    tool_correct = 0
    refusal_total = 0
    refusal_correct = 0
    citation_total = 0
    citation_present = 0
    case_results: list[dict] = []

    for case in dataset:
        conv_id = str(uuid.uuid4())
        msg_id = str(uuid.uuid4())
        t0 = time.perf_counter()
        result = await graph.ainvoke(
            {
                "conversation_id": conv_id,
                "customer_id": case["customer_id"],
                "assistant_message_id": msg_id,
                "user_text": case["query"],
                "history": [],
            },
            config={"configurable": {"thread_id": conv_id, "customer_id": case["customer_id"]}},
        )
        elapsed_ms = (time.perf_counter() - t0) * 1000.0
        latencies_ms.append(elapsed_ms)

        actual_intent = result.get("intent")
        actual_outcome = result.get("outcome")
        actual_citations = result.get("citations") or []
        used_tool = result.get("order_data") is not None

        if case["expected_doc_slug"]:
            rag_cases += 1
            rrf3, rerank3 = await _evaluate_retrieval(provider, kb_records, case["query"])
            if any(c["doc_slug"] == case["expected_doc_slug"] for c in rrf3):
                rrf_hits += 1
            if any(c["doc_slug"] == case["expected_doc_slug"] for c in rerank3):
                rerank_hits += 1

        tool_total += 1
        if used_tool == case["expect_tool"] and actual_intent == case["expected_intent"]:
            tool_correct += 1

        if case["expected_outcome"] == "honest_refusal":
            refusal_total += 1
            if actual_outcome == "honest_refusal":
                refusal_correct += 1

        if case["expect_citations"]:
            citation_total += 1
            if len(actual_citations) > 0:
                citation_present += 1

        case_results.append(
            {
                "id": case["id"],
                "category": case["category"],
                "expected_intent": case["expected_intent"],
                "actual_intent": actual_intent,
                "expected_outcome": case["expected_outcome"],
                "actual_outcome": actual_outcome,
                "latency_ms": round(elapsed_ms, 2),
            }
        )

    metrics = {
        "total_cases": len(dataset),
        "recall_at_3_no_rerank": round(rrf_hits / max(rag_cases, 1), 4),
        "recall_at_3_with_rerank": round(rerank_hits / max(rag_cases, 1), 4),
        "tool_selection_accuracy": round(tool_correct / max(tool_total, 1), 4),
        "honest_refusal_accuracy": round(refusal_correct / max(refusal_total, 1), 4),
        "citation_presence_rate": round(citation_present / max(citation_total, 1), 4),
        "p50_latency_ms": round(_percentile(latencies_ms, 50), 2),
        "p95_latency_ms": round(_percentile(latencies_ms, 95), 2),
        "cases": case_results,
    }
    return metrics


def write_report(metrics: dict, output_path: Path) -> None:
    lines = [
        "# Evaluation Report (Mock Mode)",
        "",
        f"- **Total Cases:** {metrics['total_cases']}",
        f"- **Retrieval Recall@3 (RRF without Reranker):** {metrics['recall_at_3_no_rerank'] * 100:.1f}%",
        f"- **Retrieval Recall@3 (RRF + Reranker):** {metrics['recall_at_3_with_rerank'] * 100:.1f}%",
        f"- **Tool-Selection Accuracy:** {metrics['tool_selection_accuracy'] * 100:.1f}%",
        f"- **Honest Refusal Accuracy:** {metrics['honest_refusal_accuracy'] * 100:.1f}%",
        f"- **Citation Presence Rate:** {metrics['citation_presence_rate'] * 100:.1f}%",
        f"- **Latency p50:** {metrics['p50_latency_ms']:.2f} ms",
        f"- **Latency p95:** {metrics['p95_latency_ms']:.2f} ms",
        "",
        "## Per-Case Results",
        "",
        "| ID | Category | Expected Intent | Actual Intent | Expected Outcome | Actual Outcome | Latency (ms) |",
        "| :--- | :--- | :--- | :--- | :--- | :--- | ---: |",
    ]
    for c in metrics["cases"]:
        lines.append(
            f"| {c['id']} | {c['category']} | {c['expected_intent']} | {c['actual_intent']} | "
            f"{c['expected_outcome']} | {c['actual_outcome']} | {c['latency_ms']:.2f} |"
        )
    output_path.write_text("\n".join(lines) + "\n", encoding="utf-8")


def main() -> None:
    metrics = asyncio.run(run_eval())
    report_path = ROOT_DIR / "eval" / "report.md"
    write_report(metrics, report_path)
    print(f"Evaluation complete. Report written to {report_path}")


if __name__ == "__main__":
    main()
