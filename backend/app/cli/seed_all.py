import argparse
import asyncio
import logging
from pathlib import Path
import uuid

from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.adapters import get_ai_provider
from app.adapters.base import AIProvider
from app.cli.seed_kb import SUPPORTED_EXTENSIONS, _resolve_default_kb_dir, parse_kb_file, seed_document
from app.db import AsyncSessionLocal
from app.models import StaffUser, Tenant
from app.tenants import STAFF_SEED_SPECS, get_tenant_specs, hash_password

logger = logging.getLogger(__name__)


async def seed_tenants_and_staff(session: AsyncSession) -> dict[str, uuid.UUID]:
    """Idempotently upsert the 3 tenants and 6 staff_users, returning {slug: tenant_id}."""
    tenant_ids: dict[str, uuid.UUID] = {}
    specs = get_tenant_specs()

    if getattr(session, "in_transaction", lambda: False)():
        await session.rollback()

    async with session.begin():
        for slug, spec in specs.items():
            stmt = (
                pg_insert(Tenant)
                .values(
                    id=spec.id,
                    slug=spec.slug,
                    name=spec.name,
                    brand_color=spec.brand_color,
                    system_prompt=spec.system_prompt,
                    widget_jwt_secret=spec.widget_jwt_secret,
                    host_api_base_url=spec.host_api_base_url,
                )
                .on_conflict_do_update(
                    index_elements=[Tenant.slug],
                    set_={
                        "name": spec.name,
                        "brand_color": spec.brand_color,
                        "system_prompt": spec.system_prompt,
                        "widget_jwt_secret": spec.widget_jwt_secret,
                        "host_api_base_url": spec.host_api_base_url,
                    },
                )
                .returning(Tenant.id)
            )
            tid = (await session.execute(stmt)).scalar_one()
            tenant_ids[slug] = tid

        for staff in STAFF_SEED_SPECS:
            existing = (
                await session.execute(select(StaffUser).where(StaffUser.email == staff.email))
            ).scalar_one_or_none()
            tid = tenant_ids[staff.tenant_slug]
            if existing is None:
                session.add(
                    StaffUser(
                        id=staff.id,
                        tenant_id=tid,
                        email=staff.email,
                        password_hash=hash_password(staff.default_password),
                        role=staff.role,
                    )
                )
            else:
                existing.tenant_id = tid
                existing.role = staff.role

    return tenant_ids


async def seed_all(kb_root: Path, ai_provider: AIProvider | None = None) -> dict[str, int]:
    """Seed all 3 tenants, 6 staff users, and tenant-scoped KB documents."""
    provider = ai_provider or get_ai_provider()
    stats = {"tenants": 0, "staff": len(STAFF_SEED_SPECS), "seeded": 0, "skipped": 0}

    async with AsyncSessionLocal() as session:
        tenant_ids = await seed_tenants_and_staff(session)
        stats["tenants"] = len(tenant_ids)

        # Map tenant slug -> directory of .md/.txt files
        tenant_dirs: list[tuple[str, Path]] = [
            ("shop", kb_root),
            ("bank", kb_root / "bank"),
            ("clinic", kb_root / "clinic"),
        ]

        for slug, directory in tenant_dirs:
            if not directory.is_dir():
                continue
            tid = tenant_ids[slug]
            files = sorted(
                p for p in directory.iterdir() if p.is_file() and p.suffix.lower() in SUPPORTED_EXTENSIONS
            )
            for file_path in files:
                doc = await asyncio.to_thread(parse_kb_file, file_path)
                status = await seed_document(session, doc, provider, tenant_id=tid)
                stats[status] += 1
                logger.info("KB [%s] %s: %s (%s)", slug, status, doc.slug, file_path.name)

    return stats


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    parser = argparse.ArgumentParser(description="Seed multi-tenant tenants, staff users, and KB docs.")
    parser.add_argument("--dir", type=Path, default=_resolve_default_kb_dir(), help="Root knowledge_base directory")
    args = parser.parse_args()

    stats = asyncio.run(seed_all(args.dir))
    print(
        f"Multi-tenant seed complete: tenants={stats['tenants']}, staff={stats['staff']}, "
        f"kb_seeded={stats['seeded']}, kb_skipped={stats['skipped']}"
    )


if __name__ == "__main__":
    main()
