# Phase 0 Validation Plan: Project Bootstrap, Testing Harnesses & CI/CD Foundation

- **Phase**: Phase 0 — Project Bootstrap, Testing Harnesses & CI/CD Foundation
- **Target Release**: `v0.1.0`
- **Date**: 2026-12-24
- **Branch**: `chore/phase-0-bootstrap`
- **Requirements**: [requirements.md](./requirements.md)
- **Plan**: [plan.md](./plan.md)

---

## 1. Requirements-to-Tests Traceability Matrix

| Requirement / AC | Description | Paired Task | Automated Test Suite / Gate |
| :--- | :--- | :--- | :--- |
| **FR-1**, **NFR-4** | Monorepo structure, `.gitignore`, PR template, self-review checklist | `F1` ↔ `T1` | Governance & `.gitignore` smoke check (`scripts/verify_governance.sh` / `pytest`) |
| **FR-2**, **FR-3**, **AC-1** | FastAPI `/api/v1/health`, Pydantic v2 schema, `RequestContext` future-auth hook | `F2` ↔ `T2` | `pytest` + `httpx.AsyncClient`, `Ruff`, `mypy` |
| **FR-4**, **NFR-3**, **AC-1** | SQLAlchemy 2.0 + Alembic empty baseline migration + DB health probe | `F3` ↔ `T3` | `pytest` + `httpx` isolated SQLite `upgrade head` / `downgrade base` / DB failure tests |
| **FR-5**, **NFR-1**, **AC-2** | FastAPI OpenAPI export + `openapi-typescript` / `openapi-fetch` sync | `F4` ↔ `T4` | OpenAPI drift-detection script (`make check-openapi`), `Vitest` client test, `tsc --noEmit` |
| **FR-6**, **NFR-1**, **NFR-2**, **AC-3**, **AC-4** | Mobile-first React/Vite/Tailwind/Radix/TanStack Query shell consuming health API | `F5` ↔ `T5` | `Vitest` + React Testing Library, `Biome`, `tsc --noEmit`, `vite build` |
| **FR-7**, **NFR-2**, **AC-5** | Playwright multi-viewport E2E verifying live health vertical slice | `F6` ↔ `T6` | `Playwright` (`mobile-chromium` `390×844` + `desktop-chromium` `1280×800`) |
| **FR-8**, **NFR-5**, **AC-6** | Backend & frontend Dockerfiles + `docker-compose.yml` full-stack runtime | `F7` ↔ `T7` | `docker build`, `docker compose config`, `docker compose up -d --wait` HTTP probes |
| **FR-9**, **AC-3**, **AC-7** | Unified local check runner (`Makefile` / `scripts/check.sh`) & `.github/workflows/ci.yml` | `F8` ↔ `T8` | CI YAML/parity validation test + full `make check` execution |
| **AC-8** | Responsive layout & one-handed mobile usability + branch discipline | Manual + Git | Manual mobile-browser walkthrough + Git branch/self-review exit gate |

---

## 2. Automated Quality & CI Gates

Every check below must pass locally (via `make check`) and be defined identically in `.github/workflows/ci.yml`:

### Backend Quality & Tests (`backend/`)

```bash
# Lint & format check
uv run ruff check .
uv run ruff format --check .

# Strict static type-checking
uv run mypy app tests

# Unit, API contract & Alembic migration tests (isolated SQLite DB)
uv run pytest
```

### OpenAPI Contract Sync (Cross-Layer)

```bash
# Re-export OpenAPI JSON, regenerate TypeScript definitions, fail on any diff
make check-openapi
```

### Frontend Quality, Unit Tests & Production Build (`frontend/`)

```bash
# Lint & format check
pnpm biome check .

# Strict TypeScript type-check
pnpm exec tsc --noEmit

# Component & API client unit tests
pnpm test --run

# Production bundle build
pnpm build
```

### End-to-End Tests (`frontend/` against live FastAPI + React)

```bash
# Run both mobile-chromium (390x844) and desktop-chromium (1280x800) projects
pnpm exec playwright test
```

### Container Build & Runtime Validation (Repo Root)

```bash
# Validate compose configuration and build both images
docker compose config --quiet
docker build -t habits-backend:phase0 ./backend
docker build -t habits-frontend:phase0 ./frontend

# Full-stack runtime smoke check
docker compose up -d --wait
curl -sf http://localhost:8080/api/v1/health
curl -sf http://localhost:8080/ > /dev/null
docker compose down -v
```

### Unified Local CI Parity Gate

```bash
# Runs all lint, type-check, OpenAPI sync, unit/integration, build, E2E, and Docker gates
make check
```

---

## 3. Manual Verification Walkthrough

Perform this walkthrough after `make check` passes and before squash-merging into `main`:

1. **Start Full Stack via Docker Compose**:
   - Run `docker compose up --build -d --wait`.
   - Confirm both `backend` and `frontend` containers report `healthy`.
2. **Desktop Browser Check (`>= 1280×800`)**:
   - Open `http://localhost:8080` in a desktop browser.
   - Verify the Phase 0 shell loads cleanly, displays live healthy API & database status from `GET /api/v1/health`, and shows zero errors in browser DevTools Console or Network tabs.
   - Click the **Refresh status** control and confirm a new `200 OK` request to `/api/v1/health` completes and updates the timestamp/status cleanly.
3. **Mobile-Browser Responsive & One-Handed Ergonomics Check (`390×844` or physical phone on local network)**:
   - Open the app in a mobile browser (or mobile device emulation at `390×844` with touch enabled).
   - Verify there is **no horizontal scrolling/overflow**, typography is legible, spacing feels natural on a small screen, and the **Refresh status** button is easily reachable and tappable one-handed (`>= 44×44px` touch target).
4. **Degraded-State Check (Optional Negative Path)**:
   - Temporarily stop the backend container (`docker compose stop backend`), tap **Refresh status**, and confirm the frontend surfaces a clean, readable error state without crashing. Restart backend (`docker compose start backend`), tap **Refresh status**, and confirm recovery to healthy status.
5. **Tear Down Cleanly**:
   - Run `docker compose down` and confirm `git status` shows no untracked runtime files or modified generated artifacts.

---

## 4. Phase Exit Criteria & Self-Review Checklist

Before squash-merging `chore/phase-0-bootstrap` into `main` (and deleting the branch), verify every item:

- [ ] **Git & Branch Discipline**: All commits live on `chore/phase-0-bootstrap` (zero direct commits to `main`), working tree is clean, and commit history is ready for squash-merge + branch deletion.
- [ ] **Scope Alignment**: Zero domain models/tables (`Habit`, `Routine`, `Session/Log`, `Streak`, `Achievement`), zero auth flows, zero PWA/offline workers, and zero external third-party APIs were introduced.
- [ ] **API-First Decoupling & Future-Auth Hook**: Frontend calls `GET /api/v1/health` exclusively via the generated `openapi-fetch` client + TanStack Query; backend injects the single-user `RequestContext` dependency hook.
- [ ] **All Automated Tests Passing**: `pytest` + `httpx` (including Alembic `upgrade head` / `downgrade base` smoke tests), `Vitest` + React Testing Library, and `Playwright` (mobile `390×844` + desktop `1280×800`) all pass.
- [ ] **All Static & Build Checks Green**: `Ruff`, `mypy`, `Biome`, `tsc --noEmit`, `vite build`, and OpenAPI contract sync (`make check-openapi`) all pass with zero errors.
- [ ] **Docker & GitHub Actions Parity**: `docker compose up` starts cleanly, backend/frontend Docker images build without error, `.github/workflows/ci.yml` mirrors all local checks, and `make check` exits `0`.
- [ ] **Governance Templates Present**: `.github/pull_request_template.md` and `docs/self-review-checklist.md` are committed.
- [ ] **Manual Mobile-Browser Walkthrough Completed**: Responsive layout, zero horizontal overflow, and one-handed touch usability confirmed on mobile viewport/browser.
