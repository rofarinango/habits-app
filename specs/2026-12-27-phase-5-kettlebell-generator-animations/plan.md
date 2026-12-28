# Phase 5 Implementation Plan: Duration-Based Daily Kettlebell Generator & Guided Exercise Animations

- **Phase**: Phase 5 — Duration-Based Daily Kettlebell Generator & Guided Exercise Animations
- **Target Release**: `v0.2.0`
- **Date**: 2026-12-27
- **Branch**: `feat/phase-5-kettlebell-generator-animations`
- **Requirements Reference**: [requirements.md](./requirements.md)

---

## 1. Technical Architecture & Impacted Areas

Aligned strictly with [specs/tech-stack.md](../tech-stack.md), all generation rules, curated exercise metadata, name-matching fallbacks, volume math, streak updates, achievement evaluation, and daily duration totals live in FastAPI, while React renders self-hosted SVG + CSS keyframe animations and typed OpenAPI views:

- **Database & Migrations (`backend/alembic/`, `backend/app/models/`)**:
  - `backend/app/models/routine.py`: Add nullable `animation_key: Mapped[str | None]` (`String(64)`) to `RoutineExercise`.
  - `backend/alembic/versions/0006_routine_exercise_animation_key.py`: Reversible migration chaining from `0005_achievement_unlocks` adding `routine_exercises.animation_key`.
- **Backend Domain Services (`backend/app/services/`)**:
  - `backend/app/services/kettlebell_catalog.py` *(new)*: Curated 8-exercise Kettlebell catalog (`two_hand_swing`, `goblet_squat`, `turkish_get_up`, `kettlebell_clean`, `overhead_press`, `kettlebell_snatch`, `kettlebell_row`, `kettlebell_deadlift`), form cues, pacing metadata, and deterministic `resolve_animation_key(name, explicit_key=None)` alias matcher.
  - `backend/app/services/kettlebell_generator.py` *(new)*: Pure deterministic daily Kettlebell workout generator keyed by `(local_date, duration_minutes, weight_unit)` across `[5, 60]` minutes with daily focus rotation and duration-proportional exercise/set scaling.
  - `backend/app/services/kettlebell.py`: Extend `build_kettlebell_payload` with `routine_id: str | None`, `source: Literal["routine", "daily_generated"]`, and `duration_minutes: int | None` while keeping `kind = "kettlebell_workout"` and `kg`/`lb` math intact.
  - `backend/app/services/kettlebell_sessions.py`: Add `complete_daily_workout_session(...)`, accept optional `duration_minutes` in `complete_routine_session(...)`, and expose `duration_minutes` & `source` on `KettlebellWorkoutSummaryResponse`.
  - `backend/app/services/routine.py`: Validate/persist optional `animation_key` on `RoutineExercise` and resolve server-side fallback in `RoutineExerciseResponse`.
  - `backend/app/services/dashboard.py`: Compute `today_workout_minutes` from today's Kettlebell `Session/Log` rows and include it in `DashboardSummary`.
- **Backend API & Schemas (`backend/app/schemas/`, `backend/app/api/v1/`)**:
  - `backend/app/schemas/kettlebell.py`, `backend/app/schemas/routine.py`, `backend/app/schemas/dashboard.py`: Add Pydantic v2 contracts for curated exercise catalog, generated daily workout, daily workout session completion, optional `animation_key`, optional `duration_minutes`, `source`, and `today_workout_minutes`.
  - `backend/app/api/v1/kettlebell.py`: Register `GET /api/v1/kettlebell/exercises`, `GET /api/v1/kettlebell/daily-workout`, and append-only `POST /api/v1/kettlebell/daily-workout/sessions`.
- **OpenAPI Contract & Typed Client (`frontend/openapi.json`, `frontend/src/api/`)**:
  - Re-export OpenAPI schema and regenerate `frontend/src/api/schema.d.ts`.
  - Add typed API helpers and TanStack Query hooks in `frontend/src/api/client.ts` and `frontend/src/api/queries.ts`.
- **Frontend Self-Hosted Animations & Kettlebell UI (`frontend/src/features/routines/`, `frontend/src/features/dashboard/`)**:
  - `frontend/src/features/routines/animations/kettlebellAnimations.css` *(new)*: Pure CSS `@keyframes` for all 8 curated Kettlebell movements, `.kb-anim-paused` pause state, and `@media (prefers-reduced-motion: reduce)` static keyframe fallback using semantic CSS custom properties / `currentColor`.
  - `frontend/src/features/routines/animations/KettlebellExerciseAnimation.tsx` *(new)*: Accessible inline SVG diagram component with 2–3 form cues, `>= 44×44px` Pause/Play toggle, and graceful null fallback.
  - `frontend/src/features/routines/DailyWorkoutGeneratorCard.tsx` *(new)*: Duration input (`5`–`60` min) + presets (`10`/`15`/`20`/`30`/`45 min`), `kg`/`lb` toggle, Kettlebell `Habit` selector, workout preview, **Start Guided Workout**, and **Save as Routine**.
  - `frontend/src/features/routines/RoutinesView.tsx`: Integrate **Daily Workout** section alongside **Templates** and **Workout History**.
  - `frontend/src/features/routines/GuidedWorkoutSession.tsx`: Support both saved `Routine` templates and generated daily workouts, render `KettlebellExerciseAnimation` inline on every matched exercise, submit to the appropriate append-only endpoint with `duration_minutes`, and render updated streak + newly unlocked achievements.
  - `frontend/src/features/routines/RoutineFormDialog.tsx`: Optional curated exercise picker binding `animation_key` while keeping free-text entry seamless.
  - `frontend/src/features/routines/KettlebellHistoryPanel.tsx` & `frontend/src/features/dashboard/TodayDashboard.tsx`: Surface `duration_minutes`, `Daily Workout` source label, and `today_workout_minutes`.
- **Testing & CI (`backend/tests/`, `frontend/src/test/`, `frontend/e2e/`)**:
  - Paired `pytest` + `httpx`, `Vitest` + React Testing Library, and `Playwright` (`mobile-chromium` + `desktop-chromium`) tests verified via `./scripts/check.sh`.

---

## 2. Implementation & Paired Test Plan (Strict 1-to-1 Feature/Test Pairing)

Every feature task (`F1`–`F8`) is paired 1-to-1 with an immediately corresponding automated test task (`T1`–`T8`).

### Group 1: Schema & Reversible Migration

- **F1 — Add `routine_exercises.animation_key` Model Column & Migration `0006`**
  - **Deliverables**: Add nullable `animation_key: Mapped[str | None]` (`String(64)`, default `None`) to `RoutineExercise` in `backend/app/models/routine.py`; author reversible Alembic migration `backend/alembic/versions/0006_routine_exercise_animation_key.py` (`down_revision = "0005_achievement_unlocks"`).
  - **Dependencies**: None.
- **T1 — Migration `0006` Round-Trip & Data Preservation Tests (Paired with F1)**
  - **Test Framework**: `pytest` (isolated SQLite database + Alembic runner in `backend/tests/test_migrations.py`).
  - **Assertions**: Verify `upgrade head` creates nullable `routine_exercises.animation_key`, pre-existing `routine_exercises` rows survive upgrade with `animation_key = NULL`, `downgrade 0005_achievement_unlocks` removes the column cleanly (SQLite batch mode), and re-running `upgrade head` succeeds idempotently.

### Group 2: Curated Exercise Catalog & Deterministic Daily Generator Domain Engine

- **F2 — Implement Curated Kettlebell Exercise Catalog & Deterministic Daily Workout Generator Services**
  - **Deliverables**:
    - `backend/app/services/kettlebell_catalog.py`: Define the 8 immutable curated exercise definitions (`two_hand_swing`, `goblet_squat`, `turkish_get_up`, `kettlebell_clean`, `overhead_press`, `kettlebell_snatch`, `kettlebell_row`, `kettlebell_deadlift`) with movement category, default weights (`kg`/`lb`), rep/set pacing constants, 2–3 concise form cues, and `resolve_animation_key(name: str, explicit_key: str | None = None) -> str | None` with alias normalization and strict catalog validation (`is_valid_animation_key`).
    - `backend/app/services/kettlebell_generator.py`: Implement pure `generate_daily_kettlebell_workout(duration_minutes: int, local_date: date, weight_unit: WeightUnit = "kg")` rotating focus deterministically by `local_date.toordinal()`, scaling exercise count (2–5 exercises) and sets/reps to fit `duration_minutes` in `[5, 60]`, and generating a deterministic `workout_key` (e.g., `kb-daily-YYYY-MM-DD-<duration>m`).
  - **Dependencies**: None (pure domain modules).
- **T2 — Deterministic Generator, Duration Scaling & Name-Matcher Unit Tests (Paired with F2)**
  - **Test Framework**: `pytest` pure unit suite (`backend/tests/test_kettlebell_generator.py`).
  - **Assertions**:
    - All 8 catalog entries have unique `animation_key`, 2–3 non-empty plain-language form cues (zero banned jargon/emojis), and positive default weights/pacing.
    - Same `(local_date, duration_minutes, weight_unit)` returns identical output across repeated invocations.
    - Consecutive dates rotate across focus blocks deterministically.
    - Boundary & preset durations (`5`, `10`, `15`, `20`, `30`, `45`, `60`) produce valid non-empty workouts whose estimated duration tracks the requested duration, while `< 5` and `> 60` raise `ValueError`.
    - `weight_unit="lb"` produces appropriate `lb` defaults.
    - `resolve_animation_key` prioritizes valid explicit keys, matches common aliases (e.g., `"KB Swings"`, `"Turkish Get-Up"`, `"Goblet Squat"`, `"One-Arm Kettlebell Row"`), and returns `None` for unrelated custom exercise names.

### Group 3: FastAPI Endpoints, Schemas, Immutable Daily Session Logging & Dashboard Minutes

- **F3 — Expose Catalog, Daily Generator & Append-Only Daily Session Endpoints + Routine & Dashboard Extensions**
  - **Deliverables**:
    - `backend/app/schemas/kettlebell.py`: Add `KettlebellExerciseCatalogItem`, `KettlebellExerciseCatalogResponse`, `GeneratedDailyWorkoutExercise`, `GeneratedDailyWorkoutResponse`, `DailyWorkoutSessionCreate`; add optional `duration_minutes: int | None = Field(default=None, ge=1, le=240)` on `RoutineSessionCreate`; add `duration_minutes: int | None` and `source: Literal["routine", "daily_generated"]` on `KettlebellWorkoutSummaryResponse`.
    - `backend/app/schemas/routine.py`: Add optional `animation_key: str | None` on `RoutineExerciseInput` and resolved `animation_key: str | None` + `form_cues: list[str]` on `RoutineExerciseResponse`.
    - `backend/app/schemas/dashboard.py` & `backend/app/services/dashboard.py`: Add `today_workout_minutes: int` on `DashboardSummary` summed from today's Kettlebell `Session/Log` entries.
    - `backend/app/services/kettlebell.py`, `backend/app/services/kettlebell_sessions.py`, `backend/app/services/routine.py`: Persist `source` and `duration_minutes` in `payload_json`, implement `complete_daily_workout_session(...)` (validating active actor-owned `kettlebell` `Habit`, recording immutable `Session/Log`, recalculating `Streak`, evaluating & persisting `Achievement` unlocks), and validate/resolve `animation_key` + `form_cues` on routines.
    - `backend/app/api/v1/kettlebell.py`: Add `GET /api/v1/kettlebell/exercises`, `GET /api/v1/kettlebell/daily-workout`, and `POST /api/v1/kettlebell/daily-workout/sessions`.
  - **Dependencies**: F1, F2.
- **T3 — Backend API Integration, Isolation, Streak & Achievement Tests (Paired with F3)**
  - **Test Framework**: `pytest` + `httpx` (`backend/tests/test_kettlebell_daily_api.py`).
  - **Assertions**:
    - `GET /api/v1/kettlebell/exercises` returns `200` with all 8 exercises and cues.
    - `GET /api/v1/kettlebell/daily-workout` returns `200` deterministically for `duration_minutes` `5`–`60`, `kg`/`lb`, and `local_date`, and `422` for `4` or `61`.
    - `POST /api/v1/kettlebell/daily-workout/sessions` returns `201`, appends immutable `Session/Log` (`quantity = total_volume_kg`), updates `Streak`, evaluates & unlocks Kettlebell `Achievement` milestones, increments `today_workout_minutes` in `GET /api/v1/dashboard`, and appears in `GET /api/v1/kettlebell/history` with `duration_minutes` and `source = "daily_generated"`.
    - Isolation & error guards: `404` for unknown/other-actor `habit_id`, `409` for archived `Habit`, `422` for non-kettlebell `Habit`, `405` on `PUT`/`PATCH`/`DELETE` against `/api/v1/kettlebell/daily-workout/sessions`.
    - Custom routines: `POST`/`PATCH /api/v1/routines` accepts valid `animation_key`, rejects unknown `animation_key` (`422`), auto-resolves `animation_key` + `form_cues` by name when omitted, and `POST /api/v1/routines/{id}/sessions` persists optional `duration_minutes` with `source = "routine"`.

### Group 4: OpenAPI Contract Sync & Typed Frontend API Layer

- **F4 — Regenerate OpenAPI Schema, TypeScript Client & TanStack Query Hooks**
  - **Deliverables**:
    - Re-export `frontend/openapi.json` and regenerate `frontend/src/api/schema.d.ts`.
    - Add typed API functions in `frontend/src/api/client.ts` (`fetchKettlebellExercises`, `fetchDailyKettlebellWorkout`, `completeDailyKettlebellWorkout`) and query/mutation hooks in `frontend/src/api/queries.ts` (`useKettlebellExerciseCatalogQuery`, `useDailyKettlebellWorkoutQuery`, `useCompleteDailyWorkoutSessionMutation`) invalidating `kettlebellHistory`, `dashboard`, `habits`, `sessions`, and `achievements`.
  - **Dependencies**: F3.
- **T4 — OpenAPI Drift Check, Strict Typecheck & API Client Unit Tests (Paired with F4)**
  - **Test Framework**: `./scripts/check_openapi_sync.sh`, `pnpm --dir frontend typecheck` (`tsc --noEmit`), and `Vitest` (`frontend/src/test/api-client.test.ts`).
  - **Assertions**: Zero OpenAPI schema/types diff, zero TypeScript errors, typed client helper request paths/query params verified, and cache invalidation behavior verified on mutation success.

### Group 5: Self-Hosted SVG + CSS Keyframe Exercise Animations

- **F5 — Build Self-Hosted SVG + CSS Keyframe Guided Exercise Animation Component Library**
  - **Deliverables**:
    - `frontend/src/features/routines/animations/kettlebellAnimations.css`: Pure CSS keyframe animations for all 8 curated `animation_key` movements using semantic CSS variables / `currentColor`, `.kb-anim-paused` pause rule, and `@media (prefers-reduced-motion: reduce)` static-keyframe fallback.
    - `frontend/src/features/routines/animations/KettlebellExerciseAnimation.tsx`: Accessible inline SVG diagram renderer keyed by `animation_key`, displaying 2–3 concise form cues, a `>= 44×44px` manual **Pause / Play** toggle button (`aria-pressed`), calm reduced-motion indicator when reduced motion is active, and graceful null fallback.
  - **Dependencies**: F4.
- **T5 — Animation Rendering, Pause/Play, Reduced-Motion & Copy Hygiene Unit Tests (Paired with F5)**
  - **Test Framework**: `Vitest` + React Testing Library (`frontend/src/test/KettlebellExerciseAnimation.test.tsx`).
  - **Assertions**:
    - All 8 canonical `animation_key` values render inline `<svg>` diagrams with accessible labels/titles and form cues.
    - Clicking **Pause** / **Play** toggles `aria-pressed` and `.kb-anim-paused` on the animation wrapper.
    - Mocking `window.matchMedia("(prefers-reduced-motion: reduce)")` renders the static fallback state cleanly.
    - Passing `animationKey={null}` renders nothing / graceful empty fallback without throwing.
    - Copy hygiene assertion: zero backend jargon, zero RPG/gaming terms, zero decorative emojis.

### Group 6: Daily Kettlebell Workout Generator UI & Optional "Save as Routine"

- **F6 — Implement `DailyWorkoutGeneratorCard` & Integrate into `RoutinesView`**
  - **Deliverables**:
    - `frontend/src/features/routines/DailyWorkoutGeneratorCard.tsx`: Duration numeric input (`5`–`60` min) with inline validation, quick preset buttons (`10`, `15`, `20`, `30`, `45 min`, default `15 min`, `>= 44×44px`), `kg`/`lb` selector, active Kettlebell `Habit` selector (with CTA to create a Kettlebell habit when none exist), deterministic workout preview list with form-animation badges, **Start Guided Workout** CTA, and optional **Save as Routine** button (posting to `POST /api/v1/routines` with `animation_key` preserved).
    - `frontend/src/features/routines/RoutinesView.tsx`: Add **Daily Workout** section/tab alongside **Templates** and **Workout History**, wiring launch into `GuidedWorkoutSession`.
  - **Dependencies**: F4, F5.
- **T6 — Daily Workout Generator UI & Save-as-Routine Component Tests (Paired with F6)**
  - **Test Framework**: `Vitest` + React Testing Library (`frontend/src/test/DailyWorkoutGeneratorCard.test.tsx` + updated `frontend/src/test/RoutinesView.test.tsx`).
  - **Assertions**:
    - Preset buttons (`10`/`15`/`20`/`30`/`45 min`) and custom numeric input trigger deterministic query updates; invalid inputs (`< 5` or `> 60`) show calm inline validation without issuing invalid requests.
    - `kg`/`lb` toggle switches requested units cleanly.
    - **Start Guided Workout** transitions cleanly into guided execution with the generated exercises.
    - **Save as Routine** creates a routine template preserving `animation_key` values and displays confirmation.
    - Empty Kettlebell habit state guides user to create a Kettlebell habit; loading and error states render cleanly with retry; zero banned copy/emojis.

### Group 7: Unified Guided Execution, Custom Routine Catalog Picker & Duration History

- **F7 — Unify `GuidedWorkoutSession` for Generated & Custom Workouts + Catalog Picker & History/Dashboard Duration**
  - **Deliverables**:
    - `frontend/src/features/routines/GuidedWorkoutSession.tsx`: Accept either `routineId` or `{ dailyWorkout, habitId }`, render `KettlebellExerciseAnimation` inline on every exercise step with a resolved `animation_key`, include optional duration input on custom routines (pre-filled with `duration_minutes` on daily workouts), submit to `POST /api/v1/kettlebell/daily-workout/sessions` or `POST /api/v1/routines/{id}/sessions`, and display completion summary (sets, reps, `kg`/`lb` volume, duration, updated `Streak`, and `AchievementUnlockBanner`).
    - `frontend/src/features/routines/RoutineFormDialog.tsx`: Add optional curated exercise selector (backed by `useKettlebellExerciseCatalogQuery`) binding `animation_key` alongside free-text exercise entry.
    - `frontend/src/features/routines/KettlebellHistoryPanel.tsx` & `frontend/src/features/dashboard/TodayDashboard.tsx`: Display recorded `duration_minutes`, `Daily Workout` source badge, and `today_workout_minutes` on the Workout summary card.
  - **Dependencies**: F5, F6.
- **T7 — Unified Guided Execution, Custom Routine Animation & Duration Display Tests (Paired with F7)**
  - **Test Framework**: `Vitest` + React Testing Library (`frontend/src/test/GuidedWorkoutSession.test.tsx`, `frontend/src/test/KettlebellHistoryPanel.test.tsx`, `frontend/src/test/TodayDashboard.test.tsx`).
  - **Assertions**:
    - Daily workout guided session displays inline SVG animations + form cues, submits sets/reps/weights + `duration_minutes` to `/api/v1/kettlebell/daily-workout/sessions`, and renders completion summary + `Streak` + `AchievementUnlockBanner`.
    - Custom routine guided session displays inline SVG animations for exercises with explicit or name-matched `animation_key` and omits animation cleanly for unmatched custom exercises.
    - `RoutineFormDialog` persists selected curated exercise `animation_key`.
    - `KettlebellHistoryPanel` renders `duration_minutes` and `Daily Workout` badge; `TodayDashboard` renders server-computed `today_workout_minutes`.

### Group 8: Responsive Polish, Mobile/Desktop E2E & Full CI/Docker Parity

- **F8 — Verify Responsive Mobile/Desktop Ergonomics & Production Build Hygiene**
  - **Deliverables**: Audit all Phase 5 components for zero horizontal overflow at `390×844`, `>= 44×44px` touch targets on presets, Pause/Play toggle, and workout controls, clean `vite build`, and Docker image build compatibility (`backend` + `frontend`).
  - **Dependencies**: F7.
- **T8 — Mobile & Desktop Playwright E2E Suite & Full CI Gate Verification (Paired with F8)**
  - **Test Framework**: `Playwright` (`frontend/e2e/phase5-kettlebell-generator.spec.ts` on `mobile-chromium` `390×844` and `desktop-chromium` `1280×800`) + full `./scripts/check.sh`.
  - **Assertions**:
    - End-to-end daily workout flow on both mobile and desktop: create/select Kettlebell habit → enter/select duration (`20` min) → preview deterministic workout → start guided workout → assert inline SVG animation renders & Pause/Play toggles cleanly → log sets/reps/weights → finish → verify updated `Streak`, `Workout History` (`20 min` + `kg`/`lb`), and `Today` workout minutes.
    - **Save as Routine** flow → launch saved custom routine → verify guided SVG animation renders during custom routine execution.
    - Reduced-motion test (`page.emulateMedia({ reducedMotion: "reduce" })`) verifies static fallback renders cleanly with zero horizontal overflow at `390×844`.
    - Full `./scripts/check.sh` (`Ruff`, `mypy`, `Biome`, `tsc --noEmit`, OpenAPI sync, `pytest`, `Vitest`, `vite build`, `Playwright`, Docker build) exits `0`.

---

## 3. API Contract, Migrations & Sequencing Notes

1. **Migration Chain**: `0005_achievement_unlocks` → `0006_routine_exercise_animation_key.py`. Use Alembic `batch_alter_table("routine_exercises")` so SQLite downgrade cleanly drops `animation_key`.
2. **Strict Sequence**: Complete F1/T1 → F2/T2 → F3/T3 → F4/T4 (regenerate `frontend/openapi.json` and `frontend/src/api/schema.d.ts`) before building F5–F7 UI hooks, ensuring compile-time API contract safety throughout.
3. **Backward Compatibility**:
   - `build_kettlebell_payload` keeps `kind = "kettlebell_workout"`, `total_volume_kg`, `total_volume_lb`, `total_sets`, `total_reps`, and `exercises` unchanged so Phase 2 volume trends and Phase 4 achievement rules require zero schema migrations on `session_logs`.
   - Historical `Session/Log` entries created before Phase 5 default cleanly to `source = "routine"` and `duration_minutes = None` when read.

---

## 4. Risks & Mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| SVG animations look cluttered or overflow on `390×844` mobile screens | Degrades one-handed workout ergonomics | Use fixed `viewBox`, responsive aspect-ratio container (`max-h-48`), clean geometric silhouette strokes, and verify zero horizontal overflow in `mobile-chromium` Playwright E2E. |
| CSS keyframe animations violate accessibility for motion-sensitive users | Poor usability & fails `v0.2.0` Criterion #2 | Enforce `@media (prefers-reduced-motion: reduce)` freezing animations at a clear static form pose plus an explicit `>= 44×44px` Pause/Play button tested in Vitest & Playwright. |
| Daily workouts logged with `routine_id = null` break existing Phase 2/4 queries assuming non-null `routine_id` | Regresses volume history, previous-session lookup, or achievements | Audit `kettlebell.py`, `kettlebell_sessions.py`, and `achievement_engine.py` (`routine_id` is already typed `str | None` in `KettlebellWorkoutSummaryResponse` and `VolumeTrendPointResponse`) and cover daily logs in `T3` tests. |
| Custom routines created in Phase 2 lack explicit `animation_key` | Existing routines would show no animations | Server-side deterministic name-matching fallback in `kettlebell_catalog.py` automatically maps common Kettlebell exercise names to canonical `animation_key` values. |
| Phase 5 styling creates rework for Phase 6 Crimson & Graphite redesign | Extra churn in Phase 6 | Style SVG animations and new components with semantic CSS variables / `currentColor` and clean component boundaries rather than hardcoded ad-hoc colors. |

---

## 5. Paired Task Audit

| Feature Task | Paired Test Task | Test Suite |
|---|---|---|
| F1 | T1 | `pytest` (Alembic migration `0006` round-trip) |
| F2 | T2 | `pytest` (pure unit: catalog, generator, rotation, name-matcher) |
| F3 | T3 | `pytest` + `httpx` (API integration, isolation, streaks, achievements, history, dashboard) |
| F4 | T4 | `./scripts/check_openapi_sync.sh`, `tsc --noEmit`, `Vitest` (API client) |
| F5 | T5 | `Vitest` + RTL (8 SVG animations, Pause/Play, reduced-motion, copy hygiene) |
| F6 | T6 | `Vitest` + RTL (Daily generator UI, presets, validation, Save as Routine) |
| F7 | T7 | `Vitest` + RTL (Unified guided workout, custom routine animations, duration history/dashboard) |
| F8 | T8 | `Playwright` (`mobile-chromium` `390×844` & `desktop-chromium` `1280×800`) + `./scripts/check.sh` |

**Audit Result**: 8 of 8 feature tasks paired 1-to-1 with 8 test tasks (zero unpaired tasks).
