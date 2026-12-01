"""Shared-schema multi-tenancy (tenants, staff_users, tenant_id, control_mode).

Revision ID: 0003_multi_tenant_rbac
Revises: 0002_sync_embedding_dim
Create Date: 2026-12-01 16:05:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from app.tenants import SHOP_TENANT_ID, get_tenant_specs

revision: str = "0003_multi_tenant_rbac"
down_revision: Union[str, Sequence[str], None] = "0002_sync_embedding_dim"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "tenants",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("slug", sa.String(length=64), nullable=False),
        sa.Column("name", sa.String(length=255), nullable=False),
        sa.Column("brand_color", sa.String(length=32), nullable=False),
        sa.Column("system_prompt", sa.Text(), nullable=False),
        sa.Column("widget_jwt_secret", sa.String(length=255), nullable=False),
        sa.Column("host_api_base_url", sa.String(length=512), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("slug"),
    )

    op.create_table(
        "staff_users",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("tenant_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("email", sa.String(length=255), nullable=False),
        sa.Column("password_hash", sa.String(length=255), nullable=False),
        sa.Column("role", sa.String(length=32), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.ForeignKeyConstraint(["tenant_id"], ["tenants.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("email"),
    )
    op.create_index("ix_staff_users_tenant_id", "staff_users", ["tenant_id"], unique=False)

    # Seed the 3 baseline tenants so existing rows can be backfilled safely
    tenants_table = sa.table(
        "tenants",
        sa.column("id", postgresql.UUID(as_uuid=True)),
        sa.column("slug", sa.String),
        sa.column("name", sa.String),
        sa.column("brand_color", sa.String),
        sa.column("system_prompt", sa.Text),
        sa.column("widget_jwt_secret", sa.String),
        sa.column("host_api_base_url", sa.String),
    )
    op.bulk_insert(
        tenants_table,
        [
            {
                "id": spec.id,
                "slug": spec.slug,
                "name": spec.name,
                "brand_color": spec.brand_color,
                "system_prompt": spec.system_prompt,
                "widget_jwt_secret": spec.widget_jwt_secret,
                "host_api_base_url": spec.host_api_base_url,
            }
            for spec in get_tenant_specs().values()
        ],
    )

    shop_id_lit = str(SHOP_TENANT_ID)

    # conversations: add tenant_id, control_mode, assigned_operator_id, composite UK
    op.add_column("conversations", sa.Column("tenant_id", postgresql.UUID(as_uuid=True), nullable=True))
    op.execute(f"UPDATE conversations SET tenant_id = '{shop_id_lit}' WHERE tenant_id IS NULL;")
    op.alter_column("conversations", "tenant_id", nullable=False)
    op.create_foreign_key(
        "fk_conversations_tenant_id",
        "conversations",
        "tenants",
        ["tenant_id"],
        ["id"],
        ondelete="CASCADE",
    )
    op.create_index("ix_conversations_tenant_id", "conversations", ["tenant_id"], unique=False)
    op.drop_constraint("conversations_customer_id_key", "conversations", type_="unique")
    op.create_unique_constraint(
        "uq_conversations_tenant_customer",
        "conversations",
        ["tenant_id", "customer_id"],
    )
    op.add_column(
        "conversations",
        sa.Column("control_mode", sa.String(length=32), server_default="ai", nullable=False),
    )
    op.add_column(
        "conversations",
        sa.Column("assigned_operator_id", postgresql.UUID(as_uuid=True), nullable=True),
    )
    op.create_foreign_key(
        "fk_conversations_assigned_operator_id",
        "conversations",
        "staff_users",
        ["assigned_operator_id"],
        ["id"],
        ondelete="SET NULL",
    )

    # kb_documents: add tenant_id, composite UK (tenant_id, slug)
    op.add_column("kb_documents", sa.Column("tenant_id", postgresql.UUID(as_uuid=True), nullable=True))
    op.execute(f"UPDATE kb_documents SET tenant_id = '{shop_id_lit}' WHERE tenant_id IS NULL;")
    op.alter_column("kb_documents", "tenant_id", nullable=False)
    op.create_foreign_key(
        "fk_kb_documents_tenant_id",
        "kb_documents",
        "tenants",
        ["tenant_id"],
        ["id"],
        ondelete="CASCADE",
    )
    op.create_index("ix_kb_documents_tenant_id", "kb_documents", ["tenant_id"], unique=False)
    op.drop_constraint("kb_documents_slug_key", "kb_documents", type_="unique")
    op.create_unique_constraint("uq_kb_documents_tenant_slug", "kb_documents", ["tenant_id", "slug"])

    # kb_chunks: add tenant_id + index
    op.add_column("kb_chunks", sa.Column("tenant_id", postgresql.UUID(as_uuid=True), nullable=True))
    op.execute(f"UPDATE kb_chunks SET tenant_id = '{shop_id_lit}' WHERE tenant_id IS NULL;")
    op.alter_column("kb_chunks", "tenant_id", nullable=False)
    op.create_foreign_key(
        "fk_kb_chunks_tenant_id",
        "kb_chunks",
        "tenants",
        ["tenant_id"],
        ["id"],
        ondelete="CASCADE",
    )
    op.create_index("ix_kb_chunks_tenant_id", "kb_chunks", ["tenant_id"], unique=False)


def downgrade() -> None:
    op.drop_index("ix_kb_chunks_tenant_id", table_name="kb_chunks")
    op.drop_constraint("fk_kb_chunks_tenant_id", "kb_chunks", type_="foreignkey")
    op.drop_column("kb_chunks", "tenant_id")

    op.drop_constraint("uq_kb_documents_tenant_slug", "kb_documents", type_="unique")
    op.create_unique_constraint("kb_documents_slug_key", "kb_documents", ["slug"])
    op.drop_index("ix_kb_documents_tenant_id", table_name="kb_documents")
    op.drop_constraint("fk_kb_documents_tenant_id", "kb_documents", type_="foreignkey")
    op.drop_column("kb_documents", "tenant_id")

    op.drop_constraint("fk_conversations_assigned_operator_id", "conversations", type_="foreignkey")
    op.drop_column("conversations", "assigned_operator_id")
    op.drop_column("conversations", "control_mode")
    op.drop_constraint("uq_conversations_tenant_customer", "conversations", type_="unique")
    op.create_unique_constraint("conversations_customer_id_key", "conversations", ["customer_id"])
    op.drop_index("ix_conversations_tenant_id", table_name="conversations")
    op.drop_constraint("fk_conversations_tenant_id", "conversations", type_="foreignkey")
    op.drop_column("conversations", "tenant_id")

    op.drop_index("ix_staff_users_tenant_id", table_name="staff_users")
    op.drop_table("staff_users")
    op.drop_table("tenants")
