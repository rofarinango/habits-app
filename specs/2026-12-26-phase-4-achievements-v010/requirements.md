# Phase 4 Requirements: Pillar 3 — Achievement Engine & `v0.1.0` Launch Readiness

- **Phase**: Phase 4 — Pillar 3: Achievement Engine & `v0.1.0` Launch Readiness
- **Target Release**: **`v0.1.0`** (First complete functional MVP)
- **Date**: 2026-12-26
- **Branch**: `feat/phase-4-achievements-v010`
- **Constitution References**: [specs/roadmap.md](../roadmap.md), [specs/mission.md](../mission.md), [specs/tech-stack.md](../tech-stack.md)

---

## 1. Goal & Context

Complete the third and final MVP pillar—**Pillar 3: Deterministic Steam-Like Achievement Engine**—and verify every **`v0.1.0` Launch Success Criterion** from [specs/mission.md](../mission.md#7-success-criteria-v1-launch):

1. **End-to-End Kettlebell Workflow** (Phase 2 — maintained and connected to automatic Achievement unlocks).
2. **End-to-End Reading Workflow** (Phase 3 — maintained and connected to automatic Achievement unlocks).
3. **Automated Achievement Unlocks**: Completing sessions and books automatically evaluates and permanently unlocks achievements across all three categories (**Consistency / Streaks**, **Cumulative Volume**, and **Discrete Milestones**) with persisted unlock timestamps and immediate UI feedback—never manually checked off by the user.
4. **Domain Extensibility**: A new simple habit type (e.g., `"Hydration"` or `"Meditation"` with custom `config_json`, target, and unit) can be tracked using the core `Habit` engine and automatically earns streaks and achievements without modifying the streak or achievement engine architecture.
5. **Client-Server Decoupling**: All core operations—session logging, history, streaks, volume trends, reading progress, and deterministic achievement evaluation—live behind FastAPI's OpenAPI contract with zero domain math in React components.

### Alignment with Mission & Core Engagement Loop

1. **Plan / Trigger**: Open **Today** to see scheduled habits, active books, and a live **Achievements** summary card (`unlocked / total` and recent unlocks) alongside a 1-tap header **Trophy** button accessible from every screen.
2. **Execute or Log**: Complete a generic habit session, a guided Kettlebell workout, a reading session, or finish a book.
3. **Earn & Unlock**: The backend synchronously evaluates the canonical Achievement catalog against the actor's immutable `Session/Log` and `Book` records, persists any newly earned `achievement_unlocks` rows with UTC timestamps, and returns `newly_unlocked_achievements` in the mutation response—triggering immediate celebratory unlock feedback in the UI.
4. **Review**: Open the **Achievements** catalog view to filter achievements (`All`, `Unlocked`, `In Progress`, `Locked` and by category `Streaks`, `Volume`, `Milestones`), switch Kettlebell volume thresholds between `kg` and `lb` (server-computed), and inspect exact unlock timestamps and live progress bars.

### Canonical Domain Glossary Usage

- **`Habit`**, **`Routine`**, **`Session/Log`**, **`Streak`**: Existing Phase 1–3 entities serving as the immutable source of truth.
- **`Achievement`**: First-class Phase 4 domain concept—a permanent, system-evaluated badge or milestone with deterministic states (`locked`, `in_progress`, `unlocked`), server-computed progress toward its threshold, and a persisted `unlocked_at` timestamp in `achievement_unlocks`.

---

## 2. In-Scope Requirements

### Functional Requirements

- **FR-1 (`AchievementUnlock` Schema & Reversible Migration `0005`)**: Persist `AchievementUnlock` (`achievement_unlocks` table) in SQLite via SQLAlchemy 2.0 and reversible Alembic migration `0005_achievement_unlocks.py` chained off `0004_reading_books`. Columns: `id` (UUID PK), `actor_id` (indexed `String(64)`), `achievement_key` (`String(64)`), `unlocked_at` (UTC `DateTime`), `trigger_session_id` (nullable FK → `session_logs.id`, `ON DELETE SET NULL`), unique constraint `uq_achievement_unlocks_actor_key (actor_id, achievement_key)`, and index `ix_achievement_unlocks_actor_unlocked (actor_id, unlocked_at)`.
- **FR-2 (Canonical 14-Achievement Catalog & Pure Deterministic Evaluation Engine)**: Implement a code-defined canonical catalog (`backend/app/services/achievements_catalog.py`) and pure evaluation engine (`backend/app/services/achievement_engine.py`, zero DB/HTTP dependencies) spanning all three mission categories with both Day-1 attainable unlocks and long-term mastery tiers:
  - **Discrete Milestones (`milestone`, 5)**:
    - `first_session` (*First Step*: 1 session logged on any Habit)
    - `ten_sessions` (*Building Momentum*: 10 total Habit sessions)
    - `first_kettlebell_workout` (*Iron Debut*: 1 guided Kettlebell workout completed)
    - `first_book_completed` (*Cover to Cover*: 1 book finished)
    - `five_books_completed` (*Well Read*: 5 books finished)
  - **Consistency / Streaks (`streak`, 4)** — evaluated against the actor's best `longest_streak` across all habits (including archived habits' historical streaks):
    - `streak_1d` (*Spark*: 1-day streak on any Habit)
    - `streak_7d` (*Week Warrior*: 7-day streak on any Habit)
    - `streak_30d` (*Monthly Momentum*: 30-day streak on any Habit)
    - `streak_100d` (*Centurion*: 100-day streak on any Habit)
  - **Cumulative Volume (`volume`, 5)**:
    - `kb_volume_500kg` (*First Half-Ton*: 500 kg Kettlebell cumulative volume)
    - `kb_volume_10000kg` (*Iron Titan*: 10,000 kg Kettlebell cumulative volume)
    - `kb_volume_50000kg` (*Heavyweight*: 50,000 kg Kettlebell cumulative volume)
    - `reading_pages_100` (*Chapter Club*: 100 cumulative pages read)
    - `reading_pages_1000` (*Thousand Pages*: 1,000 cumulative pages read)
  - **Permanent Steam-Like Unlock Semantics**: Once an `achievement_key` exists in `achievement_unlocks` for an actor, its status is permanently `"unlocked"` with its original `unlocked_at` timestamp (even if a streak later resets or a book is reopened), and `percent_complete` is `100.0`. Otherwise, `status` is `"in_progress"` if `current_value > 0` and `"locked"` if `current_value == 0`.
- **FR-3 (Read-Only Achievements Catalog API)**: Provide `GET /api/v1/achievements` (`?category=streak|volume|milestone&status=locked|in_progress|unlocked&display_unit=kg|lb`) scoped by `RequestContext.actor_id`, returning `total_count`, `unlocked_count`, `in_progress_count`, `locked_count`, `display_unit`, and `items: list[AchievementResponse]`. For Kettlebell volume achievements, convert `current_value` and `target_value` server-side into `display_unit` (`kg` or `lb` using `LB_TO_KG = 0.45359237`). Expose **zero** `POST`, `PUT`, `PATCH`, or `DELETE` endpoints on `/api/v1/achievements` so achievements can never be manually checked off or altered.
- **FR-4 (Synchronous Evaluation & Immediate Unlock Responses Across All Execution Endpoints)**:
  - Automatically invoke `evaluate_and_persist_achievements(db, actor_id=..., trigger_session_id=...)` upon:
    - `POST /api/v1/habits/{habit_id}/sessions` (`SessionLogCreatedResponse.newly_unlocked_achievements`)
    - `POST /api/v1/routines/{routine_id}/sessions` (`RoutineSessionCreatedResponse.newly_unlocked_achievements`)
    - `POST /api/v1/books/{book_id}/sessions` (`ReadingSessionCreatedResponse.newly_unlocked_achievements`)
    - `POST /api/v1/books/{book_id}/status` when transitioning to `"completed"` (`BookStatusResponse.newly_unlocked_achievements`, subclassing `BookResponse` for full backwards compatibility)
  - Extend `GET /api/v1/dashboard` (`DashboardResponse`) with `achievements_summary: DashboardAchievementsSummary` (`total_count`, `unlocked_count`, `recent_unlocks: list[AchievementResponse]`).
- **FR-5 (Domain Extensibility Verification)**: Keep `HabitDomain` clean (`"generic" | "kettlebell" | "reading"`) with extensible `config_json`, `target_value`, and `unit`, and prove via dedicated automated integration and E2E tests that tracking a brand-new simple habit type (e.g., `"Daily Hydration"` or `"Morning Meditation"` with custom `config_json`) automatically computes streaks, updates Today & History, and unlocks streak & milestone Achievements with zero changes to the streak or achievement engines.
- **FR-6 (OpenAPI Contract & Typed Frontend API Layer)**: Deterministically export FastAPI's updated OpenAPI schema (`frontend/openapi.json`), regenerate `frontend/src/api/schema.d.ts`, add typed `fetchAchievements` + `useAchievementsQuery`, and invalidate `achievementsAll` alongside all 7 existing domain query keys in `invalidateHabitDomainQueries`.
- **FR-7 (Header Trophy Navigation, Achievements Catalog UI, Today Summary & Immediate Unlock Banner/Toast)**:
  - Add a 1-tap **Achievements** Trophy button (`>= 44×44px`, showing live `unlocked / total` badge) in the top header bar across mobile and desktop while keeping the mobile bottom nav clean at 5 tabs (`Today`, `Routines`, `Reading`, `Habits`, `History`).
  - Build `AchievementsView`: summary counters (`Unlocked`, `In Progress`, `Locked`), category filter (`All`, `Streaks`, `Volume`, `Milestones`), status filter (`All`, `Unlocked`, `In Progress`, `Locked`), `kg` / `lb` display unit toggle (server-fetched), and accessible Achievement cards showing title, description, status badge, progress bar (`current_value / target_value unit`), and persisted unlock date/timestamp—with zero manual unlock buttons.
  - Add a compact **Achievements** summary card to `TodayDashboard` showing `unlocked / total`, recent unlocked badges, and a button to open the full catalog.
  - Display immediate, accessible (`role="status"` / `aria-live="polite"`) **Achievement Unlocked** celebration banners/toasts whenever `newly_unlocked_achievements` is non-empty across **Today** (generic habit + reading quick-log), **Guided Workout Complete** (Kettlebell), and **Reading** (session log + Mark Completed), with a quick button to view **Achievements**.

### Non-Functional Requirements

- **NFR-1 (Strict API-First Decoupling)**: Zero achievement threshold evaluation, progress math, `kg`/`lb` conversion, or unlock-state logic may live in React components.
- **NFR-2 (Mobile-First Ergonomics)**: Header Trophy button, 5-tab bottom bar, Achievements catalog filters/cards, Today summary card, and unlock toast/banners must render with zero horizontal overflow at `390×844` and `>= 44×44px` touch targets, while staying clean on desktop (`1280×800`).
- **NFR-3 (Future-Auth Readiness)**: All `achievement_unlocks` rows, catalog queries, evaluation triggers, and dashboard achievement summaries enforce `actor_id` isolation via FastAPI's `RequestContext`.
- **NFR-4 (Deterministic & Permanent Source of Truth)**: Achievement evaluation is idempotent (re-evaluating never duplicates `achievement_unlocks` rows or overwrites original `unlocked_at` timestamps) and strictly system-driven (zero manual unlock endpoints).
- **NFR-5 (`v0.1.0` Release Readiness & Full CI Parity)**: All backend, frontend, OpenAPI sync, multi-viewport Playwright E2E, and Docker Compose checks run cleanly via `./scripts/check.sh` (`make check`) and `.github/workflows/ci.yml`, preparing the repository to tag **`v0.1.0`** on `main` after PR squash-merge.

---

## 3. Explicit Out of Scope / Non-Goals

Confirmed boundaries for Phase 4 / `v0.1.0` (aligned with [specs/roadmap.md](../roadmap.md) and [specs/mission.md](../mission.md)):

- **No Manual Achievement Unlocking or User-Defined Custom Achievement Rules**: Achievements are strictly system-defined and deterministically evaluated from recorded `Session/Log` data.
- **No Social Leaderboards, Sharing Cards, or Multi-User Comparisons**: Single-user personal experience only.
- **No Push Notifications or Sound Effects**: Unlock feedback is delivered cleanly in-app via accessible celebratory banners/toasts.
- **No Authentication, Cloud Deployment, External APIs, Wearables, AI Coaching, or PWA/Offline Sync**: Deferred to Post-`v0.1.0`.

---

## 4. Key Decisions & Constraints

Confirmed architectural and domain-modeling decisions for Phase 4:

1. **Code-Defined Canonical Catalog + Persisted `achievement_unlocks` Table**: Achievement definitions live in typed Python (`achievements_catalog.py`) for deterministic versioning, zero seed-migration drift, and easy extensibility; only earned unlocks (`actor_id`, `achievement_key`, `unlocked_at`, `trigger_session_id`) are persisted in SQLite (`0005_achievement_unlocks.py`).
2. **Synchronous Evaluation & Mutation Feedback**: Achievement evaluation runs synchronously inside the same backend request after committing a `Session/Log` or completing a `Book`, returning `newly_unlocked_achievements` directly on the API response so the web UI (and any future mobile client) displays instant unlock feedback without polling.
3. **Backwards-Compatible Response Extensions**: `newly_unlocked_achievements` is added to `SessionLogCreatedResponse`, `RoutineSessionCreatedResponse`, `ReadingSessionCreatedResponse`, and a subclass `BookStatusResponse(BookResponse)`, keeping all existing Phase 1–3 response fields intact.
4. **Header Trophy + Today Summary Placement**: Keeps the mobile bottom bar at 5 comfortable tabs (`390×844`) while making the Achievements catalog 1 tap away from any screen via the header Trophy button and surfacing live progress on Today.
5. **Release Tagging Discipline**: Do **not** tag `v0.1.0` on a feature branch—tag `v0.1.0` on `main` only after Phase 4's PR passes CI, manual walkthrough of all 5 launch criteria succeeds, and the PR is squash-merged into `main`.

---

## 5. Acceptance Criteria

Phase 4 (and **`v0.1.0`**) is complete only when all of the following observable criteria are verified:

- **AC-1 (Clean Schema & Reversible Migration `0005`)**: Alembic runs `upgrade head` → `downgrade 0004_reading_books` → `downgrade base` → `upgrade head` cleanly on an isolated SQLite DB, creating `achievement_unlocks` with unique `(actor_id, achievement_key)` and FK (`ON DELETE SET NULL` to `session_logs.id`).
- **AC-2 (Deterministic Pure Achievement Engine)**: Pure unit tests verify all 14 canonical achievements across `streak`, `volume` (`kg` and `lb`), and `milestone` categories, `locked` / `in_progress` / `unlocked` transitions, permanent unlock preservation when streaks later reset, and idempotency.
- **AC-3 (Read-Only Achievements API & Isolation)**: `GET /api/v1/achievements` returns full catalog metrics, supports `category`, `status`, and `display_unit=kg|lb` filtering/conversion, rejects `POST`/`PUT`/`PATCH`/`DELETE` with `405 Method Not Allowed`, and enforces strict `RequestContext` `actor_id` isolation.
- **AC-4 (Automatic Trigger Evaluation & Domain Extensibility)**: Logging generic habit sessions, Kettlebell workouts, reading sessions, and completing books synchronously evaluates and returns `newly_unlocked_achievements` across all 3 categories with persisted `unlocked_at` timestamps; `GET /api/v1/dashboard` returns accurate `achievements_summary`; and tracking a brand-new habit type (`config_json` metadata) earns streaks and achievements with zero engine modifications.
- **AC-5 (Zero OpenAPI Contract Drift)**: Re-exporting `frontend/openapi.json` and regenerating `frontend/src/api/schema.d.ts` produces zero diff, and `tsc --noEmit` passes cleanly with typed Achievement client helpers and TanStack Query hooks.
- **AC-6 (Frontend Unit & Component Coverage)**: `Vitest` + React Testing Library tests pass for the header Trophy navigation, `AchievementsView` (category/status filters, `kg`/`lb` toggle, zero manual-unlock buttons), `TodayDashboard` summary card, and immediate `AchievementUnlockBanner` feedback across Today, Guided Workout Complete, and Reading.
- **AC-7 (All 5 Launch Criteria Verified in Mobile & Desktop E2E)**: Playwright tests pass on both `mobile-chromium` (`390×844` touch, zero horizontal overflow, `>= 44×44px` controls) and `desktop-chromium` (`1280×800`) proving automatic unlocks across all 3 categories (streak, volume, milestone), immediate unlock toast/banner display, persisted timestamps in the Achievements catalog, and domain extensibility with a brand-new habit type.
- **AC-8 (Full CI Parity, Manual 5-Criterion Walkthrough & `v0.1.0` Tag)**: `./scripts/check.sh` (`make check`) exits `0` across all lint, typecheck, OpenAPI sync, unit/integration, build, E2E, and Docker (`0005`) gates, GitHub Actions CI passes on the PR, all 5 Launch Success Criteria are manually verified on mobile and desktop browsers, PR is squash-merged into `main`, and **`v0.1.0`** is tagged on `main`.
