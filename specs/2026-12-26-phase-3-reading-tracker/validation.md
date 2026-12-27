# Phase 3 Validation Plan: Pillar 2 — Reading Tracker & Personal Library

- **Phase**: Phase 3 — Pillar 2: Reading Tracker & Personal Library
- **Target Release**: `v0.1.0`
- **Date**: 2026-12-26
- **Branch**: `feat/phase-3-reading-tracker`
- **Requirements**: [requirements.md](./requirements.md)
- **Plan**: [plan.md](./plan.md)

---

## 1. Requirements-to-Tests Traceability Matrix

| Requirement / AC | Description | Paired Task | Automated Test Suite / Gate |
| :--- | :--- | :--- | :--- |
| **FR-1**, **NFR-3**, **AC-1** | `books` SQLAlchemy 2.0 model, `actor_id`, `RESTRICT` FK to `habits.id`, composite indexes, Alembic `0004` up/down | `F1` ↔ `T1` | `pytest` (`backend/tests/test_migrations.py`, `backend/tests/test_book_models.py`), `Ruff`, `mypy` |
| **FR-2**, **NFR-1**, **AC-2** | Pure reading progress (`pages_read`, `chapters_read`, `percent_complete` cap/precedence) & library summary stats | `F2` ↔ `T2` | `pytest` (`backend/tests/test_reading_service.py`), `Ruff`, `mypy` |
| **FR-3**, **NFR-3**, **AC-3** | `/api/v1/books` CRUD, status filtering, lifecycle transitions (`started_at`/`completed_at`/reopen), archive/restore, `422`/`409` & `actor_id` isolation | `F3` ↔ `T3` | `pytest` + `httpx` (`backend/tests/test_books_api.py`), `Ruff`, `mypy` |
| **FR-4**, **FR-5**, **NFR-1**, **NFR-4**, **AC-4** | `POST /api/v1/books/{id}/sessions` → immutable `Session/Log` + auto-promote + `mark_completed` + `Streak` update + `GET /api/v1/reading/history` + `GET /api/v1/dashboard` `active_books` + `405`/`409` | `F4` ↔ `T4` | `pytest` + `httpx` (`backend/tests/test_reading_api.py`, `backend/tests/test_dashboard_api.py`), `Ruff`, `mypy` |
| **FR-6**, **NFR-1**, **AC-5** | OpenAPI schema export, `openapi-typescript` regeneration, typed `openapi-fetch` Book & Reading helpers & 7-domain cache invalidation | `F5` ↔ `T5` | `./scripts/check_openapi_sync.sh`, `tsc --noEmit`, `Vitest` (`frontend/src/test/api-client.test.ts`), `Biome` |
| **FR-7**, **NFR-2**, **AC-6** | 5-tab responsive shell (`Today`, `Routines`, `Reading`, `Habits`, `History`), Personal Book Library (`ReadingView`) & `BookFormDialog` | `F6` ↔ `T6` | `Vitest` + RTL (`frontend/src/test/App.test.tsx`, `frontend/src/test/ReadingView.test.tsx`), `Biome`, `tsc --noEmit`, `vite build` |
| **FR-7**, **NFR-1**, **NFR-2**, **AC-6** | Incremental `LogReadingDialog` (`pages`/`chapters`, `mark_completed`), immutable `ReadingHistoryPanel` & `TodayDashboard` `active_books` quick-log | `F7` ↔ `T7` | `Vitest` + RTL (`frontend/src/test/LogReadingDialog.test.tsx`, `frontend/src/test/ReadingHistoryPanel.test.tsx`, `frontend/src/test/TodayDashboard.test.tsx`), `Biome`, `tsc --noEmit`, `vite build` |
| **NFR-2**, **NFR-5**, **AC-7**, **AC-8** | Launch Success Criterion #2 end-to-end on `mobile-chromium` (`390×844` touch) & `desktop-chromium` (`1280×800`) + full CI/Docker (`0004`) | `F8` ↔ `T8` | `Playwright` (`frontend/e2e/reading.spec.ts`, `kettlebell.spec.ts`, `habits.spec.ts`, `health.spec.ts`) + `./scripts/check.sh` (`make check`) |
| **AC-8** | Manual mobile & desktop browser walkthrough (Launch Success Criterion #2), self-review checklist & branch discipline | Manual + Git | Manual walkthrough + self-review checklist + GitHub Actions CI |

---

## 2. Automated Quality & CI Gates

Every check below must pass locally via `./scripts/check.sh` (or `make check`) and in `.github/workflows/ci.yml`:

### Backend Quality, Migrations & Integration Tests (`backend/`)

```bash
uv run ruff check .
uv run ruff format --check .
uv run mypy app tests
uv run pytest
```

### OpenAPI Contract Sync (Cross-Layer)

```bash
./scripts/check_openapi_sync.sh
```

### Frontend Quality, Component Tests & Production Build (`frontend/`)

```bash
pnpm exec biome check .
pnpm exec tsc --noEmit
pnpm test --run
pnpm build
```

### Multi-Viewport End-to-End Tests (`frontend/`)

```bash
# Executes mobile-chromium (390x844, touch) and desktop-chromium (1280x800) across health, habits, kettlebell, and reading specs
pnpm exec playwright test
```

### Container Build, Migration `0004` Boot & Runtime Smoke Check (Repo Root)

```bash
./scripts/test_docker.sh
```

### Unified Full Local CI Parity Gate (Repo Root)

```bash
./scripts/check.sh
# or with GNU Make:
make check
```

---

## 3. Manual Verification Walkthrough (Launch Success Criterion #2)

Perform this walkthrough against the containerized stack before marking the PR ready to squash-merge into `main`:

1. **Boot Full Stack via Docker Compose**:
   - Run `docker compose up --build -d --wait`.
   - Confirm `backend` applies `0004_reading_books` cleanly on startup and both `backend` and `frontend` containers report `Healthy`.
2. **Mobile-Browser Walkthrough (`390×844` touch emulation or physical phone) at `http://localhost:8080`**:
   - Verify all 5 bottom navigation tabs (**Today**, **Routines**, **Reading**, **Habits**, **History**) fit cleanly with zero horizontal overflow and comfortable one-handed tap targets (`>= 44×44px`).
   - In **Habits**, create a `reading`-domain Habit (e.g., `"Daily Reading"`, `daily`).
   - In **Reading**, tap **Add Book** and manually add a Book to `Queue` (e.g., `"Deep Work"` by `"Cal Newport"`, `300` total pages, `10` total chapters).
   - Tap **Log Reading** on `"Deep Work"`, log `30 pages` with a short note, and save:
     - Confirm the book automatically moves from **Queue** to **Currently Reading** with `30 / 300 pages` (`10%`) server-derived progress.
     - Confirm the parent `"Daily Reading"` Habit shows `Completed today` and `1d streak`.
   - Navigate to **Today**, confirm `"Deep Work"` appears under **Currently Reading** with progress, tap **Log Reading** right from **Today**, log `2 chapters` with **Mark book as completed** checked, and save:
     - Confirm `"Deep Work"` moves to **Completed** in **Reading** and clears from Today's **Currently Reading** list.
   - Open **Reading History** inside **Reading**, confirm server-computed totals (`1` book completed, `30` pages, `2` chapters) and immutable reading log entries appear with zero edit/delete buttons.
   - Open unified **History** and confirm both reading `Session/Log` entries appear cleanly alongside any other domain logs.
3. **Desktop Browser Walkthrough (`>= 1280×800`)**:
   - Verify clean layout across **Today**, **Routines**, **Reading** (Library shelves, Add/Edit Book, Log Reading, Reading History), **Habits**, and **History** with zero Console or Network errors.
4. **Tear Down Cleanly**:
   - Run `docker compose down` (or `docker compose down -v` to clear local test data) and confirm `git status` is clean.

---

## 4. Phase Exit Criteria & Self-Review Checklist

Before squash-merging `feat/phase-3-reading-tracker` into `main` (and deleting the branch), verify every item:

- [ ] **Git & Branch Discipline**: All commits live on `feat/phase-3-reading-tracker` (zero direct commits to `main`), working tree is clean, and PR is ready for squash-merge + branch deletion.
- [ ] **Scope Alignment & Canonical Glossary**: Deliverables strictly cover Personal Book Library (`Queue`, `Currently Reading`, `Completed`), manual book entry, incremental page/chapter `Session/Log` recording, book completion, derived reading streaks, and Today/History review—zero external book APIs, barcode scanners, ratings/quotes, `Achievement` rules, auth flows, or PWA workers introduced.
- [ ] **API-First Architectural Decoupling**: Zero page/chapter aggregation, percent-complete math, book count totals, or `Streak` logic lives in React components; all data flows through `openapi-fetch` + TanStack Query.
- [ ] **Immutable Source of Truth & Future-Auth Ready**: Reading sessions persist into immutable `session_logs`, editing/reopening/archiving a `Book` never mutates past logs, and `actor_id` isolation is enforced via `RequestContext` across every query and mutation.
- [ ] **All Automated Suites Passing**: `pytest` + `httpx` (migrations `0004`, book models, pure reading progress, books API, reading sessions/history & dashboard `active_books`), `Vitest` + RTL (client, 5-tab shell, library, book form, reading logger, reading history, Today active books), and `Playwright` (`mobile-chromium` `390×844` + `desktop-chromium` `1280×800`) all pass.
- [ ] **All Static, Contract & Container Gates Green**: `Ruff`, `mypy`, `Biome`, `tsc --noEmit`, `vite build`, `./scripts/check_openapi_sync.sh`, `./scripts/test_docker.sh`, `./scripts/check.sh`, and GitHub Actions CI all pass with zero errors.
- [ ] **Launch Success Criterion #2 Manually Verified**: End-to-end Manual Book Entry → Incremental Page/Chapter Logging → Book Completion → Reading Streak Updates verified on mobile and desktop browsers.
