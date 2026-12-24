# Phase 0 Requirements: Project Bootstrap, Testing Harnesses & CI/CD Foundation

- **Phase**: Phase 0 — Project Bootstrap, Testing Harnesses & CI/CD Foundation
- **Target Release**: `v0.1.0` (Foundational phase for the first complete functional MVP)
- **Date**: 2026-12-24
- **Branch**: `chore/phase-0-bootstrap`
- **Constitution References**: [specs/roadmap.md](../roadmap.md), [specs/mission.md](../mission.md), [specs/tech-stack.md](../tech-stack.md)

---

## 1. Goal & Context

Establish the monorepo scaffold, local Git governance templates, full backend/frontend/E2E testing and static-analysis toolchains, Docker runtime, OpenAPI contract pipeline, and GitHub Actions CI workflows before any domain feature work begins.

To prove every layer is wired end-to-end without introducing premature domain complexity, Phase 0 delivers a **minimal health-check vertical slice** (`GET /api/v1/health`) served by FastAPI, verified against SQLite/Alembic, consumed by the React web shell through a generated TypeScript OpenAPI client, and validated across mobile and desktop viewports.

### Alignment with Mission & Canonical Domain Glossary

Phase 0 lays the API-first, mobile-friendly, single-user (future-auth ready) engineering foundation needed to build the v1 Core Engagement Loop (**Plan / Trigger → Execute or Log → Earn & Unlock → Review**) across all three pillars in Phases 1–4.

All code, directories, documentation, and future modules adhere strictly to the canonical domain glossary in [specs/mission.md](../mission.md):

- **Habit**: Deferred to Phase 1 (no tables or routes created in Phase 0).
- **Routine**: Deferred to Phases 1–2 (no tables or routes created in Phase 0).
- **Session/Log**: Deferred to Phase 1 (no tables or routes created in Phase 0).
- **Streak**: Deferred to Phase 1 (no calculation logic created in Phase 0).
- **Achievement**: Deferred to Phase 4 (no evaluation engine created in Phase 0).

---

## 2. In-Scope Requirements

### Functional Requirements

- **FR-1 (Monorepo & Governance Foundation)**: Establish the monorepo structure (`backend/`, `frontend/`, `specs/`, `.github/`) alongside root hygiene files (`.gitignore`, `.editorconfig`, `README.md`) and workflow governance artifacts (`.github/pull_request_template.md` and a local self-review checklist covering scope alignment, API-first decoupling, and test coverage).
- **FR-2 (Backend API Scaffold & Health Vertical Slice)**: Scaffold `backend/` with Python, `uv`, **FastAPI**, and **Pydantic v2**, serving a versioned `/api/v1` router with a `GET /api/v1/health` endpoint returning structured JSON status (application status, version, environment, and database connectivity status) and exposing OpenAPI schema documentation.
- **FR-3 (Single-User Boundary & Future-Auth Hook)**: Introduce a clean FastAPI dependency (`RequestContext`) representing the single-user request boundary so routes and services accept a request context today without implementing authentication, enabling personal authentication to be layered in post-`v0.1.0` without refactoring API contracts or service signatures.
- **FR-4 (Database & Migration Baseline)**: Configure **SQLite** with **SQLAlchemy 2.0** and **Alembic** migrations inside `backend/`, including an initial empty baseline Alembic migration revision (zero domain tables) and a live SQLite connectivity probe exercised by `GET /api/v1/health`.
- **FR-5 (OpenAPI Schema Export & Typed Frontend Client)**: Export FastAPI's OpenAPI schema deterministically and generate a strict TypeScript API client using **`openapi-typescript`** + **`openapi-fetch`**, accompanied by an automated schema/client drift-detection check that fails if backend schemas and generated frontend types diverge.
- **FR-6 (Frontend Mobile-First Web Shell)**: Scaffold `frontend/` with **React**, **Vite**, strict **TypeScript**, **`pnpm`**, **Tailwind CSS**, **Radix UI / shadcn/ui** primitives, and **TanStack Query**. Render a clean, responsive mobile-first application shell that fetches and displays live status from `GET /api/v1/health` via the generated `openapi-fetch` client, handling loading, healthy, and error states gracefully.
- **FR-7 (Automated Testing & Static Analysis Harnesses)**: Configure and verify all quality tools specified in [specs/tech-stack.md](../tech-stack.md):
  - Backend: `pytest` + `httpx` (isolated SQLite test DB), `Ruff` (lint + format), `mypy` (strict type-checking).
  - Frontend: `Vitest` + React Testing Library, `Biome` (lint + format), `tsc --noEmit`, `vite build`.
  - E2E: `Playwright` configured with both **mobile** (`390×844`, touch enabled) and **desktop** (`1280×800`) viewports verifying the live health-check vertical slice.
- **FR-8 (Docker & Local Compose Runtime)**: Provide container-ready `backend/Dockerfile`, `frontend/Dockerfile`, `.dockerignore` files, and a root `docker-compose.yml` that starts the full stack cleanly with persistent SQLite volume mounting and container healthchecks.
- **FR-9 (GitHub Actions CI & Local-Parity Check Runner)**: Author `.github/workflows/ci.yml` covering all five pipeline stages from [specs/tech-stack.md](../tech-stack.md) (Lint & Format, Static Type-Checking + OpenAPI Sync, Unit/Integration Tests + `vite build`, Playwright Mobile/Desktop E2E, and Docker image builds) and provide a unified local verification runner (`Makefile` / `scripts/check.sh`) mirroring the exact same checks for local-first development before a GitHub remote is connected.

### Non-Functional Requirements

- **NFR-1 (API-First Architectural Decoupling)**: The frontend must communicate with the backend exclusively through the generated OpenAPI client (`openapi-fetch`). No domain or persistence logic may leak into React components.
- **NFR-2 (Mobile-First Ergonomics)**: The Phase 0 app shell must render without horizontal overflow on a `390×844` mobile viewport, respect safe spacing and touch-friendly target sizing (`>= 44×44px` for interactive controls), and remain clean and well-proportioned on desktop viewports (`1280×800` and wider).
- **NFR-3 (Deterministic & Isolated Test Execution)**: Backend tests must run against isolated temporary SQLite databases (never mutating a developer's local DB file), and every automated check must be repeatable both locally and in GitHub Actions without network dependencies on external third-party APIs.
- **NFR-4 (Strict Git & Branch Discipline)**: All Phase 0 work occurs on a `chore/<slug>` branch off `main` (never committed directly to `main`) and integrates via squash-merge followed by branch deletion.
- **NFR-5 (Container & Future-Hosting Readiness)**: Dockerfiles must produce clean, reproducible, non-root-friendly images suitable for local Docker Compose and future container hosting (Fly.io, Railway, or Render).

---

## 3. Explicit Out of Scope / Non-Goals

In strict alignment with [specs/mission.md](../mission.md) and the Phase 0 scope confirmed by the user, the following are **explicitly excluded** from Phase 0:

- **No Domain Models or Business Logic**: Zero database tables, SQLAlchemy models, routers, or UI screens for `Habit`, `Routine`, `Session/Log`, `Streak`, `Achievement`, Kettlebell workouts, or Book Reading (deferred to Phases 1–4).
- **No Authentication or User Management**: No login, sign-up, JWT/session auth, or multi-tenant isolation (only the single-user `RequestContext` dependency hook is scaffolded).
- **No PWA or Offline Sync**: No service workers, web app manifest installability requirements, or offline caching/sync.
- **No External Third-Party APIs**: No external book databases, wearable/health integrations, or AI/LLM services.
- **No Native Mobile Binaries**: No iOS/Android native apps.
- **No Cloud Deployment Provisioning**: No live Fly.io/Railway/Render deployment or remote GitHub branch protection activation yet (workflows are committed locally and ready for remote activation later).

---

## 4. Key Decisions & Constraints

Confirmed architectural and tooling decisions for Phase 0 (grounded in [specs/tech-stack.md](../tech-stack.md)):

1. **OpenAPI Client Generation**: Use **`openapi-typescript`** to generate TypeScript types (`schema.d.ts`) from FastAPI's exported `openapi.json`, paired with **`openapi-fetch`** and **TanStack Query** in the frontend. Enforce contract synchronization via an automated drift check in both local CI and GitHub Actions.
2. **Local CI Parity**: Provide a unified root **`Makefile`** (backed by modular scripts under `scripts/` where helpful) so developers run the exact same lint, type-check, OpenAPI sync, unit/integration, build, E2E, and Docker checks locally as defined in `.github/workflows/ci.yml`.
3. **API Versioning & Future-Auth Hook**: Mount all backend API endpoints under **`/api/v1`**. Inject a typed single-user **`RequestContext`** dependency into route handlers (e.g., carrying a default single-user actor identifier) so future authentication can replace the dependency implementation without altering downstream routes or service interfaces.
4. **Database & Migration Baseline**: Use **SQLite** via **SQLAlchemy 2.0** and **Alembic**, initialized with an **empty baseline migration** (`alembic_version` tracked cleanly, zero domain tables) verified by automated upgrade/downgrade smoke tests.
5. **Package Managers & Quality Tools**: Strictly use **`uv`** (Python), **`pnpm`** (Node/TypeScript), **`Ruff`** + **`mypy`** (backend), **`Biome`** + **`tsc --noEmit`** (frontend), **`pytest`** + **`httpx`** (backend tests), **`Vitest`** + **React Testing Library** (frontend tests), and **`Playwright`** (mobile & desktop E2E).

---

## 5. Acceptance Criteria

Phase 0 is complete only when all of the following observable criteria are verified:

- **AC-1 (Clean Backend & Migration Baseline)**: `GET /api/v1/health` returns HTTP `200` with a validated Pydantic v2 payload confirming API and SQLite DB health, injects the single-user `RequestContext` dependency, and Alembic cleanly runs `upgrade head` → `downgrade base` → `upgrade head` on an isolated SQLite test database with zero domain tables.
- **AC-2 (Zero OpenAPI Contract Drift)**: Exporting FastAPI's OpenAPI schema and regenerating the `openapi-typescript` definitions produces zero diff against the committed client types, and `frontend/` compiles cleanly under `tsc --noEmit` consuming `GET /api/v1/health` via `openapi-fetch` + TanStack Query.
- **AC-3 (All Linters, Formatters & Type-Checkers Green)**: `Ruff` (lint & format check), `mypy`, `Biome` (lint & format check), and `tsc --noEmit` all exit `0` with zero errors.
- **AC-4 (Unit, Component & Build Suites Green)**: `pytest` + `httpx` (health API + `RequestContext` + Alembic smoke), `Vitest` + React Testing Library (app shell + mocked health loading/healthy/error states), and `pnpm build` (`vite build`) all pass cleanly.
- **AC-5 (Mobile & Desktop Playwright E2E Green)**: `Playwright` tests pass on both **mobile (`390×844`)** and **desktop (`1280×800`)** viewports against the live FastAPI + React stack, confirming the rendered UI displays live healthy backend status with zero console/page errors and no mobile horizontal overflow.
- **AC-6 (Docker & Compose Full-Stack Boot)**: Both backend and frontend Docker images build cleanly, and `docker compose up` starts the full stack cleanly with passing health checks and reachable frontend + `/api/v1/health` endpoints.
- **AC-7 (CI & Governance Ready)**: `.github/workflows/ci.yml` mirrors every local verification check in `Makefile`, `.github/pull_request_template.md` and the self-review checklist are committed, and the unified local CI command passes end-to-end.
- **AC-8 (Manual Mobile-Browser Walkthrough & Branch Discipline)**: The running Phase 0 shell is manually verified in a mobile browser for responsive layout and touch ergonomics, and all work is committed on `chore/phase-0-bootstrap` (never directly on `main`) ready for squash-merge after verification.
