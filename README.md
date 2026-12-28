# Habits App

A personal, API-first, mobile-friendly habit-building system combining guided daily execution (**Kettlebell Routines** and **Book Reading**) with a deterministic, Steam-like **Achievement Engine**.

## Project Constitution & Specifications

All architecture, scope, and domain terminology align with the project constitution under `specs/`:

- [Product Vision (v0.1)](./specs/vision0.1/VISION.md)
- [Project Mission](./specs/mission.md) — Core Engagement Loop, v1 pillars, non-goals, and canonical domain glossary (`Habit`, `Routine`, `Session/Log`, `Streak`, `Achievement`)
- [Technical Stack & Engineering Standards](./specs/tech-stack.md)
- [Project Roadmap](./specs/roadmap.md)

## Repository Layout

```text
habits-app/
├── backend/       # FastAPI, Pydantic v2, SQLAlchemy 2.0, Alembic, SQLite (uv)
├── frontend/      # React, Vite, strict TypeScript, Tailwind, Radix/shadcn/ui, TanStack Query (pnpm)
├── specs/         # Project constitution and phased feature specifications
├── docs/          # Engineering governance and self-review checklist
├── scripts/       # Local verification and helper scripts
└── .github/       # Pull request template and GitHub Actions CI workflows
```

## Prerequisites

- **[mise](https://mise.jdx.dev/)** — installs and isolates the exact project toolchain versions defined in [mise.toml](./mise.toml) (`python`, `uv`, `node`, `pnpm`)
- **Docker** and **Docker Compose** (v2)
- **GNU Make**

To set up the isolated project toolchain:

```bash
mise trust
mise install
```

## Local-First Git & Branch Workflow

- **Never commit directly to `main`.** All changes happen on a focused branch created off an up-to-date `main` using conventional prefixes: `feat/<slug>`, `fix/<slug>`, `chore/<slug>`, or `docs/<slug>`.
- Complete the [Self-Review Checklist](./docs/self-review-checklist.md) and pass all local quality gates before integrating into `main`.
- Integrate into `main` via **squash-merge** (PR or local squash-merge) and delete the merged feature branch.

## Verification & `make` Targets

Phase 0 establishes a unified local check runner mirroring `.github/workflows/ci.yml`:

| Target | Purpose |
| :--- | :--- |
| `make check` | Run the full local CI suite (lint, typecheck, OpenAPI sync, tests, build, E2E, Docker) |
| `make lint` | Run `Ruff` (backend) and `Biome` (frontend) lint and format checks |
| `make typecheck` | Run strict `mypy` (backend) and `tsc --noEmit` (frontend) |
| `make check-openapi` | Export FastAPI OpenAPI JSON, regenerate TypeScript types, and fail on drift |
| `make test-backend` | Run `pytest` + `httpx` suite against isolated temporary SQLite databases |
| `make test-frontend` | Run `Vitest` + React Testing Library unit/component tests |
| `make build-frontend` | Verify production `vite build` output |
| `make test-e2e` | Run `Playwright` E2E tests on mobile (`390x844`) and desktop (`1280x800`) viewports |
| `make test-docker` | Validate Docker Compose config, build images, and smoke-test running containers |

To verify repository governance and `.gitignore` hygiene directly:

```bash
./scripts/verify_governance.sh
```

## Running with Docker Compose

Once container definitions are configured:

```bash
# Build and start the full stack, waiting for container healthchecks
docker compose up --build -d --wait

# Tear down containers cleanly
docker compose down
```
