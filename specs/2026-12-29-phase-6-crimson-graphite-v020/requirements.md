# Phase 6 Requirements: Crimson & Graphite Workspace Redesign & `v0.2.0` Release Readiness

- **Phase**: Phase 6 — Crimson & Graphite Workspace Redesign & `v0.2.0` Release Readiness
- **Target Release**: `v0.2.0`
- **Date**: 2026-12-29
- **Branch**: `feat/phase-6-crimson-graphite-v020`
- **Constitution References**: [specs/mission.md](../mission.md), [specs/roadmap.md](../roadmap.md), [specs/tech-stack.md](../tech-stack.md), [specs/vision0.2/v01feedback.md](../vision0.2/v01feedback.md)

---

## 1. Goal & Context

The `v0.1.0` baseline and Phase 5 delivered all core product functionality—generic `Habit` management, custom & duration-based daily Kettlebell `Routine` execution with guided self-hosted SVG animations, Book Reading tracking, immutable `Session/Log` persistence, deterministic `Streak` computation, and the Steam-like `Achievement` Engine—but the V1 web UI still reads as a plain light-slate admin prototype with wrapped header telemetry, exposed backend jargon, passive nested cards, and no direct check-in flow on `Today`.

Phase 6 completes the **`v0.2.0`** release by:
1. Establishing the semantic **Crimson & Graphite** design token system and Lucide monochrome `16px` iconography across the entire web application.
2. Rebuilding the app shell and `Today` workspace into an action-first Steam-inspired desktop-client workspace (`48px` top chrome, persistent `240px–260px` left `Active Habits` rail on `md+`, action & metrics strip, 2-column `7/5` stage, and `32px` bottom status bar) while preserving responsive `< 768px` one-handed mobile usability.
3. Unifying `Routines` (including Phase 5's daily Kettlebell generator and guided SVG animations), `Reading`, `Habits`, `History`, and `Achievements` onto the same Crimson & Graphite visual language, strict copy hygiene, keyboard accessibility, and complete 4-state coverage (`Populated`, `Loading`, `Empty`, `Filtered Empty`).
4. Extending FastAPI's `GET /api/v1/dashboard` contract so all `Today` counters, daily workout/reading targets, and achievement tile states stay strictly server-computed, bumping the application version to **`0.2.0`**, and verifying every `v0.1.0` and `v0.2.0` release criterion before tagging **`v0.2.0`**.

All specifications, data models, API contracts, and code use the canonical domain glossary verbatim (`Habit`, `Routine`, `Session/Log`, `Streak`, `Achievement`), while user-facing UI copy translates technical concepts into plain habit-tracking language.

---

## 2. In-Scope Functional Requirements

### FR-1: Backend `Today` Workspace Summary, Daily Targets & Achievement Showcase Contract
- Extend `GET /api/v1/dashboard` (Pydantic v2 schemas in `backend/app/schemas/dashboard.py` and `backend/app/schemas/achievement.py`, computed in `backend/app/services/dashboard.py`) with zero database migrations and zero breaking changes to existing fields:
  - `DashboardSummary`: add `today_logs_count: int` (exact count of `Session/Log` entries recorded on `as_of_date`, distinct from multi-day `recent_sessions`), `workout_target_minutes: int`, `today_reading_pages: int`, and `reading_target_pages: int`.
  - Server-side target derivation: compute `workout_target_minutes` from the user's active `kettlebell`-domain `Habit.target_value` when configured (rounded positive integer), falling back to `15` minutes; compute `reading_target_pages` from the user's active `reading`-domain `Habit.target_value` when configured (rounded positive integer), falling back to `20` pages.
  - `DashboardWorkoutSummary` (included on `DashboardResponse` as `workout_summary`): expose active Kettlebell `Habit` metadata (when present), `is_rest_day`, `today_minutes`, `target_minutes`, `current_streak`, `longest_streak`, `total_sessions`, and a concise active `Routine` summary label (e.g., primary routine name + exercise count, or calm default) computed server-side.
  - `DashboardReadingSummary` (included on `DashboardResponse` as `reading_summary`): expose `today_pages`, `target_pages`, `active_book` summary (title, author, chapters/pages read), and active `reading`-domain `Habit` ID when present.
  - `DashboardAchievementsSummary`: include `items: list[AchievementResponse]` (all evaluated catalog achievements in deterministic order with `key`, `title`, `description`, `category`, `domain`, `status`, `percent_complete`, and `unlocked_at`) alongside `total_count`, `unlocked_count`, and `recent_unlocks` so the 6-column `Achievements` square badge grid on `Today` renders live locked/unlocked states from a single server-derived payload.
- Bump application version from `0.1.0` to **`0.2.0`** in `backend/app/core/config.py`, `backend/pyproject.toml`, and `frontend/package.json` so `/api/v1/health` and the `32px` bottom status bar report `0.2.0`.

### FR-2: OpenAPI Contract Sync & Typed Client Hooks
- Re-export `frontend/openapi.json` from FastAPI and regenerate `frontend/src/api/schema.d.ts` with zero drift (`./scripts/check_openapi_sync.sh`).
- Update `frontend/src/api/client.ts` and `frontend/src/api/queries.ts` to expose typed access to the extended `DashboardResponse` and a quick inline check-in mutation helper (posting to `POST /api/v1/sessions` and invalidating `dashboard`, `habits`, `sessions`, `achievements`, `kettlebellHistory`, and `readingHistory`).

### FR-3: Crimson & Graphite Semantic Design Token System & UI Primitives
- Implement all **23 semantic Crimson & Graphite CSS custom properties** in `frontend/src/index.css` mapped into Tailwind v4 `@theme` tokens (strict dark theme only; zero light-slate/blue/indigo Tailwind default colors in components):
  - Surfaces: `--surface-chrome` (`#111114`), `--surface-sidebar` (`#16161A`), `--surface-canvas` (`#1A1A20`), `--surface-actionbar` (`#202028`), `--surface-panel` (`#23232C`), `--surface-panel-hover` (`#2B2B36`), `--surface-selected` (`#2E2933`), `--surface-well` (`#121217`), `--skeleton` (`#292934`).
  - Borders: `--border-subtle` (`#31313D`), `--border-strong` (`#444454`).
  - Text: `--text-primary` (`#F1F1F5`), `--text-secondary` (`#C4C4D0`), `--text-muted` (`#8A8A9C`).
  - Accents & CTAs: `--accent` (`#DF4B5B`), `--accent-soft` (`#F06B79`), `--cta-bg` (`#C93B4B`), `--cta-hover` (`#DC4859`), `--cta-active` (`#B0313F`), `--cta-border` (`#E65C6B`), `--cta-fg` (`#FFF5F6`).
  - Unlocked badge tiles: `--badge-unlocked-bg` (`#311F24`), `--badge-unlocked-border` (`#78333E`).
- Enforce geometry, typography, and motion rules across shared UI primitives (`frontend/src/components/ui/`):
  - `1px` hairline borders (`--border-subtle`), crisp `2px–4px` border radius (`rounded-sm`), `4px/8px` spacing scale, `150ms ease` transitions on color/background/border/opacity.
  - `font-mono tabular-nums` on all dates, fractions, durations, streaks, page counts, weights, volumes, and timestamps.
  - Monochrome `16px` Lucide (`lucide-react`) icons across navigation, modules, controls, and achievement tiles.
  - Global `outline: 2px solid #DF4B5B; outline-offset: 2px` on `:focus-visible`.
  - Provide reusable `Skeleton` (`aria-busy="true"` blocks using `--skeleton`) and linear `ProgressBar` (`6px` / `8px` `--surface-well` track, `--accent` fill) primitives.

### FR-4: Desktop-Client App Shell (`48px` Header, Persistent `Active Habits` Rail, `32px` Status Bar & `< 768px` Responsive Behavior)
- **Top Client Chrome (`48px`, `--surface-chrome`)**:
  - Single-row layout—never wraps onto two rows.
  - Left: `HABITS` wordmark + single-row uppercase tracked navigation tabs (`TODAY`, `ROUTINES`, `READING`, `HABITS`, `HISTORY`). Active tab displays `--accent-soft` text, `2px` bottom border in `--accent`, and `aria-current="page"`.
  - Right: tabular current date (`YYYY-MM-DD`) and compact achievements counter button (`X / 14`) routing to `Achievements` (`aria-current="page"` when active).
  - Remove `Healthy`, version/environment string, and manual refresh button from the top header.
- **Persistent Left `Active Habits` Library Sidebar (`240px–260px` on `md+`, `--surface-sidebar`)**:
  - Visible across all views on `md+` desktop screens.
  - Header: `ACTIVE HABITS` + live tabular completion ratio (`done/total`).
  - Search input (`Filter by name`) using `--surface-well` and `1px` `--border-subtle`.
  - Dense scannable rows with `8px` completion dot (solid `--accent` when completed today, muted ring when remaining), truncated habit name, and right-aligned tabular streak (`Xd`). Clicking a row selects/focuses that habit on `Today` (switching to `Today` if invoked from another tab) with `--surface-selected` highlight.
  - Footer CTA: full-width secondary `+ Add habit` button opening `HabitFormDialog` from any view.
  - Complete states: `Populated`, `Loading` (`aria-busy` skeleton rows), `Empty`, and `Filtered Empty` (`"No habits match this filter"`).
- **Bottom Status Bar (`32px`, `--surface-chrome`)**:
  - Left: status indicator dot + `Healthy · 0.2.0 · production` (or `Checking...` / `Unavailable` on degraded/error state).
  - Right: automatic sync indicator (`Synced` or `Syncing...` derived from TanStack Query fetching state).
- **Responsive Mobile Behavior (`< 768px`)**:
  - Top nav tabs scroll horizontally inside the `48px` header (`overflow-x-auto`, `>= 44px` touch target height, zero wrapping, zero page-level horizontal overflow).
  - Remove the V1 fixed bottom mobile nav bar so the `32px` bottom status bar remains unobstructed and vertical screen space is maximized.
  - Left `Active Habits` rail collapses behind an accessible `Active Habits` toggle button/panel on `< 768px`.

### FR-5: Action-First `Today` Workspace
- **Workspace Action & Metrics Strip (`--surface-actionbar`, `border-b`)**:
  - Context-aware `40px` primary CTA (`--cta-bg`, `--cta-border`, `--cta-fg`):
    - `Check in next` when scheduled/active habits remain unchecked (immediately appends an immutable `Session/Log` for the next unchecked habit using its target/default quantity of `1`).
    - `Log workout` when daily habits are completed (opens `LogSessionDialog` for the active Kettlebell habit or routes to `Routines`).
    - `Add first habit` when the user has zero active habits (opens `HabitFormDialog`).
  - Compact tabular telemetry row: `SCHEDULED` (`X / Y done`), `WORKOUT` (`X / Y min`), `LOGS TODAY` (`N`).
  - Right-aligned `ACHIEVEMENTS` (`X / 14`) with a slim `6px` linear progress bar (`--surface-well` track, `--accent` fill).
- **Main 2-Column Content Stage (`lg:grid-cols-12`, `7 / 5` split, collapsing to 1 column with `16px` padding on `< 768px`)**:
  - **Left Column (`7 cols`)**:
    1. **`Today's Habits` Panel (`--surface-panel`, `1px` border)**:
       - Header: `TODAY'S HABITS` + segmented filter (`All` | `Remaining` | `Done`).
       - Rows (`divide-y`): custom accessible checkbox (`role="checkbox"`, `aria-checked`, `--cta-bg` fill when checked), habit title (strikethrough + muted when done), metadata line (domain/routine, target, last logged), and right-aligned tabular streak (`Xd` in `--accent-soft`).
       - **Immutable Check-In Behavior**: clicking or pressing `Space`/`Enter` on an unchecked habit appends a new immutable `Session/Log` (`POST /api/v1/sessions` with target/remaining quantity or `1`), updates streaks & achievements, and displays inline feedback / `AchievementUnlockBanner`. Clicking an already-checked habit opens `LogSessionDialog` to record an additional session for today—**never** deleting or mutating existing `Session/Log` entries.
       - Empty state (`0` active habits): `"No habits scheduled for today"`, calm 1-line helper text, and single primary CTA (`Add first habit`) with zero exclamation marks.
       - Filtered Empty state: `"No habits match this filter"` inside the list container without collapsing the panel header.
    2. **`Recent Activity` Panel**:
       - Header: `RECENT ACTIVITY` + tabular entry count.
       - Compact chronological rows with monospace `HH:MM` timestamp, plain-language entry description, and neutral category tag (`Habit`, `Workout`, `Reading`).
  - **Right Column (`5 cols`)**:
    1. **`Workout` Module**:
       - Header: Lucide `Dumbbell` (`16px`) + `WORKOUT` + state pill (`Kettlebell` or `Rest day`).
       - Concise routine/workout summary (server-derived) or calm rest-day note.
       - Progress: `Today` · `X / Y min` (tabular) + `8px` linear progress bar (`--accent` fill).
       - Footer: `Xd streak · Best Yd`, `N logged`, full-width secondary CTA (`+ Log session` opening `LogSessionDialog` directly on `Today`, or prompting to create a Kettlebell habit when none exist), plus a subtle `Daily workout` link routing directly to `Routines`.
    2. **`Reading` Module**:
       - Header: Lucide `BookOpen` (`16px`) + `READING` + tabular `X / Y pp`.
       - Active book title/chapter subtitle (or calm empty state) + `8px` linear progress bar + secondary CTA (`Log pages` opening `LogReadingDialog` directly on `Today` for the active book, or `Add book` routing to `Reading` when no active book exists).
    3. **`Achievements` Showcase**:
       - Header: `ACHIEVEMENTS` + tabular `X of 14`.
       - 6-column square tile grid (`aspect-square`) rendering all catalog achievements with monochrome `16px` Lucide icons:
         - Locked: `--surface-well` fill, `--border-subtle` border, `45%` opacity.
         - Unlocked: `--badge-unlocked-bg` (`#311F24`), `--badge-unlocked-border` (`#78333E`), `--accent-soft` icon.
         - Accessible tooltip (`title` + `aria-label`) displaying achievement title, status, and unlock condition.
       - Footer: `View all` link routing to `Achievements`.

### FR-6: Cohesive Crimson & Graphite Redesign Across All Remaining Views & Modals
- Apply the Crimson & Graphite design tokens, hairline borders, `2px–4px` radii, `font-mono tabular-nums`, Lucide `16px` monochrome icons, complete 4 states (`Populated`, `Loading`, `Empty`, `Filtered Empty`), and strict copy hygiene cohesively across:
  - **`Routines`** (`RoutinesView`, `DailyWorkoutGeneratorCard`, `GuidedWorkoutSession`, `KettlebellHistoryPanel`, `RoutineFormDialog`, `KettlebellExerciseAnimation`, `kettlebellAnimations.css`): align Phase 5's duration generator, SVG exercise animations (using `--accent` / `--text-primary` / `--surface-well`), pause/play + `prefers-reduced-motion` fallback, and custom routine execution onto Crimson & Graphite with `>= 44×44px` mobile touch targets.
  - **`Reading`** (`ReadingView`, `BookFormDialog`, `LogReadingDialog`, `ReadingHistoryPanel`): flat hairline book panels, `8px` crimson reading progress meters, tabular pages/chapters, calm empty states.
  - **`Habits`** (`HabitsView`, `HabitFormDialog`, `LogSessionDialog`): flat hairline habit rows, tabular streak/target metadata, inset `--surface-well` dialog inputs, calm empty/filtered states.
  - **`History`** (`HistoryView`): flat hairline chronological log table/list with monospace dates/timestamps, filter bar (`Filtered Empty` preserved), zero `"immutable Session/Log history"` copy.
  - **`Achievements`** (`AchievementsView`, `AchievementUnlockBanner`): 6-column/responsive achievement catalog tiles & detailed progress meters using `--badge-unlocked-bg` / `--badge-unlocked-border` / `--surface-well`, Lucide monochrome icons mapped by achievement key/category, and calm crimson unlock banner.

---

## 3. Non-Functional Requirements

- **NFR-1 (Strict Copy & Visual Hygiene)**:
  - Zero occurrences in end-user UI copy of backend/engineering jargon (`"immutable Session/Log history"`, `"Session/Log"`, `"payload"`, `"API"`), RPG/gaming terms (`XP`, `Level`, `Quests`, `Contracts`, `STR/WIS`, `Combo`, `Buff`, `Boss`), decorative emojis, fake placeholders (`John Doe`, `Acme Corp`), synthetic motivational quotes, or exclamation marks in empty states.
  - Zero gradients (`bg-gradient-*`, `linear-gradient`), zero frosted-glass blurs (`backdrop-blur*`), zero neon/acid glows, zero heavy drop shadows, and zero leftover Tailwind default `slate`/`blue`/`indigo`/`emerald`/`amber` hardcoded component colors.
- **NFR-2 (API-First Architectural Decoupling)**: All `Today` counts, daily workout/reading targets, workout summaries, streak math, daily Kettlebell generation, and achievement statuses remain strictly computed in FastAPI; React renders typed OpenAPI responses only.
- **NFR-3 (Keyboard & ARIA Accessibility)**: Full keyboard operability (`Tab`, `Shift+Tab`, `Space`/`Enter`) across top nav, sidebar filter/list, `Today` habit checkboxes (`role="checkbox"`, `aria-checked`), segmented filters, dialogs, and achievement tiles, with visible `2px solid #DF4B5B` `focus-visible` outlines and `aria-busy="true"` loading skeletons.
- **NFR-4 (Responsive Mobile & Desktop Ergonomics)**: Zero horizontal page overflow at `390×844` (mobile) and `1280×800` (desktop), `>= 44×44px` interactive touch targets on mobile workout/check-in controls, and clean `< 768px` layout collapse.
- **NFR-5 (`v0.1.0` & Phase 5 Non-Regression)**: All five `v0.1.0` launch criteria and Phase 5 `v0.2.0` Criteria #1 & #2 remain 100% green alongside the new Phase 6 `v0.2.0` Criteria #3 & #4.

---

## 4. Explicit Out of Scope / Non-Goals

Per [specs/mission.md](../mission.md) and confirmed user scope decisions:
- No Light/Dark theme switcher (Crimson & Graphite dark theme is the sole theme in `v0.2.0`).
- No new database tables or Alembic migrations (daily targets are derived server-side from existing `Habit` records with sensible defaults).
- No deleting, editing, or unchecking immutable `Session/Log` entries.
- No authentication, accounts, social/multiplayer features, wearable integrations, AI/LLM coaching, PWA/offline sync, native mobile apps, or external book/media APIs.

---

## 5. Key Decisions & Constraints

1. **Immutable Inline Check-Ins**: Checking an unchecked habit on `Today` appends a new `Session/Log` via `POST /api/v1/sessions` (using the habit's remaining/target quantity or `1`). Clicking an already-checked habit opens `LogSessionDialog` so the user can record an additional entry for today—never deleting or mutating existing logs.
2. **Server-Derived Daily Targets (Zero Migration)**: `GET /api/v1/dashboard` derives `workout_target_minutes` (fallback `15`) and `reading_target_pages` (fallback `20`) from active Kettlebell/Reading `Habit.target_value`, plus `today_logs_count`, `workout_summary`, `reading_summary`, and `achievements_summary.items`.
3. **Persistent Desktop Library Sidebar**: The `240px–260px` left `Active Habits` rail persists across all views on `md+` desktop screens and collapses behind a toggle on `< 768px` mobile.
4. **Mobile Top-Scroll Navigation**: On `< 768px`, primary navigation uses single-row horizontally scrollable tabs inside the `48px` header (`>= 44px` touch height) rather than a fixed bottom mobile tab bar, keeping the `32px` bottom status bar unobstructed.
5. **Direct `Today` Quick Actions**: `Workout` module CTA opens `LogSessionDialog` directly on `Today` (plus a `Daily workout` link to `Routines`); `Reading` module CTA opens `LogReadingDialog` directly on `Today` for the active book (or routes to `Reading` to add a book when none exist).
6. **`v0.2.0` Release Version Bump**: Phase 6 bumps app version strings from `0.1.0` to `0.2.0` across `backend/app/core/config.py`, `backend/pyproject.toml`, and `frontend/package.json` and includes full `v0.2.0` release verification and tagging readiness.

---

## 6. Acceptance Criteria

- **AC-1 (`Today` Backend Contract & `0.2.0` Version)**: `GET /api/v1/dashboard` returns accurate server-computed `today_logs_count`, `workout_target_minutes`, `today_reading_pages`, `reading_target_pages`, `workout_summary`, `reading_summary`, and all `achievements_summary.items`; `GET /api/v1/health` returns `version: "0.2.0"`, verified by `pytest` + `httpx`.
- **AC-2 (Zero OpenAPI Contract Drift)**: `./scripts/check_openapi_sync.sh` and `pnpm --dir frontend typecheck` pass with zero diff and zero TypeScript errors.
- **AC-3 (Crimson & Graphite Token & Visual Fidelity)**: All 23 semantic tokens are defined in `frontend/src/index.css` and consumed across all views (`Today`, `Routines`, `Reading`, `Habits`, `History`, `Achievements`) and Phase 5 SVG animations, with zero gradients, zero `backdrop-blur`, zero neon glows, zero emojis, and zero leftover V1 light-slate styling.
- **AC-4 (Header & Status Bar Discipline)**: Navigation stays on a single `48px` row (`TODAY`, `ROUTINES`, `READING`, `HABITS`, `HISTORY`, tabular date, `X / 14` chip); `Healthy · 0.2.0 · production` and `Synced` appear strictly in the `32px` bottom status bar.
- **AC-5 (Action-First `Today` & Persistent Sidebar)**: Users can filter/select habits in the persistent `Active Habits` rail, check in habits inline on `Today` (appending immutable `Session/Log` entries and updating streaks/achievements live), log workouts and reading pages directly from `Today`, and inspect the 6-column `Achievements` square icon grid.
- **AC-6 (Complete 4 States, Keyboard Accessibility & Copy Hygiene)**: `Populated`, `Loading` (`aria-busy="true"` skeletons), `Empty` (calm copy, zero exclamation marks), and `Filtered Empty` (`"No habits match this filter"`) states, `Tab`/`Space`/`Enter` keyboard operability with `#DF4B5B` focus rings, and zero banned backend/RPG jargon or emojis are verified by `Vitest` + RTL across all views.
- **AC-7 (Mobile & Desktop E2E + `v0.1.0` & Phase 5 Non-Regression)**: All existing and new `Playwright` tests pass across `mobile-chromium` (`390×844`, zero horizontal overflow) and `desktop-chromium` (`1280×800`), covering every `v0.1.0` and `v0.2.0` release criterion.
- **AC-8 (Full CI Parity, Docker Production Build & `v0.2.0` Release Readiness)**: `./scripts/check.sh` (governance, CI parity, `Ruff`, `mypy`, `Biome`, `tsc --noEmit`, OpenAPI sync, `pytest`, `Vitest`, `vite build`, `Playwright`, Docker Compose smoke test) and GitHub Actions CI pass green, manual mobile & desktop walkthrough completes, and `main` is ready to tag **`v0.2.0`** after squash-merge.
