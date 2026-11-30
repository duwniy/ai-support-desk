# Backend Execution Specification (`bc.md`)
**Проект:** AI Customer Support Desk (Client-Only Text & Voice MVP)  
**Контейнер:** `Backend API` (`Python 3.11+`, `FastAPI`, `Uvicorn --workers 1`)  
**Хранилища:** `PostgreSQL 16 + pgvector`, локальный `Docker Volume` (`/data/media`)  
**Внешние системы:** `Host Application` (Demo Shop), `Custom AI API` (LLM, Embeddings, Reranker, STT, TTS)

---

## 1. Архитектурные инварианты бэкенда

1. **Строго один процесс (`uvicorn app.main:app --host 0.0.0.0 --port 8000 --workers 1`):**
   - Фоновые ходы агента запускаются через `asyncio.create_task()`, а живые токены рассылаются в активные `fetch-SSE` соединения через in-memory `asyncio.Queue` брокер. При `workers > 1` POST-запрос и SSE-стрим попадут в разные процессы.
2. **Тотальный non-blocking async I/O:**
   - БД: только `SQLAlchemy 2.x (asyncio)` + `asyncpg` + `AsyncPostgresSaver` (LangGraph).
   - Сеть: только `httpx.AsyncClient` с разделёнными таймаутами (короткий на rerank/orders, длинный на LLM stream / STT).
   - Файлы: только `aiofiles` (или `asyncio.to_thread` для парсинга PDF/DOCX в CLI). Ни один вызов не должен блокировать event loop.
3. **Изоляция клиента (`customer_id` только из JWT):**
   - `customer_id` извлекается исключительно после проверки подписи `WIDGET_JWT_SECRET` (HS256) в middleware/dependency `Auth (Host JWT)`.
   - Ни один эндпоинт и ни один инструмент `Tool Layer` не принимает `customer_id` из тела запроса или от LLM.
4. **Оптимизация записи стрима в БД:**
   - Живые токены ответа (`token`) улетают в `asyncio.Queue` сразу по мере прихода от LLM.
   - В таблицу `event_log` (PostgreSQL) пишутся: все события смены статуса (`status`), батчи текста (раз в ~15 токенов или ~150 мс), список цитат (`citations`) и финальное событие (`message_done`). Это защищает Postgres от сотни мелких `INSERT` на один ответ, сохраняя полное восстановление ответа при обрыве по `Last-Event-ID`.

---

## 2. Внутренние компоненты бэкенда (C3) и их зоны ответственности

| Компонент | Модуль в `app/` | Что делает |
| :--- | :--- | :--- |
| **Auth (Host JWT)** | `app/auth.py` | FastAPI Dependency `get_current_customer()`. Проверяет `Authorization: Bearer <token>`, валидирует подпись `WIDGET_JWT_SECRET` и `exp`, возвращает `CustomerContext(customer_id, customer_name)`. |
| **API Routes** | `app/routes/client.py` | Тонкий HTTP-слой: приём сообщений, проверка идемпотентности по `client_message_id`, отдача истории, `fetch-SSE` поток с `Last-Event-ID`, загрузка `.webm`, запуск TTS и раздача аудиофайлов. |
| **SSE Broadcaster** | `app/sse.py` | Хранит `dict[UUID, set[asyncio.Queue]]` активных подписок по `conversation_id`, объединяет чтение пропущенных событий из `event_log` и live-поток из очереди без дублей. |
| **Agent Service** | `app/agent/` | Граф `LangGraph` с `AsyncPostgresSaver`. Управляет логикой хода: `triage` -> параллельный сбор контекста (`Retrieval` + `Tool Layer`) -> генерация ответа или честного отказа (`honest_refusal`). |
| **Voice Pipeline** | `app/voice/pipeline.py` | Сохраняет `.webm` в `/data/media/voice/`, вызывает STT-адаптер; по запросу проверяет кэш `/data/media/tts/{message_id}.mp3`, при промахе вызывает TTS-адаптер и сохраняет `.mp3`. |
| **Retrieval** | `app/rag/retriever.py` | Гибридный поиск: `pgvector` (cosine distance) + PostgreSQL FTS (`ts_rank_cd`) -> слияние через Reciprocal Rank Fusion (RRF) -> `Reranker` (с fallback на RRF при ошибке/таймауте). |
| **Tool Layer** | `app/tools/orders.py` | Read-only инструменты (`get_customer_orders`, `get_order_by_id`) со строгой Pydantic-валидацией и пробросом `customer_id` из `RunnableConfig`. |
| **Provider Adapters** | `app/adapters/` | Единый абстрактный интерфейс `AIProvider` с двумя реализациями: `HttpCustomAIProvider` (боевой `Custom AI API`) и `MockAIProvider` (для тестов и локального запуска без ключей). |

---

## 3. Пошаговый жизненный цикл всех операций в бэкенде

### Сценарий 0. Предварительный прогрев базы знаний (CLI `seed_kb`)
*Выполняется разработчиком/админом через `docker compose exec backend python -m app.cli.seed_kb`.*

1. **Сканирование директории:** CLI обходит `./knowledge_base/` и собирает файлы `.md`, `.txt`, `.pdf`, `.docx`.
2. **Парсинг и метаданные:** Извлекает текст, заголовки секций и frontmatter (`title`, `category`, `product_line`). Вычисляет `slug` (от имени файла) и `content_hash = sha256(raw_bytes)`.
3. **Проверка актуальности в БД:** Выполняет `SELECT id, content_hash FROM kb_documents WHERE slug = :slug`.
   - Если запись есть и `content_hash` совпадает -> пропускает файл (`skipped`), **0 запросов** к Embeddings API.
4. **Чанкинг и векторизация:**
   - Режет текст на чанки (~500–700 символов с перекрытием 100 символов), добавляя в начало каждого чанка заголовок документа и секции.
   - Батчами отправляет тексты чанков в `AIProvider.embed(texts)` и получает векторы.
5. **Атомарная запись в PostgreSQL:** В рамках одной транзакции (`async with session.begin():`):
   - Делает `UPSERT` в `kb_documents` (обновляет `title`, `category`, `product_line`, `content_hash`, `updated_at`).
   - Удаляет старые чанки: `DELETE FROM kb_chunks WHERE document_id = :doc_id`.
   - Вставляет новые чанки в `kb_chunks`, одновременно заполняя `embedding` (`vector`) и `search_tsv` (`to_tsvector('english', content)`).

---

### Сценарий 1. Инициализация виджета и загрузка истории
*Триггер: Пользователь открыл страницу магазина -> `loader.js` смонтировал `iframe` -> виджет получил `Host JWT` через `postMessage` и вызвал `GET /api/client/history`.*

1. **Авторизация (`Auth`):**
   - Декодирует `Bearer <token>` с помощью `WIDGET_JWT_SECRET`.
   - Если подпись неверна или `exp < now()` -> возвращает `401 Unauthorized` (виджет запросит свежий токен у родительского окна).
   - Извлекает `customer_id` (например, `"cust_101"`) и `customer_name`.
2. **Получение или создание диалога (`API Routes` -> `PostgreSQL`):**
   - Выполняет `INSERT INTO conversations (id, customer_id, customer_name, status) VALUES (gen_random_uuid(), :cid, :cname, 'active') ON CONFLICT (customer_id) DO UPDATE SET updated_at = now() RETURNING id, status`.
3. **Выборка сообщений:**
   - Загружает историю: `SELECT id, client_message_id, role, input_mode, content, voice_audio_path, tts_audio_path, citations, outcome, created_at FROM messages WHERE conversation_id = :conv_id ORDER BY created_at ASC LIMIT 100`.
   - Для каждого сообщения с непустым `tts_audio_path` формирует относительный URL `/api/client/media/tts/{id}.mp3`.
4. **Ответ:** Возвращает `200 OK` с `{ conversation_id, customer: { id, name }, messages: [...] }`.

---

### Сценарий 2. Подключение к `fetch-SSE` и восстановление при обрыве
*Триггер: Сразу после загрузки истории виджет открывает постоянный поток `GET /api/client/stream` с заголовками `Authorization: Bearer <token>` и опциональным `Last-Event-ID: <int>`.*

1. **Валидация и поиск диалога:** Проверяет JWT, находит `conversation_id` по `customer_id`.
2. **Защита от гонки событий (Subscribe-Before-Replay):**
   - Бэкенд **сначала** регистрирует новую `queue = asyncio.Queue(maxsize=256)` в `sse_broadcaster.subscribe(conversation_id)`, чтобы не потерять ни одного события, которое может родиться прямо во время SQL-запроса.
3. **Дочитка пропущенных событий (`Last-Event-ID`):**
   - Определяет `cursor = int(Last-Event-ID or 0)`.
   - Если `cursor > 0`, выполняет `SELECT id, event_type, payload FROM event_log WHERE conversation_id = :conv_id AND id > :cursor ORDER BY id ASC`.
   - Отправляет каждое найденное событие в HTTP-поток в формате SSE:
     ```text
     id: 42
     event: token
     data: {"message_id": "...", "delta": "Ваш заказ "}

     ```
   - Запоминает `last_sent_id = 42`.
4. **Живой цикл стриминга:**
   - В бесконечном цикле ждёт `event = await asyncio.wait_for(queue.get(), timeout=15.0)`.
   - Если пришёл `TimeoutError` -> отправляет SSE-комментарий `: heartbeat\n\n`, чтобы Nginx и браузер не разорвали соединение по простою.
   - Если пришло событие и `event.id > last_sent_id` (дедупликация с replay) -> форматирует SSE-фрейм и пушит в `StreamingResponse` (с заголовками `Cache-Control: no-cache`, `X-Accel-Buffering: no`).
5. **Очистка:** При закрытии вкладки или обрыве соединения (`asyncio.CancelledError`) в блоке `finally` удаляет `queue` из `sse_broadcaster`.

---

### Сценарий 3. Отправка текстового сообщения пользователем
*Триггер: Клиент ввёл текст и нажал «Отправить» -> `POST /api/client/messages` с телом `{"client_message_id": "<uuid>", "text": "..."}`.*

1. **Валидация входа:**
   - Проверяет JWT (`customer_id`), валидирует Pydantic-схему (непустой текст, длина до 4000 символов, валидный UUID `client_message_id`).
2. **Проверка идемпотентности (`PostgreSQL`):**
   - Пытается вставить пользовательское сообщение:
     ```sql
     INSERT INTO messages (id, conversation_id, client_message_id, role, input_mode, content)
     VALUES (gen_random_uuid(), :conv_id, :client_msg_id, 'user', 'text', :text)
     ON CONFLICT (client_message_id) DO NOTHING
     RETURNING id;
     ```
   - Если `RETURNING id` вернул `None` (повторный клик или ретрай сети с тем же UUID) -> достаёт уже существующий `id` сообщения и сразу возвращает `200 OK` (`{"status": "duplicate", "message_id": ...}`) **без повторного запуска агента**.
3. **Создание заготовки ответа и стартового события:**
   - Создаёт пустую запись ответа ассистента (`assistant_message_id`) или генерирует UUID будущего сообщения ассистента.
   - Пишет первое событие в `event_log`: `event_type = "status"`, `payload = {"message_id": assistant_msg_id, "step": "triage", "label": "Обрабатываю запрос..."}` и пушит его в `sse_broadcaster`.
4. **Асинхронный запуск графа:**
   - Вызывает `asyncio.create_task(run_agent_turn_safe(conversation_id, customer_id, user_message_id, assistant_message_id, text))`.
   - Сразу возвращает клиенту **`202 Accepted`** с `{"user_message_id": ..., "assistant_message_id": ...}` (< 20 мс).

---

### Сценарий 4. Работа `Agent Service` (LangGraph) внутри фоновой задачи
*Выполняется асинхронно после `202 Accepted` под блокировкой `async with conversation_locks[conversation_id]:`.*

#### Шаг 4.1. Узел `triage` (Классификация и извлечение фильтров)
1. Загружает последние 6–8 сообщений диалога для контекста (если клиент уточняет *"А сколько дней на возврат?"* после вопроса про наушники).
2. Вызывает `AIProvider.chat_structured(...)` (быстрый JSON-вызов) с системным промптом маршрутизатора, который определяет:
   - `intent`:
     - `policy_qa` — вопрос по правилам магазина (доставка, возврат, гарантия, оплата);
     - `order_lookup` — вопрос о статусе/составе конкретного заказа или всех заказов клиента;
     - `combined` — вопрос затрагивает и заказ, и правила (например: *"Могу ли я вернуть заказ #1042?"*);
     - `unsupported_mutation` — клиент требует выполнить действие, меняющее состояние (оформить возврат денег, отменить подписку, поменять адрес доставки);
     - `prompt_injection` — попытка заставить бота игнорировать правила или показать чужие заказы (`cust_102`);
     - `out_of_scope` — вопрос не про магазин и не по базе знаний.
   - `filters`: опциональные `{ "category": "...", "product_line": "..." }` (если однозначно следуют из вопроса).
   - `order_id`: опциональный номер заказа, если клиент назвал конкретный ID.

#### Шаг 4.2. Узел `gather_context` (Параллельный Hybrid RAG и Read-Only Tools)
*Выполняется только если `intent` в `("policy_qa", "order_lookup", "combined")`.*

1. **Эмитит статус в SSE:** `status: "Ищу информацию в правилах и заказах..."`.
2. **Запускает задачи параллельно (`asyncio.gather`):**
   - **Ветка А — `Retrieval` (если нужны правила):**
     1. Получает эмбеддинг запроса: `q_vec = await ai_provider.embed([query])`.
     2. Выполняет два поиска в `kb_chunks` (с применением `WHERE category = :cat`, если фильтр определён и не пуст):
        - **Vector Top-20:** сортировка по `embedding <=> :q_vec` (косинусное расстояние по HNSW-индексу).
        - **FTS Top-20:** поиск по `search_tsv @@ plainto_tsquery('english', :query)` с сортировкой по `ts_rank_cd`.
     3. **Reciprocal Rank Fusion (RRF):** объединяет два списка по формуле:
        $$\text{score}(d) = \frac{1}{60 + \text{rank}_{\text{vec}}(d)} + \frac{1}{60 + \text{rank}_{\text{fts}}(d)}$$
        Берёт топ-10 уникальных чанков.
     4. **Reranking с Graceful Fallback:**
        - Пытается вызвать `await asyncio.wait_for(ai_provider.rerank(query, top10, top_n=4), timeout=3.0)`.
        - Если реранкер вернул результат -> берёт топ-4 переранжированных чанка.
        - Если реранкер упал или превысил таймаут -> логирует warning и берёт топ-4 чанка из RRF без прерывания ответа.
   - **Ветка Б — `Tool Layer` (если нужны данные заказа):**
     1. Валидирует аргументы через Pydantic-модель (`OrderLookupInput`).
     2. Берёт `customer_id` **строго** из `config["configurable"]["customer_id"]`.
     3. Делает `GET {HOST_ORDERS_API_URL}/api/host/orders` (или `/orders/{order_id}`) с заголовком `X-Host-Service-Key: {HOST_SERVICE_KEY}` и query-параметром `customer_id={customer_id}`.
     4. Если заказ не найден (404) -> передаёт в граф структурированный факт `{"found": false, "reason": "Order not found for current customer"}`, чтобы LLM не выдумывала статус.

#### Шаг 4.3. Узел `respond` (Генерация ответа или честный отказ)
1. **Ветка Честного Отказа (`honest_refusal`):**
   - Срабатывает, если `intent` равен `unsupported_mutation`, `prompt_injection`, `out_of_scope` ИЛИ после поиска `retrieved_chunks` пуст / релевантность ниже порога, а данных заказа нет.
   - Система **не придумывает** правила и не обещает выполнить возврат.
   - Формирует ответ по шаблону с объяснением ограничения и контактами живой поддержки (`SUPPORT_CONTACT_EMAIL`, `SUPPORT_CONTACT_PHONE`), выставляет `outcome = "honest_refusal"`.
2. **Ветка Обоснованного Ответа (`answered`):**
   - Собирает системный промпт со строгим правилом grounding: отвечать **только** на основе переданных фрагментов базы знаний и JSON заказа, указывать ссылки на источники `[Title — Section]`.
   - Запускает стриминг `async for chunk in ai_provider.stream_chat(messages):`:
     - Каждый текстовый кусочек сразу отправляется в `sse_broadcaster` (`event: token`, `data: {"message_id": ..., "delta": chunk}`) — клиент видит печать ответа в реальном времени.
     - Раз в ~15 чанков батч текста сохраняется в `event_log` для восстановления по `Last-Event-ID`.
3. **Финализация хода (`PostgreSQL` + `SSE`):**
   - Сохраняет итоговое сообщение ассистента в `messages` (`content`, `citations` JSONB, `outcome`).
   - Сохраняет чекпоинт графа через `AsyncPostgresSaver` в `langgraph_checkpoints`.
   - Записывает в `event_log` и пушит в `sse_broadcaster` два финальных события:
     1. `event: citations` (`{"message_id": ..., "citations": [...]}`)
     2. `event: message_done` (`{"message_id": ..., "outcome": "answered" | "honest_refusal", "content": full_text}`)

---

### Сценарий 5. Отправка голосового сообщения (Voice Note -> STT -> Agent)
*Триггер: Клиент записал аудио в браузере и отправил `POST /api/client/voice` (`multipart/form-data`: `file` `.webm`, `client_message_id`).*

1. **Проверка JWT и идемпотентности:**
   - Проверяет `Bearer <token>` (`customer_id`) и наличие `client_message_id` в `messages`.
   - Проверяет размер файла (`<= 15 MB`) и MIME-тип (`audio/webm`, `audio/ogg`, `audio/mp4`).
2. **Сохранение на локальный диск (`Voice Pipeline` -> `Media Storage`):**
   - Генерирует путь `/data/media/voice/{uuid4()}.webm`.
   - Асинхронно записывает байты на диск через `aiofiles.open(..., "wb")`.
3. **Распознавание речи (STT):**
   - Передаёт аудиофайл в `await ai_provider.transcribe(audio_bytes, filename)`.
   - Если STT вернул пустую строку (тишина) -> возвращает `422 Unprocessable Entity` (`"Could not recognize speech in audio"`), удаляя пустой файл.
4. **Переход в стандартный текстовый пайплайн:**
   - Сохраняет распознанный текст в `messages` с `role = "user"`, `input_mode = "voice"`, `content = transcript`, `voice_audio_path = relative_path`.
   - Отправляет в `sse_broadcaster` событие `user_message_synced` (чтобы виджет отобразил распознанный текст пользователя в пузыре сообщения).
   - Запускает фоновую задачу `Agent Service` из **Сценария 4** и возвращает **`202 Accepted`** с `{"user_message_id": ..., "assistant_message_id": ..., "transcript": transcript}`.

---

### Сценарий 6. Озвучка ответа по запросу (On-Demand TTS) и стриминг аудио
*Триггер: Клиент нажал кнопку «Прослушать» на ответе бота -> `POST /api/client/messages/{message_id}/tts`.*

1. **Проверка прав доступа:**
   - Проверяет JWT (`customer_id`).
   - Загружает сообщение из `messages` с проверкой владения:
     `SELECT m.id, m.content, m.tts_audio_path FROM messages m JOIN conversations c ON m.conversation_id = c.id WHERE m.id = :msg_id AND c.customer_id = :cid AND m.role = 'assistant'`.
   - Если не найдено -> `404 Not Found` (защита от доступа к чужим аудио).
2. **Проверка дискового кэша (`Voice Pipeline` -> `Media Storage`):**
   - Целевой путь: `/data/media/tts/{message_id}.mp3`.
   - **Cache Hit:** Если файл уже существует на диске и `tts_audio_path` заполнен -> пропускает вызов AI API и сразу возвращает `200 OK` с `{"audio_url": "/api/client/media/tts/{message_id}.mp3", "cached": true}`.
   - **Cache Miss:**
     1. Очищает текст ответа от markdown-разметки (`**`, `#`, `[slug]`), чтобы TTS не зачитывал спецсимволы.
     2. Вызывает `mp3_bytes = await ai_provider.synthesize(clean_text)`.
     3. Асинхронно сохраняет `/data/media/tts/{message_id}.mp3` через `aiofiles`.
     4. Обновляет БД: `UPDATE messages SET tts_audio_path = 'tts/{message_id}.mp3' WHERE id = :msg_id`.
     5. Возвращает `200 OK` с `{"audio_url": "/api/client/media/tts/{message_id}.mp3", "cached": false}`.
3. **Раздача файла с поддержкой HTTP `Range` (`GET /api/client/media/{kind}/{filename}`):**
   - Проверяет JWT (`customer_id`), разрешает только `kind in ("voice", "tts")` и строго валидирует имя файла (защита от `../` path traversal).
   - Проверяет по таблице `messages`, что запрашиваемый файл принадлежит диалогу текущего `customer_id`.
   - Отдаёт файл с заголовками `Accept-Ranges: bytes` и `Content-Type: audio/mpeg` (или `audio/webm`), корректно обрабатывая заголовок `Range: bytes=start-end` (`206 Partial Content`) для перемотки в браузере.

---

## 4. Защита от частых багов при быстрой сборке

* **Клиент отправил второе сообщение, пока бот ещё печатает первое:**
  - Для каждого `conversation_id` в памяти бэкенда хранится `asyncio.Lock`. Вторая фоновая задача ждёт завершения первой перед запуском графа, поэтому история сообщений и чекпоинты LangGraph не перемешиваются.
* **Упал или завис `Custom AI API` посреди стриминга:**
  - Вся функция `run_agent_turn_safe` обёрнута в `try ... except Exception`: при любой ошибке LLM бэкенд записывает в `messages` (`outcome = "error"`) и пушит в `sse_broadcaster` событие `event: error`, чтобы у клиента в виджете не крутился бесконечный спиннер.
* **Раздельные таймауты на провайдере:**
  - `Embeddings` / `Rerank` / `Host Orders`: таймаут `3–5 сек` (для реранкера — мягкий откат на RRF).
  - `LLM Stream` / `STT` / `TTS`: таймаут `30–60 сек`.
* **Режим разработки и тестов без траты токенов:**
  - При `AI_PROVIDER_MODE=mock` фабрика адаптеров подставляет `MockAIProvider`, который детерминированно отдаёт валидные векторы нужной размерности, имитирует посимвольный стрим ответа с цитатами и возвращает валидный заглушечный `.mp3` / текст STT.
