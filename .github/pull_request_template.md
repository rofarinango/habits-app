## Summary

<!-- Describe what this change does and link the active spec/phase (e.g., specs/2026-12-24-phase-0-bootstrap/). -->

## Scope & Architecture

- **Active Spec / Phase**:
- **Task Group(s)**:
- **Canonical Domain Terms Affected**: <!-- Habit, Routine, Session/Log, Streak, Achievement, or None (Phase 0 scaffold) -->

## Mandatory Verification Checklist

Complete every item before marking this PR ready to merge (see `docs/self-review-checklist.md` for full criteria):

- [ ] **No direct commits to `main`**: All work lives on a prefixed feature branch (`feat/`, `fix/`, `chore/`, or `docs/`) off up-to-date `main`, ready for squash-merge and branch deletion.
- [ ] **Scope & non-goals honored**: Changes strictly follow `specs/mission.md` and the active `requirements.md` with zero out-of-scope features.
- [ ] **API-first architectural decoupling**: Core domain logic remains in the FastAPI backend; frontend consumes the generated OpenAPI client only.
- [ ] **OpenAPI contract sync verified**: Re-exporting FastAPI's OpenAPI schema and regenerating frontend TypeScript types produces zero diff (`make check-openapi`).
- [ ] **Automated test suites & CI gates passing**:
  - [ ] Backend: `Ruff` (lint/format), `mypy`, and `pytest` + `httpx` (isolated SQLite DB) pass.
  - [ ] Frontend: `Biome` (lint/format), `tsc --noEmit`, `Vitest` + React Testing Library, and `vite build` pass.
  - [ ] E2E: `Playwright` passes on both mobile (`390x844`) and desktop (`1280x800`) viewports.
  - [ ] Containers: Docker image builds and `docker compose` health checks pass (when applicable).
- [ ] **Manual mobile-browser walkthrough completed**: Verified responsive layout, zero horizontal overflow, and one-handed touch ergonomics (`>= 44x44px` controls) in a mobile browser.
- [ ] **Self-review checklist completed**: Reviewed against `docs/self-review-checklist.md`.
