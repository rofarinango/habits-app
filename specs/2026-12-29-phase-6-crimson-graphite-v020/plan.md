# Phase 6 Implementation Plan: Crimson & Graphite Workspace Redesign & `v0.2.0` Release Readiness

- **Phase**: Phase 6 — Crimson & Graphite Workspace Redesign & `v0.2.0` Release Readiness
- **Target Release**: `v0.2.0`
- **Date**: 2026-12-29
- **Branch**: `feat/phase-6-crimson-graphite-v020`
- **Requirements Reference**: [requirements.md](./requirements.md)

---

## 1. Technical Architecture & Impacted Areas

Aligned strictly with [specs/tech-stack.md](../tech-stack.md), all `Today` counters, daily workout/reading targets, workout/reading summaries, and achievement tile states are computed in FastAPI with zero database migrations, while the React + Tailwind v4 frontend is rebuilt onto the semantic **Crimson & Graphite** design token system:

- **Backend API, Schemas & Version (`backend/app/`)**:
  - `backend/app/core/config.py` & `backend/pyproject.toml`: Bump `app_version` / `version` from `0.1.0` to `0.2.0`.
  - `backend/app/schemas/achievement.py`: Extend `DashboardAchievementsSummary` with `items: list[AchievementResponse]` (preserving `total_count`, `unlocked_count`, `recent_unlocks`).
  - `backend/app/schemas/dashboard.py`: Add `today_logs_count`, `workout_target_minutes`, `today_reading_pages`, and `reading_target_pages` on `DashboardSummary`; add `DashboardWorkoutSummary` and `DashboardReadingSummary` models attached to `DashboardResponse`.
  - `backend/app/services/achievements.py` & `backend/app/services/dashboard.py`: Compute exact `as_of_date` session count, today's reading pages, server-derived daily workout (`15 min` fallback) and reading (`20 pp` fallback) targets from active domain `Habit.target_value`, primary routine summary for `workout_summary`, active book summary for `reading_summary`, and full ordered achievement list on `achievements_summary.items`.
- **OpenAPI Contract & Typed Client (`frontend/openapi.json`, `frontend/src/api/`, `frontend/package.json`)**:
  - Re-export `frontend/openapi.json` and regenerate `frontend/src/api/schema.d.ts`.
  - Bump `frontend/package.json` version to `0.2.0`.
  - Update `frontend/src/api/client.ts` & `frontend/src/api/queries.ts` with typed dashboard models and quick inline check-in mutation cache invalidation.
- **Design System Tokens & Shared UI Primitives (`frontend/src/index.css`, `frontend/src/components/ui/`)**:
  - `frontend/src/index.css`: Define all 23 Crimson & Graphite semantic CSS variables mapped to Tailwind v4 `@theme` tokens, global `2px solid #DF4B5B` `focus-visible` outline, `150ms ease` transition defaults, dark background/text base rules, and scrollbar-hide utility for mobile top nav tabs.
  - `frontend/src/components/ui/`: Restyle `button.tsx`, `card.tsx`, `badge.tsx`, `input.tsx`, `textarea.tsx`, `label.tsx`, `dialog.tsx` onto Crimson & Graphite hairline surfaces (`2px–4px` radii, zero blurs/gradients/shadows), and add `skeleton.tsx` (`aria-busy` structural skeletons) and `progress-bar.tsx` (`6px`/`8px` linear crimson meter).
- **Desktop-Client App Shell (`frontend/src/App.tsx`, `frontend/src/components/layout/`)**:
  - `TopClientHeader.tsx` *(new)*: Single-row `48px` `#111114` header (`HABITS` wordmark, horizontally scrollable uppercase tracked nav tabs with `2px` `#DF4B5B` bottom bar & `aria-current="page"`, tabular `YYYY-MM-DD`, compact `X / 14` achievements chip).
  - `ActiveHabitsSidebar.tsx` *(new)*: Persistent `240px–260px` `#16161A` rail on `md+` (collapsible panel on `< 768px`), `ACTIVE HABITS done/total`, `Filter by name` search well, `8px` completion dot + truncated title + tabular `Xd` streak, `+ Add habit` footer CTA opening `HabitFormDialog`, and complete 4 states.
  - `BottomStatusBar.tsx` *(new)*: `32px` `#111114` footer displaying `Healthy · 0.2.0 · production` (or `Checking...`/`Unavailable`) on the left and `Synced`/`Syncing...` on the right.
- **Action-First `Today` Workspace (`frontend/src/features/dashboard/`)**:
  - Rebuild `TodayDashboard.tsx` with focused submodules (`TodayActionBar.tsx`, `TodayHabitsPanel.tsx`, `RecentActivityPanel.tsx`, `TodayWorkoutModule.tsx`, `TodayReadingModule.tsx`, `TodayAchievementsShowcase.tsx`) delivering direct immutable check-ins, `All | Remaining | Done` filtering, sidebar selection sync, linear `tabular-nums` Workout & Reading meters with direct logging modals, and the 6-column square Lucide achievement icon showcase.
- **Cohesive Crimson & Graphite Redesign Across All Views (`frontend/src/features/`)**:
  - `routines/` (`RoutinesView`, `DailyWorkoutGeneratorCard`, `GuidedWorkoutSession`, `KettlebellHistoryPanel`, `RoutineFormDialog`, `KettlebellExerciseAnimation`, `kettlebellAnimations.css`).
  - `reading/` (`ReadingView`, `BookFormDialog`, `LogReadingDialog`, `ReadingHistoryPanel`).
  - `habits/` (`HabitsView`, `HabitFormDialog`, `LogSessionDialog`).
  - `history/` (`HistoryView`).
  - `achievements/` (`AchievementsView`, `AchievementUnlockBanner`, shared `achievementIcons.ts` Lucide icon mapper).
- **Testing & CI (`backend/tests/`, `frontend/src/test/`, `frontend/e2e/`)**:
  - Paired `pytest` + `httpx`, `Vitest` + React Testing Library (including cross-view copy & visual hygiene audit), `Playwright` (`mobile-chromium` `390×844` & `desktop-chromium` `1280×800`), and full `./scripts/check.sh` + Docker Compose production build verification.

---

## 2. Implementation & Paired Test Plan (Strict 1-to-1 Feature/Test Pairing)

Every feature task (`F1`–`F9`) is paired 1-to-1 with an immediately corresponding automated test task (`T1`–`T9`).

### Group 1: Backend `Today` Workspace Contract & `0.2.0` Version Metadata

- **F1 — Extend `GET /api/v1/dashboard` for Action-First `Today` Telemetry & Bump Backend Version to `0.2.0`**
  - **Deliverables**:
    - Bump `app_version: str = "0.2.0"` in `backend/app/core/config.py` and `version = "0.2.0"` in `backend/pyproject.toml`.
    - Extend `DashboardAchievementsSummary` (`backend/app/schemas/achievement.py`) with `items: list[AchievementResponse]` populated by `build_dashboard_achievements_summary` (`backend/app/services/achievements.py`).
    - Extend `DashboardSummary` (`backend/app/schemas/dashboard.py`) with `today_logs_count: int`, `workout_target_minutes: int`, `today_reading_pages: int`, and `reading_target_pages: int`, and add `DashboardWorkoutSummary` (`workout_summary`) and `DashboardReadingSummary` (`reading_summary`) on `DashboardResponse`.
    - Implement server-side computation in `backend/app/services/dashboard.py`: exact `as_of_date` log count, today's reading pages, target derivation from active Kettlebell/Reading `Habit.target_value` (fallbacks `15` min / `20` pp), primary Kettlebell routine summary, and active book summary.
  - **Dependencies**: None.
- **T1 — Backend Dashboard Contract, Target Derivation & `0.2.0` Health Tests (Paired with F1)**
  - **Test Framework**: `pytest` + `httpx` (`backend/tests/test_dashboard_api.py`, `backend/tests/test_health.py`).
  - **Assertions**:
    - `GET /api/v1/health` returns `version == "0.2.0"`.
    - `GET /api/v1/dashboard` returns `today_logs_count` counting only `as_of_date` logs (excluding yesterday's logs even when present in `recent_sessions`).
    - Default daily targets fall back to `15` workout minutes and `20` reading pages when no custom targets exist, and honor active Kettlebell/Reading `Habit.target_value` when configured.
    - `workout_summary` reflects Kettlebell minutes, rest-day status, streak, logged session count, and active routine summary; `reading_summary` reflects today's logged pages and active book progress.
    - `achievements_summary.items` returns all 14 catalog achievements with accurate `locked`/`in_progress`/`unlocked` states matching `/api/v1/achievements`.

### Group 2: OpenAPI Contract Sync & Typed Frontend Client/Hooks

- **F2 — Regenerate OpenAPI Schema, TypeScript Client & Quick Check-In Mutation Hooks + Bump Frontend `0.2.0`**
  - **Deliverables**:
    - Bump `version` to `"0.2.0"` in `frontend/package.json`.
    - Re-export `frontend/openapi.json` and regenerate `frontend/src/api/schema.d.ts`.
    - Export typed `DashboardWorkoutSummary`, `DashboardReadingSummary`, and updated `DashboardResponse` aliases in `frontend/src/api/client.ts`.
    - Add/update quick check-in mutation hook in `frontend/src/api/queries.ts` ensuring immediate invalidation of `dashboard`, `habits`, `sessions`, `achievements`, `kettlebellHistory`, and `readingHistory`.
  - **Dependencies**: F1.
- **T2 — OpenAPI Drift Check, Strict Typecheck & API Client Unit Tests (Paired with F2)**
  - **Test Framework**: `./scripts/check_openapi_sync.sh`, `pnpm --dir frontend typecheck` (`tsc --noEmit`), and `Vitest` (`frontend/src/test/api-client.test.ts`).
  - **Assertions**: Zero OpenAPI schema/types diff, zero TypeScript errors, updated `DashboardResponse` typing compiles cleanly, and quick check-in mutation calls `POST /api/v1/sessions` and invalidates dependent caches.

### Group 3: Crimson & Graphite Design Token System & Shared UI Primitives

- **F3 — Implement Crimson & Graphite Token Layer & Refactor Shared UI Primitives**
  - **Deliverables**:
    - `frontend/src/index.css`: Replace V1 light-slate theme with all 23 semantic Crimson & Graphite CSS variables (`--surface-chrome` through `--skeleton`) mapped to Tailwind v4 `@theme` tokens, global `2px solid #DF4B5B` `focus-visible` outline (`outline-offset: 2px`), `150ms ease` transitions, dark canvas defaults (`bg-surface-canvas text-text-primary`), and `.no-scrollbar` utility for mobile top nav scrolling.
    - Refactor `frontend/src/components/ui/button.tsx`, `card.tsx`, `badge.tsx`, `input.tsx`, `textarea.tsx`, `label.tsx`, and `dialog.tsx` to use Crimson & Graphite hairline surfaces (`rounded-sm`, `1px` `--border-subtle`, `--cta-bg`/`--cta-border`/`--cta-fg` primary buttons, `--surface-well` inputs, zero `backdrop-blur`, zero gradients, zero heavy shadows).
    - Add `frontend/src/components/ui/skeleton.tsx` (`Skeleton`, `aria-busy` layout blocks in `--skeleton`) and `frontend/src/components/ui/progress-bar.tsx` (accessible `role="progressbar"` in `6px`/`8px` height with `--surface-well` track and `--accent` fill).
  - **Dependencies**: F2.
- **T3 — Design System Primitives, Focus Ring, ProgressBar & Skeleton Unit Tests (Paired with F3)**
  - **Test Framework**: `Vitest` + React Testing Library (`frontend/src/test/DesignSystemPrimitives.test.tsx`).
  - **Assertions**:
    - `frontend/src/index.css` defines every required Crimson & Graphite hex token verbatim and contains zero `backdrop-blur`, `linear-gradient`, or leftover V1 light-slate tokens.
    - `Button`, `Card`, `Badge`, `Input`, `Dialog`, `Skeleton`, and `ProgressBar` render with semantic token classes, proper ARIA roles (`progressbar`, `aria-valuenow`), crisp `rounded-sm` geometry, and zero hardcoded slate/blue/indigo classes.

### Group 4: Steam-Inspired Desktop-Client App Shell (`48px` Header, Persistent `Active Habits` Rail & `32px` Status Bar)

- **F4 — Build Top Client Chrome, Persistent Left `Active Habits` Library Sidebar & Bottom Status Bar**
  - **Deliverables**:
    - `frontend/src/components/layout/TopClientHeader.tsx`: Single-row `48px` `--surface-chrome` header with `HABITS` wordmark, horizontally scrollable uppercase tracked tabs (`TODAY`, `ROUTINES`, `READING`, `HABITS`, `HISTORY`) with `2px` `--accent` bottom border + `aria-current="page"` + `>= 44px` touch targets, tabular `YYYY-MM-DD`, and compact `X / 14` achievements chip (zero `Healthy`, version, or refresh button).
    - `frontend/src/components/layout/ActiveHabitsSidebar.tsx`: Persistent `240px–260px` `--surface-sidebar` rail on `md+` (collapsible panel behind an accessible toggle button on `< 768px`), displaying `ACTIVE HABITS done/total`, `Filter by name` search well, habit rows (`8px` `--accent` dot / muted ring, truncated name, right-aligned tabular `Xd` streak, `--surface-selected` active highlight), footer `+ Add habit` button opening `HabitFormDialog`, and `Populated`/`Loading`/`Empty`/`Filtered Empty` states.
    - `frontend/src/components/layout/BottomStatusBar.tsx`: `32px` `--surface-chrome` status bar with status dot + `Healthy · 0.2.0 · production` (or degraded/checking state) on the left and live `Synced` / `Syncing...` state on the right.
    - `frontend/src/App.tsx`: Wire the desktop-client layout shell, cross-view `selectedHabitId` focus coordination (clicking a habit in the sidebar switches to `Today` and highlights it), global `+ Add habit` dialog trigger, and removal of V1's fixed bottom mobile tab bar.
  - **Dependencies**: F3.
- **T4 — App Shell, Persistent Sidebar & Status Bar Component Tests (Paired with F4)**
  - **Test Framework**: `Vitest` + React Testing Library (`frontend/src/test/App.test.tsx`, `frontend/src/test/ActiveHabitsSidebar.test.tsx`).
  - **Assertions**:
    - Top header renders single-row `HABITS`, all 5 nav tabs with `aria-current="page"`, tabular date, and `X / 14` chip—and does NOT contain `Healthy`, `0.2.0`, or a manual refresh button.
    - Bottom status bar displays `Healthy · 0.2.0 · production` and `Synced` (and handles degraded/error health gracefully).
    - Left `Active Habits` rail renders across tabs, filters by name (`Populated` and `Filtered Empty: "No habits match this filter"`), shows `Loading` skeletons (`aria-busy="true"`) and `Empty` state, selects/focuses a habit into `Today`, and opens `HabitFormDialog` via `+ Add habit`.
    - Keyboard navigation (`Tab`, `Enter`) and copy hygiene (zero emojis, zero banned terms).

### Group 5: Action-First `Today` Workspace (Action Bar + 2-Column `7/5` Stage)

- **F5 — Rebuild `TodayDashboard` with Action Bar, Inline Immutable Check-Ins, Recent Activity & Side Modules**
  - **Deliverables**:
    - `frontend/src/features/dashboard/TodayActionBar.tsx`: Context-aware `40px` primary CTA (`Check in next` / `Log workout` / `Add first habit`), tabular telemetry (`SCHEDULED X / Y done`, `WORKOUT X / Y min`, `LOGS TODAY N`), and right-aligned `ACHIEVEMENTS X / 14` `6px` progress bar.
    - `frontend/src/features/dashboard/TodayHabitsPanel.tsx`: `TODAY'S HABITS` hairline panel with `All | Remaining | Done` segmented filter, custom accessible checkboxes (`role="checkbox"`, `aria-checked`, `--cta-bg` fill when checked; unchecked triggers immediate append-only `POST /api/v1/sessions`, checked opens `LogSessionDialog` without deleting logs), selected-habit highlighting synced with the sidebar, calm `Empty` (`"No habits scheduled for today"` + `Add first habit`, zero exclamation marks), and `Filtered Empty` (`"No habits match this filter"` preserving header).
    - `frontend/src/features/dashboard/RecentActivityPanel.tsx`: `RECENT ACTIVITY` hairline panel with tabular entry count, monospace `HH:MM` timestamps, plain-language descriptions, and neutral tags (`Habit`, `Workout`, `Reading`).
    - `frontend/src/features/dashboard/TodayWorkoutModule.tsx`: Lucide `Dumbbell` + `WORKOUT` + `Kettlebell`/`Rest day` pill, routine summary, `Today X / Y min` + `8px` progress bar, streak/logged footer, `+ Log session` (opens `LogSessionDialog`) + `Daily workout` link to `Routines`.
    - `frontend/src/features/dashboard/TodayReadingModule.tsx`: Lucide `BookOpen` + `READING` + `X / Y pp`, active book/chapter subtitle, `8px` progress bar, `Log pages` (opens `LogReadingDialog` directly on `Today`, or `Add book` routing to `Reading` when empty).
    - `frontend/src/features/dashboard/TodayAchievementsShowcase.tsx`: `ACHIEVEMENTS X of 14`, 6-column `aspect-square` Lucide icon tile grid (locked `--surface-well` `45%` opacity vs unlocked `#311F24`/`#78333E` `#F06B79` icon with accessible title & unlock-condition tooltips), and `View all` link.
    - `frontend/src/features/dashboard/TodayDashboard.tsx`: Compose the Action Bar, `lg:grid-cols-12` (`7/5`) stage, structural `aria-busy="true"` loading skeleton matching the exact 2-column layout, inline feedback status, and `AchievementUnlockBanner`.
  - **Dependencies**: F4.
- **T5 — Action-First `Today` Workspace, Immutable Check-In, 4-State & Keyboard Tests (Paired with F5)**
  - **Test Framework**: `Vitest` + React Testing Library (`frontend/src/test/TodayDashboard.test.tsx`).
  - **Assertions**:
    - Checking an unchecked habit (click and keyboard `Space`/`Enter`) appends an immutable `Session/Log` via `POST /api/v1/sessions` and updates streak feedback / unlock banner; clicking a checked habit opens `LogSessionDialog` without deleting logs.
    - Action bar primary CTA switches cleanly across `Add first habit` (empty), `Check in next` (remaining habits), and `Log workout` (all scheduled habits completed).
    - `All | Remaining | Done` filters update list rows and render `"No habits match this filter"` without collapsing panel header.
    - `Loading` state renders structural `aria-busy="true"` skeletons; `Empty` state renders `"No habits scheduled for today"` with zero exclamation marks.
    - `Workout`, `Reading`, and 6-column `Achievements` icon showcase render live tabular meters, unlocked vs locked tile styles, tooltips, and direct logging dialogs.
    - Zero occurrences of `"immutable Session/Log history"`, RPG terms, or decorative emojis.

### Group 6: Crimson & Graphite Redesign of `Routines` & Guided SVG Animations

- **F6 — Unify `Routines`, Daily Kettlebell Generator, Guided Execution & SVG Animations onto Crimson & Graphite**
  - **Deliverables**:
    - Restyle `frontend/src/features/routines/RoutinesView.tsx`, `DailyWorkoutGeneratorCard.tsx`, `GuidedWorkoutSession.tsx`, `KettlebellHistoryPanel.tsx`, `RoutineFormDialog.tsx`, `animations/KettlebellExerciseAnimation.tsx`, and `animations/kettlebellAnimations.css` onto Crimson & Graphite semantic tokens (`--surface-panel`, `--surface-well`, `--border-subtle`, `--accent`, `--accent-soft`, `--cta-bg`, `font-mono tabular-nums`, Lucide `16px` monochrome icons, crisp `rounded-sm` geometry).
    - Preserve `>= 44×44px` mobile touch targets on duration presets, Pause/Play toggle, set inputs, and completion CTAs, plus `@media (prefers-reduced-motion: reduce)` static keyframe fallback.
    - Ensure complete `Populated`, `Loading` (`aria-busy` skeletons), `Empty`, and `Filtered Empty` states and clean user-facing copy (zero `"Session/Log"` jargon or emojis).
  - **Dependencies**: F3, F4.
- **T6 — `Routines`, Daily Generator & Guided Animation Redesign Tests (Paired with F6)**
  - **Test Framework**: `Vitest` + React Testing Library (`frontend/src/test/RoutinesView.test.tsx`, `frontend/src/test/DailyWorkoutGeneratorCard.test.tsx`, `frontend/src/test/GuidedWorkoutSession.test.tsx`, `frontend/src/test/KettlebellHistoryPanel.test.tsx`, `frontend/src/test/KettlebellExerciseAnimation.test.tsx`).
  - **Assertions**:
    - All Phase 2 (custom templates, guided execution, `kg`/`lb` volume history) and Phase 5 (duration presets `10`–`45`, custom `5`–`60`, deterministic preview, Save as Routine, all 8 SVG animations, Pause/Play, reduced-motion) behaviors remain green.
    - Loading skeletons (`aria-busy`), calm empty states, `tabular-nums` telemetry, and copy hygiene pass across every Routines component.

### Group 7: Crimson & Graphite Redesign of `Reading`, `Habits` & Shared Modals

- **F7 — Unify `Reading`, `Habits` & Logging/Form Dialogs onto Crimson & Graphite**
  - **Deliverables**:
    - Restyle `frontend/src/features/reading/ReadingView.tsx`, `BookFormDialog.tsx`, `LogReadingDialog.tsx`, and `ReadingHistoryPanel.tsx` with flat hairline panels, `8px` crimson reading progress bars, tabular pages/chapters, `--surface-well` inputs, and complete 4 states (`Queue` / `Currently Reading` / `Completed` filter tabs with calm `Filtered Empty`).
    - Restyle `frontend/src/features/habits/HabitsView.tsx`, `HabitFormDialog.tsx`, and `frontend/src/features/dashboard/LogSessionDialog.tsx` with flat hairline panels, `--surface-well` controls, tabular streaks/targets, and calm copy (removing any remaining `"Session/Log"` technical copy or exclamation marks).
  - **Dependencies**: F3, F4.
- **T7 — `Reading`, `Habits` & Dialogs Redesign Tests (Paired with F7)**
  - **Test Framework**: `Vitest` + React Testing Library (`frontend/src/test/ReadingView.test.tsx`, `frontend/src/test/LogReadingDialog.test.tsx`, `frontend/src/test/ReadingHistoryPanel.test.tsx`, `frontend/src/test/HabitsView.test.tsx`).
  - **Assertions**:
    - Complete book CRUD, status filtering (`Filtered Empty`), incremental pages/chapters logging, book completion, and habit CRUD/archiving remain green.
    - Loading skeletons (`aria-busy`), calm empty states, `tabular-nums` progress displays, keyboard accessibility, and zero banned copy/emojis pass.

### Group 8: Crimson & Graphite Redesign of `History`, `Achievements` & Cross-View Hygiene Guardrail

- **F8 — Unify `History`, `Achievements` & Unlock Banner onto Crimson & Graphite + Shared Lucide Achievement Icon Map**
  - **Deliverables**:
    - Add `frontend/src/features/achievements/achievementIcons.ts` mapping every catalog achievement key/category to a crisp monochrome `16px` Lucide icon (shared with `TodayAchievementsShowcase`).
    - Restyle `frontend/src/features/achievements/AchievementsView.tsx` and `AchievementUnlockBanner.tsx` with `--badge-unlocked-bg` (`#311F24`) / `--badge-unlocked-border` (`#78333E`) unlocked tiles, `--surface-well` `45%` opacity locked wells, `8px` linear progress bars, category/status filters (`Filtered Empty`), and calm crimson unlock banner.
    - Restyle `frontend/src/features/history/HistoryView.tsx` with flat hairline rows, monospace dates/timestamps/quantities, filter controls (`Filtered Empty`), and plain-language labels (zero `"immutable Session/Log history"`).
  - **Dependencies**: F3, F4, F5.
- **T8 — `History`, `Achievements` & Automated Cross-View Copy/Visual Hygiene Tests (Paired with F8)**
  - **Test Framework**: `Vitest` + React Testing Library (`frontend/src/test/HistoryView.test.tsx`, `frontend/src/test/AchievementsView.test.tsx`, `frontend/src/test/AchievementUnlockBanner.test.tsx`, and new `frontend/src/test/CopyAndVisualHygiene.test.tsx`).
  - **Assertions**:
    - `HistoryView`, `AchievementsView`, and `AchievementUnlockBanner` render accurately across `Populated`, `Loading` (`aria-busy`), `Empty`, and `Filtered Empty` states with `kg`/`lb` toggle preserved.
    - `CopyAndVisualHygiene.test.tsx` statically scans `frontend/src/` (excluding tests) and asserts: zero banned backend jargon (`immutable Session/Log`), zero banned RPG terms (`\bXP\b`, `Quests`, `Contracts`, `STR/WIS`, `Buff`, `Boss`), zero decorative emojis in UI strings, zero `backdrop-blur`, zero `bg-gradient-`, and zero leftover V1 default `slate-`/`indigo-`/`blue-` utility classes.

### Group 9: `v0.2.0` Mobile & Desktop Playwright E2E Suite, Non-Regression & Release Readiness

- **F9 — Update Existing E2E Suites & Add Dedicated Phase 6 Crimson & Graphite E2E Verification**
  - **Deliverables**:
    - Update selectors in existing E2E specs (`frontend/e2e/health.spec.ts`, `habits.spec.ts`, `kettlebell.spec.ts`, `reading.spec.ts`, `achievements.spec.ts`, `phase5-kettlebell-generator.spec.ts`) to align with the `48px` top nav, `32px` bottom status bar (`Healthy · 0.2.0 · production`), persistent sidebar, and Crimson & Graphite labels while keeping every `v0.1.0` and Phase 5 assertion intact.
    - Author `frontend/e2e/phase6-crimson-graphite.spec.ts` covering desktop (`1280×800`) and mobile (`390×844`) layouts, Crimson & Graphite computed background/token checks, single-row `48px` header & `32px` bottom status bar, persistent `Active Habits` sidebar search + `Filtered Empty`, direct inline habit check-in on `Today` (verifying immutability + streak update + `Recent Activity`), `Workout` & `Reading` linear progress bars + quick-log dialogs, 6-column `Achievements` square tile grid unlocking live, keyboard `Tab` + `Space`/`Enter` navigation with `#DF4B5B` focus ring, and zero horizontal overflow on `390×844`.
  - **Dependencies**: F5, F6, F7, F8.
- **T9 — Full Mobile/Desktop Playwright E2E, Local CI Parity (`./scripts/check.sh`) & Docker `v0.2.0` Smoke Verification (Paired with F9)**
  - **Test Framework**: `Playwright` (`mobile-chromium` `390×844` & `desktop-chromium` `1280×800`) + full `./scripts/check.sh` + Docker Compose production smoke test.
  - **Assertions**:
    - Every `Playwright` spec (all `v0.1.0` baseline specs, Phase 5 daily generator/animations spec, and Phase 6 Crimson & Graphite spec) passes on both mobile and desktop viewports.
    - Full `./scripts/check.sh` (`verify-governance`, `verify-ci`, `Ruff`, `mypy`, `Biome`, `tsc --noEmit`, `check-openapi`, `pytest`, `Vitest`, `vite build`, `Playwright`, `test-docker` returning `"version":"0.2.0"`) exits `0`.

---

## 3. API Contract, Migrations & Sequencing Notes

1. **Zero Database Migrations**: Phase 6 requires no Alembic migrations—all new `GET /api/v1/dashboard` fields are computed from existing `habits`, `routines`, `books`, `session_logs`, and `achievement_unlocks` tables.
2. **Strict Sequencing**: Complete **F1/T1 → F2/T2** (regenerate `frontend/openapi.json` and `frontend/src/api/schema.d.ts`) before building **F4–F8**, and complete **F3/T3** (Crimson & Graphite tokens & UI primitives) before restyling any shell or feature views.
3. **Backward Compatibility**: Existing `GET /api/v1/dashboard` fields (`as_of_date`, `summary.total_active_habits`, `summary.scheduled_today_count`, `summary.completed_today_count`, `summary.today_workout_minutes`, `today_habits`, `active_books`, `achievements_summary.total_count/unlocked_count/recent_unlocks`, `recent_sessions`) remain intact and strictly additive.
4. **`v0.2.0` Release Tagging**: Tagging **`v0.2.0`** happens strictly **after** `feat/phase-6-crimson-graphite-v020` passes GitHub Actions CI, completes manual mobile & desktop walkthroughs, and is squash-merged into `main`.

---

## 4. Risks & Mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| Existing `Vitest` & `Playwright` tests rely on V1 copy (e.g., `"Healthy"` in header, V1 bottom mobile nav, or `"Log Session"` card structure) | Broad test churn across Phase 1–5 suites | Update each view's paired test suite immediately in `T4`–`T8` and update E2E selectors in `F9/T9` without weakening a single behavioral assertion. |
| Left `Active Habits` sidebar crowds `< 768px` mobile screens or causes horizontal overflow | Violates mobile ergonomics & `v0.2.0` acceptance criteria | Collapse the sidebar behind a clean toggle on `< 768px`, use horizontally scrollable `48px` header nav tabs, and assert `scrollWidth <= clientWidth` in mobile Playwright E2E. |
| Hardcoded Tailwind colors (`slate-*`, `emerald-*`, `backdrop-blur`) or banned jargon linger in one of the 6 views or modals | Violates `v0.2.0` Criterion #3 (Visual & Copy Fidelity) | Enforce automated static + rendered checks in `T8` (`CopyAndVisualHygiene.test.tsx`) across all `frontend/src/` files. |
| Clicking an already-checked `Today` checkbox could confuse users expecting uncheck | Conflicts with immutable `Session/Log` invariant | Make checked state visually clear (`--cta-bg` check + muted strikethrough title + tooltip/aria-description `"Completed today — click to log another session"`), opening `LogSessionDialog` cleanly without mutating history. |
| Version bump `0.1.0` → `0.2.0` breaks health assertions in `test_health.py` or `health.spec.ts` | Fails backend/E2E/Docker smoke checks | Update `config.py`, `pyproject.toml`, `frontend/package.json`, `health.spec.ts`, and verify `/api/v1/health` in `T1` and `T9` (including Docker Compose check). |

---

## 5. Paired Task Audit

| Feature Task | Paired Test Task | Test Suite |
|---|---|---|
| F1 | T1 | `pytest` + `httpx` (`test_dashboard_api.py`, `test_health.py`) |
| F2 | T2 | `./scripts/check_openapi_sync.sh`, `tsc --noEmit`, `Vitest` (`api-client.test.ts`) |
| F3 | T3 | `Vitest` + RTL (`DesignSystemPrimitives.test.tsx`) |
| F4 | T4 | `Vitest` + RTL (`App.test.tsx`, `ActiveHabitsSidebar.test.tsx`) |
| F5 | T5 | `Vitest` + RTL (`TodayDashboard.test.tsx`) |
| F6 | T6 | `Vitest` + RTL (`RoutinesView`, `DailyWorkoutGeneratorCard`, `GuidedWorkoutSession`, `KettlebellHistoryPanel`, `KettlebellExerciseAnimation` tests) |
| F7 | T7 | `Vitest` + RTL (`ReadingView`, `LogReadingDialog`, `ReadingHistoryPanel`, `HabitsView` tests) |
| F8 | T8 | `Vitest` + RTL (`HistoryView`, `AchievementsView`, `AchievementUnlockBanner`, `CopyAndVisualHygiene` tests) |
| F9 | T9 | `Playwright` (`mobile-chromium` `390×844` & `desktop-chromium` `1280×800`) + full `./scripts/check.sh` & Docker smoke check |

**Audit Result**: 9 of 9 feature tasks paired 1-to-1 with 9 test tasks (zero unpaired tasks).
