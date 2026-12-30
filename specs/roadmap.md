# Project Roadmap

> Derived from [VISION.md](./vision0.1/VISION.md), [v01feedback.md](./vision0.2/v01feedback.md), [mission.md](./mission.md), and [tech-stack.md](./tech-stack.md). Organized strictly into high-level phases (without nested task groups), aligned with our no-direct-commits-to-`main` branch workflow (local-first now, GitHub PRs and branch protection once a remote is connected).

## Release Targets

- **`v0.1.0` (Baseline MVP — Phases 0–4)**: First complete functional MVP delivering all three core pillars (Kettlebell Routines, Reading Tracker & Extensible Habit Core, and Achievement Engine) and meeting every `v0.1.0` launch success criterion in [mission.md](./mission.md).
- **`v0.2.0` (Active Target — Phases 5–6)**: Guided Kettlebell Workouts & Crimson & Graphite UI Redesign—adding deterministic duration-based pre-made daily Kettlebell routine generation with self-hosted SVG + CSS guided exercise form animations, and rebuilding the web UI across all views into an action-first Steam-inspired **Crimson & Graphite** desktop-client workspace while preserving responsive `< 768px` mobile usability.

## Standard Exit Criteria (Required for Every Phase)

Every phase must satisfy all of the following before moving on:

1. **Git & Branch Discipline**: Work happens on a focused feature branch (`feat/<slug>`, `fix/<slug>`, `chore/<slug>`, `docs/<slug>`), passes a self-review checklist, and integrates into `main` via **squash-merge** followed by branch deletion (locally now, or via GitHub PR once a remote is connected). **No direct commits to `main`.**
2. **Automated Tests Passing**: Backend (`pytest` + `httpx`), frontend (`Vitest` + React Testing Library), and `Playwright` E2E tests (mobile and desktop viewports) covering the phase all pass.
3. **Green CI Checks (Local & GitHub Actions)**: `Ruff`, `mypy`, `Biome`, `tsc --noEmit`, unit/integration tests, `vite build`, `Playwright` E2E, and Docker image builds pass locally before merging into `main` (and via **GitHub Actions** once a remote is connected).
4. **API Contract Sync**: The generated TypeScript OpenAPI client matches FastAPI's schema and passes strict type-checking.
5. **Manual Mobile-Browser Walkthrough**: Phase deliverables are verified in a mobile browser for responsive layout and one-handed ergonomics.

---

## Phase 0: Project Bootstrap, Testing Harnesses & CI/CD Foundation

- **Goal**: Establish the local Git governance, monorepo scaffold, full testing and quality toolchain, and **GitHub Actions** CI definitions before any feature work begins.
- **Scope**: Scaffold the monorepo (`backend/` with FastAPI, Python/`uv`, Pydantic v2, SQLAlchemy 2.0, Alembic, and SQLite; `frontend/` with React, Vite, strict TypeScript, `pnpm`, Tailwind CSS, Radix/shadcn/ui, TanStack Query, and OpenAPI client generation) plus `docker-compose.yml` and Dockerfiles. Configure `pytest` + `httpx`, `Vitest` + React Testing Library, `Playwright` (mobile and desktop viewports), `Ruff`, `mypy`, `Biome`, and `tsc --noEmit`. Author `.github/workflows/` (**GitHub Actions**) and matching local verification commands alongside a self-review/PR checklist template.
- **Exit Criteria**: Standard Exit Criteria met on a `chore/<slug>` branch squash-merged into `main`; the full stack starts cleanly via Docker Compose, all checks pass locally, and `.github/workflows/` definitions are committed and ready for future remote activation.

---

## Phase 1: Extensible Core Habit Engine & API Shell

- **Goal**: Build the API-first domain core using the canonical glossary (`Habit`, `Routine`, `Session/Log`, `Streak`, `Achievement`) and a responsive web shell supporting the daily engagement loop.
- **Scope**: Implement core SQLAlchemy 2.0 models and Alembic migrations (structured cleanly for future personal auth), generic `Habit` CRUD, immutable `Session/Log` recording, and deterministic `Streak` calculation in FastAPI. Build the mobile-friendly responsive app shell and Plan/Trigger dashboard consuming the generated OpenAPI client, backed by unit, integration, and E2E tests.
- **Exit Criteria**: Standard Exit Criteria met; zero streak or domain-state business logic lives in React components.

---

## Phase 2: Pillar 1 — Kettlebell Routines & Guided Execution

- **Goal**: Deliver the end-to-end guided Kettlebell training workflow from reusable templates to real-time mobile execution and progressive overload tracking.
- **Scope**: Add reusable Kettlebell `Routine` templates (ordered exercises, target sets/reps/load), configurable `kg`/`lb` weight unit support, a one-handed mobile guided workout execution flow with inline previous-session performance visibility, immutable `Session/Log` recording, and workout history with cumulative volume trends—covered by backend, frontend, and mobile-viewport E2E tests.
- **Exit Criteria**: Standard Exit Criteria met; Launch Success Criterion #1 (End-to-End Kettlebell Workflow) verified on a mobile browser.

---

## Phase 3: Pillar 2 — Reading Tracker & Personal Library

- **Goal**: Deliver the Book Reading domain on top of the extensible core `Habit` and `Session/Log` engine with seamless manual entry and no external API dependency.
- **Scope**: Add personal book library management (`Queue`, `Currently Reading`, `Completed`), incremental reading `Session/Log` recording by pages or chapters, book completion tracking, derived reading streaks, and dashboard/review integration—covered by backend, frontend, and E2E tests.
- **Exit Criteria**: Standard Exit Criteria met; Launch Success Criterion #2 (End-to-End Reading Workflow) verified on mobile and desktop browsers.

---

## Phase 4: Pillar 3 — Achievement Engine & `v0.1.0` Launch Readiness

- **Goal**: Complete the deterministic Steam-like Achievement Engine, verify domain extensibility, and validate all `v0.1.0` launch criteria.
- **Scope**: Implement automatic `Achievement` evaluation (`Locked`, `In Progress`, `Unlocked` with persisted unlock timestamps) triggered on `Session/Log` completion across consistency/streaks, cumulative volume (`kg`/`lb` and pages), and discrete milestones, paired with immediate unlock feedback and an Achievement catalog view. Verify domain extensibility by tracking a new simple habit type without modifying the streak or achievement engines, maintain all testing/CI suites across the full 4-stage Core Engagement Loop, verify Docker production builds, and tag **`v0.1.0`**.
- **Exit Criteria**: Standard Exit Criteria met; all five launch success criteria in [mission.md](./mission.md) verified end-to-end (Kettlebell workflow, Reading workflow, Automated Achievements across 3 categories, Domain Extensibility, and Client-Server API Decoupling).

---

## Phase 5: Duration-Based Daily Kettlebell Generator & Guided Exercise Animations

- **Goal**: Enhance Pillar 1 with deterministic, backend-driven pre-made daily Kettlebell workouts generated from user-input duration (minutes) and self-hosted guided exercise form animations during execution.
- **Scope**: Implement a deterministic, rule-based daily Kettlebell `Routine` generator in FastAPI that takes a user-supplied duration in minutes and returns a structured workout referencing curated exercises with canonical `animation_key` metadata via OpenAPI (zero AI/LLM or external API dependency), seamlessly integrated with immutable `Session/Log` recording and `kg`/`lb` progression. Author self-hosted **SVG + CSS keyframe** guided exercise form animations bundled in the frontend with `prefers-reduced-motion` static-keyframe fallback, rendered inline during guided execution for generated daily workouts and matching exercises in custom routines on desktop and mobile viewports—backed by `pytest`, `Vitest`/RTL, and `Playwright` tests.
- **Exit Criteria**: Standard Exit Criteria met; `v0.2.0` Release Criteria #1 (Duration-Based Daily Kettlebell Generation) and #2 (Guided Exercise Form Animations with reduced-motion fallback) in [mission.md](./mission.md) verified on mobile and desktop browsers.

---

## Phase 6: Crimson & Graphite Workspace Redesign & `v0.2.0` Release Readiness

- **Goal**: Rebuild the web application across all views into the action-first Steam-inspired **Crimson & Graphite** desktop-client workspace, unify Phase 5's Kettlebell generator and SVG exercise animations onto the design token system, and validate all `v0.2.0` release criteria.
- **Scope**: Establish the semantic CSS/Tailwind **Crimson & Graphite** token layer (90/10 neutral dark graphite and tactical crimson, `1px` hairline borders, `2px–4px` geometry, `font-mono tabular-nums`, `150ms` transitions, no hardcoded colors/gradients/blurs/glows) and **Lucide (`lucide-react`)** monochrome `16px` iconography. Deliver the `48px` single-row top chrome, `240px–260px` left `Active Habits` library rail, action & metrics strip, 2-column `Today` workspace (inline `Today's Habits` check-ins and `Recent Activity` alongside `Workout`, `Reading`, and 6-column `Achievements` icon showcase), `32px` bottom status bar, and supporting backend `Today` summary/daily-target OpenAPI contracts. Apply the Crimson & Graphite design system and strict copy/visual hygiene (zero backend jargon, zero RPG terms, zero emojis, calm empty states) cohesively across `Today`, `Routines` (including Phase 5's duration generator and guided SVG animations), `Reading`, `Habits`, `History`, and `Achievements`—with complete `Populated`, `Loading` (`aria-busy`), `Empty`, and `Filtered Empty` states, keyboard accessibility (`#DF4B5B` focus rings), responsive `< 768px` collapse, full CI and Docker production build verification, and tagging **`v0.2.0`**.
- **Exit Criteria**: Standard Exit Criteria met; all four `v0.2.0` release criteria in [mission.md](./mission.md) verified end-to-end across desktop and mobile browsers without regressing any `v0.1.0` launch criterion.

---

## Post-`v0.2.0`: Future Horizons (Out of `v0.2.0` Scope)

- **Goal**: Expand hosting, remote collaboration, personal security, domains, and clients after `v0.2.0` is complete.
- **Scope**: Connect a GitHub remote and activate `main` branch protection with automated **GitHub Actions** PR checks; provision cloud/container hosting (Fly.io, Railway, or Render) with continuous deployment; add personal single-user authentication; introduce additional habit domains (e.g., meditation, language learning, hydration, sleep); add optional external book metadata/barcode lookups; and build a dedicated native or cross-platform mobile client consuming the decoupled FastAPI API.
