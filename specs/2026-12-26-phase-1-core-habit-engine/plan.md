# Phase 1 Implementation Plan: Extensible Core Habit Engine & API Shell

- **Phase**: Phase 1 — Extensible Core Habit Engine & API Shell
- **Target Release**: `v0.1.0`
- **Date**: 2026-12-26
- **Branch**: `feat/phase-1-core-habit-engine`
- **Requirements**: [requirements.md](./requirements.md)
- **Validation**: [validation.md](./validation.md)

---

## 1. Technical Architecture & Impacted Areas

Phase 1 extends the Phase 0 monorepo with the core `Habit`, `Session/Log`, and `Streak` domain backend, regenerated OpenAPI TypeScript client, and responsive mobile-first **Today / Habits / History** web shell:

```text
habits-app/
├── backend/
│   ├── alembic/
│   │   ├── env.py                                # Imports app.models so Base.metadata tracks tables
│   │   └── versions/
│   │       ├── 0001_baseline.py
│   │       └── 0002_core_habits_and_session_logs.py
│   ├── app/
│   │   ├── models/
│   │   │   ├── __init__.py
│   │   │   ├── habit.py                          # SQLAlchemy 2.0 Habit model
│   │   │   └── session_log.py                    # SQLAlchemy 2.0 immutable SessionLog model
│   │   ├── schemas/
│   │   │   ├── __init__.py
│   │   │   ├── habit.py                          # Pydantic v2 Habit & Streak schemas
│   │   │   ├── session_log.py                    # Pydantic v2 SessionLog create/read schemas
│   │   │   └── dashboard.py                      # Pydantic v2 Today Dashboard payload schemas
│   │   ├── services/
│   │   │   ├── __init__.py
│   │   │   ├── streak.py                         # Pure deterministic Streak calculation engine
│   │   │   ├── habit.py                          # Habit CRUD & archive/restore service
│   │   │   ├── session_log.py                    # Append-only Session/Log service
│   │   │   └── dashboard.py                      # Server-side Plan/Trigger dashboard aggregation
│   │   └── api/
│   │       └── v1/
│   │           ├── router.py                     # Mounts health, habits, sessions, dashboard routers
│   │           ├── habits.py                     # /api/v1/habits routes
│   │           ├── sessions.py                   # /api/v1/sessions & /api/v1/habits/{id}/sessions
│   │           └── dashboard.py                  # /api/v1/dashboard route
│   └── tests/
│       ├── test_migrations.py                    # Updated to verify 0002 tables & up/down reversibility
│       ├── test_models.py                        # SQLAlchemy 2.0 model constraints & FK enforcement
│       ├── test_streak_service.py                # Deterministic Streak edge-case suite
│       ├── test_habits_api.py                    # Habit CRUD, archive/restore & actor_id isolation
│       ├── test_sessions_api.py                  # Append-only Session/Log & immutability tests
│       └── test_dashboard_api.py                 # Dashboard schedule/progress/streak aggregation tests
└── frontend/
    ├── openapi.json                              # Re-exported from FastAPI
    ├── src/
    │   ├── App.tsx                               # Mobile-first shell (Today / Habits / History nav)
    │   ├── api/
    │   │   ├── schema.d.ts                       # Regenerated via openapi-typescript
    │   │   ├── client.ts                         # Typed openapi-fetch calls for all Phase 1 routes
    │   │   └── queries.ts                        # TanStack Query hooks & mutation invalidation
    │   ├── lib/
    │   │   └── date.ts                           # Local YYYY-MM-DD date formatting helper
    │   ├── components/
    │   │   └── ui/                               # Radix/shadcn/ui primitives (Dialog, Input, Label, etc.)
    │   ├── features/
    │   │   ├── dashboard/
    │   │   │   ├── TodayDashboard.tsx            # Plan/Trigger dashboard & quick-log trigger
    │   │   │   └── LogSessionDialog.tsx          # Touch-friendly Session/Log entry modal
    │   │   ├── habits/
    │   │   │   ├── HabitsView.tsx                # Active/archived Habit management list
    │   │   │   └── HabitFormDialog.tsx           # Create/edit Habit form with weekday selector
    │   │   └── history/
    │   │       └── HistoryView.tsx               # Reverse-chronological immutable Session/Log feed
    │   └── test/
    │       ├── api-client.test.ts                # Expanded typed API client & error tests
    │       ├── App.test.tsx                      # Updated shell navigation & health indicator tests
    │       ├── TodayDashboard.test.tsx           # Dashboard rendering & quick-log flow tests
    │       ├── HabitsView.test.tsx               # Habit create/edit/archive/restore component tests
    │       └── HistoryView.test.tsx              # History feed & filter component tests
    └── e2e/
        ├── health.spec.ts                        # Existing Phase 0 health E2E
        └── habits.spec.ts                        # Phase 1 full Create -> Log -> Streak -> History E2E
```

### Impacted Areas Summary

- **Database & Migrations (`backend/alembic/`, `backend/app/models/`)**: New `habits` and `session_logs` tables via SQLAlchemy 2.0 and Alembic `0002_core_habits_and_session_logs.py`, with `actor_id` scoping and `ON DELETE RESTRICT` protecting immutable `Session/Log` records.
- **Backend Domain & API (`backend/app/services/`, `backend/app/schemas/`, `backend/app/api/v1/`)**: Pure deterministic `Streak` calculation engine, generic `Habit` CRUD + archive/restore, strictly append-only `Session/Log` recording & querying, and server-side Today Dashboard aggregation.
- **OpenAPI Contract (`frontend/openapi.json`, `frontend/src/api/`)**: Regenerated OpenAPI JSON + TypeScript definitions (`openapi-typescript`), typed `openapi-fetch` functions, and TanStack Query hooks.
- **Frontend UI (`frontend/src/features/`, `frontend/src/components/ui/`, `frontend/src/App.tsx`)**: Mobile-first responsive shell (bottom tab navigation on mobile, top bar on desktop) with Today Dashboard, Habits Manager, and immutable Session/Log History views.
- **Testing & CI (`backend/tests/`, `frontend/src/test/`, `frontend/e2e/`)**: Paired unit, integration, component, and multi-viewport Playwright E2E suites verified through `./scripts/check.sh` (`make check`) and `.github/workflows/ci.yml`.

---

## 2. Implementation & Paired Test Plan

> **Strict 1-to-1 Pairing Rule**: Every feature/implementation task (`F1`–`F8`) is directly paired with a dedicated test/verification task (`T1`–`T8`). No feature task is complete until its paired test task passes.

### Task Pair 1 — Core SQLAlchemy 2.0 Models & Alembic Migration

- **`F1` — `Habit` & Immutable `SessionLog` Models + Alembic Migration `0002`**
  - **Deliverables**:
    - Create `backend/app/models/habit.py` defining SQLAlchemy 2.0 `Habit` (`habits` table): `id` (UUID string PK), `actor_id` (indexed `String(64)`), `name` (`String(120)`), `description` (nullable `Text`), `domain` (`String(32)`, default `"generic"`), `frequency_type` (`String(32)`, default `"daily"`), `target_weekdays` (nullable `JSON` list of ISO weekday ints `1..7`), `target_value` (nullable `Float`), `unit` (nullable `String(32)`), `config_json` (`JSON`, default `{}`), `is_archived` (`Boolean`, default `False`, indexed with `actor_id`), `created_at` (timezone-aware UTC `DateTime`), `updated_at` (timezone-aware UTC `DateTime`).
    - Create `backend/app/models/session_log.py` defining SQLAlchemy 2.0 `SessionLog` (`session_logs` table): `id` (UUID string PK), `habit_id` (FK → `habits.id` with `ondelete="RESTRICT"`, indexed), `actor_id` (indexed `String(64)`), `logged_at` (timezone-aware UTC `DateTime`), `local_date` (`Date`, composite index `(habit_id, local_date)` and `(actor_id, local_date)`), `quantity` (nullable `Float`), `unit` (nullable `String(32)`), `notes` (nullable `Text`), `payload_json` (`JSON`, default `{}`).
    - Wire `backend/app/models/__init__.py` into `backend/alembic/env.py` and author reversible migration `backend/alembic/versions/0002_core_habits_and_session_logs.py`.
  - **Target Files**: `backend/app/models/__init__.py`, `backend/app/models/habit.py`, `backend/app/models/session_log.py`, `backend/alembic/env.py`, `backend/alembic/versions/0002_core_habits_and_session_logs.py`.
  - **Dependencies**: Phase 0 baseline (`0001_baseline.py`).
- **`T1` — Alembic Migration Reversibility & Model Constraint Tests**
  - **Test Type & Framework**: `pytest` against isolated `tmp_path` SQLite databases (`backend/tests/test_migrations.py`, `backend/tests/test_models.py`), plus `Ruff` and `mypy`.
  - **Key Assertions**:
    - `alembic upgrade head` creates `habits` and `session_logs` with expected columns, primary keys, foreign keys, and indexes.
    - `alembic downgrade 0001_baseline` removes `session_logs` and `habits` cleanly; `downgrade base` → `upgrade head` succeeds idempotently.
    - SQLite foreign-key enforcement rejects creating a `SessionLog` for a non-existent `habit_id` and blocks deleting a `Habit` that has associated `SessionLog` rows (`RESTRICT`).
    - Default JSON fields (`config_json`, `payload_json`) do not share mutable references across instances.

### Task Pair 2 — Deterministic Server-Side `Streak` Calculation Engine

- **`F2` — Pure `Streak` Domain Service**
  - **Deliverables**:
    - Implement `backend/app/services/streak.py` with a frozen dataclass `StreakSummary` (`current_streak: int`, `longest_streak: int`, `completed_today: bool`, `total_sessions: int`, `last_completed_date: date | None`) and pure functions:
      - `is_habit_scheduled_on(habit, target_date)` handling `daily` and `weekly_days` (`target_date.isoweekday() in target_weekdays`).
      - `compute_daily_totals(logs)` aggregating `quantity` and session counts per `local_date`.
      - `compute_streak(habit, logs, as_of_date)` deterministically computing qualifying dates (`>= target_value` when `target_value` is set, otherwise `>= 1` session), `current_streak` (alive through `as_of_date` if previous required period qualified; reset on any missed required period), `longest_streak`, `completed_today`, `total_sessions`, and `last_completed_date`.
    - Ensure `compute_streak` has zero database or HTTP dependencies so it is 100% pure, fast, and reusable across Phases 1–4 (including Phase 4 `Achievement` evaluation).
  - **Target Files**: `backend/app/services/__init__.py`, `backend/app/services/streak.py`.
  - **Dependencies**: `F1`.
- **`T2` — Deterministic `Streak` Edge-Case Unit Tests**
  - **Test Type & Framework**: `pytest` unit test suite (`backend/tests/test_streak_service.py`), plus `Ruff` and `mypy`.
  - **Key Assertions**:
    - Empty log history yields `current_streak=0`, `longest_streak=0`, `completed_today=False`, `total_sessions=0`, `last_completed_date=None`.
    - Consecutive daily logs increment `current_streak` and `longest_streak`; multiple logs on the same `local_date` coalesce to 1 qualifying day while incrementing `total_sessions`.
    - When `target_value` is configured (e.g., `20 pages`), two logs of `10` + `10` on the same day qualify the date, while a single log of `15` does not.
    - Alive-today behavior: completing yesterday (not yet today) keeps `current_streak > 0` with `completed_today=False`; missing yesterday resets `current_streak=0` while preserving `longest_streak`.
    - `weekly_days` schedules (e.g., Mon/Wed/Fri) maintain streaks across Tue/Thu/Sat/Sun rest days and reset immediately when a scheduled weekday is missed.
    - Out-of-order log lists and non-default `domain` values (`generic`, `kettlebell`, `reading`) compute identically without domain-specific branching.

### Task Pair 3 — Generic `Habit` CRUD & Archive/Restore API

- **`F3` — `Habit` Pydantic v2 Schemas, Service & FastAPI Router**
  - **Deliverables**:
    - Author `backend/app/schemas/habit.py` (`HabitDomain`, `FrequencyType`, `StreakSummaryResponse`, `HabitCreate`, `HabitUpdate`, `HabitResponse`, `HabitListResponse`) with strict Pydantic v2 validation (`name` stripped & non-empty, `target_weekdays` unique sorted `1..7` required iff `frequency_type == "weekly_days"`, `target_value > 0` when provided).
    - Author `backend/app/services/habit.py` implementing actor-scoped create, list, get, update, archive, and restore operations enriched with server-computed `StreakSummary`.
    - Author `backend/app/api/v1/habits.py` exposing `POST /api/v1/habits` (`201`), `GET /api/v1/habits`, `GET /api/v1/habits/{habit_id}`, `PATCH /api/v1/habits/{habit_id}`, `POST /api/v1/habits/{habit_id}/archive`, and `POST /api/v1/habits/{habit_id}/restore`, mounted in `backend/app/api/v1/router.py`.
  - **Target Files**: `backend/app/schemas/__init__.py`, `backend/app/schemas/habit.py`, `backend/app/services/habit.py`, `backend/app/api/v1/habits.py`, `backend/app/api/v1/router.py`.
  - **Dependencies**: `F1`, `F2`.
- **`T3` — `Habit` API Contract, Validation & `actor_id` Isolation Tests**
  - **Test Type & Framework**: `pytest` + `httpx.AsyncClient` (`backend/tests/test_habits_api.py`), plus `Ruff` and `mypy`.
  - **Key Assertions**:
    - Creating daily and weekday-scheduled habits (with and without `target_value`/`unit`/`config_json`) returns `201` with initialized zeroed `StreakSummary`.
    - Validation rejects blank names, `weekly_days` with empty/invalid weekdays (`0` or `8`), `daily` with stray `target_weekdays`, and `target_value <= 0` (`422`).
    - `PATCH` updates mutable fields cleanly and persists changes; `archive` hides the habit from default `GET /api/v1/habits` while `include_archived=true` returns it; `restore` re-activates it.
    - Overriding `get_request_context` with a different `actor_id` isolates reads and writes (`404` when another actor requests or mutates a habit).

### Task Pair 4 — Immutable `Session/Log` API & Today Dashboard Endpoint

- **`F4` — Append-Only `Session/Log` & Plan/Trigger Dashboard Endpoints**
  - **Deliverables**:
    - Author `backend/app/schemas/session_log.py` (`SessionLogCreate`, `SessionLogResponse`, `SessionLogCreatedResponse` containing `session` + updated `streak`, `SessionLogListResponse`) and `backend/app/schemas/dashboard.py` (`DashboardHabitItem`, `DashboardSummary`, `DashboardResponse`).
    - Author `backend/app/services/session_log.py` (append-only creation validating habit ownership & non-archived status, reverse-chronological listing with `habit_id`, `from_date`, `to_date`, `limit`, `offset`) and `backend/app/services/dashboard.py` (computing `today_habits` sorted with scheduled-today incomplete habits first, `today_quantity_total`, `is_scheduled_today`, `completed_today`, `streak`, `latest_session`, summary counts, and `recent_sessions`).
    - Author `backend/app/api/v1/sessions.py` (`POST /api/v1/habits/{habit_id}/sessions`, `GET /api/v1/habits/{habit_id}/sessions`, `GET /api/v1/sessions`) and `backend/app/api/v1/dashboard.py` (`GET /api/v1/dashboard`), mounted in `backend/app/api/v1/router.py`.
  - **Target Files**: `backend/app/schemas/session_log.py`, `backend/app/schemas/dashboard.py`, `backend/app/services/session_log.py`, `backend/app/services/dashboard.py`, `backend/app/api/v1/sessions.py`, `backend/app/api/v1/dashboard.py`, `backend/app/api/v1/router.py`.
  - **Dependencies**: `F2`, `F3`.
- **`T4` — Immutable `Session/Log` & Dashboard Integration Tests**
  - **Test Type & Framework**: `pytest` + `httpx.AsyncClient` (`backend/tests/test_sessions_api.py`, `backend/tests/test_dashboard_api.py`), plus `Ruff` and `mypy`.
  - **Key Assertions**:
    - `POST /api/v1/habits/{habit_id}/sessions` returns `201` with persisted `logged_at`, `local_date`, optional `quantity`/`unit`/`notes`/`payload_json`, and immediately incremented `streak`.
    - Logging against an archived habit returns `409 Conflict`; logging against a missing or foreign-actor habit returns `404 Not Found`.
    - Attempting `PATCH` or `DELETE` on `/api/v1/sessions` or `/api/v1/habits/{habit_id}/sessions` returns `405 Method Not Allowed` (enforcing immutability).
    - `GET /api/v1/sessions` returns entries ordered `local_date DESC, logged_at DESC` and accurately honors `habit_id`, `from_date`, `to_date`, `limit`, and `offset` filters, continuing to include logs from archived habits.
    - `GET /api/v1/dashboard?as_of_date=...` returns accurate `scheduled_today_count`, `completed_today_count`, `today_quantity_total`, and `streak` values for both `daily` and `weekly_days` habits.

### Task Pair 5 — OpenAPI Contract Sync & Typed Frontend API Layer

- **`F5` — Regenerated OpenAPI Schema, Typed `openapi-fetch` Client & TanStack Query Hooks**
  - **Deliverables**:
    - Run `backend/scripts/export_openapi.py` to update `frontend/openapi.json` and `pnpm api:generate` to regenerate `frontend/src/api/schema.d.ts`.
    - Add `frontend/src/lib/date.ts` (`getLocalIsoDate()` returning local `YYYY-MM-DD`).
    - Expand `frontend/src/api/client.ts` with typed `openapi-fetch` methods (`fetchDashboard`, `fetchHabits`, `createHabit`, `updateHabit`, `archiveHabit`, `restoreHabit`, `logSession`, `fetchSessions`) reusing `ApiError`.
    - Create `frontend/src/api/queries.ts` providing TanStack Query keys, query hooks (`useDashboardQuery`, `useHabitsQuery`, `useSessionsQuery`), and mutation hooks (`useCreateHabitMutation`, `useUpdateHabitMutation`, `useArchiveHabitMutation`, `useRestoreHabitMutation`, `useLogSessionMutation`) with deterministic cache invalidation.
  - **Target Files**: `frontend/openapi.json`, `frontend/src/api/schema.d.ts`, `frontend/src/lib/date.ts`, `frontend/src/api/client.ts`, `frontend/src/api/queries.ts`.
  - **Dependencies**: `F4`.
- **`T5` — OpenAPI Drift Sync & Typed API Client Unit Tests**
  - **Test Type & Framework**: `./scripts/check_openapi_sync.sh`, `pnpm exec tsc --noEmit`, `Biome`, and `Vitest` (`frontend/src/test/api-client.test.ts`).
  - **Key Assertions**:
    - `./scripts/check_openapi_sync.sh` exits `0` with zero schema/type drift.
    - Typed client helpers call the exact `/api/v1/*` paths, serialize query parameters (`as_of_date`, `include_archived`, `habit_id`), return typed payloads, and throw `ApiError` with status & details on `404`/`409`/`422`/`500` responses.
    - `getLocalIsoDate()` formats local calendar dates deterministically as `YYYY-MM-DD`.

### Task Pair 6 — Mobile-First App Shell & Today (Plan/Trigger) Dashboard UI

- **`F6` — Responsive Navigation Shell, Today Dashboard & Quick-Log Modal**
  - **Deliverables**:
    - Add accessible Radix UI / shadcn/ui primitives under `frontend/src/components/ui/` (e.g., `dialog.tsx` backed by `@radix-ui/react-dialog`, `input.tsx`, `label.tsx`, `textarea.tsx`) with mobile-friendly touch sizing (`min-h-11` / `>= 44×44px`).
    - Upgrade `frontend/src/App.tsx` into a responsive mobile-first shell featuring a fixed bottom navigation bar on mobile (`Today`, `Habits`, `History`) and a clean top header/nav on desktop (`>= 1280px`), plus a subtle live backend health pill consuming `GET /api/v1/health`.
    - Implement `frontend/src/features/dashboard/TodayDashboard.tsx` and `frontend/src/features/dashboard/LogSessionDialog.tsx`:
      - Displays daily summary (`completed_today_count / scheduled_today_count`), active habits grouped cleanly with scheduled-today habits highlighted, server-computed `Streak` badges (`current_streak`, `longest_streak`), daily target progress (`today_quantity_total / target_value unit`), and a prominent one-handed **Log Session** button (`>= 44×44px`).
      - **Log Session** dialog defaults `local_date` to local today, allows optional `quantity` (pre-filled hint from `target_value`/`unit`) and `notes`, submits via `useLogSessionMutation`, and surfaces immediate confirmation feedback with the updated server-computed streak.
      - Handles loading, empty-state (CTA to create first `Habit`), and accessible error/retry states gracefully.
  - **Target Files**: `frontend/package.json`, `frontend/pnpm-lock.yaml`, `frontend/src/components/ui/*`, `frontend/src/App.tsx`, `frontend/src/features/dashboard/TodayDashboard.tsx`, `frontend/src/features/dashboard/LogSessionDialog.tsx`.
  - **Dependencies**: `F5`.
- **`T6` — App Shell & Today Dashboard Component Tests**
  - **Test Type & Framework**: `Vitest` + `@testing-library/react` + `@testing-library/user-event` (`frontend/src/test/App.test.tsx`, `frontend/src/test/TodayDashboard.test.tsx`), `Biome`, `tsc --noEmit`, and `vite build`.
  - **Key Assertions**:
    - Shell renders navigation tabs (`Today`, `Habits`, `History`) and subtle health status indicator cleanly.
    - Today Dashboard renders loading skeleton/state, empty-state CTA when zero habits exist, and server-returned streak/progress badges without computing streaks client-side.
    - Submitting the **Log Session** dialog calls `POST /api/v1/habits/{id}/sessions` with `local_date`, `quantity`, and `notes`, closes on success, and displays refreshed server state; surfaces an accessible error alert on failure.
    - `Biome`, `tsc --noEmit`, and `vite build` exit `0`.

### Task Pair 7 — Habit Management & Immutable Session/Log History Views

- **`F7` — Habits CRUD/Archive View & Immutable History Feed**
  - **Deliverables**:
    - Implement `frontend/src/features/habits/HabitsView.tsx` and `frontend/src/features/habits/HabitFormDialog.tsx`:
      - Lists active `Habit` items with domain badge, schedule summary (`Daily` or weekday pills), target/unit, and server-computed `Streak` summary.
      - Includes an **Include archived** toggle and touch-friendly **New Habit**, **Edit**, **Archive**, and **Restore** actions (`>= 44×44px`).
      - Form supports `name`, `description`, `domain` (`generic`, `kettlebell`, `reading`), `frequency_type` (`daily` vs `weekly_days` with accessible multi-toggle weekday chips Mon–Sun), optional `target_value`, and optional `unit`.
    - Implement `frontend/src/features/history/HistoryView.tsx`:
      - Renders reverse-chronological immutable `Session/Log` entries (`local_date`, habit name, quantity/unit, notes, logged timestamp) with a `Habit` filter dropdown and clear empty/loading/error states.
      - Strictly read-only presentation for logged entries (zero edit or delete buttons).
  - **Target Files**: `frontend/src/features/habits/HabitsView.tsx`, `frontend/src/features/habits/HabitFormDialog.tsx`, `frontend/src/features/history/HistoryView.tsx`, `frontend/src/App.tsx`.
  - **Dependencies**: `F6`.
- **`T7` — Habits Management & History Component Tests**
  - **Test Type & Framework**: `Vitest` + `@testing-library/react` + `@testing-library/user-event` (`frontend/src/test/HabitsView.test.tsx`, `frontend/src/test/HistoryView.test.tsx`), `Biome`, `tsc --noEmit`, and `vite build`.
  - **Key Assertions**:
    - Creating a `daily` habit and a `weekly_days` habit submits valid payloads and refreshes the list; validation blocks submitting `weekly_days` without at least one weekday selected.
    - Editing, archiving, toggling archived visibility, and restoring a habit invoke the respective typed API calls and update the view.
    - History view renders immutable `Session/Log` entries in reverse-chronological order, filters by selected `Habit`, and renders zero edit/delete actions on log rows.
    - `Biome`, `tsc --noEmit`, and `vite build` exit `0`.

### Task Pair 8 — Full-Stack Mobile & Desktop Playwright E2E Suite & Full Gate Verification

- **`F8` — Phase 1 End-to-End Core Loop Playwright Suite**
  - **Deliverables**:
    - Author `frontend/e2e/habits.spec.ts` exercising the full Phase 1 user workflow against the live FastAPI + isolated SQLite + React stack:
      1. Navigate to **Habits** and create a new generic `Habit` (e.g., "Morning Mobility", daily, target `15 min`).
      2. Navigate to **Today**, confirm the new habit appears with `0` streak and scheduled-today status, open **Log Session**, submit `15` min + notes, and verify immediate UI update to `1` day streak and `Completed today`.
      3. Reload the page to prove persistence through SQLite and server-side streak derivation.
      4. Navigate to **History**, confirm the immutable `Session/Log` entry appears with exact quantity and notes (and no edit/delete controls).
      5. Return to **Habits**, archive the habit, verify it no longer appears on **Today**, and confirm its historical `Session/Log` remains preserved in **History**.
  - **Target Files**: `frontend/e2e/habits.spec.ts`.
  - **Dependencies**: `F1`–`F7`.
- **`T8` — Multi-Viewport E2E & Full Local CI Verification**
  - **Test Type & Framework**: `Playwright` (`mobile-chromium` `390×844` touch-enabled + `desktop-chromium` `1280×800`) + full `./scripts/check.sh` (`make check`) pipeline.
  - **Key Assertions**:
    - Both `frontend/e2e/health.spec.ts` and `frontend/e2e/habits.spec.ts` pass on `mobile-chromium` and `desktop-chromium` with zero console/page errors.
    - On `mobile-chromium` (`390×844`), `document.documentElement.scrollWidth <= window.innerWidth` holds across Today, Habits, and History views, and primary navigation & action buttons meet `>= 44×44px` touch target dimensions.
    - `./scripts/check.sh` (governance, CI parity, Ruff, Biome, mypy, tsc, OpenAPI sync, pytest, Vitest, vite build, Playwright E2E, and Docker Compose runtime smoke test) exits `0`.

---

## 3. API Contract, Migrations & Sequencing Notes

### Execution Order

1. **`F1` / `T1`** — Core SQLAlchemy 2.0 `Habit` & `SessionLog` models + Alembic `0002` migration.
2. **`F2` / `T2`** — Pure deterministic `Streak` domain service + edge-case unit tests.
3. **`F3` / `T3`** — Generic `Habit` CRUD & archive/restore API + isolation tests.
4. **`F4` / `T4`** — Append-only `Session/Log` & Today Dashboard APIs + immutability tests.
5. **`F5` / `T5`** — OpenAPI export + `openapi-typescript` regeneration + typed client & TanStack Query hooks.
6. **`F6` / `T6`** — Mobile-first app shell + Today Dashboard + quick-log modal.
7. **`F7` / `T7`** — Habits manager + immutable History feed.
8. **`F8` / `T8`** — Full-loop Playwright mobile/desktop E2E suite + full `./scripts/check.sh` verification.

### OpenAPI Regeneration Workflow

After completing `F3`/`F4` (and any subsequent FastAPI schema adjustment):

1. `uv run --directory backend python scripts/export_openapi.py`
2. `(cd frontend && pnpm api:generate)`
3. `./scripts/check_openapi_sync.sh` and `(cd frontend && pnpm exec tsc --noEmit)`

### Migration Discipline

- Keep `0001_baseline.py` untouched; add `0002_core_habits_and_session_logs.py` chained off `0001_baseline`.
- Always verify `upgrade head` → `downgrade 0001_baseline` → `downgrade base` → `upgrade head` in isolated `tmp_path` SQLite test runs, and confirm Docker's `docker-entrypoint.sh` cleanly applies `0002` on container boot.

---

## 4. Risks & Mitigations

| Risk | Impact | Mitigation |
| :--- | :--- | :--- |
| **Client/server timezone mismatch around midnight** | Streaks or "Completed today" flip early/late when server runs in UTC while user is in local time | Persist explicit `local_date` (`YYYY-MM-DD`) on every `Session/Log` and pass `as_of_date` from the browser's local clock on dashboard/habit queries (`F2`, `F4`, `F5`). |
| **Streak math drifting into React UI** | Violates API-first architecture and forces duplicate rules in future mobile clients | Return complete `StreakSummary`, `is_scheduled_today`, and `today_quantity_total` from FastAPI dashboard/habit endpoints; keep React strictly presentational (`F4`, `F6`, `T6`). |
| **Accidental mutation or deletion of `Session/Log` rows** | Corrupts immutable audit trail and invalidates future Phase 4 `Achievement` evaluation | Enforce `ON DELETE RESTRICT` at SQLite FK level, use archive/restore on `Habit`, and omit `PUT`/`PATCH`/`DELETE` routes for `Session/Log` verified by `405` tests (`F1`, `F3`, `F4`, `T4`). |
| **Mobile layout crowding or horizontal overflow on `390×844`** | Hurts one-handed usability during workouts and reading sessions | Use responsive bottom tab navigation, generous `>= 44×44px` touch targets, and assert `scrollWidth <= innerWidth` across all Phase 1 views in Playwright `mobile-chromium` (`F6`, `F7`, `T8`). |
| **Schema rigidity blocking Phases 2–4** | Rewrites needed when adding Kettlebell Routines, Books, or Achievements | Include `actor_id`, `domain`, `config_json`, and `payload_json` from Phase 1 and keep `Streak` calculation as a pure reusable domain service (`F1`, `F2`). |
