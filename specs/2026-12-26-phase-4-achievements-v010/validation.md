# Phase 4 Validation Plan: Pillar 3 — Achievement Engine & `v0.1.0` Launch Readiness

- **Phase**: Phase 4 — Pillar 3: Achievement Engine & `v0.1.0` Launch Readiness
- **Target Release**: **`v0.1.0`**
- **Date**: 2026-12-26
- **Branch**: `feat/phase-4-achievements-v010`
- **Requirements**: [requirements.md](./requirements.md)
- **Plan**: [plan.md](./plan.md)

---

## 1. Requirements-to-Tests Traceability Matrix

| Requirement / AC | Description | Paired Task | Automated Test Suite / Gate |
| :--- | :--- | :--- | :--- |
| **FR-1**, **NFR-3**, **AC-1** | `achievement_unlocks` SQLAlchemy 2.0 model, `actor_id`, unique `(actor_id, achievement_key)`, `SET NULL` FK, Alembic `0005` up/down | `F1` ↔ `T1` | `pytest` (`backend/tests/test_migrations.py`, `backend/tests/test_achievement_models.py`), `Ruff`, `mypy` |
| **FR-2**, **NFR-1**, **NFR-4**, **AC-2** | Canonical 14-achievement catalog & pure evaluator across `streak`, `volume` (`kg`/`lb`), `milestone`, permanent unlock preservation & idempotency | `F2` ↔ `T2` | `pytest` (`backend/tests/test_achievement_engine.py`), `Ruff`, `mypy` |
| **FR-3**, **NFR-3**, **NFR-4**, **AC-3** | Read-only `GET /api/v1/achievements` (`category`/`status`/`display_unit`), zero write routes (`405`), `actor_id` isolation | `F3` ↔ `T3` | `pytest` + `httpx` (`backend/tests/test_achievements_api.py`), `Ruff`, `mypy` |
| **FR-4**, **FR-5**, **NFR-4**, **AC-4** | Synchronous evaluation triggers on all session & book-completion endpoints, `DashboardResponse.achievements_summary`, permanent unlocks & Domain Extensibility (Launch Criterion #4) | `F4` ↔ `T4` | `pytest` + `httpx` (`backend/tests/test_achievement_triggers_api.py`, `backend/tests/test_dashboard_api.py`), `Ruff`, `mypy` |
| **FR-6**, **NFR-1**, **AC-5** | OpenAPI schema export, `openapi-typescript` regeneration, typed `fetchAchievements` & 8-domain cache invalidation | `F5` ↔ `T5` | `./scripts/check_openapi_sync.sh`, `tsc --noEmit`, `Vitest` (`frontend/src/test/api-client.test.ts`), `Biome` |
| **FR-7**, **NFR-2**, **AC-6** | Header Trophy button (5-tab bottom bar preserved), `AchievementsView` catalog (filters + `kg`/`lb` + zero manual buttons), Today summary card | `F6` ↔ `T6` | `Vitest` + RTL (`frontend/src/test/AchievementsView.test.tsx`, `App.test.tsx`, `TodayDashboard.test.tsx`), `Biome`, `tsc --noEmit`, `vite build` |
| **FR-7**, **NFR-1**, **NFR-2**, **AC-6** | Immediate `AchievementUnlockBanner` feedback across Today, Guided Workout Complete, and Reading | `F7` ↔ `T7` | `Vitest` + RTL (`frontend/src/test/AchievementUnlockBanner.test.tsx`, `TodayDashboard.test.tsx`, `GuidedWorkoutSession.test.tsx`, `ReadingView.test.tsx`), `Biome`, `tsc --noEmit`, `vite build` |
| **NFR-2**, **NFR-5**, **AC-7**, **AC-8** | Launch Criteria #3, #4, #5 end-to-end on `mobile-chromium` (`390×844` touch) & `desktop-chromium` (`1280×800`) + full CI/Docker (`0005`) | `F8` ↔ `T8` | `Playwright` (`frontend/e2e/achievements.spec.ts`, `reading.spec.ts`, `kettlebell.spec.ts`, `habits.spec.ts`, `health.spec.ts`) + `./scripts/check.sh` (`make check`) |
| **AC-8** | Manual mobile & desktop walkthrough of all 5 `v0.1.0` Launch Success Criteria, self-review checklist, squash-merge & `v0.1.0` tag | Manual + Git | Manual walkthrough + GitHub Actions CI + `git tag -a v0.1.0` on `main` |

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
# Executes mobile-chromium (390x844, touch) and desktop-chromium (1280x800) across all 5 E2E specs
pnpm exec playwright test
```

### Container Build, Migration `0005` Boot & Runtime Smoke Check (Repo Root)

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

## 3. Manual Verification Walkthrough (All 5 `v0.1.0` Launch Success Criteria)

Perform this full `v0.1.0` walkthrough against the containerized stack before marking the PR ready to squash-merge into `main`:

1. **Boot Full Stack via Docker Compose**:
   - Run `docker compose up --build -d --wait`.
   - Confirm `backend` applies `0005_achievement_unlocks` cleanly on startup and both `backend` and `frontend` containers report `Healthy`.
2. **Mobile-Browser Walkthrough (`390×844` touch emulation or physical phone) at `http://localhost:8080`**:
   - Verify the header Trophy button (`0 / 14`) and all 5 bottom tabs (**Today**, **Routines**, **Reading**, **Habits**, **History**) fit with zero horizontal overflow and `>= 44×44px` tap targets.
   - **Criterion #4 (Domain Extensibility)**: Create a brand-new simple habit (`"Morning Meditation"`, `Generic`, `daily`, target `10 min`) and log `10 min` from **Today**. Confirm immediate **Achievement Unlocked** banner (`First Step`, `Spark`) and `1d streak`.
   - **Criterion #1 (Kettlebell Workflow) + Criterion #3 (Multi-Category Achievements)**: Create a `Kettlebell` habit + 2-exercise Routine, execute a `>= 500 kg` guided workout in `kg`/`lb`, and confirm **Workout Complete** displays server-computed volume, updated streak, AND immediate unlocks (`Iron Debut` milestone, `First Half-Ton` volume).
   - **Criterion #2 (Reading Workflow) + Criterion #3**: Create a `Reading` habit, manually add a Book, log `100 pages` and mark the book completed (from **Reading** or **Today**), and confirm immediate unlocks (`Chapter Club` volume, `Cover to Cover` milestone).
   - **Achievements Catalog Review**: Tap the header Trophy button, confirm all 3 categories (`Streaks`, `Volume`, `Milestones`) show permanently `Unlocked` badges with persisted unlock timestamps alongside `In Progress` and `Locked` tiers, toggle `kg` / `lb` volume units, verify zero manual unlock buttons, and reload to confirm persistence.
   - **Criterion #5 (Client-Server Decoupling)**: Verify Network tab confirms all streaks, volume conversions, progress percentages, and achievement states come directly from `/api/v1/*` JSON responses with zero console/network errors.
3. **Desktop Browser Walkthrough (`>= 1280×800`)**:
   - Verify clean layout across **Today**, **Routines**, **Reading**, **Habits**, **History**, and **Achievements**.
4. **Tear Down & Tag `v0.1.0` (After Squash-Merge)**:
   - Run `docker compose down -v`.
   - After PR passes GitHub Actions CI and is squash-merged into `main`, fast-forward `main` and tag `v0.1.0` (`git tag -a v0.1.0 -m "Release v0.1.0"` + `git push origin v0.1.0`).

---

## 4. Phase Exit Criteria & `v0.1.0` Release Self-Review Checklist

Before squash-merging `feat/phase-4-achievements-v010` into `main` and tagging **`v0.1.0`**, verify every item:

- [ ] **Git & Branch Discipline**: All commits live on `feat/phase-4-achievements-v010` (zero direct commits to `main`), working tree is clean, and PR is ready for squash-merge + branch deletion.
- [ ] **Scope Alignment & Canonical Glossary**: Deliverables strictly cover the deterministic Achievement Engine (`Locked`, `In Progress`, `Unlocked`, persisted timestamps across Streaks, Volume, Milestones), immediate unlock feedback, Achievements catalog, and Domain Extensibility—zero manual unlock endpoints, social features, auth, external APIs, or PWA workers introduced.
- [ ] **API-First Architectural Decoupling (Criterion #5)**: Zero achievement evaluation, threshold checks, `kg`/`lb` conversion, reading progress, or `Streak` logic lives in React components; all data flows through `openapi-fetch` + TanStack Query.
- [ ] **Immutable Source of Truth & Future-Auth Ready**: All evaluation derives from immutable `session_logs` + `books`, `achievement_unlocks` are permanent and idempotent, and `actor_id` isolation is enforced across every query and mutation.
- [ ] **All Automated Suites Passing**: `pytest` + `httpx` (migrations `0005`, models, pure achievement engine, read-only achievements API, triggers & domain extensibility), `Vitest` + RTL (all components & immediate unlock banners), and `Playwright` (all 5 specs on `mobile-chromium` `390×844` + `desktop-chromium` `1280×800`) all pass.
- [ ] **All Static, Contract & Container Gates Green**: `Ruff`, `mypy`, `Biome`, `tsc --noEmit`, `vite build`, `./scripts/check_openapi_sync.sh`, `./scripts/test_docker.sh`, `./scripts/check.sh`, and GitHub Actions CI all pass with zero errors.
- [ ] **All 5 `v0.1.0` Launch Success Criteria Manually Verified**: Kettlebell workflow, Reading workflow, Automated Achievements across 3 categories, Domain Extensibility, and Client-Server API Decoupling verified on mobile and desktop browsers before tagging `v0.1.0`.
