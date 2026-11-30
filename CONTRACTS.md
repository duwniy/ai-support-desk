# Single Source of Truth (`CONTRACTS.md`)
**System:** AI Customer Support Desk (Client-Only Text & Voice MVP)  
**Rule for AI Coding Agent:** Every file in `backend/`, `widget/`, `demo-host/`, `nginx/`, and `docs/diagrams/` MUST strictly conform to the names, schemas, endpoints, and env variables defined below.

---

## 1. Canonical Containers & Ports (`docker-compose.yml`)
1. `nginx` (`nginx:1.27-alpine`, port `80:80`) — Reverse Proxy + Static Host:
   - `/` -> `demo-host` SPA (`/usr/share/nginx/html`)
   - `/widget/*` -> `widget` SPA + `loader.js` (`/usr/share/nginx/html/widget`)
   - `/api/client/stream` -> `http://backend:8000` (`proxy_buffering off;`, `proxy_cache off;`, `proxy_read_timeout 300s;`)
   - `/api/*` -> `http://backend:8000` (`client_max_body_size 15M;`)
2. `backend` (`python:3.11-slim`, port `8000`, `uvicorn app.main:app --host 0.0.0.0 --port 8000 --workers 1`):
   - Mounts named Docker Volume `media_data:/data/media` (subdirectories `/data/media/voice` and `/data/media/tts`).
   - Serves both `/api/client/*` (Customer Support API) and `/api/host/*` (Demo Shop Host API).
3. `postgres` (`pgvector/pgvector:pg16`, port `5432`):
   - Single database for relational data, `pgvector` HNSW index, PostgreSQL `tsvector` GIN index, and LangGraph checkpoints.

---

## 2. Canonical Environment Variables (`.env.example`)
```env
# Database
DATABASE_URL=postgresql+asyncpg://support:support@postgres:5432/support_desk
SYNC_DATABASE_URL=postgresql://support:support@postgres:5432/support_desk

# Auth & Security
WIDGET_JWT_SECRET=dev-widget-jwt-secret-change-in-prod-32chars
WIDGET_JWT_TTL_SECONDS=3600
HOST_SERVICE_KEY=dev-host-service-key-change-in-prod
ALLOWED_ORIGINS=http://localhost,http://localhost:80

# Storage & Support Fallback
MEDIA_ROOT=/data/media
SUPPORT_CONTACT_EMAIL=support@demoshop.example
SUPPORT_CONTACT_PHONE=+1-800-555-0199

# AI Provider (mock | custom)
AI_PROVIDER_MODE=mock
CUSTOM_AI_BASE_URL=[https://api.example.com/v1](https://api.example.com/v1)
CUSTOM_AI_API_KEY=sk-placeholder
LLM_MODEL=gpt-4o-mini
EMBEDDING_MODEL=text-embedding-3-small
EMBEDDING_DIM=1536
RERANK_MODEL=bge-reranker-v2-m3
STT_MODEL=whisper-1
TTS_MODEL=tts-1
TTS_VOICE=alloy
HOST_ORDERS_API_URL=http://backend:8000
```

---

## 3. Canonical PostgreSQL Schema (`Alembic` + `LangGraph`)
1. **`conversations`**:
   - `id` (`UUID`, PK)
   - `customer_id` (`VARCHAR(128)`, UNIQUE, NOT NULL)
   - `customer_name` (`VARCHAR(255)`, NULL)
   - `status` (`VARCHAR(32)`, NOT NULL, default `'active'`)
   - `created_at` (`TIMESTAMPTZ`, default `now()`)
   - `updated_at` (`TIMESTAMPTZ`, default `now()`)
2. **`messages`**:
   - `id` (`UUID`, PK)
   - `conversation_id` (`UUID`, FK -> `conversations.id` ON DELETE CASCADE, INDEX)
   - `client_message_id` (`UUID`, UNIQUE, NOT NULL)
   - `role` (`VARCHAR(16)`, NOT NULL) — `'user' | 'assistant'`
   - `input_mode` (`VARCHAR(16)`, NOT NULL, default `'text'`) — `'text' | 'voice'`
   - `content` (`TEXT`, NOT NULL)
   - `voice_audio_path` (`VARCHAR(512)`, NULL) — relative to `MEDIA_ROOT`, e.g. `'voice/<uuid>.webm'`
   - `tts_audio_path` (`VARCHAR(512)`, NULL) — relative to `MEDIA_ROOT`, e.g. `'tts/<message_id>.mp3'`
   - `citations` (`JSONB`, NOT NULL, default `'[]'`) — list of `{"doc_slug": str, "title": str, "section": str, "snippet": str, "score": float}`
   - `outcome` (`VARCHAR(32)`, NULL) — `'answered' | 'honest_refusal' | 'error'`
   - `created_at` (`TIMESTAMPTZ`, default `now()`)
3. **`event_log`**:
   - `id` (`BIGSERIAL`, PK) — monotonic SSE `Last-Event-ID`
   - `conversation_id` (`UUID`, FK -> `conversations.id` ON DELETE CASCADE, INDEX)
   - `message_id` (`UUID`, FK -> `messages.id` ON DELETE SET NULL, NULL)
   - `event_type` (`VARCHAR(32)`, NOT NULL) — strictly one of: `'status' | 'token' | 'citations' | 'message_done' | 'error'`
   - `payload` (`JSONB`, NOT NULL)
   - `created_at` (`TIMESTAMPTZ`, default `now()`)
4. **`kb_documents`**:
   - `id` (`UUID`, PK)
   - `slug` (`VARCHAR(255)`, UNIQUE, NOT NULL)
   - `title` (`VARCHAR(255)`, NOT NULL)
   - `category` (`VARCHAR(64)`, NOT NULL, INDEX) — `'shipping' | 'returns' | 'warranty' | 'billing' | 'troubleshooting'`
   - `product_line` (`VARCHAR(64)`, NOT NULL, default `'general'`, INDEX)
   - `content_hash` (`VARCHAR(64)`, NOT NULL)
   - `updated_at` (`TIMESTAMPTZ`, default `now()`)
5. **`kb_chunks`**:
   - `id` (`UUID`, PK)
   - `document_id` (`UUID`, FK -> `kb_documents.id` ON DELETE CASCADE, INDEX)
   - `chunk_index` (`INT`, NOT NULL)
   - `content` (`TEXT`, NOT NULL)
   - `search_tsv` (`TSVECTOR`, NOT NULL) — GIN index `ix_kb_chunks_tsv`
   - `embedding` (`VECTOR(1536)`, NOT NULL) — HNSW index `ix_kb_chunks_embedding` (`vector_cosine_ops`)
   - `metadata` (`JSONB`, NOT NULL, default `'{}'`)
6. **LangGraph Checkpoints**:
   - Do NOT create manually in Alembic; initialize at FastAPI lifespan startup via `await checkpointer.setup()` (`AsyncPostgresSaver` creates `checkpoints`, `checkpoint_blobs`, `checkpoint_writes`).

---

## 4. Canonical REST & SSE API Contracts

### A. Demo Host Endpoints (`/api/host/*` — served by `backend/app/demo_host/`)
1. `POST /api/host/token`
   - Request: `{"customer_id": "cust_101" | "cust_102", "invalid": false}`
   - Response `200`: `{"token": "<HS256 JWT>", "customer": {"id": "cust_101", "name": "Alice Mercer"}}`
2. `GET /api/host/orders`
   - Auth: `X-Host-Service-Key: <HOST_SERVICE_KEY>` (or demo preview header) + query `?customer_id=cust_101`
   - Response `200`: `{"customer_id": "cust_101", "orders": [{"order_id": "ORD-1042", "status": "in_transit", "items": [...], "total": 149.00, "order_date": "2026-11-26", "delivered_date": null}]}`
3. `GET /api/host/orders/{order_id}`
   - Auth: `X-Host-Service-Key` + query `?customer_id=cust_101`
   - Response `200` (order object) or `404` if order belongs to another customer or does not exist.

### B. Client Widget Endpoints (`/api/client/*` — protected by `Authorization: Bearer <Host JWT>`)
1. `GET /api/client/history`
   - Response `200`:
     ```json
     {
       "conversation_id": "uuid",
       "customer": {"id": "cust_101", "name": "Alice Mercer"},
       "messages": [
         {
           "id": "uuid",
           "client_message_id": "uuid",
           "role": "user | assistant",
           "input_mode": "text | voice",
           "content": "string",
           "voice_audio_url": "/api/client/media/voice/<file>.webm | null",
           "tts_audio_url": "/api/client/media/tts/<id>.mp3 | null",
           "citations": [],
           "outcome": "answered | honest_refusal | error | null",
           "created_at": "ISO-8601"
         }
       ]
     }
     ```
2. `POST /api/client/messages`
   - Request: `{"client_message_id": "uuid", "text": "string"}`
   - Response `202` (new) or `200` (duplicate UUID):
     `{"status": "accepted | duplicate", "user_message_id": "uuid", "assistant_message_id": "uuid"}`
3. `GET /api/client/stream`
   - Headers: `Authorization: Bearer <JWT>`, optional `Last-Event-ID: <int>`
   - SSE Frames (`id: <event_log.id>\nevent: <event_type>\ndata: <json>\n\n`):
     - `status`: `{"message_id": "uuid", "step": "triage | retrieval | tools | respond", "label": "string"}`
     - `token`: `{"message_id": "uuid", "delta": "string"}`
     - `citations`: `{"message_id": "uuid", "citations": [...]}`
     - `message_done`: `{"message_id": "uuid", "content": "string", "outcome": "answered | honest_refusal"}`
     - `error`: `{"message_id": "uuid", "detail": "string"}`
4. `POST /api/client/voice`
   - Request: `multipart/form-data` (`file`: `.webm`, `client_message_id`: `uuid`)
   - Response `202` (or `200` if duplicate `client_message_id`):
     `{"status": "accepted | duplicate", "user_message_id": "uuid", "assistant_message_id": "uuid", "transcript": "string", "voice_audio_url": "/api/client/media/voice/<uuid>.webm"}`
5. `POST /api/client/messages/{message_id}/tts`
   - Response `200`: `{"audio_url": "/api/client/media/tts/<message_id>.mp3", "cached": true | false}`
6. `GET /api/client/media/{kind}/{filename}`
   - Validates `kind in ("voice", "tts")`, safe filename regex `^[a-zA-Z0-9_-]+\.(webm|mp3)$`, and ownership via `messages` -> `conversations.customer_id == jwt.customer_id`. Supports HTTP `Range` (`206 Partial Content`).

---

## 5. Canonical `postMessage` Protocol (`Demo Host` <-> `loader.js` <-> `Widget iframe`)
1. `Widget -> Host` (`window.parent.postMessage`):
   - `{"type": "WIDGET_READY"}`
   - `{"type": "WIDGET_REQUEST_TOKEN"}`
2. `Host -> Widget` (`iframe.contentWindow.postMessage(..., window.location.origin)`):
   - `{"type": "HOST_AUTH_TOKEN", "token": "<JWT>", "customer": {"id": "cust_101", "name": "Alice Mercer"}}`
