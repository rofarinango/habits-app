# Phase 3 Implementation Plan: Pillar 2 — Reading Tracker & Personal Library

- **Phase**: Phase 3 — Pillar 2: Reading Tracker & Personal Library
- **Target Release**: `v0.1.0`
- **Date**: 2026-12-26
- **Branch**: `feat/phase-3-reading-tracker`
- **Requirements**: [requirements.md](./requirements.md)
- **Validation**: [validation.md](./validation.md)

---

## 1. Technical Architecture & Impacted Areas

Phase 3 layers personal book library management (`Queue`, `Currently Reading`, `Completed`), pure server-derived reading progress analytics, incremental page/chapter `Session/Log` recording, and **Today** dashboard active-book integration directly on top of Phase 1's `Habit`, immutable `Session/Log`, and `Streak` foundation:

```text
habits-app/
├── backend/
│   ├── alembic/
│   │   └── versions/
│   │       ├── 0001_baseline.py
│   │       ├── 0002_core_habits_and_session_logs.py
│   │       ├── 0003_kettlebell_routines.py
│   │       └── 0004_reading_books.py               # books table linked to habits
│   ├── app/
│   │   ├── models/
│   │   │   ├── __init__.py                         # Exports Habit, SessionLog, Routine, RoutineExercise, Book
│   │   │   ├── habit.py                            # Adds books relationship
│   │   │   └── book.py                             # SQLAlchemy 2.0 Book model
│   │   ├── schemas/
│   │   │   ├── __init__.py
│   │   │   ├── book.py                             # Book CRUD, status transitions & derived progress schemas
│   │   │   ├── reading.py                          # Reading Session/Log & ReadingHistoryResponse schemas
│   │   │   └── dashboard.py                        # Adds active_books: list[BookResponse]
│   │   ├── services/
│   │   │   ├── __init__.py
│   │   │   ├── reading.py                          # Pure reading progress, % complete & library summary stats
│   │   │   ├── book.py                             # Book CRUD, status transitions & archive/restore
│   │   │   ├── reading_sessions.py                 # Reading Session/Log persistence & reading history query
│   │   │   └── dashboard.py                        # Populates active_books on Today dashboard
│   │   └── api/
│   │       └── v1/
│   │           ├── router.py                       # Mounts books & reading routers
│   │           ├── books.py                        # /api/v1/books CRUD, status & archive/restore
│   │           └── reading.py                      # POST /books/{id}/sessions & GET /reading/history
│   └── tests/
│       ├── test_migrations.py                      # Extended for 0004 up/down/base/head reversibility
│       ├── test_book_models.py                     # Book FK RESTRICT, indexes & defaults tests
│       ├── test_reading_service.py                 # Pure pages/chapters progress & summary unit tests
│       ├── test_books_api.py                       # Book CRUD, status lifecycle, archive & actor isolation
│       ├── test_reading_api.py                     # Reading sessions, streak, completion, history & 405/409
│       └── test_dashboard_api.py                   # Extended for active_books on GET /api/v1/dashboard
└── frontend/
    ├── openapi.json                                # Re-exported from FastAPI
    ├── src/
    │   ├── App.tsx                                 # 5-tab responsive shell (Today/Routines/Reading/Habits/History)
    │   ├── api/
    │   │   ├── schema.d.ts                         # Regenerated via openapi-typescript
    │   │   ├── client.ts                           # Typed openapi-fetch helpers for books & reading
    │   │   └── queries.ts                          # TanStack Query hooks + 7-domain cache invalidation
    │   ├── features/
    │   │   ├── dashboard/
    │   │   │   └── TodayDashboard.tsx              # Surfaces Currently Reading active books with 1-tap log
    │   │   └── reading/
    │   │       ├── ReadingView.tsx                 # Library shelves, status filters & Reading History sub-tab
    │   │       ├── BookFormDialog.tsx              # Manual Add/Edit Book dialog + reading habit guidance
    │   │       ├── LogReadingDialog.tsx            # Incremental pages/chapters logger + Mark Completed toggle
    │   │       └── ReadingHistoryPanel.tsx         # Server-computed totals & immutable reading log feed
    │   └── test/
    │       ├── api-client.test.ts                  # Expanded typed Book & Reading API client tests
    │       ├── App.test.tsx                        # Updated 5-tab navigation shell tests
    │       ├── TodayDashboard.test.tsx             # Expanded active_books quick-log integration tests
    │       ├── ReadingView.test.tsx                # Library shelves, book form, status & archive tests
    │       ├── LogReadingDialog.test.tsx           # Pages/chapters logging, mark_completed & error alert tests
    │       └── ReadingHistoryPanel.test.tsx        # Server totals, immutable log feed & empty/error tests
    └── e2e/
        ├── health.spec.ts
        ├── habits.spec.ts
        ├── kettlebell.spec.ts
        └── reading.spec.ts                         # Launch Success Criterion #2 mobile & desktop E2E
```

### Impacted Areas Summary

- **Database & Migrations (`backend/app/models/`, `backend/alembic/versions/`)**: New `books` table in Alembic `0004_reading_books.py`, keeping `session_logs` as the single immutable source of truth.
- **Backend Domain & API (`backend/app/services/`, `backend/app/schemas/`, `backend/app/api/v1/`)**: Pure reading progress engine, Book library CRUD/status/archive, incremental reading session completion updating `Habit` `Streak` & book status, reading history summary, and `active_books` on `GET /api/v1/dashboard`.
- **OpenAPI Contract (`frontend/openapi.json`, `frontend/src/api/`)**: Regenerated OpenAPI schema + TypeScript definitions, typed `openapi-fetch` helpers, and TanStack Query hooks.
- **Frontend UI (`frontend/src/App.tsx`, `frontend/src/features/reading/`, `frontend/src/features/dashboard/`)**: 5-tab responsive shell, Personal Book Library, manual Book dialog, incremental Reading logger, immutable Reading History review, and Today Dashboard **Currently Reading** integration.
- **Testing & CI (`backend/tests/`, `frontend/src/test/`, `frontend/e2e/`)**: Strictly paired unit, integration, component, and multi-viewport Playwright E2E suites verified through `./scripts/check.sh` (`make check`) and `.github/workflows/ci.yml`.

---

## 2. Implementation & Paired Test Plan

> **Strict 1-to-1 Pairing Rule**: Every feature/implementation task (`F1`–`F8`) is directly paired with a dedicated test/verification task (`T1`–`T8`). No feature task is complete until its paired test task passes.

### Task Pair 1 — `Book` Model & Reversible Alembic Migration `0004`

- **`F1` — SQLAlchemy 2.0 `Book` Model & Alembic Migration `0004`**
  - **Deliverables**:
    - Create `backend/app/models/book.py`:
      - `Book` (`books` table): `id` (UUID PK), `actor_id` (indexed `String(64)`), `habit_id` (FK → `habits.id`, `ondelete="RESTRICT"`, indexed), `title` (`String(200)`), `author` (`String(160)`), `status` (`String(24)`, default `"queue"`), `total_pages` (nullable `Integer`), `total_chapters` (nullable `Integer`), `notes` (nullable `Text`), `started_at` (nullable UTC `DateTime`), `completed_at` (nullable UTC `DateTime`), `is_archived` (`Boolean`, default `False`), `created_at` (UTC `DateTime`), `updated_at` (UTC `DateTime`), composite indexes `ix_books_actor_status (actor_id, status)` and `ix_books_actor_archived (actor_id, is_archived)`, `habit` relationship back to `Habit`.
    - Add `books` relationship on `Habit` (`backend/app/models/habit.py`) and export `Book` from `backend/app/models/__init__.py`.
    - Author reversible migration `backend/alembic/versions/0004_reading_books.py` chained off `0003_kettlebell_routines`.
  - **Target Files**: `backend/app/models/book.py`, `backend/app/models/habit.py`, `backend/app/models/__init__.py`, `backend/alembic/versions/0004_reading_books.py`.
  - **Dependencies**: Phase 2 migration `0003_kettlebell_routines`.
- **`T1` — Migration `0004` Reversibility & `Book` Model Constraint Tests**
  - **Test Type & Framework**: `pytest` against isolated `tmp_path` SQLite databases (`backend/tests/test_migrations.py`, `backend/tests/test_book_models.py`), plus `Ruff` and `mypy`.
  - **Key Assertions**:
    - `alembic upgrade head` creates `books` with expected columns, FK (`RESTRICT` on `books.habit_id`), and composite indexes.
    - `downgrade 0003_kettlebell_routines` → `downgrade base` → `upgrade head` succeeds cleanly and idempotently.
    - Deleting a `Habit` referenced by a `Book` raises `IntegrityError` (`RESTRICT`); default `status == "queue"`, `is_archived is False`, nullable `started_at`/`completed_at`/`total_pages`/`total_chapters` persist cleanly.

### Task Pair 2 — Pure Server-Side Reading Progress & Summary Analytics Engine

- **`F2` — Pure Reading Progress & Library Summary Domain Service**
  - **Deliverables**:
    - Implement `backend/app/services/reading.py` with zero DB/HTTP dependencies:
      - `READING_SESSION_KIND = "reading_session"`, `BookStatus = Literal["queue", "currently_reading", "completed"]`, `ReadingUnit = Literal["pages", "chapters"]`.
      - Protocols (`BookProgressLike`, `ReadingSessionLogLike`) and frozen dataclasses (`BookProgressSummary`, `ReadingSummaryStats`).
      - `build_reading_payload(*, book_id, book_title, book_author, unit, amount, mark_completed)` returning the canonical `session_logs.payload_json` dict.
      - `is_reading_session_log(log)` checking `payload_json.get("kind") == "reading_session"`.
      - `compute_book_progress(book, logs)` aggregating `pages_read`, `chapters_read`, `sessions_count`, `last_read_date`, and `percent_complete` (`round((pages_read / total_pages) * 100, 1)` capped at `100.0` if `total_pages` is set, else `round((chapters_read / total_chapters) * 100, 1)` capped at `100.0` if `total_chapters` is set, else `None`).
      - `compute_reading_summary(books, logs)` computing `total_sessions`, `total_pages_read`, `total_chapters_read`, `books_completed`, `books_currently_reading`, and `books_in_queue` (counting non-archived books by status and all matching reading logs).
    - Export key helpers from `backend/app/services/__init__.py`.
  - **Target Files**: `backend/app/services/reading.py`, `backend/app/services/__init__.py`.
  - **Dependencies**: `F1`.
- **`T2` — Pure Reading Progress & Summary Unit Tests**
  - **Test Type & Framework**: `pytest` unit test suite (`backend/tests/test_reading_service.py`), plus `Ruff` and `mypy`.
  - **Key Assertions**:
    - Pages-only, chapters-only, and mixed pages+chapters logs for the same book aggregate exact `pages_read`, `chapters_read`, `sessions_count`, and `last_read_date`.
    - `percent_complete` uses `total_pages` when present, falls back to `total_chapters` when `total_pages` is `None`, caps at `100.0` on overshoot, and returns `None` when neither total is configured.
    - Non-reading logs (e.g., `kettlebell_workout` or generic logs) and logs belonging to other `book_id`s are cleanly ignored.
    - `compute_reading_summary` accurately counts active books per status (`queue`, `currently_reading`, `completed`), excludes archived books from shelf counts while preserving historical logged pages/chapters.

### Task Pair 3 — Personal Book Library CRUD, Status Transitions & Archive API

- **`F3` — `Book` Pydantic v2 Schemas, Service & `/api/v1/books` Router**
  - **Deliverables**:
    - Author `backend/app/schemas/book.py`: `BookStatus`, `ReadingUnit`, `BookProgressResponse`, `BookCreate`, `BookUpdate`, `BookStatusUpdate`, `BookResponse`, `BookListResponse`.
    - Author `backend/app/services/book.py`: actor-scoped create (validating parent `Habit` exists, belongs to actor, has `domain == "reading"`, and is not archived), list (with `status`, `habit_id`, `include_archived`, enriched with derived `progress`), detail, partial update (without touching historical logs), explicit `update_book_status` (`queue` ↔ `currently_reading` ↔ `completed` managing `started_at`/`completed_at`), archive, and restore.
    - Author `backend/app/api/v1/books.py` exposing `POST /api/v1/books` (`201`), `GET /api/v1/books`, `GET /api/v1/books/{book_id}`, `PATCH /api/v1/books/{book_id}`, `POST /api/v1/books/{book_id}/status`, `POST /api/v1/books/{book_id}/archive`, and `POST /api/v1/books/{book_id}/restore`, mounted in `backend/app/api/v1/router.py`.
  - **Target Files**: `backend/app/schemas/book.py`, `backend/app/schemas/__init__.py`, `backend/app/services/book.py`, `backend/app/api/v1/books.py`, `backend/app/api/v1/router.py`.
  - **Dependencies**: `F1`, `F2`.
- **`T3` — `Book` Library API Contract, Lifecycle & `actor_id` Isolation Tests**
  - **Test Type & Framework**: `pytest` + `httpx.AsyncClient` (`backend/tests/test_books_api.py`), plus `Ruff` and `mypy`.
  - **Key Assertions**:
    - Creating a Book manually (`title`, `author`, optional `total_pages`/`total_chapters`/`notes`) returns `201` with `habit_name`, initialized zero `progress`, and appropriate `started_at`/`completed_at`.
    - Filtering by `status` (`queue`, `currently_reading`, `completed`), `habit_id`, and `include_archived` returns exact subsets.
    - `POST /api/v1/books/{id}/status` transitions `queue` → `currently_reading` (sets `started_at`) → `completed` (sets `completed_at`) → `currently_reading` (clears `completed_at`, keeps `started_at`).
    - Validation rejects blank `title`/`author`, `total_pages <= 0`, `total_chapters <= 0`, invalid `status`, extra fields (`actor_id`), non-`reading` parent habit (`422`), missing habit (`404`), and archived parent habit (`409`).
    - `archive`/`restore` toggle active visibility cleanly; overriding `get_request_context` enforces strict `actor_id` isolation (`404`).

### Task Pair 4 — Incremental Reading `Session/Log` API, History & Today Dashboard Active Books

- **`F4` — `POST /api/v1/books/{book_id}/sessions`, `GET /api/v1/reading/history` & Dashboard `active_books`**
  - **Deliverables**:
    - Author `backend/app/schemas/reading.py`: `ReadingSessionCreate` (`quantity: int = Field(ge=1, le=5000)`, `unit: ReadingUnit`, `local_date: date | None = None`, `notes: str | None = None`, `mark_completed: bool = False`), `ReadingSessionSummaryResponse`, `ReadingSessionCreatedResponse` (`session`, `book`, `streak`), `ReadingHistoryResponse`.
    - Author `backend/app/services/reading_sessions.py`:
      - `log_reading_session(db, *, actor_id, book_id, payload, as_of_date)`: validates actor-owned non-archived, non-completed book & active parent habit (`404`/`409`), auto-promotes `queue` → `currently_reading` (`started_at`), transitions to `completed` (`completed_at`) when `payload.mark_completed` is `True`, appends an immutable `SessionLog` (`quantity = float(payload.quantity)`, `unit = payload.unit`, `payload_json`), recomputes parent `Habit` `StreakSummary` & updated `BookResponse` progress, and returns `ReadingSessionCreatedResponse`.
      - `get_reading_history(db, *, actor_id, book_id, habit_id, from_date, to_date, limit)`: queries actor-scoped immutable reading `SessionLog` rows and returns `ReadingHistoryResponse` with summary totals and reverse-chronological reading logs (preserving `book_title`/`book_author` snapshots).
    - Author `backend/app/api/v1/reading.py` exposing `POST /api/v1/books/{book_id}/sessions` (`201`) and `GET /api/v1/reading/history` (zero `PUT`/`PATCH`/`DELETE` routes), mounted in `backend/app/api/v1/router.py`.
    - Update `backend/app/schemas/dashboard.py` and `backend/app/services/dashboard.py` to include `active_books: list[BookResponse]` (actor-scoped non-archived `currently_reading` books with server-derived progress).
  - **Target Files**: `backend/app/schemas/reading.py`, `backend/app/schemas/dashboard.py`, `backend/app/schemas/__init__.py`, `backend/app/services/reading_sessions.py`, `backend/app/services/dashboard.py`, `backend/app/api/v1/reading.py`, `backend/app/api/v1/router.py`.
  - **Dependencies**: `F2`, `F3`.
- **`T4` — Reading Session Logging, Streak Integration, Dashboard Active Books & Immutability Tests**
  - **Test Type & Framework**: `pytest` + `httpx.AsyncClient` (`backend/tests/test_reading_api.py`, updated `backend/tests/test_dashboard_api.py`), plus `Ruff` and `mypy`.
  - **Key Assertions**:
    - Logging `25 pages` on a `queue` book returns `201`, auto-promotes the book to `currently_reading`, updates `book.progress` (`pages_read=25`, `percent_complete`), persists an immutable `SessionLog` visible in `GET /api/v1/sessions`, updates parent `Habit` `streak` (`current_streak=1`, `completed_today=true`), and surfaces the book in `GET /api/v1/dashboard` (`active_books`).
    - Logging a second session in `chapters` with `mark_completed: true` increments `chapters_read`, marks the book `completed` (`completed_at` set), removes it from `dashboard.active_books`, and updates `GET /api/v1/reading/history` summary counts (`books_completed`, `total_pages_read`, `total_chapters_read`).
    - Editing a book's title after logging preserves the historical `book_title` snapshot in `GET /api/v1/reading/history`; non-reading logs are excluded.
    - Archived book, already-`completed` book, or archived parent habit returns `409 Conflict`; invalid payloads (`quantity <= 0`, bad `unit`, extra fields) return `422`; `PUT`/`PATCH`/`DELETE` on `/api/v1/books/{id}/sessions` and `/api/v1/reading/history` return `405 Method Not Allowed`; foreign actor receives `404` / empty history.

### Task Pair 5 — OpenAPI Contract Sync & Typed Reading Frontend API Layer

- **`F5` — Regenerated OpenAPI Schema, Typed `openapi-fetch` Helpers & TanStack Query Hooks**
  - **Deliverables**:
    - Run `backend/scripts/export_openapi.py` → `frontend/openapi.json` and `pnpm api:generate` → `frontend/src/api/schema.d.ts`.
    - Expand `frontend/src/api/client.ts` with typed Book & Reading schema aliases and `openapi-fetch` helpers: `fetchBooks`, `fetchBook`, `createBook`, `updateBook`, `updateBookStatus`, `archiveBook`, `restoreBook`, `logReadingSession`, and `fetchReadingHistory`.
    - Expand `frontend/src/api/queries.ts` with `booksAll`, `books(params)`, `book(id)`, `readingHistoryAll`, and `readingHistory(params)` query keys, hooks (`useBooksQuery`, `useBookQuery`, `useReadingHistoryQuery`), and mutations (`useCreateBookMutation`, `useUpdateBookMutation`, `useUpdateBookStatusMutation`, `useArchiveBookMutation`, `useRestoreBookMutation`, `useLogReadingSessionMutation`) invalidating all 7 domain caches together via `invalidateHabitDomainQueries`.
  - **Target Files**: `frontend/openapi.json`, `frontend/src/api/schema.d.ts`, `frontend/src/api/client.ts`, `frontend/src/api/queries.ts`.
  - **Dependencies**: `F4`.
- **`T5` — OpenAPI Drift Sync & Typed Reading Client Unit Tests**
  - **Test Type & Framework**: `./scripts/check_openapi_sync.sh`, `pnpm exec tsc --noEmit`, `Biome`, and `Vitest` (`frontend/src/test/api-client.test.ts`, plus `active_books: []` fixture updates in `App.test.tsx` / `TodayDashboard.test.tsx`).
  - **Key Assertions**:
    - `./scripts/check_openapi_sync.sh` exits `0` with zero drift.
    - All Book & Reading client methods hit the exact `/api/v1/*` paths with properly serialized query params (`status`, `include_archived`, `book_id`, `as_of_date`) and surface `ApiError` on `404`/`409`/`422`.
    - `invalidateHabitDomainQueries` invalidates `booksAll` and `readingHistoryAll` alongside all Phase 1 & Phase 2 query keys.

### Task Pair 6 — 5-Tab Responsive Shell, Personal Book Library (`ReadingView`) & `BookFormDialog`

- **`F6` — 5-Tab Navigation Shell, `ReadingView` & `BookFormDialog`**
  - **Deliverables**:
    - Update `frontend/src/App.tsx` to add **Reading** (`Today`, `Routines`, `Reading`, `Habits`, `History`) across desktop top nav and a `grid-cols-5` compact mobile bottom bar (`>= 44×44px` touch targets, zero overflow at `390×844`).
    - Create `frontend/src/features/reading/BookFormDialog.tsx` (Radix Dialog):
      - Selects a linked active `reading`-domain `Habit` (with clear guidance + 1-click **Go to Habits** button if none exists yet).
      - Inputs for `title`, `author`, initial `status` (when creating), optional `total_pages`, optional `total_chapters`, and `notes`.
      - Client-side validation feedback (`role="alert"`) and typed create/update mutation calls.
    - Create `frontend/src/features/reading/ReadingView.tsx`:
      - Sub-view toggle (`Library` | `Reading History`), **Add Book** button, status filter buttons (`All`, `Currently Reading`, `Queue`, `Completed`), **Include archived** checkbox, empty-reading-habit guidance card, and Book cards showing title, author, linked habit, status badge, server-derived progress bar (`pages_read` / `total_pages`, `chapters_read` / `total_chapters`, `percent_complete`), and 1-tap `Start Reading`, `Log Reading`, `Mark Completed`, `Reopen`, `Edit`, `Archive`, and `Restore` actions.
  - **Target Files**: `frontend/src/App.tsx`, `frontend/src/features/reading/ReadingView.tsx`, `frontend/src/features/reading/BookFormDialog.tsx`.
  - **Dependencies**: `F5`.
- **`T6` — 5-Tab Shell & Personal Book Library Component Tests**
  - **Test Type & Framework**: `Vitest` + `@testing-library/react` + `@testing-library/user-event` (`frontend/src/test/App.test.tsx`, `frontend/src/test/ReadingView.test.tsx`), `Biome`, `tsc --noEmit`, and `vite build`.
  - **Key Assertions**:
    - App shell renders and switches cleanly across all 5 tabs (`Today`, `Routines`, `Reading`, `Habits`, `History`), including 5 buttons in the mobile nav bar.
    - `ReadingView` renders books with server-derived progress, filters by status (`Queue`, `Currently Reading`, `Completed`), creates/edits books via `BookFormDialog`, validates blank title/author and non-positive totals, guides the user when zero `reading` habits exist, and triggers status transitions (`Start Reading`, `Mark Completed`, `Reopen`) and `Archive`/`Restore`.
    - `Biome`, `tsc --noEmit`, and `vite build` exit `0`.

### Task Pair 7 — Reading Session Logger, Reading History Review & Today Dashboard Active Books

- **`F7` — `LogReadingDialog`, `ReadingHistoryPanel` & `TodayDashboard` Active Books Integration**
  - **Deliverables**:
    - Create `frontend/src/features/reading/LogReadingDialog.tsx` (Radix Dialog):
      - Unit selector (`Pages` / `Chapters`), numeric delta input (`inputMode="numeric"`, `>= 1`), optional `notes`, and optional **Mark book as completed** checkbox.
      - Calls `useLogReadingSessionMutation(asOfDate)`, validates input (`role="alert"`), and surfaces server-returned feedback (updated book progress, completed status if checked, and updated reading `Streak`).
    - Create `frontend/src/features/reading/ReadingHistoryPanel.tsx` and wire both `LogReadingDialog` and `ReadingHistoryPanel` into `ReadingView.tsx`:
      - Server-computed summary cards (Books Completed, Total Pages Read, Total Chapters Read, Reading Sessions) and reverse-chronological immutable reading log feed (zero edit/delete buttons), plus clean empty & error/retry states.
    - Update `frontend/src/features/dashboard/TodayDashboard.tsx`:
      - Render an **Active Books ("Currently Reading")** section driven directly from `dashboard.active_books` showing book title, author, server-derived progress, and a 1-tap **Log Reading** button opening `LogReadingDialog`.
  - **Target Files**: `frontend/src/features/reading/LogReadingDialog.tsx`, `frontend/src/features/reading/ReadingHistoryPanel.tsx`, `frontend/src/features/reading/ReadingView.tsx`, `frontend/src/features/dashboard/TodayDashboard.tsx`.
  - **Dependencies**: `F6`.
- **`T7` — Reading Logger, History Review & Today Active Books Component Tests**
  - **Test Type & Framework**: `Vitest` + `@testing-library/react` + `@testing-library/user-event` (`frontend/src/test/LogReadingDialog.test.tsx`, `frontend/src/test/ReadingHistoryPanel.test.tsx`, updated `frontend/src/test/TodayDashboard.test.tsx`), `Biome`, `tsc --noEmit`, and `vite build`.
  - **Key Assertions**:
    - `LogReadingDialog` validates positive integer quantity, submits `pages` or `chapters` with optional `mark_completed: true` and `notes`, and surfaces `role="alert"` on API failure (`409`/`422`).
    - `ReadingHistoryPanel` renders server-computed summary stats and immutable reading logs with zero edit/delete buttons, plus empty and error/retry states.
    - `TodayDashboard` displays `active_books` under **Currently Reading** and supports 1-tap reading session logging directly from **Today**.
    - `Biome`, `tsc --noEmit`, and `vite build` exit `0`.

### Task Pair 8 — Mobile & Desktop Playwright E2E Suite (Launch Criterion #2) & Full Gate Verification

- **`F8` — End-to-End Reading Workflow Playwright Suite**
  - **Deliverables**:
    - Author `frontend/e2e/reading.spec.ts` proving **v1 Launch Success Criterion #2** end-to-end against live FastAPI + SQLite + React:
      1. Create a `reading`-domain `Habit` (project-scoped name for parallel safety).
      2. Navigate to **Reading** and manually add a Book to `Queue` (`Deep Work (${project})`, author `Cal Newport`, `total_pages: 300`, `total_chapters: 10`).
      3. Tap **Log Reading** on the queued book, log `45 pages` with notes, verify the book auto-promotes to `Currently Reading`, shows `45 / 300 pages` (`15%`), and updates the reading Habit to `1d streak` + `Completed today`.
      4. Navigate to **Today**, verify the book appears in **Currently Reading**, tap **Log Reading** directly from **Today**, log `2 chapters` with **Mark book as completed** checked, and verify it transitions to `Completed` and clears from Today's active books.
      5. Navigate to **Reading** → **Completed** filter and **Reading History**, verify the completed book and both immutable reading logs (`45 pages`, `2 chapters`) appear with zero edit/delete buttons, reload to verify SQLite persistence, and confirm both entries appear in unified **History**.
  - **Target Files**: `frontend/e2e/reading.spec.ts`.
  - **Dependencies**: `F1`–`F7`.
- **`T8` — Multi-Viewport E2E & Full Local CI Verification**
  - **Test Type & Framework**: `Playwright` (`mobile-chromium` `390×844` touch-enabled + `desktop-chromium` `1280×800`) + full `./scripts/check.sh` (`make check`) pipeline.
  - **Key Assertions**:
    - All Playwright suites (`health.spec.ts`, `habits.spec.ts`, `kettlebell.spec.ts`, `reading.spec.ts`) pass on both `mobile-chromium` and `desktop-chromium` with zero console/page errors.
    - On `mobile-chromium` (`390×844`), `document.documentElement.scrollWidth <= window.innerWidth` holds across the 5-tab nav, **Reading** library, **Add Book** dialog, **Log Reading** dialog, **Reading History**, and **Today** active books, and primary touch controls meet `>= 44×44px`.
    - `./scripts/check.sh` (governance, CI parity, Ruff, Biome, mypy, tsc, OpenAPI sync, pytest, Vitest, vite build, Playwright E2E, and Docker Compose runtime smoke tests with Alembic `0004`) exits `0`.

---

## 3. API Contract, Migrations & Sequencing Notes

### Execution Order

1. **`F1` / `T1`** — `Book` SQLAlchemy 2.0 model + Alembic `0004` migration.
2. **`F2` / `T2`** — Pure server-side reading progress & summary analytics engine.
3. **`F3` / `T3`** — `/api/v1/books` CRUD, status lifecycle, archive/restore & actor isolation.
4. **`F4` / `T4`** — `POST /api/v1/books/{id}/sessions`, `GET /api/v1/reading/history`, and `GET /api/v1/dashboard` `active_books`.
5. **`F5` / `T5`** — OpenAPI export + `openapi-typescript` regeneration + typed client & TanStack Query hooks.
6. **`F6` / `T6`** — 5-tab responsive shell + Personal Book Library (`ReadingView`) + `BookFormDialog`.
7. **`F7` / `T7`** — `LogReadingDialog` + `ReadingHistoryPanel` + `TodayDashboard` **Currently Reading** integration.
8. **`F8` / `T8`** — Launch Success Criterion #2 mobile/desktop Playwright E2E + full `./scripts/check.sh` verification.

### OpenAPI Regeneration Workflow

After completing `F3`/`F4` (and any subsequent FastAPI schema update):

1. `uv run --directory backend python scripts/export_openapi.py`
2. `(cd frontend && pnpm api:generate)`
3. `./scripts/check_openapi_sync.sh` and `(cd frontend && pnpm exec tsc --noEmit)`

### Migration Discipline

- Keep `0001_baseline.py`, `0002_core_habits_and_session_logs.py`, and `0003_kettlebell_routines.py` untouched; chain `0004_reading_books.py` cleanly off `0003_kettlebell_routines`.
- Verify `upgrade head` → `downgrade 0003_kettlebell_routines` → `downgrade base` → `upgrade head` in isolated `tmp_path` SQLite test runs, and confirm Docker Compose boots cleanly with `0004` applied.

---

## 4. Risks & Mitigations

| Risk | Impact | Mitigation |
| :--- | :--- | :--- |
| **5-tab mobile bottom nav overflows or cramps `390px` width** | Labels wrap/clip or touch targets drop below `44×44px` | Use `grid-cols-5` with compact `px-1` padding, `min-h-11` (`>= 44px`), and short single-word labels (`Today`, `Routines`, `Reading`, `Habits`, `History`), verified via `scrollWidth <= innerWidth` and bounding-box checks at `390×844` in Playwright (`F6`, `F8`, `T8`). |
| **Mixed page and chapter logs on the same book confuse progress %** | Progress bar could look broken or exceed 100% | Define explicit deterministic server rule in `reading.py`: always display both `pages_read` and `chapters_read`, compute `percent_complete` from `pages_read / total_pages` when `total_pages` is set (else `chapters_read / total_chapters`), cap at `100.0`, and test all combinations in `T2`. |
| **Editing or reopening a Book corrupts past reading logs** | Violates immutable source of truth and future Phase 4 achievements | Snapshot `book_title` and `book_author` inside `session_logs.payload_json` at log time; `PATCH /api/v1/books/{id}`, status changes, and archive/restore never mutate `session_logs` (`F3`, `F4`, `T4`). |
| **User opens Reading before creating a `reading`-domain Habit** | Dead-end UX when trying to add a first Book | Detect zero active `reading` habits in `ReadingView` and `BookFormDialog` and offer a direct 1-click button to navigate to **Habits** (`F6`, `T6`). |
| **Parallel Playwright projects share one SQLite DB during E2E** | `mobile-chromium` and `desktop-chromium` could collide on book/habit names | Scope habit names, book titles, and session notes with `testInfo.project.name`, select the project-scoped reading habit explicitly in `BookFormDialog`, and assert scoped cards cleanly (`F8`, `T8`). |
