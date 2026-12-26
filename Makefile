.PHONY: help check verify-governance verify-ci lint typecheck check-openapi test-backend test-frontend build-frontend test-e2e test-docker

.DEFAULT_GOAL := help

help:
	@echo "Habits App local CI targets:"
	@echo "  make check              Run the full local CI verification suite"
	@echo "  make verify-governance  Verify monorepo hygiene and governance templates"
	@echo "  make verify-ci          Validate GitHub Actions CI YAML and local parity"
	@echo "  make lint               Run Ruff (backend) and Biome (frontend) checks"
	@echo "  make typecheck          Run mypy (backend) and tsc --noEmit (frontend)"
	@echo "  make check-openapi      Verify FastAPI OpenAPI and generated TS client sync"
	@echo "  make test-backend       Run pytest + httpx suite with isolated SQLite DB"
	@echo "  make test-frontend      Run Vitest + React Testing Library test suite"
	@echo "  make build-frontend     Build the frontend production bundle (vite build)"
	@echo "  make test-e2e           Run Playwright mobile and desktop E2E tests"
	@echo "  make test-docker        Build Docker images and smoke-test Compose stack"

check:
	./scripts/check.sh all

verify-governance:
	./scripts/check.sh verify-governance

verify-ci:
	./scripts/check.sh verify-ci

lint:
	./scripts/check.sh lint

typecheck:
	./scripts/check.sh typecheck

check-openapi:
	./scripts/check.sh check-openapi

test-backend:
	./scripts/check.sh test-backend

test-frontend:
	./scripts/check.sh test-frontend

build-frontend:
	./scripts/check.sh build-frontend

test-e2e:
	./scripts/check.sh test-e2e

test-docker:
	./scripts/check.sh test-docker
