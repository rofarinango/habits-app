#!/usr/bin/env bash
set -euo pipefail

REPO_ROOT="$(git rev-parse --show-toplevel)"
cd "$REPO_ROOT"

fail() {
  echo "FAIL: $1" >&2
  exit 1
}

echo "Verifying Phase 0 monorepo hygiene & governance templates..."

# 1. Verify required governance & hygiene files exist and are non-empty
REQUIRED_FILES=(
  ".gitignore"
  ".editorconfig"
  "mise.toml"
  "README.md"
  ".github/pull_request_template.md"
  "docs/self-review-checklist.md"
)

for file in "${REQUIRED_FILES[@]}"; do
  if [[ ! -s "$file" ]]; then
    fail "Required file missing or empty: $file"
  fi
done
echo "  [OK] All required governance and hygiene files exist and are non-empty."

# 2. Verify .gitignore ignores simulated scratch/local artifacts via git check-ignore
IGNORED_PATHS=(
  ".agents/"
  "backend/data/dev.db"
  "backend/data/local.sqlite3"
  "backend/.venv/"
  "backend/.pytest_cache/"
  "frontend/node_modules/"
  "frontend/dist/"
  "frontend/playwright-report/"
)

for path in "${IGNORED_PATHS[@]}"; do
  if ! git check-ignore -q --no-index "$path"; then
    fail "Expected path to be ignored by .gitignore: $path"
  fi
done
echo "  [OK] .gitignore matches all required scratch and runtime artifact patterns."

# 3. Verify mandatory governance checks are present in PR template and self-review checklist
GOVERNANCE_DOCS=(
  ".github/pull_request_template.md"
  "docs/self-review-checklist.md"
)

check_contains() {
  local file="$1"
  local pattern="$2"
  local label="$3"
  if ! grep -Eiq "$pattern" "$file"; then
    fail "$file is missing mandatory check for: $label"
  fi
}

for doc in "${GOVERNANCE_DOCS[@]}"; do
  check_contains "$doc" "no direct commits to \`?main\`?" "no direct commits to main"
  check_contains "$doc" "openapi contract sync" "OpenAPI contract sync"
  check_contains "$doc" "automated test suites|automated tests" "automated test suites"
  check_contains "$doc" "mobile-browser walkthrough" "mobile-browser walkthrough"
done
echo "  [OK] Governance templates contain all mandatory exit criteria checks."

echo "PASS: Governance and hygiene smoke checks succeeded."
