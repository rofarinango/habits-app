# Phase 1 Requirements: Extensible Core Habit Engine & API Shell

- **Phase**: Phase 1 — Extensible Core Habit Engine & API Shell
- **Target Release**: `v0.1.0` (First complete functional MVP)
- **Date**: 2026-12-26
- **Branch**: `feat/phase-1-core-habit-engine`
- **Constitution References**: [specs/roadmap.md](../roadmap.md), [specs/mission.md](../mission.md), [specs/tech-stack.md](../tech-stack.md)

---

## 1. Goal & Context

Build the API-first domain core and responsive mobile-first application shell that power the daily habit-building loop—using the canonical domain glossary (`Habit`, `Routine`, `Session/Log`, `Streak`, `Achievement`)—before domain-specific workflows (Kettlebell Routines, Book Reading, and Achievements) are layered on top in Phases 2–4.

### Alignment with Mission & Core Engagement Loop

Phase 1 delivers the foundational data model, deterministic streak engine, and web UI for three stages of the [Core Engagement Loop](../mission.md#3-core-engagement-loop), while leaving clean extension hooks for Stage 3's `Achievement` engine in Phase 4:

1. **Plan / Trigger**: Open the mobile-first **Today** dashboard to see scheduled `Habit` items, current progress, and active `Streak` indicators returned directly by FastAPI.
2. **Execute or Log**: Record an immutable `Session/Log` entry against any active `Habit` with optional numeric quantity, unit, and notes.
3. **Earn & Unlock (Phase 1 Foundation)**: Immediately upon recording a `Session/Log`, the backend deterministically recalculates the `Habit`'s `Streak` from its immutable `Session/Log` history (leaving `Achievement` evaluation cleanly decoupled for Phase 4).
4. **Review**: Inspect reverse-chronological immutable `Session/Log` history and manage active/archived `Habit` definitions.

### Canonical Domain Glossary Usage

- **`Habit`**: First-class domain entity implemented in Phase 1 (CRUD + archive/restore, domain categorization, schedule frequency, optional numeric target/unit, extensible JSON config).
- **`Session/Log`**: First-class immutable, append-only entity implemented in Phase 1 (UTC timestamp, `local_date`, optional quantity/unit/notes, extensible JSON payload). Serves as the sole source of truth for derived metrics.
- **`Streak`**: Server-derived metric implemented in Phase 1 (`current_streak`, `longest_streak`, `completed_today`, `total_sessions`, `last_completed_date`), computed purely on the backend from immutable `Session/Log` records.
- **`Routine`**: Deferred to Phase 2 (no tables, endpoints, or UI created in Phase 1).
- **`Achievement`**: Deferred to Phase 4 (no tables, evaluation rules, or UI created in Phase 1).

---

## 2. In-Scope Requirements

### Functional Requirements

- **FR-1 (Core Domain Schema & Migrations)**: Persist `Habit` (`habits`) and immutable `Session/Log` (`session_logs`) tables in SQLite using SQLAlchemy 2.0 and versioned Alembic migrations (`0002_core_habits_and_session_logs.py`), including an indexed `actor_id` column on both tables scoped from `RequestContext` for future personal authentication readiness.
- **FR-2 (Generic `Habit` Lifecycle API)**: Provide versioned FastAPI endpoints under `/api/v1/habits` supporting:
  - Creating a `Habit` (`POST /api/v1/habits`) with `name`, optional `description`, `domain` (`generic`, `kettlebell`, `reading`), `frequency_type` (`daily` or `weekly_days`), `target_weekdays` (ISO weekdays `1`–`7`, required when `frequency_type == "weekly_days"`), optional positive `target_value` + `unit`, and extensible `config_json`.
  - Listing `Habit` items (`GET /api/v1/habits`) filtered to active habits by default (with optional `include_archived=true`, `domain`, and `as_of_date` query parameters) and including server-computed `Streak` summaries.
  - Retrieving (`GET /api/v1/habits/{habit_id}`) and updating (`PATCH /api/v1/habits/{habit_id}`) a `Habit`'s configuration without altering its `actor_id` or existing `Session/Log` records.
  - Archiving (`POST /api/v1/habits/{habit_id}/archive`) and restoring (`POST /api/v1/habits/{habit_id}/restore`) a `Habit` so historical `Session/Log` entries are never orphaned or destroyed.
- **FR-3 (Immutable `Session/Log` API)**: Provide strictly append-only FastAPI endpoints for recording and reviewing `Session/Log` entries:
  - `POST /api/v1/habits/{habit_id}/sessions`: Append a new `Session/Log` entry (`local_date`, optional non-negative `quantity`, optional `unit`, optional `notes`, optional `payload_json`), persist server-generated UTC `logged_at`, reject logging against archived habits (`409 Conflict`) or missing/other-actor habits (`404 Not Found`), and return the created `Session/Log` alongside the freshly recalculated `Streak`.
  - `GET /api/v1/sessions` and `GET /api/v1/habits/{habit_id}/sessions`: Return reverse-chronological (`local_date DESC, logged_at DESC`) immutable `Session/Log` entries scoped to `RequestContext.actor_id`, supporting `habit_id`, `from_date`, `to_date`, `limit`, and `offset` filters.
  - Strictly enforce immutability at the API layer: expose zero `PUT`, `PATCH`, or `DELETE` endpoints for `Session/Log` records.
- **FR-4 (Deterministic Server-Side `Streak` Engine)**: Compute `Streak` metrics purely server-side from a `Habit`'s schedule and immutable `Session/Log` history relative to an explicit `as_of_date`:
  - **Daily qualification**: If `target_value` is `None`, at least one `Session/Log` on `local_date` qualifies that day. If `target_value` is configured, the sum of `quantity` across all `Session/Log` entries on `local_date` must be `>= target_value`.
  - **Same-day idempotency**: Multiple `Session/Log` entries on the same `local_date` coalesce into a single qualifying day (never inflating streak counts).
  - **`daily` schedule**: Consecutive qualifying calendar days. If `as_of_date` is not yet completed, `current_streak` remains active if `as_of_date - 1 day` qualified; otherwise `current_streak` is `0`.
  - **`weekly_days` schedule**: Consecutive qualifying scheduled weekdays (`1` = Monday through `7` = Sunday). Unscheduled rest days never break a streak; missing any past scheduled weekday resets `current_streak` to `0`.
  - **`longest_streak`**: Historical maximum consecutive qualifying period across the `Habit`'s entire `Session/Log` history, preserved even after `current_streak` resets.
- **FR-5 (Plan/Trigger Dashboard API)**: Provide `GET /api/v1/dashboard` (`?as_of_date=YYYY-MM-DD`) returning today's Plan/Trigger view computed server-side: summary counts (`total_active_habits`, `scheduled_today_count`, `completed_today_count`), active habits annotated with `is_scheduled_today`, `completed_today`, `today_quantity_total`, `streak`, and `latest_session`, plus recent `Session/Log` entries.
- **FR-6 (OpenAPI Contract & Typed Frontend Client)**: Deterministically export FastAPI's updated OpenAPI schema to `frontend/openapi.json`, regenerate `frontend/src/api/schema.d.ts` via `openapi-typescript`, and consume all Phase 1 endpoints exclusively via `openapi-fetch` + TanStack Query.
- **FR-7 (Responsive Mobile-First Application Shell & Views)**: Upgrade the Phase 0 React shell into a responsive multi-view app shell (bottom navigation bar on mobile with `>= 44×44px` touch targets; clean top navigation on desktop `>= 1280px`) providing:
  - **Today (Plan/Trigger Dashboard)**: Displays daily summary, scheduled habits first, server-computed `Streak` badges, and a touch-friendly **Log Session** flow (quick log or modal with optional quantity/notes) that refreshes server-computed streaks immediately.
  - **Habits**: Create, edit, archive, and restore `Habit` items (including `daily` vs `weekly_days` weekday selection and optional target/unit), with toggle to view archived habits.
  - **History**: Reverse-chronological immutable `Session/Log` feed filterable by `Habit`, displaying logged dates, quantities, units, and notes with no edit/delete affordances.
  - Retains a subtle live backend health status indicator consuming `GET /api/v1/health`.

### Non-Functional Requirements

- **NFR-1 (Strict API-First Decoupling)**: Zero `Streak` calculation, daily target aggregation, schedule eligibility logic, or persistence state management may live in React components. The frontend displays server-computed metrics from the generated OpenAPI client only.
- **NFR-2 (Future-Auth Readiness)**: All database queries and mutations filter and stamp `actor_id` from FastAPI's `RequestContext` dependency so personal authentication can be layered in post-`v0.1.0` without schema or endpoint rewrites.
- **NFR-3 (Mobile-First Ergonomics)**: Every Phase 1 view renders with zero horizontal overflow on a `390×844` mobile viewport, uses touch-friendly primary controls (`>= 44×44px`), and stays clean and well-proportioned on desktop viewports (`1280×800` and wider).
- **NFR-4 (Domain Extensibility)**: The core `Habit`, `Session/Log`, and `Streak` services operate generically across `domain` values (`generic`, `kettlebell`, `reading`) and preserve `config_json` / `payload_json` without requiring schema breaking changes in Phases 2–4.
- **NFR-5 (Deterministic & Isolated Testing)**: Every backend test runs against an isolated temporary SQLite database with Alembic migrations applied; every check runs cleanly offline via `./scripts/check.sh` (`make check`) and `.github/workflows/ci.yml`.

---

## 3. Explicit Out of Scope / Non-Goals

Confirmed boundaries for Phase 1 (aligned with [specs/roadmap.md](../roadmap.md) and [specs/mission.md](../mission.md)):

- **No Kettlebell `Routine` Templates or Guided Workout Execution**: Reusable exercise templates, ordered steps, set/rep timers, and `kg`/`lb` workout volume charts are deferred to Phase 2.
- **No Book Library or Reading-Specific Workflows**: Personal book queues (`Queue`, `Currently Reading`, `Completed`), book entities, and book-completion flows are deferred to Phase 3.
- **No `Achievement` Engine or Catalog**: Achievement definitions, evaluation rules, unlock banners, and catalog views are deferred to Phase 4.
- **No Navigation Placeholders for Future Phases**: Navigation includes only functional Phase 1 destinations (**Today**, **Habits**, **History**)—no dead/stub tabs for Routines, Reading, or Achievements.
- **No `Session/Log` Editing, Soft-Voiding, or Deletion**: `Session/Log` records are strictly append-only and immutable in Phase 1.
- **No Authentication, PWA/Offline Sync, Social Features, or External APIs**: Explicitly out of scope for v1.

---

## 4. Key Decisions & Constraints

Confirmed architectural and domain-modeling decisions for Phase 1:

1. **Single-User `actor_id` Boundary**: Both `habits` and `session_logs` include a non-null indexed `actor_id` column populated exclusively from `RequestContext.actor_id`. All read and write queries scope by `actor_id`, verified via `app.dependency_overrides` tests.
2. **Extensible `Habit` Model**: Habits store `domain` (`generic` | `kettlebell` | `reading`), `frequency_type` (`daily` | `weekly_days`), `target_weekdays` (ISO `1..7`), optional `target_value` + `unit`, and `config_json` (`dict[str, Any]`). Lifecycle transitions use `is_archived` (archive/restore) with `ON DELETE RESTRICT` on `session_logs.habit_id`.
3. **Strictly Append-Only `Session/Log` Entries**: Each `Session/Log` records server-generated UTC `logged_at`, explicit client/server `local_date` (`YYYY-MM-DD`) for timezone-safe daily streak alignment, optional `quantity`/`unit`/`notes`, and extensible `payload_json` (`dict[str, Any]`). No update or delete endpoints exist.
4. **Pure Server-Side `Streak` Derivation**: `Streak` metrics are never persisted as mutable counters; they are deterministically derived on demand from `Session/Log` rows by a pure Python service (`backend/app/services/streak.py`) so historical truth and derived metrics can never diverge.
5. **Timezone-Safe Local Dates**: The frontend passes the user's local calendar date (`YYYY-MM-DD`) as `as_of_date` on dashboard/habit queries and as `local_date` when logging sessions (defaulting server-side to UTC today if omitted by API clients).

---

## 5. Acceptance Criteria

Phase 1 is complete only when all of the following observable criteria are verified:

- **AC-1 (Clean Schema & Reversible Migrations)**: Alembic cleanly runs `upgrade head` → `downgrade base` → `upgrade head` on an isolated SQLite database, creating `habits` and `session_logs` with foreign-key constraints and indexes intact.
- **AC-2 (Generic `Habit` Lifecycle & Isolation)**: `POST`/`GET`/`PATCH`/`archive`/`restore` endpoints under `/api/v1/habits` validate inputs via Pydantic v2, enforce `actor_id` scoping via `RequestContext`, and preserve archived habits' `Session/Log` history.
- **AC-3 (Strictly Immutable `Session/Log` API)**: `POST /api/v1/habits/{habit_id}/sessions` persists immutable entries with UTC `logged_at` and `local_date`, returns updated `Streak` metrics, blocks logging to archived habits (`409`), exposes reverse-chronological history via `GET /api/v1/sessions`, and rejects mutation/deletion verbs (`405`).
- **AC-4 (Deterministic Server-Side `Streak` Accuracy)**: Unit and API tests verify `current_streak`, `longest_streak`, `completed_today`, and `total_sessions` across consecutive days, missed-day breaks, same-day duplicate logs, `target_value` daily summation, `weekly_days` rest days, and multiple `domain` categories with zero streak math in React.
- **AC-5 (Zero OpenAPI Contract Drift)**: Re-exporting `frontend/openapi.json` and regenerating `frontend/src/api/schema.d.ts` produces zero diff, and `tsc --noEmit` passes cleanly against the updated `openapi-fetch` client and TanStack Query hooks.
- **AC-6 (Frontend Unit & Component Coverage)**: `Vitest` + React Testing Library tests pass for Today Dashboard (loading/empty/error/quick-log), Habits management (create/edit/archive/restore), History filtering, and typed API client error handling.
- **AC-7 (Mobile & Desktop E2E Vertical Slice)**: Playwright tests pass on both `mobile-chromium` (`390×844`, touch enabled, zero horizontal overflow, `>= 44×44px` controls) and `desktop-chromium` (`1280×800`) executing the complete Create Habit → Log Session → Verify Streak → Review History → Archive Habit user journey against live FastAPI + SQLite + React.
- **AC-8 (Full CI Parity & Manual Mobile Walkthrough)**: `./scripts/check.sh` (`make check`) exits `0` across all lint, typecheck, OpenAPI sync, unit/integration, build, E2E, and Docker gates, GitHub Actions CI passes on the PR, and the running Docker Compose stack passes a manual desktop & mobile-browser walkthrough before squash-merge into `main`.
