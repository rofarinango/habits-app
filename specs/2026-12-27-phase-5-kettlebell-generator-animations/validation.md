# Phase 5 Validation Plan: Duration-Based Daily Kettlebell Generator & Guided Exercise Animations

- **Phase**: Phase 5 — Duration-Based Daily Kettlebell Generator & Guided Exercise Animations
- **Target Release**: `v0.2.0`
- **Date**: 2026-12-27
- **Branch**: `feat/phase-5-kettlebell-generator-animations`
- **Spec References**: [requirements.md](./requirements.md), [plan.md](./plan.md), [specs/roadmap.md](../roadmap.md), [specs/tech-stack.md](../tech-stack.md)

---

## 1. Requirements-to-Tests Traceability Matrix

| Requirement / Criterion | Paired Test Task(s) | Automated Test Suite / Verification |
|---|---|---|
| **FR-1** (Curated 8-exercise catalog, migration `0006`, explicit + name-matched `animation_key`) | `T1`, `T2`, `T3` | `pytest`: `backend/tests/test_migrations.py`, `backend/tests/test_kettlebell_generator.py`, `backend/tests/test_kettlebell_daily_api.py` |
| **FR-2** (Deterministic duration-based daily generator `5`–`60` min, daily focus rotation) | `T2`, `T3` | `pytest` + `httpx`: `backend/tests/test_kettlebell_generator.py`, `backend/tests/test_kettlebell_daily_api.py` |
| **FR-3** (Append-only `POST /api/v1/kettlebell/daily-workout/sessions`, immutable `Session/Log`, `Streak` + `Achievement` updates, optional custom routine `duration_minutes`) | `T3` | `pytest` + `httpx`: `backend/tests/test_kettlebell_daily_api.py` |
| **FR-4** (`duration_minutes` & `source` in Kettlebell history; `today_workout_minutes` on `Today` dashboard) | `T3`, `T7` | `pytest` + `httpx` (`test_kettlebell_daily_api.py`); `Vitest` + RTL (`KettlebellHistoryPanel.test.tsx`, `TodayDashboard.test.tsx`) |
| **FR-5** (OpenAPI schema sync & typed TanStack Query hooks) | `T4` | `./scripts/check_openapi_sync.sh`, `pnpm --dir frontend typecheck`, `Vitest` (`api-client.test.ts`) |
| **FR-6** (Self-hosted SVG + CSS keyframe animations for all 8 exercises, Pause/Play, `prefers-reduced-motion`, null fallback) | `T5`, `T8` | `Vitest` + RTL (`KettlebellExerciseAnimation.test.tsx`); `Playwright` (`phase5-kettlebell-generator.spec.ts`) |
| **FR-7** (Daily Workout Generator UI: presets, numeric input, validation, `kg`/`lb`, **Save as Routine**) | `T6`, `T8` | `Vitest` + RTL (`DailyWorkoutGeneratorCard.test.tsx`, `RoutinesView.test.tsx`); `Playwright` (`phase5-kettlebell-generator.spec.ts`) |
| **FR-8** (Unified `GuidedWorkoutSession` for daily & custom routines, curated exercise picker, duration history) | `T7`, `T8` | `Vitest` + RTL (`GuidedWorkoutSession.test.tsx`, `RoutinesView.test.tsx`, `KettlebellHistoryPanel.test.tsx`); `Playwright` |
| **AC-1** (Reversible migration `0006`) | `T1` | `pytest` (`test_migrations.py`) |
| **AC-2** (Deterministic generator & catalog unit coverage) | `T2` | `pytest` (`test_kettlebell_generator.py`) |
| **AC-3** (Daily workout, catalog & custom routine API integration) | `T3` | `pytest` + `httpx` (`test_kettlebell_daily_api.py`) |
| **AC-4** (Zero OpenAPI contract drift) | `T4` | `./scripts/check_openapi_sync.sh` + `tsc --noEmit` |
| **AC-5** (SVG animations, Pause/Play, reduced-motion, copy hygiene) | `T5` | `Vitest` + RTL (`KettlebellExerciseAnimation.test.tsx`) |
| **AC-6** (Daily generator, Save as Routine & guided execution UI) | `T6`, `T7` | `Vitest` + RTL (`DailyWorkoutGeneratorCard.test.tsx`, `GuidedWorkoutSession.test.tsx`, `KettlebellHistoryPanel.test.tsx`) |
| **AC-7** (`v0.2.0` Criteria #1 & #2 E2E on mobile `390×844` & desktop `1280×800`) | `T8` | `Playwright` (`frontend/e2e/phase5-kettlebell-generator.spec.ts`) |
| **AC-8** (Full CI parity, Docker build & manual mobile walkthrough) | `T8` | `./scripts/check.sh`, `.github/workflows/ci.yml`, manual mobile walkthrough |

---

## 2. Automated Quality & CI Gates

All automated checks defined in [specs/tech-stack.md](../tech-stack.md) and [specs/roadmap.md](../roadmap.md) must pass with zero warnings or drift before merging into `main`:

1. **Backend Lint & Format (`Ruff`)**:
   ```bash
   uv run --project backend ruff check backend
   uv run --project backend ruff format --check backend
   ```
2. **Backend Static Type-Checking (`mypy`)**:
   ```bash
   uv run --project backend mypy backend/app backend/tests
   ```
3. **Backend Unit, Migration & Integration Tests (`pytest` + `httpx`)**:
   ```bash
   uv run --project backend pytest backend/tests
   ```
4. **OpenAPI Contract Sync**:
   ```bash
   ./scripts/check_openapi_sync.sh
   ```
5. **Frontend Lint & Format (`Biome`)**:
   ```bash
   pnpm --dir frontend lint
   pnpm --dir frontend format:check
   ```
6. **Frontend Strict Type-Checking (`tsc --noEmit`)**:
   ```bash
   pnpm --dir frontend typecheck
   ```
7. **Frontend Unit & Component Tests (`Vitest` + React Testing Library)**:
   ```bash
   pnpm --dir frontend test
   ```
8. **Frontend Production Build (`vite build`)**:
   ```bash
   pnpm --dir frontend build
   ```
9. **End-to-End Tests (`Playwright` — `mobile-chromium` `390×844` & `desktop-chromium` `1280×800`)**:
   ```bash
   pnpm --dir frontend test:e2e
   ```
10. **Container Build & Full Unified Local CI Parity**:
    ```bash
    ./scripts/check.sh
    ```
    Verify parity with `.github/workflows/ci.yml` on the Pull Request.

---

## 3. Manual Verification Walkthrough

Perform the following walkthrough in both a **desktop browser (`1280×800`)** and a **mobile browser / mobile emulation (`390×844`, touch enabled)** against the running Docker Compose stack:

1. **Daily Kettlebell Workout Generation**:
   - Ensure an active `kettlebell`-domain `Habit` exists (or follow the inline prompt to create one).
   - Navigate to **Routines** → **Daily Workout**.
   - Tap duration presets (`10`, `15`, `20`, `30`, `45 min`) and enter a custom duration (e.g., `25 min`). Verify the workout preview updates deterministically, exercise count/sets scale sensibly, and out-of-range inputs (`4`, `61`) display calm inline validation without errors.
   - Switch weight unit (`kg` ↔ `lb`) and confirm target loads update cleanly.
   - Reload the page with the same duration and confirm the exact same daily workout is returned.
2. **Guided Execution with Self-Hosted SVG Animations (One-Handed Mobile Check)**:
   - Tap **Start Guided Workout** on a `390×844` mobile viewport.
   - Verify zero horizontal scrolling and `>= 44×44px` tap targets on **Pause / Play**, **Mark Done**, set inputs, and **Next Exercise** / **Finish & Save Workout**.
   - Confirm each curated exercise renders its inline SVG + CSS movement animation along with 2–3 concise form cues.
   - Tap **Pause** and confirm the animation stops cleanly; tap **Play** to resume.
   - Log actual sets/reps/weights and tap **Finish & Save Workout**.
   - Verify the completion summary displays total sets, reps, `kg`/`lb` volume, duration, updated `Streak`, and any newly unlocked `Achievement` banner.
3. **History, Dashboard & Achievement Integration**:
   - Open **Routines** → **Workout History** and verify the completed daily workout appears with its `Daily Workout` label, recorded `duration_minutes`, and accurate cumulative volume in both `kg` and `lb`.
   - Open **Today** and verify today's workout minutes and Kettlebell streak reflect the completed session.
4. **Save as Routine & Custom Routine Animation Matching**:
   - Return to **Daily Workout**, click **Save as Routine**, and verify the new routine appears under **Templates**.
   - Launch the saved routine and confirm inline SVG exercise animations appear on every exercise step.
   - Create a custom routine containing one curated/name-matched exercise (e.g., `"Kettlebell Swing"`) and one non-catalog exercise (e.g., `"Farmer Carry"`): confirm the matched exercise displays its animation while the unmatched exercise renders cleanly with no broken graphic.
5. **Reduced-Motion Accessibility & Copy Hygiene**:
   - Enable `prefers-reduced-motion: reduce` in browser DevTools/OS settings and confirm animations freeze at a clear static diagram with a calm reduced-motion label.
   - Inspect all Phase 5 UI labels and empty states to confirm zero backend jargon (`"immutable Session/Log history"`), zero RPG/gaming terms, zero decorative emojis, and zero exclamation marks in empty states.

---

## 4. Phase Exit Criteria & Self-Review Checklist

Before squash-merging `feat/phase-5-kettlebell-generator-animations` into `main`, verify every item:

- [ ] **Git & Branch Discipline**: All commits live on `feat/phase-5-kettlebell-generator-animations` (zero direct commits to `main`); branch integrates via GitHub PR **Squash and merge** followed by branch deletion.
- [ ] **All Paired Tasks Complete (`F1`–`F8` & `T1`–`T8`)**: Every feature task and its paired test task in [plan.md](./plan.md) are implemented and green.
- [ ] **Automated Tests & Full CI Green**: `Ruff`, `mypy`, `Biome`, `tsc --noEmit`, `pytest` + `httpx`, `Vitest` + RTL, `vite build`, `Playwright` (`mobile-chromium` + `desktop-chromium`), and Docker builds pass via `./scripts/check.sh` and **GitHub Actions**.
- [ ] **API Contract Sync**: `frontend/openapi.json` and `frontend/src/api/schema.d.ts` match FastAPI's schema with zero diff (`./scripts/check_openapi_sync.sh`).
- [ ] **Strict API-First Decoupling & Non-Goals**: Zero generation rules, name-matching logic, volume math, or streak logic in React components; zero AI/LLM calls, external animation CDNs, or third-party animation players.
- [ ] **Manual Mobile-Browser Walkthrough**: `v0.2.0` Release Criteria #1 (Duration-Based Daily Kettlebell Generation) and #2 (Guided Exercise Form Animations with reduced-motion fallback) verified manually on mobile (`390×844`) and desktop (`1280×800`) browsers without regressing any `v0.1.0` launch criterion.
