# Phase 2 Validation Plan: Pillar 1 — Kettlebell Routines & Guided Execution

- **Phase**: Phase 2 — Pillar 1: Kettlebell Routines & Guided Execution
- **Target Release**: `v0.1.0`
- **Date**: 2026-12-26
- **Branch**: `feat/phase-2-kettlebell-routines`
- **Requirements**: [requirements.md](./requirements.md)
- **Plan**: [plan.md](./plan.md)

---

## 1. Requirements-to-Tests Traceability Matrix

| Requirement / AC | Description | Paired Task | Automated Test Suite / Gate |
| :--- | :--- | :--- | :--- |
| **FR-1**, **NFR-3**, **AC-1** | `routines` & `routine_exercises` SQLAlchemy 2.0 models, `actor_id`, `RESTRICT`/`CASCADE` FKs, Alembic `0003` up/down | `F1` ↔ `T1` | `pytest` (`backend/tests/test_migrations.py`, `backend/tests/test_routine_models.py`), `Ruff`, `mypy` |
| **FR-3**, **NFR-1**, **AC-2** | Pure `kg`/`lb` volume normalization (`1 lb = 0.45359237 kg`), previous-session extraction, cumulative volume trends | `F2` ↔ `T2` | `pytest` (`backend/tests/test_kettlebell_service.py`), `Ruff`, `mypy` |
| **FR-2**, **NFR-3**, **AC-3** | `/api/v1/routines` CRUD, exercise ordering/reordering, archive/restore, validation (`422`/`409`), `actor_id` isolation | `F3` ↔ `T3` | `pytest` + `httpx` (`backend/tests/test_routines_api.py`), `Ruff`, `mypy` |
| **FR-4**, **FR-5**, **NFR-1**, **NFR-4**, **AC-4** | Guided workout `POST /api/v1/routines/{id}/sessions` → immutable `Session/Log` + `Streak` update + `GET /api/v1/kettlebell/history` (`kg`/`lb`) + `405`/`409` | `F4` ↔ `T4` | `pytest` + `httpx` (`backend/tests/test_kettlebell_api.py`), `Ruff`, `mypy` |
| **FR-6**, **NFR-1**, **AC-5** | OpenAPI schema export, `openapi-typescript` regeneration, typed `openapi-fetch` helpers & TanStack Query invalidation | `F5` ↔ `T5` | `./scripts/check_openapi_sync.sh`, `tsc --noEmit`, `Vitest` (`frontend/src/test/api-client.test.ts`), `Biome` |
| **FR-7**, **NFR-2**, **AC-6** | 4-tab responsive shell (`Today`, `Routines`, `Habits`, `History`), Routine listing & multi-exercise Routine Builder | `F6` ↔ `T6` | `Vitest` + RTL (`frontend/src/test/App.test.tsx`, `frontend/src/test/RoutinesView.test.tsx`), `Biome`, `tsc --noEmit`, `vite build` |
| **FR-7**, **NFR-1**, **NFR-2**, **AC-6** | One-handed Guided Workout Execution (inline previous-session performance, `kg`/`lb` set logging) & Volume History (`kg`/`lb` toggle) | `F7` ↔ `T7` | `Vitest` + RTL (`frontend/src/test/GuidedWorkoutSession.test.tsx`, `frontend/src/test/KettlebellHistoryPanel.test.tsx`), `Biome`, `tsc --noEmit`, `vite build` |
| **NFR-2**, **NFR-5**, **AC-7**, **AC-8** | Launch Success Criterion #1 end-to-end on `mobile-chromium` (`390×844` touch) & `desktop-chromium` (`1280×800`) + full CI/Docker | `F8` ↔ `T8` | `Playwright` (`frontend/e2e/kettlebell.spec.ts`, `habits.spec.ts`, `health.spec.ts`) + `./scripts/check.sh` (`make check`) |
| **AC-8** | Manual mobile-browser walkthrough (Launch Success Criterion #1), self-review checklist & branch discipline | Manual + Git | Manual mobile-browser walkthrough + self-review checklist + GitHub Actions CI |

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
# Executes mobile-chromium (390x844, touch) and desktop-chromium (1280x800) across health, habits, and kettlebell specs
pnpm exec playwright test
```

### Container Build, Migration `0003` Boot & Runtime Smoke Check (Repo Root)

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

## 3. Manual Verification Walkthrough (Launch Success Criterion #1)

Perform this walkthrough against the containerized stack before marking the PR ready to squash-merge into `main`:

1. **Boot Full Stack via Docker Compose**:
   - Run `docker compose up --build -d --wait`.
   - Confirm `backend` applies `0003_kettlebell_routines` cleanly on startup and both `backend` and `frontend` containers report `Healthy`.
2. **Mobile-Browser Walkthrough (`390×844` touch emulation or physical phone on local network) at `http://localhost:8080`**:
   - Verify all 4 bottom navigation tabs (**Today**, **Routines**, **Habits**, **History**) fit cleanly with zero horizontal overflow and comfortable one-handed tap targets (`>= 44×44px`).
   - In **Habits**, create a `kettlebell`-domain Habit (e.g., `"Kettlebell Practice"`, `weekly_days` Mon/Wed/Fri or `daily`).
   - In **Routines**, create a new Routine (e.g., `"Simple & Sinister"`) with at least two ordered exercises (e.g., `Two-Hand Swings` `5×10 @ 24 kg` and `Turkish Get-Up` `5×1 @ 16 kg`), testing exercise reordering before saving.
   - Tap **Start Workout** and execute the workout one-handed:
     - Verify Exercise 1 displays target sets/reps/load, tap to complete sets, adjust a set's reps or load (try switching a set to `lb`), step to Exercise 2, complete sets, add notes, and tap **Finish & Save Workout**.
     - Verify the **Workout Complete** summary displays server-computed total sets, reps, normalized volume (`kg` & `lb`), and updated `1 day` streak.
   - Launch **Start Workout** on the same Routine a second time and confirm the **Previous Session** panel inline shows exact actuals from Workout #1 for progressive overload reference. Complete Workout #2.
   - Open **Workout History** inside **Routines**, inspect cumulative volume and trend visualization, toggle between **`kg`** and **`lb`** display units, and confirm totals update cleanly from the backend.
   - Check **Today** (confirm `Completed today` and streak badge) and **History** (confirm immutable `Session/Log` entries appear with zero edit/delete buttons).
3. **Desktop Browser Walkthrough (`>= 1280×800`)**:
   - Verify clean layout across **Today**, **Routines** (templates, builder, guided execution, and volume trends), **Habits**, and **History** with zero Console or Network errors.
4. **Tear Down Cleanly**:
   - Run `docker compose down` (or `docker compose down -v` to clear local test data) and confirm `git status` is clean.

---

## 4. Phase Exit Criteria & Self-Review Checklist

Before squash-merging `feat/phase-2-kettlebell-routines` into `main` (and deleting the branch), verify every item:

- [ ] **Git & Branch Discipline**: All commits live on `feat/phase-2-kettlebell-routines` (zero direct commits to `main`), working tree is clean, and PR is ready for squash-merge + branch deletion.
- [ ] **Scope Alignment & Canonical Glossary**: Deliverables strictly cover Kettlebell `Routine` templates, `kg`/`lb` volume normalization, one-handed guided execution with previous-session visibility, immutable `Session/Log` recording, and volume trends—zero Book library, `Achievement` rules, rest timers, auth flows, or PWA workers introduced.
- [ ] **API-First Architectural Decoupling**: Zero `kg`/`lb` conversion math, volume aggregation, previous-session lookup, or `Streak` logic lives in React components; all data flows through `openapi-fetch` + TanStack Query.
- [ ] **Immutable Source of Truth & Future-Auth Ready**: Completed workouts persist into immutable `session_logs`, `Routine` edits never mutate past logs, and `actor_id` isolation is enforced via `RequestContext` across every query and mutation.
- [ ] **All Automated Suites Passing**: `pytest` + `httpx` (migrations `0003`, routine models, `kg`/`lb` math, routines API, workout completion & volume trends), `Vitest` + RTL (client, 4-tab shell, routine builder, guided workout, volume history), and `Playwright` (`mobile-chromium` `390×844` + `desktop-chromium` `1280×800`) all pass.
- [ ] **All Static, Contract & Container Gates Green**: `Ruff`, `mypy`, `Biome`, `tsc --noEmit`, `vite build`, `./scripts/check_openapi_sync.sh`, `./scripts/test_docker.sh`, `./scripts/check.sh`, and GitHub Actions CI all pass with zero errors.
- [ ] **Launch Success Criterion #1 Manually Verified**: End-to-end Kettlebell Routine → Guided Mobile Execution → `kg`/`lb` Logging → Previous-Session Visibility → Volume History verified on a mobile browser.
