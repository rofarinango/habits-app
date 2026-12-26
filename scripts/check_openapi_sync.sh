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

TMP_DIR="$(mktemp -d)"
trap 'rm -rf "$TMP_DIR"' EXIT

TMP_OPENAPI="$TMP_DIR/openapi.json"
TMP_SCHEMA="$TMP_DIR/schema.d.ts"

echo "Checking OpenAPI contract sync..."

run_tool uv run --directory "$REPO_ROOT/backend" python scripts/export_openapi.py --output "$TMP_OPENAPI"

if [[ ! -f "$REPO_ROOT/frontend/openapi.json" ]]; then
  echo "FAIL: frontend/openapi.json is missing. Run export_openapi.py and pnpm api:generate." >&2
  exit 1
fi

if ! diff -u "$REPO_ROOT/frontend/openapi.json" "$TMP_OPENAPI"; then
  echo "FAIL: frontend/openapi.json is out of sync with FastAPI's OpenAPI schema." >&2
  echo "Run: (cd backend && uv run python scripts/export_openapi.py) && (cd frontend && pnpm api:generate)" >&2
  exit 1
fi

run_tool pnpm --dir "$REPO_ROOT/frontend" exec openapi-typescript "$TMP_OPENAPI" -o "$TMP_SCHEMA"

if [[ ! -f "$REPO_ROOT/frontend/src/api/schema.d.ts" ]]; then
  echo "FAIL: frontend/src/api/schema.d.ts is missing. Run pnpm api:generate." >&2
  exit 1
fi

if ! diff -u "$REPO_ROOT/frontend/src/api/schema.d.ts" "$TMP_SCHEMA"; then
  echo "FAIL: frontend/src/api/schema.d.ts is out of sync with frontend/openapi.json." >&2
  echo "Run: (cd frontend && pnpm api:generate)" >&2
  exit 1
fi

echo "PASS: OpenAPI schema and generated TypeScript client types are in sync."
