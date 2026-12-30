# Phase 6 Validation Plan: Crimson & Graphite Workspace Redesign & `v0.2.0` Release Readiness

- **Phase**: Phase 6 — Crimson & Graphite Workspace Redesign & `v0.2.0` Release Readiness
- **Target Release**: `v0.2.0`
- **Date**: 2026-12-29
- **Branch**: `feat/phase-6-crimson-graphite-v020`
- **Spec References**: [requirements.md](./requirements.md), [plan.md](./plan.md), [specs/roadmap.md](../roadmap.md), [specs/mission.md](../mission.md), [specs/tech-stack.md](../tech-stack.md), [specs/vision0.2/v01feedback.md](../vision0.2/v01feedback.md)

---

## 1. Requirements-to-Tests Traceability Matrix

| Requirement / Criterion | Paired Test Task(s) | Automated Test Suite / Verification |
|---|---|---|
| **FR-1** (`GET /api/v1/dashboard` Today counts, derived daily targets, workout/reading summaries, achievement tile items, `0.2.0` version) | `T1` | `pytest` + `httpx`: `backend/tests/test_dashboard_api.py`, `backend/tests/test_health.py` |
| **FR-2** (OpenAPI schema sync, typed client, quick check-in mutation invalidation) | `T2` | `./scripts/check_openapi_sync.sh`, `pnpm --dir frontend typecheck`, `Vitest` (`api-client.test.ts`) |
| **FR-3** (23 Crimson & Graphite CSS/Tailwind tokens, shared primitives, `focus-visible` `#DF4B5B`, `Skeleton`, `ProgressBar`) | `T3` | `Vitest` + RTL (`DesignSystemPrimitives.test.tsx`) |
| **FR-4** (`48px` single-row top chrome, persistent `240px–260px` `Active Habits` rail, `32px` bottom status bar, `< 768px` responsive collapse) | `T4`, `T9` | `Vitest` + RTL (`App.test.tsx`, `ActiveHabitsSidebar.test.tsx`); `Playwright` (`phase6-crimson-graphite.spec.ts`, `health.spec.ts`) |
| **FR-5** (Action-first `Today` workspace: action bar, inline immutable check-ins, `Recent Activity`, `Workout`, `Reading`, 6-col `Achievements` grid) | `T5`, `T9` | `Vitest` + RTL (`TodayDashboard.test.tsx`); `Playwright` (`phase6-crimson-graphite.spec.ts`) |
| **FR-6** (Cohesive Crimson & Graphite across `Routines`, `Reading`, `Habits`, `History`, `Achievements` & Phase 5 SVG animations) | `T6`, `T7`, `T8`, `T9` | `Vitest` + RTL (all feature view test files + `CopyAndVisualHygiene.test.tsx`); `Playwright` (all mobile & desktop E2E specs) |
| **AC-1** (Backend Today contract & `0.2.0` health version) | `T1` | `pytest` + `httpx` (`test_dashboard_api.py`, `test_health.py`) |
| **AC-2** (Zero OpenAPI drift & strict TypeScript) | `T2` | `./scripts/check_openapi_sync.sh` + `tsc --noEmit` |
| **AC-3** (Crimson & Graphite token & visual fidelity; zero gradients/blurs/glows/emojis) | `T3`, `T8`, `T9` | `Vitest` (`DesignSystemPrimitives.test.tsx`, `CopyAndVisualHygiene.test.tsx`); `Playwright` (`phase6-crimson-graphite.spec.ts`) |
| **AC-4** (`48px` single-row header & `32px` bottom status bar) | `T4`, `T9` | `Vitest` (`App.test.tsx`); `Playwright` (`phase6-crimson-graphite.spec.ts`, `health.spec.ts`) |
| **AC-5** (Direct `Today` check-ins, persistent sidebar, `Workout`/`Reading`/`Achievements` modules) | `T4`, `T5`, `T9` | `Vitest` (`ActiveHabitsSidebar.test.tsx`, `TodayDashboard.test.tsx`); `Playwright` (`phase6-crimson-graphite.spec.ts`) |
| **AC-6** (`Populated`/`Loading`/`Empty`/`Filtered Empty` states, keyboard accessibility & copy hygiene) | `T4`, `T5`, `T6`, `T7`, `T8`, `T9` | `Vitest` + RTL across all views + `CopyAndVisualHygiene.test.tsx`; `Playwright` keyboard & focus checks |
| **AC-7** (`v0.1.0` & `v0.2.0` full E2E on mobile `390×844` & desktop `1280×800`) | `T9` | `Playwright`: `health`, `habits`, `kettlebell`, `reading`, `achievements`, `phase5-kettlebell-generator`, `phase6-crimson-graphite` |
| **AC-8** (Full CI parity, Docker `0.2.0` smoke test, manual walkthrough & `v0.2.0` tag readiness) | `T9` | `./scripts/check.sh`, `.github/workflows/ci.yml`, manual mobile/desktop walkthrough |

---

## 2. Automated Quality & CI Gates

All automated checks defined in [specs/tech-stack.md](../tech-stack.md) and [specs/roadmap.md](../roadmap.md) must pass with zero warnings, errors, or drift before merging into `main`:

1. **Governance & CI Workflow Parity**:
   ```bash
   ./scripts/check.sh verify-governance
   ./scripts/check.sh verify-ci
   ```
2. **Backend Lint & Format (`Ruff`)**:
   ```bash
   uv run --directory backend ruff check .
   uv run --directory backend ruff format --check .
   ```
3. **Backend Static Type-Checking (`mypy`)**:
   ```bash
   uv run --directory backend mypy app tests
   ```
4. **Backend Unit, Migration & Integration Tests (`pytest` + `httpx`)**:
   ```bash
   uv run --directory backend pytest
   ```
5. **OpenAPI Contract Sync**:
   ```bash
   ./scripts/check_openapi_sync.sh
   ```
6. **Frontend Lint & Format (`Biome`)**:
   ```bash
   pnpm --dir frontend exec biome check .
   ```
7. **Frontend Strict Type-Checking (`tsc --noEmit`)**:
   ```bash
   pnpm --dir frontend typecheck
   ```
8. **Frontend Unit, Component & Hygiene Tests (`Vitest` + React Testing Library)**:
   ```bash
   pnpm --dir frontend test --run
   ```
9. **Frontend Production Build (`vite build`)**:
   ```bash
   pnpm --dir frontend build
   ```
10. **End-to-End Tests (`Playwright` — `mobile-chromium` `390×844` & `desktop-chromium` `1280×800`)**:
    ```bash
    pnpm --dir frontend exec playwright test
    ```
11. **Container Build & Full Unified Local CI Parity**:
    ```bash
    ./scripts/check.sh
    ```
    Confirm Docker Compose `/api/v1/health` reports `"version":"0.2.0"` and verify parity with `.github/workflows/ci.yml` on the Pull Request.

---

## 3. Manual Verification Walkthrough

Perform the following end-to-end walkthrough against the running Docker Compose stack in both a **desktop browser (`1280×800`)** and a **mobile browser / touch emulation (`390×844`)**:

1. **Header, Status Bar & Crimson & Graphite Visual Audit (Desktop `1280×800`)**:
   - Confirm the top header stays on a single `48px` `#111114` row with `HABITS`, uppercase tabs (`TODAY`, `ROUTINES`, `READING`, `HABITS`, `HISTORY`), tabular `YYYY-MM-DD`, and `X / 14` badge chip.
   - Confirm `Healthy · 0.2.0 · production` and `Synced` appear exclusively in the `32px` `#111114` bottom status bar.
   - Visually inspect every view (`Today`, `Routines`, `Reading`, `Habits`, `History`, `Achievements`) to verify neutral dark graphite surfaces (`#1A1A20` canvas, `#23232C` flat `1px`-bordered panels, `#121217` wells), muted crimson accents strictly on primary CTAs/active tab/progress fills/unlocked tiles, zero gradients, zero frosted blurs, zero neon glows, zero decorative emojis, and zero `"immutable Session/Log history"` or RPG copy.
2. **Action-First `Today` & Persistent `Active Habits` Sidebar**:
   - Start with an empty database and confirm the calm `Empty` state (`"No habits scheduled for today"`, single `Add first habit` primary CTA, zero exclamation marks).
   - Click `+ Add habit` in the left sidebar (from `Today` or another tab) to create a Kettlebell habit, a Reading habit, and a simple generic habit (e.g., `"Morning walk"`).
   - Filter in the sidebar's `Filter by name` box: confirm matching rows filter live and non-matching text displays `"No habits match this filter"` cleanly.
   - Click a habit in the sidebar to focus it in `Today's Habits`.
   - Click (and test keyboard `Tab` + `Space`) an unchecked habit checkbox in `Today's Habits`: verify it checks off with `--cta-bg`, updates the sidebar dot, increments `SCHEDULED` and `LOGS TODAY`, updates streak (`1d` in `--accent-soft`), appends an entry in `Recent Activity` with monospace `HH:MM`, and unlocks the `First Step` achievement tile in the 6-column `Achievements` grid!
   - Click an already-checked habit checkbox and verify it opens `Log Session` to add another entry (preserving immutable `Session/Log` history without deleting logs).
   - Test `All | Remaining | Done` filters including `Filtered Empty` without collapsing the panel header.
3. **`Workout`, `Reading` & `Achievements` Integration (`v0.1.0` + `v0.2.0` Criteria)**:
   - On `Today`, click `Daily workout` from the `Workout` module (or switch to `Routines`), generate a `20 min` daily Kettlebell workout, run guided execution, confirm Crimson & Graphite-styled inline SVG movement animations + Pause/Play + `prefers-reduced-motion` static fallback, log sets/reps/weights (`kg`/`lb`), finish, and confirm `Today`'s `Workout` linear meter (`20 / 15 min`), `Recent Activity`, and `Workout History` update cleanly.
   - Add a book under `Reading`, return to `Today`, click `Log pages` in the `Reading` module, log pages, and verify the linear reading progress bar updates live.
   - Inspect the 6-column `Achievements` grid on `Today` (hover/focus tooltips) and click `View all` to verify the full `Achievements` catalog.
4. **Keyboard Accessibility & Loading Skeletons**:
   - Navigate the workspace with `Tab` / `Shift+Tab` / `Space` / `Enter` and verify clear `2px solid #DF4B5B` focus rings on every interactive control.
   - Throttle network in DevTools briefly and confirm structural `--skeleton` (`#292934`) loading skeletons appear with `aria-busy="true"`.
5. **Responsive Mobile Walkthrough (`390×844`, Touch Enabled)**:
   - Verify top navigation tabs scroll horizontally inside the `48px` header with zero wrapping and zero horizontal page overflow (`document.documentElement.scrollWidth <= window.innerWidth`).
   - Open and close the collapsible `Active Habits` rail toggle cleanly.
   - Verify `Today` collapses to a clean single column (`16px` padding), the `32px` bottom status bar is unobstructed, and guided Kettlebell workout controls + Pause/Play + habit checkboxes remain comfortably operable one-handed (`>= 44×44px`).

---

## 4. Phase Exit Criteria, `v0.2.0` Release Checklist & Self-Review

Before squash-merging `feat/phase-6-crimson-graphite-v020` into `main` and tagging **`v0.2.0`**, verify every item:

- [ ] **Git & Branch Discipline**: All commits live on `feat/phase-6-crimson-graphite-v020` (zero direct commits to `main`); branch integrates via GitHub PR **Squash and merge** followed by branch deletion.
- [ ] **All Paired Tasks Complete (`F1`–`F9` & `T1`–`T9`)**: Every feature task and its paired test task in [plan.md](./plan.md) are implemented and green.
- [ ] **Automated Tests & Full CI Green**: `Ruff`, `mypy`, `Biome`, `tsc --noEmit`, OpenAPI sync, `pytest` + `httpx`, `Vitest` + RTL (including `CopyAndVisualHygiene.test.tsx`), `vite build`, `Playwright` (`mobile-chromium` + `desktop-chromium`), and Docker Compose smoke check (`version: 0.2.0`) pass via `./scripts/check.sh` and **GitHub Actions**.
- [ ] **API-First Decoupling & Zero Migrations**: All `Today` telemetry, targets, summaries, streaks, daily generation, and achievement states remain strictly backend-computed; zero unrequested DB migrations or client-side business logic.
- [ ] **All `v0.1.0` & `v0.2.0` Release Criteria Verified**:
  - [ ] `v0.1.0` Criteria #1–#5 (Kettlebell workflow, Reading workflow, Automated Achievements across 3 categories, Domain Extensibility, API Decoupling) intact with zero regressions.
  - [ ] `v0.2.0` Criterion #1 (Duration-Based Daily Kettlebell Generation) verified.
  - [ ] `v0.2.0` Criterion #2 (Guided Exercise Form Animations + reduced-motion fallback) verified.
  - [ ] `v0.2.0` Criterion #3 (Crimson & Graphite Visual & Copy Fidelity across all views) verified.
  - [ ] `v0.2.0` Criterion #4 (Action-First `Today`, direct check-ins/logging, 4 states & keyboard accessibility) verified.
- [ ] **Manual Mobile & Desktop Walkthrough Completed**: Verified at `390×844` and `1280×800` against Docker Compose production containers.
- [ ] **Post-Merge `v0.2.0` Tag**: After squash-merging PR into `main` and pulling `main`, create and push annotated tag `git tag -a v0.2.0 -m "Release v0.2.0: Guided Kettlebell Workouts & Crimson & Graphite UI"`.
