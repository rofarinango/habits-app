# Technical Stack & Engineering Standards

> Grounded in [VISION.md](./vision0.1/VISION.md), [v01feedback.md](./vision0.2/v01feedback.md), [mission.md](./mission.md), and confirmed architectural, testing, CI/CD, and Git workflow decisions.

## 1. Core Stack & Architecture

### Architectural Principles

- **API-First Decoupling**: All core domain logic—including `Habit` management, `Routine` templates, deterministic duration-based daily Kettlebell routine generation (with canonical exercise `animation_key` metadata), `Today` daily summary/target aggregation, immutable `Session/Log` recording, `Streak` calculations, `kg`/`lb` volume normalization, and deterministic `Achievement` evaluation—lives in the backend API. The web frontend is strictly a presentation client consuming the API contract so a future native or cross-platform mobile client can consume the exact same backend without rewriting business rules.
- **Single-User Boundary (Future-Auth Ready)**: No authentication, sign-in, or sign-up endpoints are implemented in v1, but API routing, dependency injection, and database schema boundaries should stay cleanly structured so personal authentication can be layered in later without major rewrites.
- **Monorepo Layout**: Keep backend (`backend/`), frontend (`frontend/`), and shared specs (`specs/`) in a single repository for atomic cross-layer changes and unified CI.

### Backend (Domain API)

- **Language & Framework**: Python with **FastAPI** (OpenAPI-first REST API with automatic schema generation).
- **Validation & Contracts**: **Pydantic v2** for request/response schemas and strict domain boundary validation.
- **Database & ORM**: **SQLite** as the v1 relational database (zero-setup single-file persistence for a single-user personal app), accessed via **SQLAlchemy 2.0** and versioned with **Alembic** migrations (preserving a clean migration path to PostgreSQL if ever needed).
- **Dependency & Environment Management**: **uv** for fast, deterministic Python dependency resolution and virtual environments.

### Frontend (Web-First, Mobile-Friendly UI)

- **Framework & Build Tool**: **React** with **Vite** and **TypeScript** (strict mode).
- **Styling, Design Tokens & UI Primitives**: **Tailwind CSS** paired with accessible component primitives (**Radix UI / shadcn/ui**) backed by a **Crimson & Graphite** semantic CSS custom property layer (`v0.2.0`, mapped to Tailwind theme tokens with zero hardcoded ad-hoc component colors). Follow strict 90/10 graphite/crimson color discipline, `1px` hairline structural borders, `4px/8px` spacing grid, crisp `2px–4px` border radii, `150ms ease` transitions, and `font-mono tabular-nums` on all numeric telemetry, dates, fractions, durations, streaks, and timestamps—forbidding gradients, frosted-glass blurs, neon glows, and heavy drop shadows. Support both the desktop-client workspace (`48px` top chrome, `240px–260px` left library rail, 2-column stage, `32px` bottom status bar) and responsive one-handed mobile layouts (`< 768px`).
- **Iconography (`v0.2.0`)**: **Lucide (`lucide-react`)** monochrome `16px` stroke icons across navigation, modules, controls, and achievement tiles (zero decorative emojis).
- **Guided Exercise Animations (`v0.2.0`)**: **Self-hosted SVG + CSS keyframe** exercise animations bundled directly in the frontend and keyed by canonical `animation_key` identifiers exposed from FastAPI's OpenAPI contract. Zero third-party animation players or external CDN dependencies; animations inherit Crimson & Graphite CSS tokens and provide a `prefers-reduced-motion` static-keyframe fallback.
- **UI State & Accessibility Standards (`v0.2.0`)**: Implement complete `Populated`, `Loading` (`aria-busy="true"` structural pulse skeletons matching layout), `Empty`, and `Filtered Empty` states; ensure full keyboard operability (`Tab`, `Space`/`Enter`) with `2px solid #DF4B5B` `focus-visible` outlines and accessible ARIA attributes (`aria-current="page"`, `role="checkbox"`, `aria-checked`).
- **Package Manager**: **pnpm**.
- **Data Fetching & API Client**: **TanStack Query** paired with a **typed API client generated from FastAPI's OpenAPI schema**, ensuring compile-time contract alignment between backend and frontend.

### Runtime, Toolchain Isolation & Hosting

- **Toolchain Version Management**: **[mise](https://mise.jdx.dev/)** (`mise.toml` at repo root) pins and isolates project-scoped runtime and CLI tool versions (`python`, `uv`, `node`, `pnpm`) so local environments stay isolated from global machine installs and match CI versions deterministically.
- **Local Development**: **Docker Compose** to run backend, frontend, and local tooling consistently across environments.
- **Deployment Target**: Container-ready builds targeting cloud/container hosting (e.g., **Fly.io**, **Railway**, or **Render**) when ready to deploy beyond local development.

### Explicit Technical Non-Goals (`v0.1.0` – `v0.2.0`)

- No PWA service workers, home-screen installability requirements, or offline data synchronization.
- No authentication, sign-in, sign-up, or multi-tenant isolation.
- No mandatory third-party external APIs or CDNs (e.g., external book databases, wearable APIs, third-party media/animation CDNs, or AI/LLM services).
- No native iOS or Android mobile client builds.

---

## 2. Testing Tools & Code Quality Standards

### Automated Testing Stack

- **Backend Unit & Integration Tests**: **pytest** + **httpx** (using isolated SQLite test databases to verify API endpoints, migrations, immutable `Session/Log` persistence, `Streak` computation, `kg`/`lb` volume math, deterministic `Achievement` evaluation, deterministic duration-based daily Kettlebell routine generation with minute bounds and `animation_key` mapping, and `Today` daily summary/progress contracts).
- **Frontend Unit & Component Tests**: **Vitest** + **React Testing Library** (verifying UI state transitions, workout execution interactions, form validation, component rendering, `Populated`/`Loading` (`aria-busy`)/`Empty`/`Filtered Empty` states, keyboard accessibility, UI copy hygiene with zero banned backend/RPG jargon or emojis, and self-hosted SVG exercise animation rendering including `prefers-reduced-motion` fallback).
- **End-to-End (E2E) Tests**: **Playwright** covering critical user workflows across both **mobile viewports (`< 768px`)** (touch-friendly workout execution, guided animation visibility, reading flows, and collapsed responsive layout) and **desktop viewports (`lg`)** (single-row `48px` header, left library sidebar, 2-column `Today` workspace with inline check-ins and modules, `32px` bottom status bar, duration-based Kettlebell generation, history review, and achievement catalog).

### Linting, Formatting & Static Analysis

- **Backend (Python)**:
  - **Ruff**: Linting and code formatting.
  - **mypy**: Static type-checking.
- **Frontend (TypeScript / React)**:
  - **Biome**: Linting and code formatting.
  - **TypeScript (`tsc --noEmit`)**: Strict static type-checking.

### Quality Gates & Expectations

- Every core domain calculation (streaks, workout volume in `kg`/`lb`, deterministic duration-based Kettlebell routine generation, and achievement unlock rules) must have deterministic unit and integration tests.
- Frontend tests must verify required UI states (`Populated`, `Loading`, `Empty`, `Filtered Empty`), keyboard accessibility, copy hygiene, and guided SVG animation rendering with reduced-motion fallback.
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
