# Phase 3 Requirements: Pillar 2 — Reading Tracker & Personal Library

- **Phase**: Phase 3 — Pillar 2: Reading Tracker & Personal Library
- **Target Release**: `v0.1.0` (First complete functional MVP)
- **Date**: 2026-12-26
- **Branch**: `feat/phase-3-reading-tracker`
- **Constitution References**: [specs/roadmap.md](../roadmap.md), [specs/mission.md](../mission.md), [specs/tech-stack.md](../tech-stack.md)

---

## 1. Goal & Context

Deliver the complete, end-to-end **Pillar 2: Reading Tracker & Personal Library** workflow on top of Phase 1's extensible `Habit`, immutable `Session/Log`, and deterministic `Streak` engine. This phase fulfills **v1 Launch Success Criterion #2** from [specs/mission.md](../mission.md#7-success-criteria-v1-launch): manually adding books to a personal library (`Queue`, `Currently Reading`, `Completed`), logging incremental daily reading `Session/Log` entries by pages or chapters, tracking book completion and server-derived reading progress, updating reading `Streak` metrics automatically, and reviewing active books directly on the **Today** dashboard and reading history.

### Alignment with Mission & Core Engagement Loop

1. **Plan / Trigger**: Open the **Today** dashboard to see today's scheduled habits alongside **Currently Reading** books for 1-tap reading session logging, or manage your full personal library (`Queue`, `Currently Reading`, `Completed`) in **Reading**.
2. **Execute or Log**: Record incremental reading `Session/Log` entries in `pages` or `chapters` (e.g., `+25 pages` or `+2 chapters`) with optional notes and an optional **Mark book as completed** toggle.
3. **Earn & Unlock (Phase 3 Foundation)**: Completing a reading session appends an immutable `Session/Log` row linked to the book's parent `reading`-domain `Habit`, immediately recalculating the parent `Habit`'s `Streak`, updating server-derived book progress, and storing the structured reading volume required by Phase 4's `Achievement` engine.
4. **Review**: Inspect personal library shelves (`Queue`, `Currently Reading`, `Completed`), per-book progress, completed book counts, cumulative pages/chapters read, and immutable reading history alongside the unified **History** feed.

### Canonical Domain Glossary Usage

- **`Habit`**: Existing Phase 1 entity; every `Book` in the personal library belongs to an actor-scoped `Habit` with `domain="reading"`.
- **`Routine`**: Phase 2 entity (Kettlebell templates); untouched by Phase 3.
- **`Session/Log`**: Existing Phase 1 immutable, append-only entity (`session_logs` table); reading sessions persist directly as immutable `Session/Log` rows carrying incremental `quantity`, `unit` (`"pages"` | `"chapters"`), and structured book metadata in `payload_json`.
- **`Streak`**: Existing Phase 1 server-derived metric; automatically updates upon logging a reading session without duplicating streak calculation logic.
- **`Achievement`**: Deferred to Phase 4 (no tables, unlock rules, or catalog UI created in Phase 3).

---

## 2. In-Scope Requirements

### Functional Requirements

- **FR-1 (`Book` Schema & Reversible Migration `0004`)**: Persist `Book` (`books` table) in SQLite via SQLAlchemy 2.0 and reversible Alembic migration `0004_reading_books.py` chained off `0003_kettlebell_routines`. `books` links to `habits.id` (`ON DELETE RESTRICT`), carries indexed `actor_id` (from `RequestContext`), `title` (`String(200)`), `author` (`String(160)`), `status` (`"queue"` | `"currently_reading"` | `"completed"`, default `"queue"`), optional `total_pages` (`Integer`), optional `total_chapters` (`Integer`), optional `notes` (`Text`), nullable UTC `started_at`, nullable UTC `completed_at`, `is_archived` (`Boolean`, default `False`), composite indexes `(actor_id, status)` and `(actor_id, is_archived)`, `created_at`, and `updated_at`.
- **FR-2 (Server-Side Pure Reading Progress & Summary Service)**: Implement a pure, deterministic domain service (`backend/app/services/reading.py`, zero DB/HTTP dependencies) deriving per-book progress strictly from immutable reading `Session/Log` entries (`payload_json.kind == "reading_session"` and `payload_json.book_id == book.id`):
  - `pages_read`, `chapters_read`, `sessions_count`, `last_read_date`, and `percent_complete` (computed from `pages_read / total_pages` when `total_pages` is defined, else `chapters_read / total_chapters` when `total_chapters` is defined, capped at `100.0`, or `None` when neither total is set).
  - Library-wide `compute_reading_summary(books, logs)` returning `total_sessions`, `total_pages_read`, `total_chapters_read`, `books_completed`, `books_currently_reading`, and `books_in_queue`.
- **FR-3 (Personal Book Library CRUD, Status Transitions & Archive API)**: Provide versioned FastAPI endpoints under `/api/v1/books` scoped by `RequestContext.actor_id`:
  - `POST /api/v1/books` (`201`): Manually add a `Book` linked to an active actor-owned `reading`-domain `Habit` (rejecting non-`reading` habits with `422` and archived habits with `409`). Sets `started_at` automatically if created directly as `currently_reading`, or both `started_at` and `completed_at` if created as `completed`.
  - `GET /api/v1/books`: List actor-scoped books with optional `status`, `habit_id`, and `include_archived=false` filters, each enriched with server-derived `progress`.
  - `GET /api/v1/books/{book_id}`: Retrieve a single `Book` with server-derived `progress`.
  - `PATCH /api/v1/books/{book_id}`: Partially update book metadata (`title`, `author`, `total_pages`, `total_chapters`, `notes`) without mutating historical `Session/Log` entries.
  - `POST /api/v1/books/{book_id}/status`: Explicit lifecycle transitions (`queue` ↔ `currently_reading` ↔ `completed`), setting `started_at` on first start, setting `completed_at` on completion, and clearing `completed_at` when reopened to `currently_reading` or `queue` without mutating historical logs.
  - `POST /api/v1/books/{book_id}/archive` and `POST /api/v1/books/{book_id}/restore`: Soft lifecycle management preserving all historical reading `Session/Log` entries.
- **FR-4 (Incremental Reading `Session/Log` Recording API)**: Provide `POST /api/v1/books/{book_id}/sessions` (`201`):
  - Validates incremental reading delta (`quantity >= 1`, integer or positive numeric validated cleanly as integer `>= 1` for pages/chapters), `unit` in `{"pages", "chapters"}`, optional `local_date` (defaulting to UTC today), optional `notes`, and optional `mark_completed: bool = False`.
  - Rejects unknown/other-actor books with `404 Not Found`, and rejects archived books, already-`completed` books, or archived parent habits with `409 Conflict`.
  - Automatically promotes a `queue` book to `currently_reading` (setting `started_at`), and if `mark_completed=True`, transitions the book to `completed` (setting `completed_at`).
  - Appends an immutable `Session/Log` entry to the parent `Habit` (`quantity`, `unit`, and `payload_json = { kind: "reading_session", book_id, book_title, book_author, unit, amount, mark_completed }`).
  - Returns the created `Session/Log`, updated `Book` (with recalculated server-derived `progress` and `status`), and freshly recalculated parent `Habit` `StreakSummary`.
  - Preserves strict immutability: zero `PUT`, `PATCH`, or `DELETE` endpoints on reading sessions or reading history.
- **FR-5 (Reading History Summary & Today Dashboard Integration)**:
  - Provide `GET /api/v1/reading/history` (`?book_id=&habit_id=&from_date=&to_date=&limit=50`) returning actor-scoped library reading summary stats (`total_sessions`, `total_pages_read`, `total_chapters_read`, `books_completed`, `books_currently_reading`, `books_in_queue`) and reverse-chronological immutable reading session entries (including preserved `book_title` / `book_author` snapshots).
  - Extend `GET /api/v1/dashboard` (`DashboardResponse`) with `active_books: list[BookResponse]` containing non-archived `currently_reading` books with server-derived `progress` so the **Today** dashboard surfaces active books in a single API call.
- **FR-6 (OpenAPI Contract & Typed Frontend API Layer)**: Deterministically export FastAPI's updated OpenAPI schema (`frontend/openapi.json`), regenerate `frontend/src/api/schema.d.ts`, and consume all Phase 3 endpoints exclusively via `openapi-fetch` + TanStack Query with cache invalidation across `books`, `readingHistory`, `dashboard`, `habits`, `sessions`, `routines`, and `kettlebellHistory`.
- **FR-7 (Responsive 5-Tab Shell, Personal Book Library, Reading Logger & Today Dashboard Integration UI)**:
  - Add **Reading** as the 5th navigation tab (`Today`, `Routines`, `Reading`, `Habits`, `History`) across desktop top nav and a `grid-cols-5` compact mobile bottom bar (`>= 44×44px` touch targets, zero horizontal overflow at `390×844`).
  - **Personal Book Library (`ReadingView` + `BookFormDialog`)**: Sub-navigation (`Library` | `Reading History`), status filter tabs (`All`, `Currently Reading`, `Queue`, `Completed`), `Include archived` toggle, manual Add/Edit Book dialog linked to an active `reading` Habit (with 1-click guidance to **Habits** if none exists), book cards displaying progress bar & derived pages/chapters, and 1-tap `Start Reading`, `Log Reading`, `Mark Completed`, `Reopen`, `Edit`, `Archive`, and `Restore` actions.
  - **Incremental Reading Logger (`LogReadingDialog`)**: Select `pages` or `chapters`, enter incremental count read, optional notes, optional **Mark book as completed** checkbox, and display server-computed feedback (updated book progress & reading streak).
  - **Reading History (`ReadingHistoryPanel`)**: Server-computed totals (Books Completed, Pages Read, Chapters Read, Sessions) and immutable reading log feed with zero edit/delete actions.
  - **Today Dashboard Integration (`TodayDashboard`)**: Display an **Active Books ("Currently Reading")** section showing each active book's progress and a 1-tap **Log Reading** button opening `LogReadingDialog`.

### Non-Functional Requirements

- **NFR-1 (Strict API-First Decoupling)**: Zero page/chapter aggregation, percent-complete math, book completion totals, or `Streak` computation may live in React components.
- **NFR-2 (Mobile-First Ergonomics)**: All 5 mobile bottom nav tabs, Book library cards, Reading logger controls, and Today Active Books cards must render with zero horizontal overflow at `390×844`, provide `>= 44×44px` touch targets for all primary interactions, and look clean on desktop (`1280×800`).
- **NFR-3 (Future-Auth Readiness)**: All `books`, reading session logs, reading history queries, and dashboard `active_books` enforce `actor_id` isolation via FastAPI's `RequestContext` dependency.
- **NFR-4 (Immutable Source of Truth)**: Editing, reopening, or archiving a `Book` never mutates previously recorded `Session/Log` entries; reading logs snapshot `book_title` and `book_author` at log time and directly feed Phase 1 `Streak` and Phase 4 `Achievement` evaluation.
- **NFR-5 (Deterministic & Offline-Capable Quality Gates)**: All backend, frontend, OpenAPI sync, Playwright mobile/desktop E2E, and Docker Compose checks run cleanly via `./scripts/check.sh` (`make check`) and `.github/workflows/ci.yml`.

---

## 3. Explicit Out of Scope / Non-Goals

Confirmed boundaries for Phase 3 (aligned with [specs/roadmap.md](../roadmap.md) and [specs/mission.md](../mission.md)):

- **No External Book APIs or Barcode/ISBN Scanners**: Zero calls to Open Library, Google Books, Goodreads, or barcode scanners; manual book entry must work seamlessly offline.
- **No Book Ratings, Reviews, Highlights, or Quotes**: Lean v1 Book model (`title`, `author`, `status`, optional `total_pages`, optional `total_chapters`, optional `notes`).
- **No Bookmark/Absolute Page Jump Mode**: Reading sessions log clean incremental deltas (`+pages` or `+chapters`) only.
- **No `Achievement` Engine or Catalog**: Achievement definitions, unlock evaluation on reading completion, banners, and catalog views are deferred to Phase 4.
- **No Editing or Deleting Completed Reading Sessions**: Reading `Session/Log` entries are strictly immutable.
- **No Authentication, Social Sharing, PWA/Offline Sync, or Native Mobile Binaries**: Explicitly out of scope for v1.

---

## 4. Key Decisions & Constraints

Confirmed architectural and domain-modeling decisions for Phase 3:

1. **Book-to-Habit Linkage**: Every `Book` links to an active `reading`-domain `Habit` via `books.habit_id` (`ON DELETE RESTRICT`) and carries its own indexed `actor_id` (mirroring Phase 2's `Routine` → `kettlebell` Habit pattern, with 1-click UI guidance if no `reading` Habit exists yet).
2. **Single Immutable `Session/Log` Source of Truth**: Reading sessions persist directly into `session_logs` (no duplicate reading-log table) with `quantity = amount`, `unit = "pages" | "chapters"`, and `payload_json` (`kind = "reading_session"`, `book_id`, `book_title`, `book_author`, `unit`, `amount`, `mark_completed`).
3. **Server-Derived Book Progress**: `pages_read`, `chapters_read`, `sessions_count`, `last_read_date`, and `percent_complete` are always computed server-side from immutable `session_logs` rows (zero mutable progress counters stored on `books`).
4. **Explicit + Ergonomic Lifecycle Transitions**: Books support `queue`, `currently_reading`, and `completed`. Logging a session on a `queue` book automatically promotes it to `currently_reading` (`started_at`); logging with `mark_completed=True` or calling `POST /api/v1/books/{id}/status` marks it `completed` (`completed_at`). Completed books reject further session logs with `409 Conflict` until reopened via `POST /api/v1/books/{id}/status` (reopening clears `completed_at` without touching historical logs).
5. **5-Tab Shell + Today Dashboard Integration**: Add **Reading** to the responsive navigation shell (`grid-cols-5` mobile bottom bar) and expose `active_books` directly on `GET /api/v1/dashboard` so Today stays a single server-derived Plan/Trigger payload.

---

## 5. Acceptance Criteria

Phase 3 is complete only when all of the following observable criteria are verified:

- **AC-1 (Clean Schema & Reversible Migration `0004`)**: Alembic runs `upgrade head` → `downgrade 0003_kettlebell_routines` → `downgrade base` → `upgrade head` cleanly on an isolated SQLite DB, creating `books` with FK (`ON DELETE RESTRICT` to `habits.id`) and indexes intact.
- **AC-2 (Deterministic Pure Reading Progress Engine)**: Pure unit tests verify `pages_read`, `chapters_read`, `sessions_count`, `last_read_date`, `percent_complete` precedence (`total_pages` then `total_chapters`, capped at `100.0`, `None` when unset), ignoring non-reading/other-book logs, and library summary totals.
- **AC-3 (Personal Book Library API & Isolation)**: `/api/v1/books` supports manual CRUD, status filtering (`queue`/`currently_reading`/`completed`), lifecycle transitions (`started_at`/`completed_at` & reopening), archive/restore, validation (`422` for blank title/author, invalid totals/status, non-`reading` habit; `409` for archived habit), and strict `RequestContext` `actor_id` isolation (`404`).
- **AC-4 (Immutable Reading Sessions, History & Today Dashboard API)**: `POST /api/v1/books/{book_id}/sessions` persists an immutable `Session/Log`, promotes `queue` → `currently_reading`, supports `mark_completed: true`, updates parent `Habit` `Streak` & `Book` progress, surfaces `active_books` on `GET /api/v1/dashboard`, powers `GET /api/v1/reading/history` with preserved title/author snapshots, blocks archived/completed books (`409`), rejects `PUT`/`PATCH`/`DELETE` (`405`), and enforces `actor_id` isolation.
- **AC-5 (Zero OpenAPI Contract Drift)**: Re-exporting `frontend/openapi.json` and regenerating `frontend/src/api/schema.d.ts` produces zero diff, and `tsc --noEmit` passes cleanly with all typed Book & Reading client helpers and TanStack Query hooks.
- **AC-6 (Frontend Unit & Component Coverage)**: `Vitest` + React Testing Library tests pass for the 5-tab `App` shell, `ReadingView` & `BookFormDialog` (create, filter, status transitions, archive/restore, empty-reading-habit guidance), `LogReadingDialog` (pages/chapters, `mark_completed`, error alert), `ReadingHistoryPanel` (totals, immutable feed with zero edit/delete buttons), and `TodayDashboard` (`Currently Reading` quick-log integration).
- **AC-7 (Launch Success Criterion #2 E2E on Mobile & Desktop)**: Playwright tests pass on both `mobile-chromium` (`390×844`, touch enabled, zero horizontal overflow, `>= 44×44px` controls) and `desktop-chromium` (`1280×800`) executing Create Reading Habit → Manually Add Book → Log Pages (auto-promote + streak) → Log Chapters & Complete Book from Today → Verify Completed Book, Reading History & Unified History Persistence.
- **AC-8 (Full CI Parity & Manual Walkthrough)**: `./scripts/check.sh` (`make check`) exits `0` across all lint, typecheck, OpenAPI sync, unit/integration, build, E2E, and Docker gates (with Alembic `0004`), GitHub Actions CI passes on the PR, and Launch Success Criterion #2 is manually verified in mobile and desktop browsers before squash-merging into `main`.
