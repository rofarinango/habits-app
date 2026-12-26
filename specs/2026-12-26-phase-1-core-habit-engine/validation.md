# Phase 1 Validation Plan: Extensible Core Habit Engine & API Shell

- **Phase**: Phase 1 — Extensible Core Habit Engine & API Shell
- **Target Release**: `v0.1.0`
- **Date**: 2026-12-26
- **Branch**: `feat/phase-1-core-habit-engine`
- **Requirements**: [requirements.md](./requirements.md)
- **Plan**: [plan.md](./plan.md)

---

## 1. Requirements-to-Tests Traceability Matrix

| Requirement / AC | Description | Paired Task | Automated Test Suite / Gate |
| :--- | :--- | :--- | :--- |
| **FR-1**, **NFR-2**, **NFR-4**, **AC-1** | `habits` & `session_logs` SQLAlchemy 2.0 models, `actor_id`, FK `RESTRICT`, Alembic `0002` up/down | `F1` ↔ `T1` | `pytest` (`backend/tests/test_migrations.py`, `backend/tests/test_models.py`), `Ruff`, `mypy` |
| **FR-4**, **NFR-1**, **NFR-4**, **AC-4** | Pure deterministic `Streak` engine (daily, `weekly_days`, `target_value` summation, duplicates, gaps) | `F2` ↔ `T2` | `pytest` (`backend/tests/test_streak_service.py`), `Ruff`, `mypy` |
| **FR-2**, **NFR-2**, **AC-2** | Generic `Habit` CRUD + archive/restore API, Pydantic v2 validation, `actor_id` isolation | `F3` ↔ `T3` | `pytest` + `httpx` (`backend/tests/test_habits_api.py`), `Ruff`, `mypy` |
| **FR-3**, **FR-5**, **NFR-1**, **AC-3**, **AC-4** | Append-only `Session/Log` API (`409` on archived, `405` on mutate/delete) & Today Dashboard aggregation | `F4` ↔ `T4` | `pytest` + `httpx` (`backend/tests/test_sessions_api.py`, `backend/tests/test_dashboard_api.py`), `Ruff`, `mypy` |
| **FR-6**, **NFR-1**, **AC-5** | OpenAPI schema export, `openapi-typescript` client regeneration, typed `openapi-fetch` + TanStack Query | `F5` ↔ `T5` | `./scripts/check_openapi_sync.sh`, `tsc --noEmit`, `Vitest` (`frontend/src/test/api-client.test.ts`), `Biome` |
| **FR-7**, **NFR-1**, **NFR-3**, **AC-6** | Responsive mobile-first shell, Today Dashboard, quick-log `Session/Log` modal | `F6` ↔ `T6` | `Vitest` + RTL (`frontend/src/test/App.test.tsx`, `frontend/src/test/TodayDashboard.test.tsx`), `Biome`, `tsc --noEmit`, `vite build` |
| **FR-7**, **NFR-3**, **AC-6** | Habits CRUD/archive view & immutable Session/Log History view with filtering | `F7` ↔ `T7` | `Vitest` + RTL (`frontend/src/test/HabitsView.test.tsx`, `frontend/src/test/HistoryView.test.tsx`), `Biome`, `tsc --noEmit`, `vite build` |
| **NFR-3**, **NFR-5**, **AC-7**, **AC-8** | Live Create → Log → Streak → History → Archive E2E on mobile (`390×844`) & desktop (`1280×800`) + full CI | `F8` ↔ `T8` | `Playwright` (`frontend/e2e/habits.spec.ts`, `frontend/e2e/health.spec.ts`) + `./scripts/check.sh` (`make check`) |
| **AC-8** | Manual desktop & mobile-browser walkthrough, self-review, and branch discipline | Manual + Git | Manual mobile-browser walkthrough + self-review checklist + GitHub Actions CI |

---

## 2. Automated Quality & CI Gates

Every check below must pass locally via `./scripts/check.sh` (or `make check`) and in `.github/workflows/ci.yml`:

### Backend Quality, Migrations & Integration Tests (`backend/`)

```bash
uv run ruff check .
uv run ruff format --check .
uv run mypy app tests
uv run pytest
```

### OpenAPI Contract Sync (Cross-Layer)

```bash
./scripts/check_openapi_sync.sh
```

### Frontend Quality, Component Tests & Production Build (`frontend/`)

```bash
pnpm exec biome check .
pnpm exec tsc --noEmit
pnpm test --run
pnpm build
```

### Multi-Viewport End-to-End Tests (`frontend/`)

```bash
# Executes both mobile-chromium (390x844, touch) and desktop-chromium (1280x800)
pnpm exec playwright test
```

### Container Build, Migration Boot & Runtime Smoke Check (Repo Root)

```bash
./scripts/test_docker.sh
```

### Unified Full Local CI Parity Gate (Repo Root)

```bash
./scripts/check.sh
# or with GNU Make:
make check
```

---

## 3. Manual Verification Walkthrough

Perform this walkthrough against the containerized stack before marking the PR ready to squash-merge into `main`:

1. **Boot Full Stack via Docker Compose**:
   - Run `docker compose up --build -d --wait`.
   - Confirm `backend` cleanly runs `alembic upgrade head` (applying `0002_core_habits_and_session_logs`) and both `backend` and `frontend` reach `Healthy`.
2. **Desktop Browser Walkthrough (`>= 1280×800`) at `http://localhost:8080`**:
   - Confirm the top navigation (**Today**, **Habits**, **History**) and live backend health status render with zero DevTools Console or Network errors.
   - Navigate to **Habits** and create two habits:
     - One `daily` habit with a numeric target (e.g., `"Morning Mobility"`, target `15 min`, domain `generic`).
     - One `weekly_days` habit (e.g., `"Kettlebell Practice"`, Mon/Wed/Fri, domain `kettlebell`).
   - Navigate to **Today**, confirm scheduled habits appear cleanly, open **Log Session** on `"Morning Mobility"`, log `10 min` first (verify progress shows `10 / 15 min` and streak stays `0`), then log `5 min` more (verify `15 / 15 min`, `Completed today`, and streak becomes `1`).
   - Refresh the browser page (`F5`) and confirm state persists cleanly from SQLite.
   - Navigate to **History**, filter by `"Morning Mobility"`, verify both immutable `Session/Log` entries appear in reverse-chronological order with zero edit/delete buttons.
   - Return to **Habits**, archive `"Morning Mobility"`, verify it disappears from **Today** and remains visible when **Include archived** is toggled, and verify its entries remain intact in **History**.
3. **Mobile-Browser Responsive & One-Handed Ergonomics Walkthrough (`390×844` touch emulation or phone)**:
   - Open `http://localhost:8080` at `390×844` with touch enabled.
   - Switch across **Today**, **Habits**, and **History** using the bottom navigation bar; verify every primary control is comfortably reachable one-handed (`>= 44×44px`).
   - Open **Log Session** and **New Habit** modals and confirm zero horizontal overflow, clean keyboard/form spacing, and readable typography throughout.
4. **Tear Down Cleanly**:
   - Run `docker compose down` (or `docker compose down -v` to reset local test data) and confirm `git status` is clean.

---

## 4. Phase Exit Criteria & Self-Review Checklist

Before squash-merging `feat/phase-1-core-habit-engine` into `main` (and deleting the branch), verify every item:

- [ ] **Git & Branch Discipline**: All commits live on `feat/phase-1-core-habit-engine` (zero direct commits to `main`), working tree is clean, and PR is ready for squash-merge + branch deletion.
- [ ] **Scope Alignment & Canonical Glossary**: Deliverables strictly cover generic `Habit`, immutable `Session/Log`, deterministic `Streak`, and mobile-first Today/Habits/History shell—zero Kettlebell `Routine` workflows, Book library entities, `Achievement` rules, auth flows, or PWA workers introduced.
- [ ] **API-First Architectural Decoupling**: Zero streak, target-progress, or schedule calculation logic lives in React components; all data flows through `openapi-fetch` + TanStack Query.
- [ ] **Future-Auth & Extensibility Ready**: `actor_id` is enforced via `RequestContext` across all queries and writes; `domain`, `config_json`, and `payload_json` support Phases 2–4 cleanly.
- [ ] **All Automated Suites Passing**: `pytest` + `httpx` (migrations, models, streak edge cases, habits/sessions/dashboard APIs), `Vitest` + RTL (client, shell, Today, Habits, History), and `Playwright` (`mobile-chromium` `390×844` + `desktop-chromium` `1280×800`) all pass.
- [ ] **All Static, Contract & Container Gates Green**: `Ruff`, `mypy`, `Biome`, `tsc --noEmit`, `vite build`, `./scripts/check_openapi_sync.sh`, `./scripts/test_docker.sh`, `./scripts/check.sh`, and GitHub Actions CI all pass with zero errors.
- [ ] **Manual Mobile-Browser Walkthrough Completed**: Responsive layout, zero horizontal overflow, and one-handed touch usability confirmed across Today, Habits, and History views.
