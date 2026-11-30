# Project Rules
- Single Source of Truth: `CONTRACTS.md` (schemas, endpoints, SSE events, env vars) and `bc.md` (backend execution flow).
- Architecture scope: Client-Only Text & Voice MVP (`nginx`, `backend` FastAPI with `--workers 1`, `postgres` with `pgvector`, local Docker volume `/data/media`).
- Strictly FORBIDDEN: Redis, RabbitMQ, Celery/RQ workers, MinIO, Admin UI, Human Agent Inbox, WebSockets.
- Always run verification commands (`pytest`, `npm run build`) after writing code and fix any errors before finishing.
- Frontend Single Source of Truth: `fe.md` (widget `loader.js`, `postMessage`, `fetch-SSE`, `MediaRecorder`, Blob audio, and `demo-host`).
