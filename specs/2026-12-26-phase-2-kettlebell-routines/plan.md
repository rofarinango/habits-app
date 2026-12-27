# Phase 2 Implementation Plan: Pillar 1 — Kettlebell Routines & Guided Execution

- **Phase**: Phase 2 — Pillar 1: Kettlebell Routines & Guided Execution
- **Target Release**: `v0.1.0`
- **Date**: 2026-12-26
- **Branch**: `feat/phase-2-kettlebell-routines`
- **Requirements**: [requirements.md](./requirements.md)
- **Validation**: [validation.md](./validation.md)

---

## 1. Technical Architecture & Impacted Areas

Phase 2 layers reusable Kettlebell `Routine` templates, pure `kg`/`lb` volume normalization, guided workout execution, and server-computed volume trends cleanly on top of Phase 1's `Habit`, immutable `Session/Log`, and `Streak` foundation:

```text
habits-app/
├── backend/
│   ├── alembic/
│   │   └── versions/
│   │       ├── 0001_baseline.py
│   │       ├── 0002_core_habits_and_session_logs.py
│   │       └── 0003_kettlebell_routines.py         # routines + routine_exercises tables
│   ├── app/
│   │   ├── models/
│   │   │   ├── __init__.py                         # Exports Habit, SessionLog, Routine, RoutineExercise
│   │   │   └── routine.py                          # SQLAlchemy 2.0 Routine & RoutineExercise models
│   │   ├── schemas/
│   │   │   ├── __init__.py
│   │   │   ├── routine.py                          # Routine CRUD, ordered exercises & previous-session schemas
│   │   │   └── kettlebell.py                       # Guided workout completion & volume trend schemas
│   │   ├── services/
│   │   │   ├── __init__.py
│   │   │   ├── kettlebell.py                       # Pure kg/lb volume normalization, prev-session & trends
│   │   │   ├── routine.py                          # Routine CRUD, exercise ordering & archive/restore
│   │   │   └── kettlebell_sessions.py              # Guided workout Session/Log persistence & history query
│   │   └── api/
│   │       └── v1/
│   │           ├── router.py                       # Mounts routines & kettlebell routers
│   │           ├── routines.py                     # /api/v1/routines CRUD + archive/restore
│   │           └── kettlebell.py                   # POST /routines/{id}/sessions & GET /kettlebell/history
│   └── tests/
│       ├── test_migrations.py                      # Updated for 0003 up/down/base/head reversibility
│       ├── test_routine_models.py                  # Routine & RoutineExercise FK/cascade/actor tests
│       ├── test_kettlebell_service.py              # Pure kg/lb math, prev-session & trend unit tests
│       ├── test_routines_api.py                    # Routine CRUD, ordering, archive & actor isolation
│       └── test_kettlebell_api.py                  # Workout completion, streak update, volume trends & 405/409
└── frontend/
    ├── openapi.json                                # Re-exported from FastAPI
    ├── src/
    │   ├── App.tsx                                 # 4-tab responsive shell (Today / Routines / Habits / History)
    │   ├── api/
    │   │   ├── schema.d.ts                         # Regenerated via openapi-typescript
    │   │   ├── client.ts                           # Typed openapi-fetch helpers for routines & kettlebell
    │   │   └── queries.ts                          # TanStack Query hooks + cross-domain cache invalidation
    │   ├── features/
    │   │   └── routines/
    │   │       ├── RoutinesView.tsx                # Templates & Workout History/Volume sub-navigation
    │   │       ├── RoutineFormDialog.tsx           # Multi-exercise Routine template builder & reorder UI
    │   │       ├── GuidedWorkoutSession.tsx        # One-handed mobile step-by-step execution + prev-session
    │   │       └── KettlebellHistoryPanel.tsx      # Server-computed volume trends (kg/lb toggle) & workout logs
    │   └── test/
    │       ├── api-client.test.ts                  # Expanded typed Routine & Kettlebell API client tests
    │       ├── App.test.tsx                        # Updated 4-tab navigation shell tests
    │       ├── RoutinesView.test.tsx               # Routine builder, reordering, edit & archive tests
    │       ├── GuidedWorkoutSession.test.tsx       # Step-by-step execution, prev-session & completion tests
    │       └── KettlebellHistoryPanel.test.tsx     # kg/lb toggle, volume trends & immutable log display tests
    └── e2e/
        ├── health.spec.ts
        ├── habits.spec.ts
        └── kettlebell.spec.ts                      # Launch Success Criterion #1 mobile & desktop E2E
```

### Impacted Areas Summary

- **Database & Migrations (`backend/app/models/`, `backend/alembic/versions/`)**: New `routines` and `routine_exercises` tables in Alembic `0003_kettlebell_routines.py`, keeping `session_logs` as the single immutable source of truth.
- **Backend Domain & API (`backend/app/services/`, `backend/app/schemas/`, `backend/app/api/v1/`)**: Pure `kg`/`lb` volume normalization engine, Routine CRUD/ordering/archive, guided workout completion appending immutable `Session/Log` rows + updating `Streak`, and server-computed volume trend history.
- **OpenAPI Contract (`frontend/openapi.json`, `frontend/src/api/`)**: Regenerated OpenAPI schema + TypeScript types, typed `openapi-fetch` client methods, and TanStack Query hooks.
- **Frontend UI (`frontend/src/App.tsx`, `frontend/src/features/routines/`)**: 4-tab responsive mobile-first shell, Routine Builder, one-handed Guided Workout Execution screen with inline previous-session visibility, and Workout History & Cumulative Volume Trends view.
- **Testing & CI (`backend/tests/`, `frontend/src/test/`, `frontend/e2e/`)**: Paired unit, integration, component, and multi-viewport Playwright E2E suites verified through `./scripts/check.sh` (`make check`) and `.github/workflows/ci.yml`.

---

## 2. Implementation & Paired Test Plan

> **Strict 1-to-1 Pairing Rule**: Every feature/implementation task (`F1`–`F8`) is directly paired with a dedicated test/verification task (`T1`–`T8`). No feature task is complete until its paired test task passes.

### Task Pair 1 — `Routine` & `RoutineExercise` Models + Alembic Migration `0003`

- **`F1` — SQLAlchemy 2.0 `Routine` & `RoutineExercise` Models + Migration `0003`**
  - **Deliverables**:
    - Create `backend/app/models/routine.py`:
      - `Routine` (`routines` table): `id` (UUID PK), `actor_id` (indexed `String(64)`), `habit_id` (FK → `habits.id`, `ondelete="RESTRICT"`, indexed), `name` (`String(120)`), `description` (nullable `Text`), `default_weight_unit` (`String(8)`, default `"kg"`), `is_archived` (`Boolean`, default `False`, composite index `(actor_id, is_archived)`), `created_at` (UTC `DateTime`), `updated_at` (UTC `DateTime`), `exercises` relationship (`order_by="RoutineExercise.position"`, `cascade="all, delete-orphan"`, `passive_deletes=True`).
      - `RoutineExercise` (`routine_exercises` table): `id` (UUID PK), `routine_id` (FK → `routines.id`, `ondelete="CASCADE"`, indexed), `position` (`Integer`, composite index `(routine_id, position)`), `name` (`String(120)`), `target_sets` (`Integer`), `target_reps` (`Integer`), `target_weight` (`Float`), `weight_unit` (`String(8)`, default `"kg"`), `notes` (nullable `Text`).
    - Export `Routine` and `RoutineExercise` from `backend/app/models/__init__.py`.
    - Author reversible migration `backend/alembic/versions/0003_kettlebell_routines.py` chained off `0002_core_habits_and_session_logs`.
  - **Target Files**: `backend/app/models/routine.py`, `backend/app/models/__init__.py`, `backend/alembic/versions/0003_kettlebell_routines.py`.
  - **Dependencies**: Phase 1 migration `0002_core_habits_and_session_logs`.
- **`T1` — Migration `0003` Reversibility & Routine Model Constraint Tests**
  - **Test Type & Framework**: `pytest` against isolated `tmp_path` SQLite databases (`backend/tests/test_migrations.py`, `backend/tests/test_routine_models.py`), plus `Ruff` and `mypy`.
  - **Key Assertions**:
    - `alembic upgrade head` creates `routines` and `routine_exercises` with expected columns, FKs (`RESTRICT` on `routines.habit_id`, `CASCADE` on `routine_exercises.routine_id`), and indexes.
    - `downgrade 0002_core_habits_and_session_logs` → `downgrade base` → `upgrade head` succeeds cleanly and idempotently.
    - Deleting a `Habit` referenced by a `Routine` raises `IntegrityError` (`RESTRICT`); deleting a `Routine` cascades deletion of its `RoutineExercise` rows; exercises reload in ascending `position` order.

### Task Pair 2 — Pure Kettlebell `kg`/`lb` Volume Normalization & Analytics Engine

- **`F2` — Pure Kettlebell Volume, Previous-Session & Trend Domain Service**
  - **Deliverables**:
    - Implement `backend/app/services/kettlebell.py` with zero DB/HTTP dependencies:
      - `LB_TO_KG = 0.45359237`, `to_kg(weight, unit)`, `from_kg(weight_kg, target_unit)`, `round_metric(value)`.
      - Dataclasses for performed sets/exercises (`PerformedSetInput`, `PerformedExerciseInput`, `ComputedExerciseSummary`, `ComputedWorkoutTotals`, `PreviousExercisePerformance`, `PreviousWorkoutSummary`, `VolumeTrendPoint`, `VolumeTrendSummary`).
      - `compute_workout_totals(exercises)` normalizing every set (`reps * to_kg(weight, unit)`) to canonical `total_volume_kg` and derived `total_volume_lb`, plus `total_sets`, `total_reps`, and per-exercise volume totals.
      - `extract_previous_workout(logs, routine_id)` inspecting immutable `Session/Log` entries (`payload_json.get("kind") == "kettlebell_workout"` and `payload_json.get("routine_id") == routine_id`) to return the most recent session's date and per-exercise actual sets/reps/weight/unit.
      - `compute_volume_trends(logs, display_unit)` producing total workouts, total reps, cumulative volume in `display_unit` (plus canonical `kg` and `lb`), and chronological `VolumeTrendPoint` entries with per-session volume and running cumulative volume.
    - Export key helpers from `backend/app/services/__init__.py`.
  - **Target Files**: `backend/app/services/kettlebell.py`, `backend/app/services/__init__.py`.
  - **Dependencies**: `F1`.
- **`T2` — Deterministic `kg`/`lb` Normalization, Previous-Session & Trend Unit Tests**
  - **Test Type & Framework**: `pytest` unit test suite (`backend/tests/test_kettlebell_service.py`), plus `Ruff` and `mypy`.
  - **Key Assertions**:
    - Exact `kg` ↔ `lb` conversion accuracy (`1 lb = 0.45359237 kg`, e.g., `53 lb` kettlebell × `100 reps` converts deterministically to `kg` and back to `lb`).
    - Mixed-unit workouts (one exercise logged in `kg`, another in `lb`) and zero-weight sets compute exact canonical `total_volume_kg` and `total_volume_lb`.
    - `extract_previous_workout` ignores non-kettlebell or other-routine logs, picks the latest matching session by `(local_date, logged_at, id)`, and returns `None` when no prior session exists.
    - `compute_volume_trends` computes running cumulative volume accurately across multiple sessions logged in mixed `kg`/`lb` units for both `display_unit="kg"` and `display_unit="lb"`.

### Task Pair 3 — Kettlebell `Routine` Template CRUD, Ordering & Archive API

- **`F3` — `Routine` Pydantic v2 Schemas, Service & `/api/v1/routines` Router**
  - **Deliverables**:
    - Author `backend/app/schemas/routine.py`: `WeightUnit = Literal["kg", "lb"]`, `RoutineExerciseInput`, `RoutineExerciseResponse`, `PreviousExercisePerformanceResponse`, `PreviousWorkoutSummaryResponse`, `RoutineCreate`, `RoutineUpdate`, `RoutineResponse`, `RoutineDetailResponse` (extending `RoutineResponse` with `previous_session: PreviousWorkoutSummaryResponse | None`), `RoutineListResponse`.
    - Author `backend/app/services/routine.py`: actor-scoped create (validating parent `Habit` exists, belongs to actor, has `domain == "kettlebell"`, and is not archived), list (with `include_archived`, `habit_id`, derived `total_completions` and `last_completed_date`), detail (enriched with server-computed `previous_session`), partial update (including full ordered exercise replacement re-indexed `0..n-1`), archive, and restore.
    - Author `backend/app/api/v1/routines.py` exposing `POST /api/v1/routines` (`201`), `GET /api/v1/routines`, `GET /api/v1/routines/{routine_id}`, `PATCH /api/v1/routines/{routine_id}`, `POST /api/v1/routines/{routine_id}/archive`, and `POST /api/v1/routines/{routine_id}/restore`, mounted in `backend/app/api/v1/router.py`.
  - **Target Files**: `backend/app/schemas/routine.py`, `backend/app/schemas/__init__.py`, `backend/app/services/routine.py`, `backend/app/api/v1/routines.py`, `backend/app/api/v1/router.py`.
  - **Dependencies**: `F1`, `F2`.
- **`T3` — `Routine` API Contract, Ordering, Validation & `actor_id` Isolation Tests**
  - **Test Type & Framework**: `pytest` + `httpx.AsyncClient` (`backend/tests/test_routines_api.py`), plus `Ruff` and `mypy`.
  - **Key Assertions**:
    - Creating a multi-exercise routine with `kg` and `lb` loads returns `201` with exercises ordered `0, 1, ...` and linked `habit_name`.
    - Validation rejects blank routine/exercise names, empty exercise list, `target_sets <= 0`, `target_reps <= 0`, negative `target_weight`, invalid `weight_unit`, extra fields (`actor_id`), and linking to a non-`kettlebell` habit (`422`), or an archived habit (`409`).
    - `PATCH /api/v1/routines/{id}` reorders, adds, and removes exercises cleanly while updating metadata.
    - `archive` / `restore` toggle visibility cleanly; `GET /api/v1/routines/{id}` returns `previous_session: null` before any workouts; overriding `get_request_context` enforces strict `actor_id` isolation (`404`).

### Task Pair 4 — Guided Workout Completion & Volume History API

- **`F4` — `POST /api/v1/routines/{routine_id}/sessions` & `GET /api/v1/kettlebell/history`**
  - **Deliverables**:
    - Author `backend/app/schemas/kettlebell.py`: `WorkoutSetCreate`, `WorkoutExerciseCreate`, `RoutineSessionCreate`, `WorkoutSetResponse`, `WorkoutExerciseResponse`, `KettlebellWorkoutSummaryResponse`, `RoutineSessionCreatedResponse` (`session`, `workout`, `streak`), `VolumeTrendPointResponse`, `KettlebellHistoryResponse`.
    - Author `backend/app/services/kettlebell_sessions.py`:
      - `complete_routine_session(db, *, actor_id, routine_id, payload, as_of_date)`: validates actor-owned active routine & active parent habit (`404` / `409`), computes server-side `kg`/`lb` totals via `kettlebell.py`, appends an immutable `SessionLog` to `session_logs` (`quantity = total_volume_kg`, `unit = "kg"`, structured `payload_json`), recomputes parent `Habit` `StreakSummary`, and returns `RoutineSessionCreatedResponse`.
      - `get_kettlebell_history(db, *, actor_id, routine_id, habit_id, from_date, to_date, display_unit, limit)`: queries actor-scoped immutable `SessionLog` rows with `kind == "kettlebell_workout"`, filters cleanly, and computes `KettlebellHistoryResponse` (reverse-chronological workout entries + chronological cumulative `trend_points` in `display_unit`).
    - Author `backend/app/api/v1/kettlebell.py` exposing `POST /api/v1/routines/{routine_id}/sessions` (`201`) and `GET /api/v1/kettlebell/history` (zero `PUT`/`PATCH`/`DELETE` routes), mounted in `backend/app/api/v1/router.py`.
  - **Target Files**: `backend/app/schemas/kettlebell.py`, `backend/app/schemas/__init__.py`, `backend/app/services/kettlebell_sessions.py`, `backend/app/api/v1/kettlebell.py`, `backend/app/api/v1/router.py`.
  - **Dependencies**: `F2`, `F3`.
- **`T4` — Workout Completion, Streak Integration, Volume Trends & Immutability Tests**
  - **Test Type & Framework**: `pytest` + `httpx.AsyncClient` (`backend/tests/test_kettlebell_api.py`), plus `Ruff` and `mypy`.
  - **Key Assertions**:
    - Completing a guided workout returns `201` with exact server-computed `total_sets`, `total_reps`, `total_volume_kg`, `total_volume_lb`, persisted immutable `SessionLog`, and incremented parent `Habit` `streak`.
    - Parent `Habit` shows `completed_today: true` on `GET /api/v1/dashboard` and the entry appears in `GET /api/v1/sessions`.
    - Subsequent `GET /api/v1/routines/{routine_id}` returns the exact logged sets/reps/load inside `previous_session` (and updates when a second workout is logged).
    - Logging session #1 in `kg` and session #2 in `lb` produces accurate normalized cumulative volume trends in both `GET /api/v1/kettlebell/history?display_unit=kg` and `display_unit=lb`.
    - Archived routine or archived parent habit returns `409 Conflict`; `PATCH`/`DELETE` on `/api/v1/routines/{id}/sessions` and `/api/v1/kettlebell/history` return `405 Method Not Allowed`; foreign actor receives `404` / empty history.

### Task Pair 5 — OpenAPI Contract Sync & Typed Kettlebell Frontend API Layer

- **`F5` — Regenerated OpenAPI Schema, Typed `openapi-fetch` Helpers & TanStack Query Hooks**
  - **Deliverables**:
    - Run `backend/scripts/export_openapi.py` → `frontend/openapi.json` and `pnpm api:generate` → `frontend/src/api/schema.d.ts`.
    - Expand `frontend/src/api/client.ts` with typed Kettlebell schema aliases and `openapi-fetch` helpers: `fetchRoutines`, `fetchRoutine`, `createRoutine`, `updateRoutine`, `archiveRoutine`, `restoreRoutine`, `completeRoutineSession`, and `fetchKettlebellHistory`.
    - Expand `frontend/src/api/queries.ts` with `routines`, `routine(id)`, and `kettlebellHistory(params)` query keys, hooks (`useRoutinesQuery`, `useRoutineQuery`, `useKettlebellHistoryQuery`), and mutations (`useCreateRoutineMutation`, `useUpdateRoutineMutation`, `useArchiveRoutineMutation`, `useRestoreRoutineMutation`, `useCompleteRoutineSessionMutation`) invalidating all related caches cleanly (`routines`, `kettlebellHistory`, `dashboard`, `habits`, `sessions`).
  - **Target Files**: `frontend/openapi.json`, `frontend/src/api/schema.d.ts`, `frontend/src/api/client.ts`, `frontend/src/api/queries.ts`.
  - **Dependencies**: `F4`.
- **`T5` — OpenAPI Drift Sync & Typed Kettlebell Client Unit Tests**
  - **Test Type & Framework**: `./scripts/check_openapi_sync.sh`, `pnpm exec tsc --noEmit`, `Biome`, and `Vitest` (`frontend/src/test/api-client.test.ts`).
  - **Key Assertions**:
    - `./scripts/check_openapi_sync.sh` exits `0` with zero drift.
    - All new Routine & Kettlebell client methods hit the exact `/api/v1/*` paths with properly serialized query params (`include_archived`, `display_unit`, `routine_id`) and surface `ApiError` on `404`/`409`/`422`.
    - `invalidateHabitDomainQueries` invalidates `routinesAll` and `kettlebellHistoryAll` alongside `dashboardAll`, `habitsAll`, and `sessionsAll`.

### Task Pair 6 — Kettlebell Routines Navigation Tab & Routine Builder UI

- **`F6` — 4-Tab Responsive Shell, `RoutinesView` & `RoutineFormDialog`**
  - **Deliverables**:
    - Update `frontend/src/App.tsx` to include **Routines** (`Today`, `Routines`, `Habits`, `History`) in both desktop top navigation and the 4-column fixed mobile bottom navigation bar (`>= 44×44px` touch targets, zero overflow at `390×844`).
    - Create `frontend/src/features/routines/RoutineFormDialog.tsx` (Radix Dialog):
      - Selects a linked active `kettlebell`-domain `Habit` (with clear guidance if none exists yet).
      - Inputs for `name`, `description`, `default_weight_unit` (`kg`/`lb`), and a dynamic ordered list of exercises (`name`, `target_sets`, `target_reps`, `target_weight`, `weight_unit`, `notes`) with touch-friendly **Move Up**, **Move Down**, **Remove**, and **Add Exercise** buttons.
      - Client-side validation feedback (`role="alert"`) and typed create/update mutation calls.
    - Create `frontend/src/features/routines/RoutinesView.tsx`:
      - Sub-view toggle (`Templates` | `Workout History`), **New Routine** button, **Include archived** toggle, and Routine template cards displaying ordered exercises, completion count, **Start Workout** button (wiring cleanly to Guided Workout state), **Edit**, and **Archive**/**Restore**.
  - **Target Files**: `frontend/src/App.tsx`, `frontend/src/features/routines/RoutinesView.tsx`, `frontend/src/features/routines/RoutineFormDialog.tsx`.
  - **Dependencies**: `F5`.
- **`T6` — 4-Tab Shell & Routine Builder Component Tests**
  - **Test Type & Framework**: `Vitest` + `@testing-library/react` + `@testing-library/user-event` (`frontend/src/test/App.test.tsx`, `frontend/src/test/RoutinesView.test.tsx`), `Biome`, `tsc --noEmit`, and `vite build`.
  - **Key Assertions**:
    - App shell renders and switches cleanly across all 4 tabs (`Today`, `Routines`, `Habits`, `History`).
    - `RoutinesView` renders Routine templates, ordered exercises, and completion counts; creating a 2-exercise Routine, reordering exercises, editing, archiving, toggling archived, and restoring invoke the exact typed API helpers.
    - Validation blocks submitting blank names or zero exercises; empty-kettlebell-habit state guides the user cleanly.
    - `Biome`, `tsc --noEmit`, and `vite build` exit `0`.

### Task Pair 7 — One-Handed Guided Workout Execution & Volume Trends UI

- **`F7` — `GuidedWorkoutSession` & `KettlebellHistoryPanel`**
  - **Deliverables**:
    - Create `frontend/src/features/routines/GuidedWorkoutSession.tsx`:
      - Loads routine details + server-computed `previous_session` via `useRoutineQuery(routineId)`.
      - Initializes editable set lists per exercise pre-filled from template targets (`target_sets`, `target_reps`, `target_weight`, `weight_unit`) so logging an on-target set takes a single tap!
      - Renders step-by-step mobile-first workout execution: progress indicator (`Exercise X of Y`), current exercise target, **inline Previous Session card** showing last workout date & exact sets/reps/load for the current exercise (or clean "First session for this exercise" hint), touch-friendly set rows (`>= 44×44px` reps input, load input, `kg`/`lb` selector, and **Done** checkmark toggle), **Add Set** / **Remove Set**, **Previous / Next Exercise**, workout notes on final step, and **Finish & Save Workout** calling `useCompleteRoutineSessionMutation`.
      - Upon completion, renders a clear **Workout Complete** confirmation card showing server-returned total sets, total reps, total volume (`kg` & `lb`), and updated `Habit` `Streak`, with actions to return to Routines or inspect Workout History.
    - Create `frontend/src/features/routines/KettlebellHistoryPanel.tsx` and wire both `GuidedWorkoutSession` and `KettlebellHistoryPanel` into `RoutinesView.tsx`:
      - `kg` / `lb` display unit toggle calling `useKettlebellHistoryQuery({ display_unit })` (zero client-side unit conversion).
      - Summary cards (Workouts, Cumulative Volume in selected unit, Total Reps), responsive accessible volume trend bar chart derived from server `trend_points`, and read-only workout log cards listing recorded exercises and sets/reps/load (zero edit/delete buttons).
  - **Target Files**: `frontend/src/features/routines/GuidedWorkoutSession.tsx`, `frontend/src/features/routines/KettlebellHistoryPanel.tsx`, `frontend/src/features/routines/RoutinesView.tsx`.
  - **Dependencies**: `F6`.
- **`T7` — Guided Workout Execution & Volume History Component Tests**
  - **Test Type & Framework**: `Vitest` + `@testing-library/react` + `@testing-library/user-event` (`frontend/src/test/GuidedWorkoutSession.test.tsx`, `frontend/src/test/KettlebellHistoryPanel.test.tsx`), `Biome`, `tsc --noEmit`, and `vite build`.
  - **Key Assertions**:
    - `GuidedWorkoutSession` renders inline previous-session sets/reps/load for each exercise, supports adjusting reps/weight/unit (`kg` or `lb`), adding a set, stepping across exercises, submitting `POST /api/v1/routines/{id}/sessions`, displaying the server-returned volume & updated streak summary, and surfacing `role="alert"` on API failure.
    - `KettlebellHistoryPanel` renders server-computed cumulative volume & trend points, refetches with `display_unit="lb"` when toggled to `lb`, renders immutable per-exercise set breakdowns with zero edit/delete buttons, and handles empty/error states cleanly.
    - `Biome`, `tsc --noEmit`, and `vite build` exit `0`.

### Task Pair 8 — Mobile & Desktop Playwright E2E Suite (Launch Criterion #1) & Full Gate Verification

- **`F8` — End-to-End Kettlebell Workflow Playwright Suite**
  - **Deliverables**:
    - Author `frontend/e2e/kettlebell.spec.ts` proving **v1 Launch Success Criterion #1** end-to-end against live FastAPI + SQLite + React:
      1. Create a `kettlebell`-domain `Habit` (project-scoped name to stay parallel-safe).
      2. Navigate to **Routines** and build a 2-exercise Routine (`Kettlebell Swings` `2×10 @ 24 kg`, `Turkish Get-Up` `1×2 @ 16 kg`).
      3. Tap **Start Workout**, verify exercise 1 target, mark sets done, step to exercise 2, adjust weight/unit (e.g., `35 lb`), add notes, tap **Finish & Save Workout**, and verify server-computed completion summary + `1d streak`.
      4. Start a second workout on the same Routine and verify **Previous Session** renders exercise 1's actual sets/reps/load (`10 × 24 kg`) inline; complete workout #2.
      5. Switch to **Workout History** inside Routines, verify both completed workouts and cumulative volume appear in `kg`, toggle display unit to `lb` and verify server-computed `lb` totals update, reload to verify persistence, and confirm the parent Habit shows `Completed today` on **Today** and immutable entries appear in **History**.
  - **Target Files**: `frontend/e2e/kettlebell.spec.ts`.
  - **Dependencies**: `F1`–`F7`.
- **`T8` — Multi-Viewport E2E & Full Local CI Verification**
  - **Test Type & Framework**: `Playwright` (`mobile-chromium` `390×844` touch-enabled + `desktop-chromium` `1280×800`) + full `./scripts/check.sh` (`make check`) pipeline.
  - **Key Assertions**:
    - All Playwright suites (`health.spec.ts`, `habits.spec.ts`, `kettlebell.spec.ts`) pass on both `mobile-chromium` and `desktop-chromium` with zero console/page errors.
    - On `mobile-chromium` (`390×844`), `document.documentElement.scrollWidth <= window.innerWidth` holds across Routines, Routine Builder, Guided Workout Execution, and Workout History/Volume views, and primary touch controls meet `>= 44×44px`.
    - `./scripts/check.sh` (governance, CI parity, Ruff, Biome, mypy, tsc, OpenAPI sync, pytest, Vitest, vite build, Playwright E2E, and Docker Compose runtime smoke tests with Alembic `0003`) exits `0`.

---

## 3. API Contract, Migrations & Sequencing Notes

### Execution Order

1. **`F1` / `T1`** — `Routine` & `RoutineExercise` SQLAlchemy 2.0 models + Alembic `0003` migration.
2. **`F2` / `T2`** — Pure Kettlebell `kg`/`lb` volume normalization, previous-session & trend engine.
3. **`F3` / `T3`** — `/api/v1/routines` CRUD, ordering, archive/restore & previous-session detail API.
4. **`F4` / `T4`** — Guided workout completion (`POST /api/v1/routines/{id}/sessions`) & volume history (`GET /api/v1/kettlebell/history`).
5. **`F5` / `T5`** — OpenAPI export + `openapi-typescript` regeneration + typed client & TanStack Query hooks.
6. **`F6` / `T6`** — 4-tab responsive shell + Routines view + multi-exercise Routine Builder UI.
7. **`F7` / `T7`** — One-handed Guided Workout Execution + Workout History & Cumulative Volume Trends UI.
8. **`F8` / `T8`** — Launch Success Criterion #1 mobile/desktop Playwright E2E + full `./scripts/check.sh` verification.

### OpenAPI Regeneration Workflow

After completing `F3`/`F4` (and any subsequent FastAPI schema update):

1. `uv run --directory backend python scripts/export_openapi.py`
2. `(cd frontend && pnpm api:generate)`
3. `./scripts/check_openapi_sync.sh` and `(cd frontend && pnpm exec tsc --noEmit)`

### Migration Discipline

- Keep `0001_baseline.py` and `0002_core_habits_and_session_logs.py` untouched; chain `0003_kettlebell_routines.py` cleanly off `0002_core_habits_and_session_logs`.
- Verify `upgrade head` → `downgrade 0002_core_habits_and_session_logs` → `downgrade base` → `upgrade head` in isolated `tmp_path` SQLite test runs, and confirm Docker Compose boots cleanly with `0003` applied.

---

## 4. Risks & Mitigations

| Risk | Impact | Mitigation |
| :--- | :--- | :--- |
| **Mixed `kg`/`lb` rounding drift** across workouts | Cumulative totals could disagree between views or units | Normalize every set to canonical `kg` using exact `LB_TO_KG = 0.45359237` on the backend and compute all display conversions server-side (`F2`, `T2`, `F4`, `T4`). |
| **Editing a `Routine` template corrupts past workout history** | Breaks immutable source of truth and future Phase 4 achievements | Snapshot `routine_name` and full performed exercise/set data inside `session_logs.payload_json` at completion time; `Routine` edits only update template rows (`F3`, `F4`, `T4`). |
| **Mobile guided workout UI feels cramped or requires two hands** | Fails real-world gym usability and mobile-first mission principle | Pre-fill target reps/weight so on-target sets require one tap, keep all controls `>= 44×44px`, step one exercise at a time, and assert zero horizontal overflow at `390×844` in Playwright (`F7`, `F8`, `T8`). |
| **User opens Routines before creating a `kettlebell` Habit** | Dead-end UX when trying to create a first Routine | Detect zero active `kettlebell` habits in `RoutinesView` / `RoutineFormDialog` and offer a direct 1-click button to create a Kettlebell Habit in **Habits** (`F6`, `T6`). |
| **4-tab mobile bottom nav overflows `390px` width** | Navigation labels wrap or clip on smaller phones | Use compact icon + short single-word labels (`Today`, `Routines`, `Habits`, `History`) in a `grid-cols-4` bar verified at `390×844` (`F6`, `T8`). |
