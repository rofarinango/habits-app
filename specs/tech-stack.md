# Technical Stack & Engineering Standards

> Grounded in [VISION.md](./vision0.1/VISION.md), [mission.md](./mission.md), and confirmed architectural, testing, CI/CD, and Git workflow decisions.

## 1. Core Stack & Architecture

### Architectural Principles

- **API-First Decoupling**: All core domain logic—including `Habit` management, `Routine` templates, immutable `Session/Log` recording, `Streak` calculations, `kg`/`lb` volume normalization, and deterministic `Achievement` evaluation—lives in the backend API. The web frontend is strictly a presentation client consuming the API contract so a future native or cross-platform mobile client can consume the exact same backend without rewriting business rules.
- **Single-User Boundary (Future-Auth Ready)**: No authentication, sign-in, or sign-up endpoints are implemented in v1, but API routing, dependency injection, and database schema boundaries should stay cleanly structured so personal authentication can be layered in later without major rewrites.
- **Monorepo Layout**: Keep backend (`backend/`), frontend (`frontend/`), and shared specs (`specs/`) in a single repository for atomic cross-layer changes and unified CI.

### Backend (Domain API)

- **Language & Framework**: Python with **FastAPI** (OpenAPI-first REST API with automatic schema generation).
- **Validation & Contracts**: **Pydantic v2** for request/response schemas and strict domain boundary validation.
- **Database & ORM**: **SQLite** as the v1 relational database (zero-setup single-file persistence for a single-user personal app), accessed via **SQLAlchemy 2.0** and versioned with **Alembic** migrations (preserving a clean migration path to PostgreSQL if ever needed).
- **Dependency & Environment Management**: **uv** for fast, deterministic Python dependency resolution and virtual environments.

### Frontend (Web-First, Mobile-Friendly UI)

- **Framework & Build Tool**: **React** with **Vite** and **TypeScript** (strict mode).
- **Styling & UI Primitives**: **Tailwind CSS** paired with accessible component primitives (**Radix UI / shadcn/ui**), designed for responsive one-handed mobile touchscreen usage during workouts and clean layouts on desktop screens.
- **Package Manager**: **pnpm**.
- **Data Fetching & API Client**: **TanStack Query** paired with a **typed API client generated from FastAPI's OpenAPI schema**, ensuring compile-time contract alignment between backend and frontend.

### Runtime, Toolchain Isolation & Hosting

- **Toolchain Version Management**: **[mise](https://mise.jdx.dev/)** (`mise.toml` at repo root) pins and isolates project-scoped runtime and CLI tool versions (`python`, `uv`, `node`, `pnpm`) so local environments stay isolated from global machine installs and match CI versions deterministically.
- **Local Development**: **Docker Compose** to run backend, frontend, and local tooling consistently across environments.
- **Deployment Target**: Container-ready builds targeting cloud/container hosting (e.g., **Fly.io**, **Railway**, or **Render**) when ready to deploy beyond local development.

### Explicit Technical Non-Goals (v1)

- No PWA service workers, home-screen installability requirements, or offline data synchronization.
- No authentication, sign-in, sign-up, or multi-tenant isolation.
- No mandatory third-party external APIs (e.g., external book databases, wearable APIs, or AI/LLM services).
- No native iOS or Android mobile client builds in v1.

---

## 2. Testing Tools & Code Quality Standards

### Automated Testing Stack

- **Backend Unit & Integration Tests**: **pytest** + **httpx** (using isolated SQLite test databases to verify API endpoints, migrations, immutable `Session/Log` persistence, `Streak` computation, `kg`/`lb` volume math, and deterministic `Achievement` evaluation).
- **Frontend Unit & Component Tests**: **Vitest** + **React Testing Library** (verifying UI state transitions, workout execution interactions, form validation, and component rendering).
- **End-to-End (E2E) Tests**: **Playwright** covering critical user workflows across both **mobile viewports** (touch-friendly workout and reading flows) and **desktop viewports** (planning, history review, and achievement catalog).

### Linting, Formatting & Static Analysis

- **Backend (Python)**:
  - **Ruff**: Linting and code formatting.
  - **mypy**: Static type-checking.
- **Frontend (TypeScript / React)**:
  - **Biome**: Linting and code formatting.
  - **TypeScript (`tsc --noEmit`)**: Strict static type-checking.

### Quality Gates & Expectations

- Every core domain calculation (streaks, workout volume in `kg`/`lb`, and achievement unlock rules) must have deterministic unit and integration tests.
- OpenAPI client generation must stay in sync with backend schemas so frontend type-checking catches any breaking API changes immediately.
- All linters, format checks, type-checkers, and automated test suites must pass before merging any Pull Request.

---

## 3. CI/CD Pipeline

### Platform & Local-First Execution

- **GitHub Actions** (workflows stored under `.github/workflows/`).
- **Local-First Mode (Current)**: While the Git repository remains local-only (before connecting a GitHub remote), the `.github/workflows/` definitions are still maintained in the repo and the exact same check suite is run locally before squash-merging any branch into `main`. Once a GitHub remote is added, these workflows run automatically on PRs and merges.

### Automated Pipeline Checks

The following automated checks run on **every Pull Request** targeting `main` and on **pushes to `main`**:

1. **Lint & Format**: `Ruff` (backend) and `Biome` (frontend).
2. **Static Type-Checking**: `mypy` (backend) and `tsc --noEmit` (frontend).
3. **Unit & Integration Tests + Build**: `pytest` (backend), `Vitest` (frontend), and frontend production bundle build (`vite build`).
4. **End-to-End Tests**: `Playwright` E2E suite (mobile & desktop viewports) on PRs / merges to `main`.
5. **Container Validation**: Docker image build validation to ensure deployable artifacts stay healthy on every change.

### Deployment Automation

- Continuous deployment to the chosen container host (Fly.io, Railway, or Render) will be added as an explicit workflow stage once production hosting is provisioned.

---

## 4. Git, Feature Branches & Merge / Pull Request Workflow

### Non-Negotiable Rule

- **Never commit directly to `main`.** All changes—including feature code, bug fixes, specs, tooling, and CI workflows—must be committed on a dedicated branch and integrated into `main` only via squash-merge (locally while repo is local-only, or via Pull Request once a GitHub remote is connected).
- Once a GitHub remote is connected, configure **GitHub branch protection** on `main` to block direct pushes and require passing **GitHub Actions** status checks before merging.

### Branching Conventions & Granularity

- Create branches directly off an up-to-date `main` branch.
- Keep each branch scoped to **one focused task or feature**.
- Use conventional branch prefixes:
  - `feat/<slug>` — New capabilities or domain features
  - `fix/<slug>` — Bug fixes
  - `chore/<slug>` — Tooling, dependencies, refactoring, or CI maintenance
  - `docs/<slug>` — Documentation and specification updates

### Integration, Pull Request & Merge Workflow

1. **Local-First Mode (Current — No Remote Yet)**:
   - Develop and commit all work on a prefixed feature branch (never on `main`).
   - Before integrating into `main`, run all CI checks locally (`Ruff`, `mypy`, `Biome`, `tsc --noEmit`, `pytest`, `Vitest`, `vite build`, `Playwright`, Docker build) and complete a **self-review checklist** verifying scope alignment with `specs/mission.md`, API-first decoupling, and test coverage.
   - Integrate into `main` using a **squash-merge** (`git checkout main && git merge --squash <branch>` followed by a clean commit) to preserve a linear history, then delete the merged feature branch (`git branch -D <branch>`).
2. **GitHub Remote Mode (When Connected)**:
   - Open Draft PRs for work in progress; mark Ready for Review when complete.
   - Require all **GitHub Actions** CI checks to pass (green) alongside the self-review checklist.
   - Use **Squash and merge** into `main` and automatically delete the merged branch on GitHub and locally.
