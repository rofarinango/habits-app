#!/usr/bin/env bash
set -euo pipefail

REPO_ROOT="$(git rev-parse --show-toplevel)"
cd "$REPO_ROOT"

FRONTEND_PORT="${FRONTEND_PORT:-8080}"
BASE_URL="http://localhost:${FRONTEND_PORT}"

cleanup() {
  docker compose down -v --remove-orphans >/dev/null 2>&1 || true
}
trap cleanup EXIT

echo "1/4 Validating docker-compose.yml syntax..."
docker compose config --quiet

echo "2/4 Building backend and frontend Docker images..."
docker build -t habits-backend:phase0 ./backend
docker build -t habits-frontend:phase0 ./frontend

echo "3/4 Starting full stack via Docker Compose and waiting for healthy status..."
docker compose up -d --wait

echo "4/4 Probing live endpoints through Nginx reverse proxy (${BASE_URL})..."
HEALTH_JSON="$(curl -sf "${BASE_URL}/api/v1/health")"
echo "  GET /api/v1/health -> ${HEALTH_JSON}"
echo "${HEALTH_JSON}" | grep -Eq '"status"[[:space:]]*:[[:space:]]*"ok"'
echo "${HEALTH_JSON}" | grep -Eq '"database"[[:space:]]*:[[:space:]]*"ok"'

INDEX_HTML="$(curl -sf "${BASE_URL}/")"
echo "${INDEX_HTML}" | grep -q '<div id="root"></div>'

echo "Tearing down Docker Compose stack cleanly..."
docker compose down -v --remove-orphans
trap - EXIT

echo "PASS: Docker builds and Docker Compose runtime smoke checks succeeded."
