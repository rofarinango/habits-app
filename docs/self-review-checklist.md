# Self-Review Checklist

> Aligned with [specs/roadmap.md](../specs/roadmap.md) (Standard Exit Criteria), [specs/mission.md](../specs/mission.md) (Product Principles & Canonical Glossary), and [specs/tech-stack.md](../specs/tech-stack.md). Complete this checklist before squash-merging any branch into `main` or marking a Pull Request ready for review.

## 1. Git & Branch Discipline

- [ ] **No direct commits to `main`**: All commits live on a dedicated branch (`feat/<slug>`, `fix/<slug>`, `chore/<slug>`, or `docs/<slug>`) branched from an up-to-date `main`.
- [ ] **Focused scope**: Changes stay tightly scoped to the active spec/task group without unrelated edits.
- [ ] **Clean integration**: Working tree is clean, no local SQLite files or scratch artifacts are tracked, and the branch is ready for squash-merge followed by branch deletion.

## 2. Scope Alignment & Canonical Domain Glossary

- [ ] **Mission & spec alignment**: Deliverables satisfy the active `requirements.md` acceptance criteria and reinforce the 4-stage Core Engagement Loop (**Plan / Trigger → Execute or Log → Earn & Unlock → Review**) where applicable.
- [ ] **Non-goals respected**: Zero excluded features were added (no auth/accounts in v1, no PWA/offline sync, no external third-party APIs, no social/wearable/AI features).
- [ ] **Canonical glossary**: Code, schemas, routes, and docs consistently use exact terms (`Habit`, `Routine`, `Session/Log`, `Streak`, `Achievement`).

## 3. API-First Architectural Decoupling & Future-Auth Readiness

- [ ] **Backend owns domain logic**: Zero streak, volume, persistence, or achievement business rules live in React components.
- [ ] **OpenAPI contract sync**: FastAPI's exported OpenAPI schema (`frontend/openapi.json`) and generated TypeScript definitions (`frontend/src/api/schema.d.ts`) are in sync with zero drift (`make check-openapi`).
- [ ] **Single-user boundary preserved**: Routes and services respect the typed `RequestContext` dependency hook so future personal authentication can be layered in without contract rewrites.
- [ ] **Immutable source of truth**: Where domain data is recorded, `Session/Log` entries remain immutable and serve as the source of truth for derived metrics.

## 4. Automated Test Suites & CI Parity

- [ ] **Backend automated tests & static checks pass**: `uv run ruff check .`, `uv run ruff format --check .`, `uv run mypy app tests`, and `uv run pytest` (against isolated temporary SQLite databases, including Alembic migrations) all exit `0`.
- [ ] **Frontend automated tests & static checks pass**: `pnpm biome check .`, `pnpm exec tsc --noEmit`, `pnpm test --run` (`Vitest` + React Testing Library), and `pnpm build` (`vite build`) all exit `0`.
- [ ] **End-to-End automated tests pass**: `Playwright` passes on both **mobile (`390x844`, touch enabled)** and **desktop (`1280x800`)** viewports with zero console/page errors.
- [ ] **Container & CI parity**: Docker image builds and `docker compose` validation succeed, and local checks (`make check`) match `.github/workflows/ci.yml`.

## 5. Mobile-First Ergonomics & Manual Mobile-Browser Walkthrough

- [ ] **Manual mobile-browser walkthrough completed**: Affected screens were opened and exercised in a mobile browser (or `390x844` touch-emulated viewport).
- [ ] **No horizontal overflow**: Content fits cleanly within `390px` width without horizontal scrolling.
- [ ] **One-handed touch usability**: Interactive controls provide comfortable touch targets (`>= 44x44px`) and clear visual feedback for loading, success, and error states.
- [ ] **Desktop layout check**: Screens remain clean and well-proportioned on desktop viewports (`>= 1280x800`).
