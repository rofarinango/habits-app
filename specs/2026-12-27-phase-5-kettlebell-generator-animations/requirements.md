# Phase 5 Requirements: Duration-Based Daily Kettlebell Generator & Guided Exercise Animations

- **Phase**: Phase 5 — Duration-Based Daily Kettlebell Generator & Guided Exercise Animations
- **Target Release**: `v0.2.0` (Guided Kettlebell Workouts & Crimson & Graphite UI Redesign)
- **Date**: 2026-12-27
- **Branch**: `feat/phase-5-kettlebell-generator-animations`
- **Constitution References**: [specs/roadmap.md](../roadmap.md), [specs/mission.md](../mission.md), [specs/tech-stack.md](../tech-stack.md)
- **Feedback Source**: [specs/vision0.2/v01feedback.md](../vision0.2/v01feedback.md)

---

## 1. Goal & Context

Enhance **Pillar 1: Structured Routines (Kettlebell Training)** so the user no longer has to design every workout from scratch or guess proper exercise form. In Phase 5, the user inputs a desired workout duration in minutes (`5`–`60` min), receives a deterministic, pre-made daily Kettlebell workout generated on the backend API, executes it with inline self-hosted **SVG + CSS keyframe** guided exercise form animations (also surfaced on matching exercises inside custom `Routine` templates), and logs the completed workout as an immutable `Session/Log` that automatically updates `Streak` metrics, `kg`/`lb` cumulative volume trends, `Today` workout minutes, and `Achievement` unlocks.

This phase fulfills **`v0.2.0` Release Criteria #1 and #2** in [specs/mission.md](../mission.md#v020-release-criteria) while laying clean, token-ready UI foundations for Phase 6's full Crimson & Graphite workspace redesign.

### Alignment with Mission & Core Engagement Loop

1. **Plan / Trigger**: Open `Routines` → **Daily Workout**, pick or enter a target workout duration (`5`–`60` min, default `15` min) and preferred weight unit (`kg` / `lb`), and preview today's deterministically generated Kettlebell workout (or save it as a reusable `Routine` template).
2. **Execute or Log**: Launch guided execution directly from the generated daily workout (or any custom `Routine` template), view an inline looping SVG + CSS form diagram with concise cues and a manual Pause/Play toggle for each curated exercise, and record actual sets, reps, weights (`kg`/`lb`), and workout duration.
3. **Earn & Unlock**: Submitting the completed workout appends an immutable `Session/Log` row linked to the user's Kettlebell `Habit`, immediately recalculating `Streak`, updating cumulative volume trends, incrementing today's logged workout minutes, and triggering deterministic `Achievement` evaluation.
4. **Review**: Inspect completed daily and custom Kettlebell workouts—including recorded `duration_minutes` and `kg`/`lb` volume—in `Workout History`, `Today`, and unified `History`.

### Canonical Domain Glossary Usage

All specifications, data models, API contracts, and code use the canonical glossary verbatim (while user-facing UI copy remains plain habit-tracking language under the Copy & Visual Hygiene principle):

- **`Habit`**: Existing actor-scoped entity; generated daily workouts log against an active `kettlebell`-domain `Habit`.
- **`Routine`**: Existing reusable template entity (`routines` + `routine_exercises`); extended with optional nullable `animation_key` on `routine_exercises` so custom templates link explicitly (or via server-side name matching) to curated animations, and users can optionally save a generated daily workout as a `Routine`.
- **`Session/Log`**: Existing immutable, append-only source of truth (`session_logs`); completed daily and custom Kettlebell workouts both append immutable `Session/Log` rows (`kind = "kettlebell_workout"`, canonical `quantity = total_volume_kg`, `unit = "kg"`, enriched with `source` and `duration_minutes` in `payload_json`).
- **`Streak`**: Existing server-derived metric; automatically recalculated upon completing a generated daily workout with zero duplicated streak logic.
- **`Achievement`**: Existing deterministic unlock engine; automatically evaluated on daily workout completion across streak, cumulative volume, and discrete milestone rules.

---

## 2. In-Scope Requirements

### Functional Requirements

- **FR-1 (Curated Kettlebell Exercise Catalog & `animation_key` Schema)**:
  - Define a canonical backend catalog of **8 curated Kettlebell exercises** (`two_hand_swing`, `goblet_squat`, `turkish_get_up`, `kettlebell_clean`, `overhead_press`, `kettlebell_snatch`, `kettlebell_row`, `kettlebell_deadlift`), each specifying `animation_key`, display `name`, movement pattern, default load (`kg` and `lb`), rep/set pacing metadata, and 2–3 concise form cues.
  - Expose read-only `GET /api/v1/kettlebell/exercises` returning the curated catalog.
  - Add nullable `animation_key` (`String(64)`) to `routine_exercises` via reversible Alembic migration `0006_routine_exercise_animation_key.py`.
  - Accept optional `animation_key` on `RoutineExerciseInput` (`POST /api/v1/routines`, `PATCH /api/v1/routines/{id}`), validating non-null values against the curated catalog (`422` if unknown).
  - Resolve `animation_key` on `RoutineExerciseResponse` using the stored `animation_key` when present, or a deterministic server-side case-insensitive name/alias matcher fallback for existing custom routines so matching exercises automatically display animations.
- **FR-2 (Deterministic Duration-Based Daily Kettlebell Routine Generator API)**:
  - Implement a pure, deterministic backend generator service (`backend/app/services/kettlebell_generator.py`) with **zero AI/LLM calls, zero randomness, and zero external APIs**.
  - Expose `GET /api/v1/kettlebell/daily-workout` accepting:
    - `duration_minutes`: integer in `[5, 60]` (default `15`; returns `422` outside bounds).
    - `local_date`: optional `YYYY-MM-DD` (defaults to UTC today).
    - `weight_unit`: `kg` | `lb` (default `kg`).
  - Deterministically rotate daily training focus by `local_date` (e.g., Hinge & Power, Full-Body Strength, Grind & Press, Conditioning) across the 8 curated exercises and scale exercise count (2–5 exercises) and target sets/reps to fit `duration_minutes`.
  - Return a structured response containing deterministic `workout_key`, `local_date`, `duration_minutes`, `focus_title`, `description`, `weight_unit`, and ordered exercises (each with `name`, `animation_key`, `form_cues`, `target_sets`, `target_reps`, `target_weight`, `weight_unit`, and `estimated_minutes`).
- **FR-3 (Immutable Daily Workout Session Completion & Duration Persistence)**:
  - Expose append-only `POST /api/v1/kettlebell/daily-workout/sessions` (`201 Created`; zero `PUT`/`PATCH`/`DELETE` verbs):
    - Accepts `habit_id` (must reference an active, actor-owned `kettlebell`-domain `Habit`; returns `404` if missing/other-actor, `409` if archived, `422` if non-kettlebell), `duration_minutes` (`[1, 240]`), `workout_name`, optional `workout_key`, optional `local_date`, optional `notes`, and performed `exercises` with sets (`reps >= 1`, `weight >= 0`, `weight_unit` in `{"kg", "lb"}`).
    - Computes exact `kg`/`lb` totals via `compute_workout_totals`, appends an immutable `Session/Log` row (`quantity = total_volume_kg`, `unit = "kg"`, `payload_json` with `kind = "kettlebell_workout"`, `source = "daily_generated"`, `routine_id = null`, `duration_minutes`, `workout_key`, and full performed exercise/set breakdown), recalculates `Streak`, evaluates & persists `Achievement` unlocks, and returns `RoutineSessionCreatedResponse`.
  - Extend `RoutineSessionCreate` (`POST /api/v1/routines/{routine_id}/sessions`) with optional `duration_minutes: int | None` (`[1, 240]`) persisted in `payload_json` (`source = "routine"`) without breaking existing callers.
- **FR-4 (Kettlebell History & `Today` Workout Minutes Surface)**:
  - Include `duration_minutes: int | None` and `source: Literal["routine", "daily_generated"]` in `KettlebellWorkoutSummaryResponse` (`GET /api/v1/kettlebell/history`), preserving exact backward compatibility with Phase 2 cumulative volume trends and Phase 4 achievement volume/count queries.
  - Surface server-computed `today_workout_minutes` on the `Today` dashboard response (`GET /api/v1/dashboard`) by summing `duration_minutes` from today's Kettlebell `Session/Log` entries (`0` when none recorded).
- **FR-5 (OpenAPI Contract Sync & Typed Frontend API Layer)**:
  - Re-export `frontend/openapi.json` and regenerate `frontend/src/api/schema.d.ts` with zero drift.
  - Expose typed client functions and TanStack Query hooks (`useKettlebellExerciseCatalogQuery`, `useDailyKettlebellWorkoutQuery`, `useCompleteDailyWorkoutSessionMutation`) with automatic cache invalidation across `kettlebellHistory`, `dashboard`, `habits`, `sessions`, and `achievements`.
- **FR-6 (Self-Hosted SVG + CSS Keyframe Guided Exercise Animations)**:
  - Bundle self-hosted, pure **SVG + CSS keyframe** animations for all 8 curated `animation_key` values in the frontend (zero third-party animation players, zero external CDNs/URLs, zero decorative emojis).
  - Style SVG paths and keyframes using semantic CSS variables / `currentColor` so Phase 6's Crimson & Graphite theme applies cleanly with minimal rework.
  - Display each animation inline inside guided workout execution paired with 2–3 concise form cues from the backend metadata and a `>= 44×44px` manual **Pause / Play** button (`aria-pressed`).
  - Automatically detect and honor `prefers-reduced-motion: reduce` by rendering a clear static keyframe diagram (with a concise calm reduced-motion label) rather than continuous motion.
  - Gracefully omit the animation panel when a custom exercise has `animation_key = null` (no broken image or placeholder box).
- **FR-7 (Daily Workout Generator UI & Optional "Save as Routine")**:
  - Add a **Daily Workout** section/tab to `RoutinesView` alongside existing **Templates** and **Workout History**:
    - Duration input (`5`–`60` min numeric input with inline validation) plus one-tap presets (`10`, `15`, `20`, `30`, `45 min`, default `15 min`), `kg`/`lb` unit toggle, and Kettlebell `Habit` selector (with clear empty-habit prompt if no active Kettlebell habit exists).
    - Deterministic workout preview showing daily focus, estimated duration, ordered exercises, targets, and animation readiness.
    - Primary **Start Guided Workout** CTA launching `GuidedWorkoutSession` directly for the generated daily workout, plus an optional **Save as Routine** button creating a reusable `Routine` via `POST /api/v1/routines` (preserving `animation_key` on each exercise).
- **FR-8 (Unified Guided Execution, Custom Routine Catalog Picker & History Display)**:
  - Support both generated daily workouts and saved custom `Routine` templates in `GuidedWorkoutSession`, rendering inline `KettlebellExerciseAnimation` for every exercise with a resolved `animation_key` and allowing optional duration entry on custom routines.
  - Enhance `RoutineFormDialog` so users can optionally pick a curated Kettlebell exercise (binding its `animation_key`) or type any custom exercise name.
  - Display recorded `duration_minutes` and source badge (`Daily Workout` vs custom routine name) in `KettlebellHistoryPanel`, and surface `today_workout_minutes` on `TodayDashboard`.

### Non-Functional Requirements

- **NFR-1 (Strict API-First Decoupling)**: All daily workout generation logic, duration scaling, daily focus rotation, curated catalog definitions, exercise name-to-`animation_key` matching, `kg`/`lb` volume math, `Streak` computation, and `today_workout_minutes` aggregation live exclusively in FastAPI backend services—never duplicated in React components.
- **NFR-2 (Zero AI/LLM & Zero External Dependencies)**: Daily routine generation is 100% deterministic and rule-based; exercise animations are 100% self-hosted SVG + CSS assets bundled in the repository.
- **NFR-3 (Phase 5 UI Boundary & Copy Hygiene)**: Build Phase 5 UI cleanly on the existing Phase 1–4 shell (keeping CSS token-ready for Phase 6's Crimson & Graphite redesign) while strictly enforcing Phase 5 copy and accessibility standards: zero backend jargon (`"immutable Session/Log history"`), zero RPG/gaming terminology, zero decorative emojis, no exclamation marks in empty states, full keyboard navigation, and `prefers-reduced-motion` compliance.
- **NFR-4 (Responsive Mobile & Desktop Ergonomics)**: Zero horizontal overflow on `390×844` mobile viewports, `>= 44×44px` touch targets on duration presets, Pause/Play toggle, set check-ins, and finish buttons, and clean multi-column presentation on `1280×800` desktop viewports.
- **NFR-5 (Future-Auth Readiness & Log Immutability)**: All new endpoints enforce `RequestContext.actor_id` isolation; completed daily workouts are strictly immutable `Session/Log` entries.

---

## 3. Explicit Out of Scope / Non-Goals

Confirmed exclusions for Phase 5 (aligned with [specs/roadmap.md](../roadmap.md) and [specs/mission.md](../mission.md)):

- **No Full Crimson & Graphite Workspace Redesign**: Semantic dark theme tokens, `48px` top chrome, left `Active Habits` library rail, redesigned 2-column `Today` workspace, and `32px` bottom status bar belong exclusively to **Phase 6**.
- **No AI/LLM Workout Generation or Automated Form Analysis**: Strictly banned by constitution non-goals.
- **No Built-In Rest/Interval Audio Stopwatch or Countdown Timer**: Guided execution focuses strictly on inline form animations, form cues, Pause/Play control, and set/rep/load logging.
- **No Third-Party Animation Libraries or External Media CDNs**: No Lottie player, external GIF/video hosts, or external exercise APIs.
- **No Editing or Deleting Completed Workout Sessions**: Completed daily and custom workouts remain strictly immutable `Session/Log` entries.
- **No Authentication, Wearables, PWA/Offline Sync, or New Habit Domains**: Out of scope for `v0.2.0`.

---

## 4. Key Decisions & Constraints

Confirmed decisions governing Phase 5:

1. **On-Demand Deterministic Daily Workout + Direct Session Logging**: Generated daily workouts are computed on demand via `GET /api/v1/kettlebell/daily-workout` (avoiding clutter in `routines`), logged directly via append-only `POST /api/v1/kettlebell/daily-workout/sessions` into `session_logs`, and optionally persisted to `routines` only when the user clicks **Save as Routine**.
2. **Duration Bounds & Rotation**: Generator accepts `5`–`60` minutes (default `15` min, quick presets `10`, `15`, `20`, `30`, `45 min` + free numeric input) and rotates deterministically by `local_date` across **8 curated Kettlebell exercises**.
3. **Custom Routine Animation Linking (Hybrid Column + Fallback)**: Reversible Alembic migration `0006_routine_exercise_animation_key.py` adds nullable `animation_key` to `routine_exercises`, `GET /api/v1/kettlebell/exercises` exposes the curated catalog for optional selection in the Routine builder, and server-side name-matching provides automatic fallback for existing/free-text custom exercises.
4. **Guided Animation Rendering & UX**: Self-hosted inline **SVG + CSS keyframe** diagrams per exercise with 2–3 concise form cues, manual **Pause / Play** toggle, automatic `prefers-reduced-motion: reduce` static fallback, and no audio/stopwatch timer.
5. **Duration Persistence Without Breaking `v0.1.0` Contracts**: `duration_minutes` and `source` (`"routine"` | `"daily_generated"`) are persisted inside `session_logs.payload_json` (mandatory on daily generated sessions, optional on custom routine sessions) and surfaced in Kettlebell history and `Today` (`today_workout_minutes`) while keeping `quantity = total_volume_kg`, `unit = "kg"`, and `kind = "kettlebell_workout"` unchanged for Phase 2/4 compatibility.
6. **Phase 5 UI Boundary**: Built cleanly on the existing Phase 1–4 shell with CSS token-ready styling hooks so Phase 6 restyles all views cohesively without rewriting Phase 5 functionality.

---

## 5. Acceptance Criteria

Phase 5 is complete only when all of the following observable criteria are verified:

- **AC-1 (Clean Reversible Migration `0006`)**: Alembic executes `upgrade head` → `downgrade 0005_achievement_unlocks` → `upgrade head` cleanly on an isolated SQLite database, adding nullable `routine_exercises.animation_key` without data loss on existing rows.
- **AC-2 (Deterministic Daily Generator & Catalog Unit Coverage)**: Pure `pytest` unit tests confirm all 8 curated exercises, byte-identical determinism for `(local_date, duration_minutes, weight_unit)`, deterministic day-to-day focus rotation, valid scaling across `5`–`60` minutes (`422` outside bounds), `kg`/`lb` defaults, and deterministic name-to-`animation_key` fallback matching.
- **AC-3 (Daily Workout, Catalog & Custom Routine API Integration)**: `pytest` + `httpx` tests verify `GET /api/v1/kettlebell/exercises`, `GET /api/v1/kettlebell/daily-workout`, append-only `POST /api/v1/kettlebell/daily-workout/sessions` (immutable `Session/Log`, `Streak` recalculation, `Achievement` unlock evaluation, `duration_minutes` & `source` in `GET /api/v1/kettlebell/history`, `today_workout_minutes` in `GET /api/v1/dashboard`, `actor_id` isolation, `409`/`422`/`405` guards), and optional `animation_key` + `duration_minutes` on custom `Routine` endpoints.
- **AC-4 (Zero OpenAPI Contract Drift)**: Re-exporting `frontend/openapi.json` and regenerating `frontend/src/api/schema.d.ts` produces zero diff, and `tsc --noEmit` passes cleanly.
- **AC-5 (Self-Hosted SVG Animations, Pause/Play & Reduced-Motion Unit Coverage)**: `Vitest` + React Testing Library tests verify all 8 self-hosted SVG animations render with accessible labels and form cues, manual **Pause / Play** toggles animation state, `prefers-reduced-motion: reduce` displays the static fallback cleanly, unknown/null `animation_key` degrades gracefully, and UI copy contains zero backend/RPG jargon or decorative emojis.
- **AC-6 (Daily Generator, Save-as-Routine & Guided Execution Frontend Coverage)**: `Vitest` + RTL tests verify duration presets (`10`/`15`/`20`/`30`/`45 min`), custom duration input & validation (`< 5` / `> 60`), `kg`/`lb` toggle, launching guided execution directly for a daily workout, **Save as Routine**, inline animations during both daily and custom routine execution, and duration display in workout history.
- **AC-7 (`v0.2.0` Criteria #1 & #2 E2E on Mobile & Desktop)**: Playwright E2E tests pass on both `mobile-chromium` (`390×844`, touch enabled, zero horizontal overflow, `>= 44×44px` controls) and `desktop-chromium` (`1280×800`) covering: generate daily workout by minutes → guided execution with inline SVG animation & Pause/Play → complete & verify `Streak`, `Workout History` (`duration_minutes` + `kg`/`lb`), and `Today` workout minutes → **Save as Routine** & execute custom routine with inline animation → verify `prefers-reduced-motion: reduce` fallback.
- **AC-8 (Full CI Parity & Manual Mobile Walkthrough)**: `./scripts/check.sh` exits `0` across `Ruff`, `mypy`, `Biome`, `tsc --noEmit`, OpenAPI sync, `pytest`, `Vitest`, `vite build`, `Playwright` (mobile + desktop), and Docker build; GitHub Actions CI is green on the PR; and a manual mobile-browser walkthrough confirms ergonomic one-handed usage and smooth animation playback before squash-merging into `main`.
