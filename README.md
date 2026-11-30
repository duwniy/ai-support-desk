# AI Customer Support Desk (Client-Only Text & Voice MVP)

An embeddable AI customer support widget, FastAPI + LangGraph backend, and Demo Shop host application supporting text and voice interactions, hybrid RAG (`pgvector` + PostgreSQL FTS), read-only order lookups, and on-demand TTS.

## Architecture Overview

- **`nginx` (`nginx:1.27-alpine`, port `80`)**: Reverse proxy & static SPA host.
  - `/` → `demo-host` SPA
  - `/widget/*` → `widget` SPA + `loader.js`
  - `/api/client/stream` → `backend:8000` with `proxy_buffering off` and `proxy_read_timeout 300s` for SSE
  - `/api/*` → `backend:8000` (`client_max_body_size 15M`)
- **`backend` (`python:3.11-slim`, port `8000`, `--workers 1`)**: FastAPI + LangGraph + `AsyncPostgresSaver` + `SSEBroadcaster`, mounting `media_data:/data/media` for `.webm` voice notes and cached `.mp3` TTS audio.
- **`postgres` (`pgvector/pgvector:pg16`, port `5432`)**: Single PostgreSQL database storing `conversations`, `messages`, `event_log`, `kb_documents`, `kb_chunks` (GIN `tsvector` + HNSW `vector(1536)`), and LangGraph checkpoint tables.

## Architecture Trade-Offs (Single-Process MVP)

This MVP intentionally runs **3 containers** (`nginx`, `backend --workers 1`, `postgres`) without Redis, RabbitMQ, Celery/RQ workers, or MinIO:
- **In-memory `asyncio.Queue` SSE Broker + `event_log` replay**: With `--workers 1`, POST requests and `fetch-SSE` streams share the same event loop, eliminating Redis Pub/Sub overhead while preserving `Last-Event-ID` recovery via PostgreSQL `event_log`.
- **Local Docker Volume (`/data/media`)**: Voice `.webm` uploads and on-demand `.mp3` TTS files are stored directly on `media_data:/data/media` with HTTP `Range` (`206 Partial Content`) streaming and JWT ownership checks, avoiding object-store operational complexity.
- **Per-conversation `asyncio.Lock`**: Prevents concurrent turns on the same conversation from racing on LangGraph checkpoints.

## Quick Start

1. **Configure environment variables:**
   ```bash
   cp .env.example .env
   ```
   By default `AI_PROVIDER_MODE=mock` is enabled so the full stack runs locally without external API keys. To use an OpenAI-compatible provider, set `AI_PROVIDER_MODE=custom`, `CUSTOM_AI_BASE_URL`, and `CUSTOM_AI_API_KEY`.

2. **Start the stack:**
   ```bash
   docker compose up --build
   ```

3. **Run database migrations & seed the knowledge base:**
   ```bash
   docker compose exec backend alembic upgrade head
   docker compose exec backend python -m app.cli.seed_kb
   ```

4. **Open the Demo Shop:**
   Visit `http://localhost` to switch customer profiles (`cust_101`, `cust_102`, `Invalid Token`), inspect live orders, and test the embedded support widget.

## Development, Testing & Evaluation

- **Backend unit & integration tests (offline mock mode):**
  ```bash
  cd backend
  .venv/bin/pytest -v
  ```
- **Frontend builds:**
  ```bash
  cd widget && npm install && npm run build
  cd demo-host && npm install && npm run build
  ```
- **Evaluation suite (`eval/dataset.json` -> `eval/report.md`):**
  ```bash
  backend/.venv/bin/python eval/run_eval.py
  ```
