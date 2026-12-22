# Project Roadmap

> Derived from [VISION.md](./VISION.md), [mission.md](./mission.md), and [tech-stack.md](./tech-stack.md). Every deliverable maps back to confirmed product goals, engineering standards, and the no-direct-commits-to-`main` branch workflow (local-first now, GitHub PRs & branch protection once a remote is connected).

## Release Target

- **First Release Version**: **`v0.1.0`** — First complete functional MVP delivering all three core pillars (Kettlebell Routines, Reading Tracker & Extensible Habit Core, and Achievement Engine) and meeting every v1 launch success criterion in [mission.md](./mission.md).

## Standard Exit Criteria (Required for Every Phase)

No phase is complete until all of the following gates pass:

1. **Git & Branch Discipline**: Every change is delivered on a focused feature branch (`feat/<slug>`, `fix/<slug>`, `chore/<slug>`, `docs/<slug>`), passes a self-review checklist, and integrates into `main` via **squash-merge** followed by deleting the merged branch (locally while no remote is connected, or via GitHub PR once connected). **No direct commits to `main`.**
2. **Automated Tests Passing**: Backend (`pytest` + `httpx`), frontend (`Vitest` + React Testing Library), and `Playwright` E2E tests (mobile and desktop viewports) covering the phase's scope all pass.
3. **Green CI Checks (Local & GitHub Actions)**: All defined CI checks—`Ruff`, `mypy`, `Biome`, `tsc --noEmit`, unit/integration tests, frontend production build, Playwright E2E, and Docker image build validation—pass locally before squash-merging into `main` (and run automatically via **GitHub Actions** on PRs and `main` once a GitHub remote is connected).
4. **API Contract Sync**: The generated TypeScript API client is up to date with FastAPI's OpenAPI schema and passes strict type-checking.
5. **Manual Mobile-Browser Walkthrough**: Deliverables are manually verified in a mobile browser to confirm responsive layout and one-handed touchscreen ergonomics.

---

## Phase 0: Project Bootstrap, Testing Harnesses & CI/CD Foundation

**Goal**: Establish the local Git repository, monorepo scaffold, full testing & code-quality toolchain, and **GitHub Actions** workflow definitions (run locally while the repo stays local-only) **before any feature work begins**.

### Deliverables

- **Local Git Governance (GitHub-Ready)**:
  - Initialize the local Git repository with `main` as the protected integration branch (no remote yet; follow the local feature-branch + squash-merge workflow strictly).
  - Add a Pull Request template containing the self-review checklist (ready for use locally as a pre-merge checklist and automatically on GitHub once a remote is added).
- **Monorepo & Local Runtime Scaffold**:
  - `backend/`: FastAPI project managed with `uv`, Pydantic v2, SQLAlchemy 2.0, Alembic configured for SQLite, health-check endpoint, and OpenAPI schema export.
  - `frontend/`: React + Vite + TypeScript (strict mode) project managed with `pnpm`, Tailwind CSS, Radix/shadcn/ui primitives, TanStack Query, and OpenAPI typed client generation wired to the backend schema.
  - `docker-compose.yml` and Dockerfiles for reproducible local development and container build validation.
- **Testing & Quality Harnesses (Mandatory)**:
  - Backend: `pytest` + `httpx` (with isolated SQLite test fixture), `Ruff` (lint + format), `mypy`.
  - Frontend: `Vitest` + React Testing Library, `Biome` (lint + format), `tsc --noEmit`.
  - End-to-End: `Playwright` configured with both mobile and desktop viewport projects and an initial health/smoke spec.
- **CI/CD Pipeline (Mandatory)**:
  - **GitHub Actions** workflows (`.github/workflows/`) authored in Phase 0 so they activate immediately when a GitHub remote is connected, paired with matching local verification commands:
    1. `Ruff` and `Biome` lint/format checks
    2. `mypy` and `tsc --noEmit` static type-checking
    3. `pytest` and `Vitest` test suites + `vite build`
    4. `Playwright` E2E smoke suite
    5. Docker image build validation

### Phase 0 Exit Criteria

- Standard Exit Criteria met on a local feature branch (`chore/<slug>`) squash-merged into `main` and cleaned up.
- All CI checks pass locally and `.github/workflows/` definitions are committed and ready for future remote activation.
- A fresh contributor can start the full stack locally with Docker Compose and run all test/lint commands cleanly.

---

## Phase 1: Extensible Core Habit Engine & API Shell

**Goal**: Build the API-first domain core using the canonical glossary (`Habit`, `Routine`, `Session/Log`, `Streak`, `Achievement`) and a responsive web shell implementing the foundation of the daily engagement loop.

### Deliverables

- **Core Domain Schema & Migrations**:
  - Alembic migrations and SQLAlchemy 2.0 models for `Habit`, `Routine`, immutable `Session/Log`, and `Achievement` definitions/unlocks, structured cleanly so personal authentication can be layered in later.
- **Generic Habit & Streak API**:
  - REST endpoints to create, update, archive, and list `Habit` definitions across extensible domain categories.
  - Immutable `Session/Log` recording endpoint serving as the single source of truth for derived metrics.
  - Deterministic `Streak` calculation service computed directly from `Session/Log` history.
- **Web App Shell & Dashboard Foundation**:
  - Mobile-first responsive navigation and **Plan / Trigger** dashboard displaying pending habits and recent activity via the generated OpenAPI client + TanStack Query.
- **Testing & CI Maintenance**:
  - Unit and integration tests covering `Habit` CRUD, `Session/Log` immutability, and edge-case `Streak` math (day boundaries, missed intervals, consecutive runs).
  - Playwright mobile & desktop E2E flow for creating a generic habit and recording a log.

### Phase 1 Exit Criteria

- Standard Exit Criteria met.
- Zero business logic for streak or domain state calculations exists in React components.

---

## Phase 2: Pillar 1 — Kettlebell Routines & Guided Execution

**Goal**: Deliver the full guided Kettlebell training workflow—from reusable templates to real-time mobile execution and progressive overload tracking.

### Deliverables

- **Routine Templates & Unit Configuration**:
  - API and UI to create, edit, and list reusable Kettlebell `Routine` templates (ordered exercises, target sets, target reps, target load).
  - Configurable weight unit preference (`kg` / `lb`) persisted for workout logging and normalized accurately in volume calculations.
- **Guided Mobile Workout Execution**:
  - Step-by-step, one-handed mobile execution view for launching a `Routine` and logging actual completed sets, reps, and weights in real time.
  - **Progression Visibility**: Surface the previous completed session's actual sets/reps/weights inline during execution so the user can apply progressive overload.
  - Session completion writes immutable `Session/Log` records and updates Kettlebell streaks and cumulative volume.
- **Workout History & Volume Review**:
  - History view displaying completed Kettlebell sessions, per-session details, and cumulative volume trends in the user's configured unit (`kg` or `lb`).
- **Testing & CI Maintenance**:
  - `pytest` unit/integration tests for routine templates, session logging, `kg`/`lb` conversion and cumulative volume math, and previous-session lookup.
  - `Vitest` component tests for guided execution controls and unit toggles.
  - `Playwright` mobile-viewport E2E test executing a complete Kettlebell workout and verifying it appears in history.

### Phase 2 Exit Criteria

- Standard Exit Criteria met.
- Launch Success Criterion #1 (End-to-End Kettlebell Workflow) passes end-to-end on a mobile browser.

---

## Phase 3: Pillar 2 — Reading Tracker & Personal Library

**Goal**: Deliver the Book Reading domain on top of the extensible core `Habit` and `Session/Log` engine without external API dependencies.

### Deliverables

- **Personal Book Library (Manual Entry)**:
  - API and UI to add books manually (title, author, total pages/chapters) and organize them by status (`Queue`, `Currently Reading`, `Completed`).
- **Reading Progress Logging & Completion**:
  - Record incremental reading `Session/Log` entries by pages or chapters for active books.
  - Mark books as completed and update derived reading streaks and cumulative pages/books metrics.
- **Dashboard & Review Integration**:
  - Surface currently active books on the **Plan / Trigger** dashboard for quick logging.
  - Show completed books, reading history, and active reading streaks in the **Review** view.
- **Testing & CI Maintenance**:
  - `pytest` tests for book lifecycle transitions, page/chapter logging, reading streak calculation, and cumulative page totals.
  - `Vitest` component tests for library management and reading log forms.
  - `Playwright` mobile & desktop E2E test covering adding a book, logging daily reading progress, marking it complete, and confirming streak updates.

### Phase 3 Exit Criteria

- Standard Exit Criteria met.
- Launch Success Criterion #2 (End-to-End Reading Workflow) passes end-to-end on mobile and desktop browsers.

---

## Phase 4: Pillar 3 — Achievement Engine & `v0.1.0` Launch Readiness

**Goal**: Complete the Steam-like deterministic Achievement Engine, verify domain extensibility, and validate every `v0.1.0` launch criterion.

### Deliverables

- **Deterministic Achievement & Milestone Engine**:
  - Achievement catalog model with states (`Locked`, `In Progress`, `Unlocked`), clear criteria metadata, progress tracking, and persisted unlock timestamps.
  - Automatic evaluation triggered upon `Session/Log` creation across all three required dimensions (never manually checked off):
    - **Consistency / Streaks** (e.g., 7-day, 30-day, 100-day streaks)
    - **Cumulative Volume** (e.g., cumulative kettlebell volume across `kg`/`lb`; cumulative pages read)
    - **Discrete Milestones** (e.g., first workout completed, first book finished, completing a specific routine program)
- **Earn & Unlock Feedback + Achievement Catalog UI**:
  - Immediate UI feedback when completing a workout or reading log unlocks one or more achievements.
  - Achievement **Review** screen showing `Unlocked` (with timestamps), `In Progress` (with progress indicators), and `Locked` milestones.
- **Domain Extensibility Verification**:
  - Demonstrate and test tracking a new, simple habit type using the core `Habit` engine without modifying the `Streak` or `Achievement` calculation architecture.
- **Full `v0.1.0` Verification & Tagging**:
  - End-to-end `Playwright` regression suite covering the complete 4-stage Core Engagement Loop (Plan/Trigger -> Execute or Log -> Earn & Unlock -> Review) on mobile and desktop viewports.
  - Verify Docker production images build cleanly and run locally via Docker Compose.
  - Tag release **`v0.1.0`** on `main` after all launch criteria are satisfied.

### Phase 4 (`v0.1.0`) Exit Criteria

- Standard Exit Criteria met.
- All 5 launch success criteria from [mission.md](./mission.md) verified:
  1. End-to-End Kettlebell Workflow (`kg`/`lb`)
  2. End-to-End Reading Workflow (manual entry, pages/chapters, completion, streaks)
  3. Automated Achievement Unlocks across streak, volume, and milestone categories with persisted timestamps
  4. Domain Extensibility verified with a new simple habit type
  5. Client-Server Decoupling verified via clean OpenAPI contract independent of the web UI

---

## Ongoing Testing & CI/CD Maintenance

Across all phases and post-`v0.1.0` releases:

- Keep all local CI checks and **GitHub Actions** pipeline definitions green before every merge into `main`; treat flaky tests or broken Docker builds as top-priority fixes (`fix/<slug>`).
- Keep `Ruff`, `mypy`, `Biome`, `tsc --noEmit`, `pytest`, `Vitest`, and `Playwright` configurations up to date as new modules are added.
- Require regression tests for every bug fix (`fix/<slug>`) before merging into `main`.

---

## Post-`v0.1.0` Future Horizons (Out of `v0.1.0` Scope)

Items explicitly deferred beyond `v0.1.0`, grounded in [VISION.md](./VISION.md) and [mission.md](./mission.md):

- **GitHub Remote & Branch Protection Activation**: Connect a GitHub remote when ready, enable branch protection on `main` (blocking direct pushes and requiring green **GitHub Actions** checks + Squash and merge), and switch from local squash-merges to GitHub PRs.
- **Cloud Hosting & Continuous Deployment**: Provision container hosting (e.g., Fly.io, Railway, or Render) and add a GitHub Actions deployment workflow triggered on tagged releases or merges to `main`.
- **Personal Authentication**: Add single-user sign-in/authentication onto the future-auth-ready API boundary when exposing the app publicly.
- **Additional Habit Domains**: Add new domains (e.g., meditation, language learning, hydration, sleep) via the extensible `Habit` engine.
- **Optional External Book APIs**: Optional book metadata search or barcode scanning while preserving manual entry.
- **Dedicated Mobile Client**: Build a native or cross-platform mobile app consuming the decoupled FastAPI API after the web application is complete.
