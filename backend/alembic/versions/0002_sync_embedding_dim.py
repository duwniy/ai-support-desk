"""Sync kb_chunks.embedding vector dimension with EMBEDDING_DIM env var.

Revision ID: 0002_sync_embedding_dim
Revises: 0001_initial_schema
Create Date: 2026-11-30 22:20:00.000000

"""
from typing import Sequence, Union

from alembic import op

from app.config import settings

# revision identifiers, used by Alembic.
revision: str = "0002_sync_embedding_dim"
down_revision: Union[str, Sequence[str], None] = "0001_initial_schema"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    dim = int(settings.EMBEDDING_DIM)
    op.drop_index("ix_kb_chunks_embedding", table_name="kb_chunks", postgresql_using="hnsw")
    op.execute("DELETE FROM kb_chunks;")
    op.execute("DELETE FROM kb_documents;")
    op.execute(f"ALTER TABLE kb_chunks ALTER COLUMN embedding TYPE vector({dim});")
    op.create_index(
        "ix_kb_chunks_embedding",
        "kb_chunks",
        ["embedding"],
        unique=False,
        postgresql_using="hnsw",
        postgresql_with={"m": 16, "ef_construction": 64},
        postgresql_ops={"embedding": "vector_cosine_ops"},
    )


def downgrade() -> None:
    op.drop_index("ix_kb_chunks_embedding", table_name="kb_chunks", postgresql_using="hnsw")
    op.execute("DELETE FROM kb_chunks;")
    op.execute("DELETE FROM kb_documents;")
    op.execute("ALTER TABLE kb_chunks ALTER COLUMN embedding TYPE vector(1536);")
    op.create_index(
        "ix_kb_chunks_embedding",
        "kb_chunks",
        ["embedding"],
        unique=False,
        postgresql_using="hnsw",
        postgresql_with={"m": 16, "ef_construction": 64},
        postgresql_ops={"embedding": "vector_cosine_ops"},
    )
