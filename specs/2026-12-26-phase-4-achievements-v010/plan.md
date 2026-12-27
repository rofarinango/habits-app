# Phase 4 Implementation Plan: Pillar 3 — Achievement Engine & `v0.1.0` Launch Readiness

- **Phase**: Phase 4 — Pillar 3: Achievement Engine & `v0.1.0` Launch Readiness
- **Target Release**: **`v0.1.0`**
- **Date**: 2026-12-26
- **Branch**: `feat/phase-4-achievements-v010`
- **Requirements**: [requirements.md](./requirements.md)
- **Validation**: [validation.md](./validation.md)

---

## 1. Technical Architecture & Impacted Areas

Phase 4 completes the 4-stage Core Engagement Loop by layering a deterministic, Steam-like **Achievement Engine** on top of immutable `Session/Log`, `Streak`, Kettlebell volume, and Reading library data—without modifying any existing streak or domain-logging architecture:

```text
habits-app/
├── backend/
│   ├── alembic/
│   │   └── versions/
│   │       ├── 0001_baseline.py
│   │       ├── 0002_core_habits_and_session_logs.py
│   │       ├── 0003_kettlebell_routines.py
│   │       ├── 0004_reading_books.py
│   │       └── 0005_achievement_unlocks.py         # achievement_unlocks table (permanent timestamps)
│   ├── app/
│   │   ├── models/
│   │   │   ├── __init__.py                         # Exports AchievementUnlock alongside existing models
│   │   │   └── achievement_unlock.py               # SQLAlchemy 2.0 AchievementUnlock model
│   │   ├── schemas/
│   │   │   ├── __init__.py
│   │   │   ├── achievement.py                      # AchievementResponse, AchievementListResponse, DashboardAchievementsSummary
│   │   │   ├── session_log.py                      # Adds newly_unlocked_achievements to SessionLogCreatedResponse
│   │   │   ├── kettlebell.py                       # Adds newly_unlocked_achievements to RoutineSessionCreatedResponse
│   │   │   ├── reading.py                          # Adds newly_unlocked_achievements to ReadingSessionCreatedResponse
│   │   │   ├── book.py                             # Adds BookStatusResponse(BookResponse) with newly_unlocked_achievements
│   │   │   └── dashboard.py                        # Adds achievements_summary to DashboardResponse
│   │   ├── services/
│   │   │   ├── __init__.py
│   │   │   ├── achievements_catalog.py             # Canonical 14-achievement catalog (streak, volume, milestone)
│   │   │   ├── achievement_engine.py               # Pure deterministic progress & unlock evaluator
│   │   │   ├── achievements.py                     # DB-backed evaluation, persistence & catalog query service
│   │   │   ├── session_log.py                      # Calls evaluate_and_persist_achievements on session creation
│   │   │   ├── kettlebell_sessions.py              # Calls evaluate_and_persist_achievements on workout completion
│   │   │   ├── reading_sessions.py                 # Calls evaluate_and_persist_achievements on reading log
│   │   │   ├── book.py                             # Calls evaluate_and_persist_achievements on status -> completed
│   │   │   └── dashboard.py                        # Populates achievements_summary on Today dashboard
│   │   └── api/
│   │       └── v1/
│   │           ├── router.py                       # Mounts read-only achievements router
│   │           ├── achievements.py                 # GET /api/v1/achievements (zero write routes)
│   │           └── books.py                        # POST /books/{id}/status returns BookStatusResponse
│   └── tests/
│       ├── test_migrations.py                      # Extended for 0005 up/down/base/head reversibility
│       ├── test_achievement_models.py              # AchievementUnlock uniqueness & ON DELETE SET NULL FK tests
│       ├── test_achievement_engine.py              # Pure unit tests across all 14 achievements & 3 categories
│       ├── test_achievements_api.py                # GET /achievements filters, kg/lb, 405 immutability & actor isolation
│       └── test_achievement_triggers_api.py        # Synchronous triggers, permanence & domain extensibility (AC-4)
└── frontend/
    ├── openapi.json                                # Re-exported from FastAPI
    ├── src/
    │   ├── App.tsx                                 # Header Trophy button + Achievements view routing
    │   ├── api/
    │   │   ├── schema.d.ts                         # Regenerated via openapi-typescript
    │   │   ├── client.ts                           # Typed fetchAchievements & Achievement schema aliases
    │   │   └── queries.ts                          # useAchievementsQuery + 8-domain cache invalidation
    │   ├── features/
    │   │   ├── achievements/
    │   │   │   ├── AchievementsView.tsx            # Filterable catalog (category/status/kg-lb) & progress cards
    │   │   │   └── AchievementUnlockBanner.tsx     # Reusable immediate celebratory unlock toast/banner
    │   │   ├── dashboard/
    │   │   │   └── TodayDashboard.tsx              # Achievements summary card + unlock banner on log
    │   │   ├── routines/
    │   │   │   └── GuidedWorkoutSession.tsx        # Renders newly unlocked achievements on Workout Complete
    │   │   └── reading/
    │   │       └── ReadingView.tsx                 # Renders newly unlocked achievements on log & Mark Completed
    │   └── test/
    │       ├── api-client.test.ts                  # Expanded fetchAchievements & 8-domain invalidation tests
    │       ├── App.test.tsx                        # Header Trophy navigation & view switch tests
    │       ├── AchievementsView.test.tsx           # Filters, kg/lb toggle, unlock timestamps & zero manual buttons
    │       ├── AchievementUnlockBanner.test.tsx    # Immediate unlock display, dismiss & view-catalog action
    │       ├── TodayDashboard.test.tsx             # Achievements summary card & unlock banner tests
    │       ├── GuidedWorkoutSession.test.tsx       # Unlock banner on Workout Complete
    │       └── ReadingView.test.tsx                # Unlock banner on reading log & Mark Completed
    └── e2e/
        ├── health.spec.ts
        ├── habits.spec.ts
        ├── kettlebell.spec.ts
        ├── reading.spec.ts
        └── achievements.spec.ts                    # Launch Criteria #3, #4, #5 mobile & desktop E2E
```

### Impacted Areas Summary

- **Database & Migrations (`backend/app/models/`, `backend/alembic/versions/`)**: New `achievement_unlocks` table in Alembic `0005_achievement_unlocks.py` persisting permanent actor-scoped unlock timestamps.
- **Backend Domain & API (`backend/app/services/`, `backend/app/schemas/`, `backend/app/api/v1/`)**: Canonical 14-achievement catalog, pure deterministic evaluator, read-only `GET /api/v1/achievements`, synchronous unlock triggers returning `newly_unlocked_achievements` across all session/book completion endpoints, and `achievements_summary` on `GET /api/v1/dashboard`.
- **OpenAPI Contract (`frontend/openapi.json`, `frontend/src/api/`)**: Regenerated OpenAPI schema + TypeScript types, typed `fetchAchievements` helper, and 8-domain TanStack Query invalidation.
- **Frontend UI (`frontend/src/App.tsx`, `frontend/src/features/achievements/`, `TodayDashboard`, `GuidedWorkoutSession`, `ReadingView`)**: Top-header Trophy button, full filterable Achievements catalog, Today summary card, and immediate celebratory unlock banners.
- **Testing, CI & `v0.1.0` Release (`backend/tests/`, `frontend/src/test/`, `frontend/e2e/`)**: Strictly paired unit, integration, extensibility, component, and multi-viewport Playwright E2E suites verified through `./scripts/check.sh` and `.github/workflows/ci.yml`.

---

## 2. Implementation & Paired Test Plan

> **Strict 1-to-1 Pairing Rule**: Every feature/implementation task (`F1`–`F8`) is directly paired with a dedicated test/verification task (`T1`–`T8`). No feature task is complete until its paired test task passes.

### Task Pair 1 — `AchievementUnlock` Model & Reversible Alembic Migration `0005`

- **`F1` — SQLAlchemy 2.0 `AchievementUnlock` Model & Alembic Migration `0005`**
  - **Deliverables**:
    - Create `backend/app/models/achievement_unlock.py`:
      - `AchievementUnlock` (`achievement_unlocks` table): `id` (UUID PK), `actor_id` (indexed `String(64)`), `achievement_key` (`String(64)`), `unlocked_at` (UTC `DateTime`), `trigger_session_id` (nullable `String(36)`, FK → `session_logs.id`, `ondelete="SET NULL"`, indexed), `UniqueConstraint("actor_id", "achievement_key", name="uq_achievement_unlocks_actor_key")`, and composite index `ix_achievement_unlocks_actor_unlocked (actor_id, unlocked_at)`.
    - Export `AchievementUnlock` from `backend/app/models/__init__.py`.
    - Author reversible migration `backend/alembic/versions/0005_achievement_unlocks.py` chained off `0004_reading_books`.
  - **Target Files**: `backend/app/models/achievement_unlock.py`, `backend/app/models/__init__.py`, `backend/alembic/versions/0005_achievement_unlocks.py`.
  - **Dependencies**: Phase 3 migration `0004_reading_books`.
- **`T1` — Migration `0005` Reversibility & `AchievementUnlock` Constraint Tests**
  - **Test Type & Framework**: `pytest` against isolated `tmp_path` SQLite databases (`backend/tests/test_migrations.py`, `backend/tests/test_achievement_models.py`), plus `Ruff` and `mypy`.
  - **Key Assertions**:
    - `alembic upgrade head` creates `achievement_unlocks` with expected columns, unique constraint `(actor_id, achievement_key)`, indexes, and `SET NULL` FK to `session_logs.id`.
    - `downgrade 0004_reading_books` → `downgrade 0003_kettlebell_routines` → `downgrade base` → `upgrade head` succeeds cleanly and idempotently.
    - Duplicate `(actor_id, achievement_key)` raises `IntegrityError`, while two different actors can unlock the same `achievement_key` independently; nullable `trigger_session_id` works cleanly for non-session unlocks (e.g., manual book completion).

### Task Pair 2 — Canonical 14-Achievement Catalog & Pure Deterministic Evaluation Engine

- **`F2` — Canonical Catalog & Pure Achievement Evaluator Service**
  - **Deliverables**:
    - Create `backend/app/services/achievements_catalog.py` defining `AchievementCategory = Literal["streak", "volume", "milestone"]`, `AchievementStatus = Literal["locked", "in_progress", "unlocked"]`, `AchievementDomain = Literal["any", "kettlebell", "reading"]`, `AchievementUnit = Literal["days", "kg", "lb", "pages", "sessions", "workouts", "books"]`, frozen dataclass `AchievementDefinition`, and `ACHIEVEMENT_CATALOG: tuple[AchievementDefinition, ...]` containing the exact 14 canonical achievements (5 milestones, 4 streaks, 5 cumulative volumes).
    - Create `backend/app/services/achievement_engine.py` (zero DB/HTTP dependencies):
      - `AchievementMetricsSnapshot` (`total_sessions`, `best_streak_days`, `kettlebell_workouts_count`, `kettlebell_volume_kg`, `reading_pages_total`, `books_completed_count`).
      - `EvaluatedAchievement` (`definition`, `status`, `current_value`, `target_value`, `unit`, `percent_complete`, `unlocked_at`, `newly_unlocked`).
      - `compute_achievement_metrics(habits, logs, books, as_of_date)` deriving the snapshot deterministically from Phase 1 `compute_streak`, Phase 2 `compute_volume_trends`, and Phase 3 `compute_reading_summary` (counting all books with `status == "completed"` regardless of archive so past completions never vanish!).
      - `evaluate_achievements(metrics, existing_unlocks, display_unit="kg", now=...)` computing status (`locked` / `in_progress` / `unlocked`), permanent unlock preservation, server-side `kg`/`lb` display conversion for Kettlebell volume achievements, and the list of newly eligible `achievement_key`s.
    - Export key types and helpers from `backend/app/services/__init__.py`.
  - **Target Files**: `backend/app/services/achievements_catalog.py`, `backend/app/services/achievement_engine.py`, `backend/app/services/__init__.py`.
  - **Dependencies**: `F1`.
- **`T2` — Deterministic Achievement Engine Unit Tests**
  - **Test Type & Framework**: `pytest` unit test suite (`backend/tests/test_achievement_engine.py`), plus `Ruff` and `mypy`.
  - **Key Assertions**:
    - Catalog contains 14 unique keys spanning all 3 categories (`streak`, `volume`, `milestone`).
    - Zero history yields all 14 achievements `locked` with `percent_complete == 0.0`.
    - Partial progress (e.g., `250 kg` Kettlebell volume, `45` pages read, `3` sessions) yields `in_progress` with accurate `percent_complete` (`50.0%`, `45.0%`, `30.0%`).
    - Crossing thresholds marks achievements `unlocked` and flags them `newly_unlocked=True`; re-evaluating with persisted `existing_unlocks` preserves the original `unlocked_at` timestamp, sets `newly_unlocked=False`, and keeps previously unlocked achievements `unlocked` even if current metrics drop.
    - `display_unit="lb"` converts Kettlebell volume `current_value` and `target_value` accurately using `LB_TO_KG = 0.45359237` while leaving streak/pages/milestone units unchanged.

### Task Pair 3 — Read-Only Achievements API & Persistence Service

- **`F3` — Achievement Schemas, DB Persistence Service & `GET /api/v1/achievements`**
  - **Deliverables**:
    - Create `backend/app/schemas/achievement.py`: `AchievementResponse`, `AchievementListResponse`, `DashboardAchievementsSummary`. Export from `backend/app/schemas/__init__.py`.
    - Create `backend/app/services/achievements.py`:
      - `evaluate_and_persist_achievements(db, *, actor_id, trigger_session_id=None, as_of_date=None)`: loads actor's habits, logs, books, and existing `AchievementUnlock` rows, evaluates via `achievement_engine.py`, persists any newly earned `AchievementUnlock` rows idempotently, commits, and returns `list[AchievementResponse]` of newly unlocked achievements.
      - `list_achievements(db, *, actor_id, category=None, status=None, display_unit="kg", as_of_date=None)`: computes live catalog state, applies optional `category` and `status` filters, and returns `AchievementListResponse` (counts reflect the full catalog while `items` reflects active filters).
      - `build_dashboard_achievements_summary(db, *, actor_id, as_of_date=None, recent_limit=3)`: returns `DashboardAchievementsSummary` (`total_count`, `unlocked_count`, `recent_unlocks` ordered by `unlocked_at` descending).
    - Create `backend/app/api/v1/achievements.py` exposing strictly `GET /api/v1/achievements` (zero `POST`/`PUT`/`PATCH`/`DELETE` routes), mounted in `backend/app/api/v1/router.py`.
  - **Target Files**: `backend/app/schemas/achievement.py`, `backend/app/schemas/__init__.py`, `backend/app/services/achievements.py`, `backend/app/api/v1/achievements.py`, `backend/app/api/v1/router.py`.
  - **Dependencies**: `F1`, `F2`.
- **`T3` — Achievements Read API, Filtering, Immutability & `actor_id` Isolation Tests**
  - **Test Type & Framework**: `pytest` + `httpx.AsyncClient` (`backend/tests/test_achievements_api.py`), plus `Ruff` and `mypy`.
  - **Key Assertions**:
    - `GET /api/v1/achievements` returns all 14 achievements initially `locked` (`unlocked_count == 0`, `locked_count == 14`).
    - Filtering by `category` (`streak`, `volume`, `milestone`) and `status` (`locked`, `in_progress`, `unlocked`) returns exact subsets while preserving catalog summary counts.
    - `display_unit=lb` converts Kettlebell volume targets/progress to `lb` cleanly; invalid `category`/`status`/`display_unit` returns `422`.
    - `POST`, `PUT`, `PATCH`, and `DELETE` on `/api/v1/achievements` return `405 Method Not Allowed` (zero manual unlocking).
    - Overriding `get_request_context` enforces strict `actor_id` isolation.

### Task Pair 4 — Synchronous Evaluation Triggers Across All Domains & Domain Extensibility Verification

- **`F4` — Wire Automatic Triggers into Session/Book Endpoints & Today Dashboard Summary**
  - **Deliverables**:
    - Add `newly_unlocked_achievements: list[AchievementResponse] = Field(default_factory=list)` to:
      - `SessionLogCreatedResponse` (`backend/app/schemas/session_log.py`)
      - `RoutineSessionCreatedResponse` (`backend/app/schemas/kettlebell.py`)
      - `ReadingSessionCreatedResponse` (`backend/app/schemas/reading.py`)
      - `BookStatusResponse(BookResponse)` (`backend/app/schemas/book.py` & `POST /api/v1/books/{id}/status` in `backend/app/api/v1/books.py`)
    - Call `evaluate_and_persist_achievements` in `create_session_log`, `complete_routine_session`, `log_reading_session`, and `update_book_status` (when `next_status == "completed"`).
    - Add `achievements_summary: DashboardAchievementsSummary` to `DashboardResponse` (`backend/app/schemas/dashboard.py`) and populate it in `backend/app/services/dashboard.py`.
  - **Target Files**: `backend/app/schemas/session_log.py`, `backend/app/schemas/kettlebell.py`, `backend/app/schemas/reading.py`, `backend/app/schemas/book.py`, `backend/app/schemas/dashboard.py`, `backend/app/schemas/__init__.py`, `backend/app/services/session_log.py`, `backend/app/services/kettlebell_sessions.py`, `backend/app/services/reading_sessions.py`, `backend/app/services/book.py`, `backend/app/services/dashboard.py`, `backend/app/api/v1/books.py`.
  - **Dependencies**: `F3`.
- **`T4` — End-to-End Backend Trigger, Permanent Unlock & Domain Extensibility Tests**
  - **Test Type & Framework**: `pytest` + `httpx.AsyncClient` (`backend/tests/test_achievement_triggers_api.py`, updated `backend/tests/test_dashboard_api.py`), plus `Ruff` and `mypy`.
  - **Key Assertions**:
    - Completing a `512 kg` Kettlebell workout synchronously unlocks achievements across **all 3 categories** in one flow: `first_session` & `first_kettlebell_workout` (`milestone`), `streak_1d` (`streak`), and `kb_volume_500kg` (`volume`), returning them in `newly_unlocked_achievements` with persisted `unlocked_at` timestamps.
    - Re-logging does NOT duplicate those unlocks (`newly_unlocked_achievements` omits already-unlocked keys), and original `unlocked_at` timestamps remain unchanged even when evaluated on a future date after the streak breaks.
    - Logging `100` reading pages with `mark_completed: true` (and/or marking a book completed via `POST /api/v1/books/{id}/status`) unlocks `reading_pages_100` and `first_book_completed`.
    - `GET /api/v1/dashboard` reflects accurate `achievements_summary` (`unlocked_count`, `total_count`, `recent_unlocks`).
    - **Domain Extensibility (Launch Criterion #4)**: Creating a brand-new simple habit type (`"Morning Meditation"`, `domain="generic"`, `target_value=10`, `unit="min"`, `config_json={"custom_type": "meditation", "guided": false}`) and logging 7 consecutive days automatically computes a `7d` streak and unlocks `first_session`, `streak_1d`, and `streak_7d` with zero engine modifications.

### Task Pair 5 — OpenAPI Contract Sync & Typed Achievement Frontend API Layer

- **`F5` — Regenerated OpenAPI Schema, Typed `fetchAchievements` & TanStack Query Hook**
  - **Deliverables**:
    - Run `backend/scripts/export_openapi.py` → `frontend/openapi.json` and `pnpm api:generate` → `frontend/src/api/schema.d.ts`.
    - Expand `frontend/src/api/client.ts` with typed Achievement aliases (`AchievementCategory`, `AchievementStatus`, `Achievement`, `AchievementListResponse`, `DashboardAchievementsSummary`, `BookStatusResponse`, `FetchAchievementsParams`) and `fetchAchievements`.
    - Expand `frontend/src/api/queries.ts` with `achievementsAll`, `achievements(params)`, `useAchievementsQuery`, and add `achievementsAll` to `invalidateHabitDomainQueries` (8-domain invalidation).
  - **Target Files**: `frontend/openapi.json`, `frontend/src/api/schema.d.ts`, `frontend/src/api/client.ts`, `frontend/src/api/queries.ts`.
  - **Dependencies**: `F4`.
- **`T5` — OpenAPI Drift Sync & Typed Achievement Client Unit Tests**
  - **Test Type & Framework**: `./scripts/check_openapi_sync.sh`, `pnpm exec tsc --noEmit`, `Biome`, and `Vitest` (`frontend/src/test/api-client.test.ts`, plus `achievements_summary` & `newly_unlocked_achievements` fixture updates across existing frontend test files).
  - **Key Assertions**:
    - `./scripts/check_openapi_sync.sh` exits `0` with zero drift.
    - `fetchAchievements` serializes `category`, `status`, and `display_unit` cleanly and surfaces `ApiError` on failure.
    - `invalidateHabitDomainQueries` invalidates `achievementsAll` alongside all 7 existing domain caches.

### Task Pair 6 — Header Trophy Navigation, `AchievementsView` Catalog & Today Summary Card

- **`F6` — Header Trophy Button, `AchievementsView` & Today Dashboard Achievements Summary**
  - **Deliverables**:
    - Create `frontend/src/features/achievements/AchievementsView.tsx`:
      - Summary stats (`Unlocked`, `In Progress`, `Locked` out of `total_count`).
      - Category filter (`All`, `Streaks`, `Volume`, `Milestones`), Status filter (`All`, `Unlocked`, `In Progress`, `Locked`), and `kg`/`lb` display unit toggle calling `useAchievementsQuery(...)` (zero client-side math).
      - Accessible Achievement cards with Trophy/Award/Lock icon, status badge (`Unlocked`, `In Progress`, `Locked`), progress bar (`current_value / target_value unit` + `percent_complete%`), and persisted unlock date/timestamp for unlocked badges—zero manual unlock controls.
    - Update `frontend/src/App.tsx`:
      - Add a 1-tap **Achievements** Trophy button (`>= 44×44px`, displaying `unlocked / total` count from `useAchievementsQuery` or `Trophy` icon) in the top header bar visible on both mobile and desktop, routing to `AchievementsView` while keeping the mobile bottom bar clean at 5 tabs.
    - Update `frontend/src/features/dashboard/TodayDashboard.tsx`:
      - Add a compact **Achievements** summary card powered by `dashboard.achievements_summary` (`unlocked_count / total_count`, recent unlocked badge chips, and a **View Achievements** button calling `onNavigateToAchievements`).
  - **Target Files**: `frontend/src/features/achievements/AchievementsView.tsx`, `frontend/src/App.tsx`, `frontend/src/features/dashboard/TodayDashboard.tsx`.
  - **Dependencies**: `F5`.
- **`T6` — Header Trophy, `AchievementsView` & Today Summary Component Tests**
  - **Test Type & Framework**: `Vitest` + `@testing-library/react` + `@testing-library/user-event` (`frontend/src/test/AchievementsView.test.tsx`, updated `frontend/src/test/App.test.tsx`, updated `frontend/src/test/TodayDashboard.test.tsx`), `Biome`, `tsc --noEmit`, and `vite build`.
  - **Key Assertions**:
    - Header Trophy button navigates to `AchievementsView` and mobile bottom nav stays at 5 buttons.
    - `AchievementsView` renders unlocked/in-progress/locked achievements with progress bars and unlock timestamps, refetches on category/status/`kg`↔`lb` filter changes, exposes zero manual unlock buttons, and handles error/retry states cleanly.
    - `TodayDashboard` renders `achievements_summary` and navigates to Achievements when **View Achievements** is clicked.
    - `Biome`, `tsc --noEmit`, and `vite build` exit `0`.

### Task Pair 7 — Immediate Achievement Unlock Feedback Across All Execution Flows

- **`F7` — `AchievementUnlockBanner` & Integration in Today, Kettlebell & Reading**
  - **Deliverables**:
    - Create `frontend/src/features/achievements/AchievementUnlockBanner.tsx`:
      - Accessible (`role="status"`, `aria-live="polite"`) celebratory unlock banner listing each newly unlocked achievement's title, category, and description, with a **View Achievements** shortcut and **Dismiss** button (`>= 44×44px`).
    - Wire `AchievementUnlockBanner` into:
      - `frontend/src/features/dashboard/TodayDashboard.tsx` (on `LogSessionDialog` and `LogReadingDialog` completion)
      - `frontend/src/features/routines/GuidedWorkoutSession.tsx` (directly on the **Workout Complete** confirmation card when `completedResult.newly_unlocked_achievements.length > 0`)
      - `frontend/src/features/reading/ReadingView.tsx` (on `LogReadingDialog` completion and `Mark Completed` status updates)
      - Pass `onNavigateToAchievements` cleanly from `App.tsx` so any unlock banner jumps straight to the Achievements catalog in 1 tap.
  - **Target Files**: `frontend/src/features/achievements/AchievementUnlockBanner.tsx`, `frontend/src/App.tsx`, `frontend/src/features/dashboard/TodayDashboard.tsx`, `frontend/src/features/routines/GuidedWorkoutSession.tsx`, `frontend/src/features/reading/ReadingView.tsx`.
  - **Dependencies**: `F6`.
- **`T7` — Immediate Unlock Feedback Component Tests**
  - **Test Type & Framework**: `Vitest` + `@testing-library/react` + `@testing-library/user-event` (`frontend/src/test/AchievementUnlockBanner.test.tsx`, updated `TodayDashboard.test.tsx`, `GuidedWorkoutSession.test.tsx`, `ReadingView.test.tsx`), `Biome`, `tsc --noEmit`, and `vite build`.
  - **Key Assertions**:
    - `AchievementUnlockBanner` renders all unlocked achievement titles/descriptions, invokes `onViewAchievements`, and dismisses cleanly.
    - Completing a session on `TodayDashboard`, finishing a guided workout in `GuidedWorkoutSession`, and logging/completing a book in `ReadingView` immediately render the unlock banner whenever `newly_unlocked_achievements` is returned.
    - `Biome`, `tsc --noEmit`, and `vite build` exit `0`.

### Task Pair 8 — Full `v0.1.0` Mobile & Desktop Playwright E2E Suite & Release Gate Verification

- **`F8` — End-to-End Achievements & Domain Extensibility Playwright Suite**
  - **Deliverables**:
    - Author `frontend/e2e/achievements.spec.ts` proving **v1 Launch Success Criteria #3, #4, and #5** end-to-end against live FastAPI + SQLite + React:
      1. **Domain Extensibility (Criterion #4)**: Create a brand-new simple habit type (`Morning Meditation (${project})`, `generic`, target `10 min`) and log a session from **Today** → verify immediate **Achievement Unlocked** banner (`First Step`, `Spark`) and `1d streak` with zero custom domain code.
      2. **Multi-Category Automated Unlocks (Criterion #3)**: Execute a `>= 500 kg` Kettlebell workout and/or log reading pages + finish a book → verify automatic unlocks across **all 3 categories** (`streak`, `volume`, `milestone`) appear immediately in the unlock banner and persist in the **Achievements** catalog (`Unlocked` filter, persisted timestamp, `kg`/`lb` toggle, zero manual-unlock buttons, reload persistence).
      3. Verify zero horizontal overflow (`scrollWidth <= innerWidth`), `>= 44×44px` touch targets (including header Trophy button and 5 bottom tabs) on `mobile-chromium` (`390×844`), and zero console/page errors on both viewports.
  - **Target Files**: `frontend/e2e/achievements.spec.ts`.
  - **Dependencies**: `F1`–`F7`.
- **`T8` — Full Multi-Viewport E2E & `v0.1.0` CI Parity Gate Verification**
  - **Test Type & Framework**: `Playwright` (`mobile-chromium` `390×844` touch + `desktop-chromium` `1280×800`) across all 5 E2E specs (`health`, `habits`, `kettlebell`, `reading`, `achievements`) + full `./scripts/check.sh` (`make check`) pipeline.
  - **Key Assertions**:
    - All 10 Playwright tests (5 specs × 2 viewports) pass with zero console/page errors.
    - `./scripts/check.sh` (governance, CI parity, Ruff, Biome, mypy, tsc, OpenAPI sync, pytest, Vitest, vite build, Playwright E2E, and Docker Compose runtime smoke tests with Alembic `0005`) exits `0`.

---

## 3. API Contract, Migrations & Sequencing Notes

### Execution Order

1. **`F1` / `T1`** — `AchievementUnlock` SQLAlchemy 2.0 model + Alembic `0005` migration.
2. **`F2` / `T2`** — Canonical 14-achievement catalog + pure deterministic evaluator engine.
3. **`F3` / `T3`** — Read-only `GET /api/v1/achievements` API + persistence service.
4. **`F4` / `T4`** — Synchronous triggers across all session/book completion endpoints + Dashboard `achievements_summary` + Domain Extensibility verification.
5. **`F5` / `T5`** — OpenAPI export + `openapi-typescript` regeneration + typed client & 8-domain TanStack Query hooks.
6. **`F6` / `T6`** — Header Trophy button + `AchievementsView` catalog + Today Dashboard summary card.
7. **`F7` / `T7`** — `AchievementUnlockBanner` immediate feedback across Today, Guided Workout, and Reading.
8. **`F8` / `T8`** — Launch Criteria #3/#4/#5 mobile/desktop Playwright E2E + full `./scripts/check.sh` verification.

### OpenAPI Regeneration Workflow

After completing `F3`/`F4` (and any subsequent FastAPI schema update):

1. `uv run --directory backend python scripts/export_openapi.py`
2. `(cd frontend && pnpm api:generate)`
3. `./scripts/check_openapi_sync.sh` and `(cd frontend && pnpm exec tsc --noEmit)`

### Release `v0.1.0` Tagging Workflow (Post-Merge)

After PR passes GitHub Actions CI, manual walkthrough of all 5 Launch Criteria passes, and PR is squash-merged into `main`:

1. `git checkout main && git pull --ff-only origin main`
2. `git tag -a v0.1.0 -m "Release v0.1.0 — First complete functional MVP"`
3. `git push origin v0.1.0`

---

## 4. Risks & Mitigations

| Risk | Impact | Mitigation |
| :--- | :--- | :--- |
| **Header bar overflows on `390px` mobile width with Trophy button + Health status** | Horizontal scrolling or cramped header controls | Keep the header Trophy button compact (`min-h-11 min-w-11` icon + `unlocked/total` count) and hide verbose version/environment text on narrow screens (`hidden sm:inline`), verified at `390×844` in Playwright (`F6`, `F8`, `T8`). |
| **Duplicate unlock inserts under concurrent parallel requests** | `IntegrityError` if two sessions complete at the exact same millisecond | Enforce unique constraint `(actor_id, achievement_key)` and handle/ignore already-persisted keys idempotently in `evaluate_and_persist_achievements` (`F1`, `F3`, `T4`). |
| **Parallel Playwright E2E projects share one SQLite DB and compete for first-time unlocks** | Second parallel project might see `First Step` already unlocked by sibling project | In `achievements.spec.ts`, verify `newly_unlocked_achievements` or already-unlocked state robustly in the catalog (persisted `Unlocked` badge + timestamp across all 3 categories: streak, volume, milestone), while verifying the immediate unlock banner cleanly on unit/component tests (`T7`) and E2E (`F8`, `T8`). |
| **Streak break or book reopen accidentally revokes a previously unlocked Achievement** | Breaks Steam-like permanent unlock promise in `mission.md` | `evaluate_achievements` ALWAYS honors existing `achievement_unlocks` rows first (`status = "unlocked"`, preserving original `unlocked_at`), tested explicitly in `T2` and `T4`. |
| **Existing Phase 1–3 tests fail due to new `achievements_summary` / `newly_unlocked_achievements` fields** | Regression noise during `F4`/`F5` | Default `newly_unlocked_achievements` cleanly on Pydantic responses, subclass `BookResponse` with `BookStatusResponse`, and update frontend mock fixtures cleanly in `T5`. |
