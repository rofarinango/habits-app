#!/usr/bin/env bash
set -euo pipefail

REPO_ROOT="$(git rev-parse --show-toplevel)"
cd "$REPO_ROOT"

run_tool() {
  if command -v "$1" >/dev/null 2>&1; then
    "$@"
  elif command -v mise >/dev/null 2>&1; then
    mise exec -- "$@"
  else
    echo "FAIL: '$1' is not on PATH and 'mise' is not installed." >&2
    exit 1
  fi
}

run_verify_governance() {
  echo "==> Verifying governance & hygiene..."
  ./scripts/verify_governance.sh
}

run_verify_ci() {
  echo "==> Verifying GitHub Actions CI & local check parity..."
  run_tool uv run --directory "$REPO_ROOT/backend" python "$REPO_ROOT/scripts/verify_ci.py"
}

run_lint_backend() {
  echo "==> Running backend lint & format checks (Ruff)..."
  run_tool uv run --directory "$REPO_ROOT/backend" ruff check .
  run_tool uv run --directory "$REPO_ROOT/backend" ruff format --check .
}

run_lint_frontend() {
  echo "==> Running frontend lint & format checks (Biome)..."
  (cd "$REPO_ROOT/frontend" && run_tool pnpm exec biome check .)
}

run_lint() {
  run_lint_backend
  run_lint_frontend
}

run_typecheck_backend() {
  echo "==> Running backend static type-checking (mypy)..."
  run_tool uv run --directory "$REPO_ROOT/backend" mypy app tests
}

run_typecheck_frontend() {
  echo "==> Running frontend static type-checking (tsc --noEmit)..."
  (cd "$REPO_ROOT/frontend" && run_tool pnpm exec tsc --noEmit)
}

run_typecheck() {
  run_typecheck_backend
  run_typecheck_frontend
}

run_check_openapi() {
  echo "==> Checking OpenAPI schema & TypeScript client sync..."
  ./scripts/check_openapi_sync.sh
}

run_test_backend() {
  echo "==> Running backend unit, API & Alembic migration tests (pytest)..."
  run_tool uv run --directory "$REPO_ROOT/backend" pytest
}

run_test_frontend() {
  echo "==> Running frontend unit & component tests (Vitest)..."
  (cd "$REPO_ROOT/frontend" && run_tool pnpm test --run)
}

run_build_frontend() {
  echo "==> Building frontend production bundle (vite build)..."
  (cd "$REPO_ROOT/frontend" && run_tool pnpm build)
}

run_test_e2e() {
  echo "==> Running mobile & desktop E2E tests (Playwright)..."
  (cd "$REPO_ROOT/frontend" && run_tool pnpm exec playwright test)
}

run_test_docker() {
  echo "==> Running Docker image build & Compose runtime smoke tests..."
  ./scripts/test_docker.sh
}

run_all() {
  run_verify_governance
  run_verify_ci
  run_lint
  run_typecheck
  run_check_openapi
  run_test_backend
  run_test_frontend
  run_build_frontend
  run_test_e2e
  run_test_docker
  echo "PASS: Full local CI verification suite succeeded."
}

TARGET="${1:-all}"

case "$TARGET" in
  all|check)
    run_all
    ;;
  verify-governance)
    run_verify_governance
    ;;
  verify-ci)
    run_verify_ci
    ;;
  lint)
    run_lint
    ;;
  typecheck)
    run_typecheck
    ;;
  check-openapi)
    run_check_openapi
    ;;
  test-backend)
    run_test_backend
    ;;
  test-frontend)
    run_test_frontend
    ;;
  build-frontend)
    run_build_frontend
    ;;
  test-e2e)
    run_test_e2e
    ;;
  test-docker)
    run_test_docker
    ;;
  *)
    echo "Usage: $0 [all|check|verify-governance|verify-ci|lint|typecheck|check-openapi|test-backend|test-frontend|build-frontend|test-e2e|test-docker]" >&2
    exit 2
    ;;
esac
