from contextlib import asynccontextmanager
import logging

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from langgraph.checkpoint.postgres.aio import AsyncPostgresSaver

from app.agent.graph import build_support_graph
from app.api.admin import router as admin_router
from app.config import settings
from app.demo_host.router import router as host_router
from app.routes.client import router as client_router
from app.voice.pipeline import ensure_media_dirs

logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Initialize media directories and LangGraph AsyncPostgresSaver checkpoint tables."""
    ensure_media_dirs()
    async with AsyncPostgresSaver.from_conn_string(settings.SYNC_DATABASE_URL) as checkpointer:
        await checkpointer.setup()
        app.state.checkpointer = checkpointer
        app.state.support_graph = build_support_graph(checkpointer=checkpointer)
        logger.info("LangGraph AsyncPostgresSaver initialized")
        yield


app = FastAPI(
    title="AI Customer Support Desk",
    version="0.1.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.allowed_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(client_router)
app.include_router(host_router)
app.include_router(admin_router)


@app.get("/api/health")
async def health() -> dict[str, str]:
    return {"status": "ok"}
