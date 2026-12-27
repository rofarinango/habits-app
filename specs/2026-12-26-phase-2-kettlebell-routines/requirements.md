# Phase 2 Requirements: Pillar 1 — Kettlebell Routines & Guided Execution

- **Phase**: Phase 2 — Pillar 1: Kettlebell Routines & Guided Execution
- **Target Release**: `v0.1.0` (First complete functional MVP)
- **Date**: 2026-12-26
- **Branch**: `feat/phase-2-kettlebell-routines`
- **Constitution References**: [specs/roadmap.md](../roadmap.md), [specs/mission.md](../mission.md), [specs/tech-stack.md](../tech-stack.md)

---

## 1. Goal & Context

Deliver the complete, end-to-end **Pillar 1: Kettlebell Routines & Guided Execution** workflow on top of Phase 1's extensible `Habit`, immutable `Session/Log`, and deterministic `Streak` engine. This phase fulfills **v1 Launch Success Criterion #1** from [specs/mission.md](../mission.md#7-success-criteria-v1-launch): defining structured Kettlebell `Routine` templates, executing guided workouts one-handed on a mobile browser with inline previous-session visibility for progressive overload, recording immutable `Session/Log` entries in `kg` or `lb`, and reviewing workout history with cumulative volume trends.

### Alignment with Mission & Core Engagement Loop

1. **Plan / Trigger**: Create reusable Kettlebell `Routine` templates linked to a `kettlebell`-domain `Habit` and launch them directly from the responsive web app.
2. **Execute or Log**: Step through each ordered exercise in a touch-friendly, one-handed guided mobile workout view—seeing previous session sets, reps, and loads inline—and record actual performance per set in `kg` or `lb`.
3. **Earn & Unlock (Phase 2 Foundation)**: Completing a guided workout appends an immutable `Session/Log` entry with canonical normalized volume (`kg`) and structured exercise/set actuals, immediately recalculating the parent `Habit`'s `Streak` and storing the rich source data required by Phase 4's `Achievement` engine.
4. **Review**: Inspect Kettlebell workout history and server-computed cumulative volume trends in configurable `kg` or `lb` display units alongside the unified immutable `History` feed.

### Canonical Domain Glossary Usage

- **`Habit`**: Existing Phase 1 entity; every Kettlebell `Routine` belongs to an actor-scoped `Habit` with `domain="kettlebell"`.
- **`Routine`**: First-class domain entity implemented in Phase 2 (`routines` + ordered `routine_exercises` tables), defining reusable ordered exercises with target sets, target reps, and target load (`kg`/`lb`).
- **`Session/Log`**: Existing Phase 1 immutable, append-only entity (`session_logs` table); completed guided workouts persist directly as immutable `Session/Log` rows carrying canonical volume in `quantity`/`unit` and full per-exercise/set actuals in `payload_json`.
- **`Streak`**: Existing Phase 1 server-derived metric; automatically updates upon completing a guided Kettlebell workout without duplicating streak logic.
- **`Achievement`**: Deferred to Phase 4 (no tables, evaluation rules, or catalog UI created in Phase 2).

---

## 2. In-Scope Requirements

### Functional Requirements

- **FR-1 (`Routine` & `RoutineExercise` Schema & Migration)**: Persist `Routine` (`routines`) and ordered `RoutineExercise` (`routine_exercises`) tables in SQLite via SQLAlchemy 2.0 and reversible Alembic migration `0003_kettlebell_routines.py`. `routines` links to `habits.id` (`ON DELETE RESTRICT`), carries indexed `actor_id` (from `RequestContext`), `default_weight_unit` (`kg` | `lb`), and `is_archived`; `routine_exercises` links to `routines.id` (`ON DELETE CASCADE`) with explicit 0-based `position`, `name`, `target_sets`, `target_reps`, `target_weight`, `weight_unit` (`kg` | `lb`), and optional `notes`.
- **FR-2 (Reusable Kettlebell `Routine` Template API)**: Provide versioned FastAPI endpoints under `/api/v1/routines` scoped by `RequestContext.actor_id`:
  - `POST /api/v1/routines` (`201`): Create a `Routine` linked to an active actor-owned `kettlebell`-domain `Habit` with one or more ordered exercises (`target_sets >= 1`, `target_reps >= 1`, `target_weight >= 0`, `weight_unit` in `{"kg", "lb"}`).
  - `GET /api/v1/routines`: List actor-scoped routines (active by default; optional `include_archived=true`, `habit_id` filter) with ordered exercises and derived completion metadata (`total_completions`, `last_completed_date`).
  - `GET /api/v1/routines/{routine_id}`: Retrieve a `Routine`, its ordered exercises, and **inline `previous_session` performance** extracted server-side from the most recent completed workout `Session/Log` for that routine.
  - `PATCH /api/v1/routines/{routine_id}`: Update routine details and/or replace ordered exercises cleanly without mutating historical `Session/Log` entries.
  - `POST /api/v1/routines/{routine_id}/archive` and `POST /api/v1/routines/{routine_id}/restore`: Soft lifecycle management preserving all historical workout logs.
- **FR-3 (Server-Side `kg`/`lb` Volume Normalization)**: Implement a pure, deterministic domain service (`backend/app/services/kettlebell.py`) normalizing all load and volume math on the server using the exact international avoirdupois conversion (`1 lb = 0.45359237 kg`), supporting mixed-unit sessions and converting cumulative volume cleanly into either `kg` or `lb` for display.
- **FR-4 (Guided Workout Completion as Immutable `Session/Log`)**: Provide `POST /api/v1/routines/{routine_id}/sessions` (`201`):
  - Validates recorded exercises and actual performed sets (`reps >= 1`, `weight >= 0`, `weight_unit` in `{"kg", "lb"}`), optional `local_date` (defaulting to UTC today), and optional `notes`.
  - Rejects archived routines or archived parent habits with `409 Conflict`, and unknown/other-actor routines with `404 Not Found`.
  - Computes `total_sets`, `total_reps`, `total_volume_kg`, and `total_volume_lb` server-side and appends an immutable `Session/Log` row to the parent `Habit` (`quantity = total_volume_kg`, `unit = "kg"`, structured workout details in `payload_json`).
  - Returns the created `Session/Log`, structured workout summary, and freshly recalculated parent `Habit` `StreakSummary`.
  - Preserves strict immutability: zero `PUT`, `PATCH`, or `DELETE` endpoints on completed workout sessions.
- **FR-5 (Server-Side Workout History & Cumulative Volume Trends API)**: Provide `GET /api/v1/kettlebell/history` (`?routine_id=&habit_id=&from_date=&to_date=&display_unit=kg|lb&limit=50`) returning actor-scoped completed Kettlebell workouts (sets/reps/load breakdown and per-session volume in `display_unit`) plus server-computed cumulative volume totals (`cumulative_volume`, `total_sessions`, `total_reps`) and chronological `trend_points` (per-session volume and running cumulative volume in `display_unit`).
- **FR-6 (OpenAPI Contract & Typed Frontend API Layer)**: Deterministically export FastAPI's updated OpenAPI schema (`frontend/openapi.json`), regenerate `frontend/src/api/schema.d.ts`, and consume all Phase 2 endpoints exclusively via `openapi-fetch` + TanStack Query with cache invalidation across `routines`, `kettlebellHistory`, `dashboard`, `habits`, and `sessions`.
- **FR-7 (Responsive Kettlebell Routines, Guided Execution & Volume Trends UI)**:
  - Add a functional **Routines** destination to the responsive navigation shell (4 tabs: **Today**, **Routines**, **Habits**, **History** — desktop top nav and mobile bottom nav with `>= 44×44px` touch targets and zero horizontal overflow on `390×844`).
  - **Routine Templates View & Builder**: List routines, create/edit/reorder/archive/restore templates with ordered exercises, target sets/reps/load, and `kg`/`lb` units.
  - **One-Handed Mobile Guided Workout Execution**: Step through each exercise in order, view inline **Previous Session** performance for progressive overload, log actual sets/reps/weight (`kg`/`lb`) with large touch targets (`>= 44×44px`), add/remove sets on the fly, submit to record the immutable `Session/Log`, and view the server-computed completion summary + updated `Streak`.
  - **Workout History & Cumulative Volume Trends**: Switch between `kg` and `lb` display units (triggering server-computed values), inspect cumulative volume totals and trend visualization, and expand individual immutable workout logs to inspect recorded sets/reps/load.

### Non-Functional Requirements

- **NFR-1 (Strict API-First Decoupling)**: Zero `kg`/`lb` conversion math, cumulative volume aggregation, previous-session matching, or `Streak` computation may live in React components.
- **NFR-2 (One-Handed Mobile Ergonomics)**: Guided workout execution and routine controls must render with zero horizontal overflow at `390×844`, provide `>= 44×44px` touch targets for all primary interactions (set completion, exercise stepping, numeric inputs, and finish button), and remain clean on desktop (`1280×800`).
- **NFR-3 (Future-Auth Readiness)**: All `routines`, `routine_exercises`, workout completions, and volume queries enforce `actor_id` isolation via FastAPI's `RequestContext` dependency.
- **NFR-4 (Immutable Source of Truth)**: Editing or archiving a `Routine` template never alters previously recorded `Session/Log` entries; completed workouts remain immutable and directly feed Phase 1 `Streak` and Phase 4 `Achievement` evaluation.
- **NFR-5 (Deterministic & Offline-Capable Quality Gates)**: All backend, frontend, OpenAPI sync, Playwright mobile/desktop E2E, and Docker Compose checks run cleanly via `./scripts/check.sh` (`make check`) and `.github/workflows/ci.yml`.

---

## 3. Explicit Out of Scope / Non-Goals

Confirmed boundaries for Phase 2 (aligned with [specs/roadmap.md](../roadmap.md) and [specs/mission.md](../mission.md)):

- **No Book Reading Library or Reading-Specific Flows**: Personal book queues (`Queue`, `Currently Reading`, `Completed`), book CRUD, and book-completion UI are deferred to Phase 3.
- **No `Achievement` Engine or Catalog**: Achievement definitions, unlock evaluation on workout completion, banners, and catalog views are deferred to Phase 4.
- **No Built-In Rest Stopwatch/Audio Timer**: Guided execution focuses strictly on fast, one-handed set/rep/load logging and progressive overload visibility.
- **No Editing or Deleting Completed Workout Sessions**: Completed workouts are strictly immutable `Session/Log` entries.
- **No Authentication, Wearables, AI Coaching, PWA/Offline Sync, or External APIs**: Explicitly out of scope for v1.

---

## 4. Key Decisions & Constraints

Confirmed architectural and domain-modeling decisions for Phase 2:

1. **Routine-to-Habit Linkage**: Every `Routine` links to a `kettlebell`-domain `Habit` via `routines.habit_id` (`ON DELETE RESTRICT`) and carries its own indexed `actor_id`. Ordered exercises live in `routine_exercises` (`ON DELETE CASCADE`, 0-based `position`).
2. **Single Immutable `Session/Log` Source of Truth**: Completed Kettlebell workouts persist directly into `session_logs` (no duplicate workout table) with canonical `quantity = total_volume_kg`, `unit = "kg"`, and structured workout actuals in `payload_json` (`kind = "kettlebell_workout"`, `routine_id`, `routine_name`, `weight_unit`, `total_sets`, `total_reps`, `total_volume_kg`, `total_volume_lb`, `exercises`).
3. **Exact Server-Side `kg`/`lb` Normalization**: All volume math converts `lb` to `kg` using `1 lb = 0.45359237 kg` (`1 kg = 1 / 0.45359237 lb`), allowing seamless mixed-unit sessions and accurate cumulative volume trends in either `kg` or `lb`.
4. **Server-Computed Progressive Overload Context**: `GET /api/v1/routines/{routine_id}` computes and returns `previous_session` (matching the most recent immutable Kettlebell `Session/Log` for that `routine_id`) so the guided execution UI surfaces prior sets/reps/weights inline with zero client-side history scanning.
5. **Template Mutability vs. Log Immutability**: Updating or archiving a `Routine` affects future workouts only; historical `Session/Log` entries snapshot `routine_name` and exercise actuals at completion time so past records stay accurate forever.

---

## 5. Acceptance Criteria

Phase 2 is complete only when all of the following observable criteria are verified:

- **AC-1 (Clean Schema & Reversible Migration `0003`)**: Alembic runs `upgrade head` → `downgrade 0002_core_habits_and_session_logs` → `downgrade base` → `upgrade head` cleanly on an isolated SQLite DB, creating `routines` and `routine_exercises` with FK constraints (`RESTRICT` / `CASCADE`) and indexes intact.
- **AC-2 (Deterministic `kg`/`lb` Volume & Previous-Session Engine)**: Pure unit tests verify exact `kg`/`lb` conversion (`1 lb = 0.45359237 kg`), mixed-unit workout volume summation, zero-weight sets, previous-session extraction, and cumulative volume trend series in both `kg` and `lb`.
- **AC-3 (`Routine` Template API & Isolation)**: `/api/v1/routines` supports CRUD, exercise ordering/reordering, archive/restore, validation (`422` for invalid sets/reps/weights/non-kettlebell habit), `previous_session` inclusion on detail fetch, and strict `RequestContext` `actor_id` isolation (`404`).
- **AC-4 (Immutable Workout Completion & Volume History API)**: `POST /api/v1/routines/{routine_id}/sessions` persists an immutable `Session/Log` (`quantity = total_volume_kg`), updates the parent `Habit`'s `Streak`, blocks archived routines/habits (`409`), rejects mutation/deletion verbs (`405`), and feeds accurate server-computed trends in `GET /api/v1/kettlebell/history` across `kg` and `lb` display units.
- **AC-5 (Zero OpenAPI Contract Drift)**: Re-exporting `frontend/openapi.json` and regenerating `frontend/src/api/schema.d.ts` produces zero diff, and `tsc --noEmit` passes cleanly with all typed Kettlebell client helpers and TanStack Query hooks.
- **AC-6 (Frontend Unit & Component Coverage)**: `Vitest` + React Testing Library tests pass for the Routine builder (create/reorder/edit/archive/restore), Guided Workout execution (step-by-step flow, inline previous-session visibility, `kg`/`lb` actual logging, completion summary), and Workout History & Volume Trends (`kg`/`lb` unit toggle).
- **AC-7 (Launch Success Criterion #1 E2E on Mobile & Desktop)**: Playwright tests pass on both `mobile-chromium` (`390×844`, touch enabled, zero horizontal overflow, `>= 44×44px` controls) and `desktop-chromium` (`1280×800`) executing Define Routine → Guided Workout #1 → Verify Streak & History → Guided Workout #2 (verifying inline previous-session display) → Inspect Cumulative Volume Trends (`kg`/`lb`).
- **AC-8 (Full CI Parity & Manual Mobile Walkthrough)**: `./scripts/check.sh` (`make check`) exits `0` across all lint, typecheck, OpenAPI sync, unit/integration, build, E2E, and Docker gates, GitHub Actions CI passes on the PR, and Launch Success Criterion #1 is manually verified in a mobile browser before squash-merging into `main`.
