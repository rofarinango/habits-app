#!/usr/bin/env bash
set -euo pipefail

REPO_ROOT="$(git rev-parse --show-toplevel)"
BACKEND_PORT="${E2E_BACKEND_PORT:-8100}"
FRONTEND_PORT="${E2E_FRONTEND_PORT:-4173}"

run_tool() {
  if command -v "$1" >/dev/null 2>&1; then
    "$@"
  elif command -v mise >/dev/null 2>&1; then
    mise exec -- "$@"
  else
    echo "ERROR: '$1' is not on PATH and 'mise' is not installed." >&2
    exit 1
  fi
}

TMP_DIR="$(mktemp -d)"
UVICORN_PID=""
cleanup() {
  if [[ -n "$UVICORN_PID" ]]; then
    kill "$UVICORN_PID" 2>/dev/null || true
    wait "$UVICORN_PID" 2>/dev/null || true
  fi
  rm -rf "$TMP_DIR"
}
trap cleanup EXIT INT TERM

export HABITS_ENVIRONMENT="test"
export HABITS_DATABASE_URL="sqlite:///$TMP_DIR/e2e.db"
export HABITS_CORS_ORIGINS="[\"http://127.0.0.1:${FRONTEND_PORT}\",\"http://localhost:${FRONTEND_PORT}\"]"

cd "$REPO_ROOT/backend"
run_tool uv run alembic upgrade head
run_tool uv run uvicorn app.main:app --host 127.0.0.1 --port "$BACKEND_PORT" &
UVICORN_PID=$!
wait "$UVICORN_PID"
