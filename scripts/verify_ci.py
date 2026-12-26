#!/usr/bin/env python3
"""Validate GitHub Actions CI YAML and verify parity with local Make/script checks."""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path
from typing import Any

import yaml

REPO_ROOT = Path(__file__).resolve().parent.parent
CI_WORKFLOW_PATH = REPO_ROOT / ".github" / "workflows" / "ci.yml"
MAKEFILE_PATH = REPO_ROOT / "Makefile"
CHECK_SCRIPT_PATH = REPO_ROOT / "scripts" / "check.sh"
OPENAPI_SCRIPT_PATH = REPO_ROOT / "scripts" / "check_openapi_sync.sh"
DOCKER_SCRIPT_PATH = REPO_ROOT / "scripts" / "test_docker.sh"
FRONTEND_PACKAGE_JSON_PATH = REPO_ROOT / "frontend" / "package.json"

REQUIRED_MAKE_TARGETS = (
    "check",
    "verify-governance",
    "verify-ci",
    "lint",
    "typecheck",
    "check-openapi",
    "test-backend",
    "test-frontend",
    "build-frontend",
    "test-e2e",
    "test-docker",
)

REQUIRED_CI_JOBS = (
    "lint",
    "typecheck-and-openapi",
    "test-and-build",
    "e2e",
    "docker",
)

REQUIRED_CI_MAKE_CALLS = (
    "verify-governance",
    "verify-ci",
    "lint",
    "typecheck",
    "check-openapi",
    "test-backend",
    "test-frontend",
    "build-frontend",
    "test-e2e",
    "test-docker",
)


def fail(message: str) -> None:
    print(f"FAIL: {message}", file=sys.stderr)
    raise SystemExit(1)


def load_yaml_workflow(path: Path) -> dict[str, Any]:
    if not path.is_file():
        fail(f"CI workflow file not found: {path}")
    try:
        parsed = yaml.safe_load(path.read_text(encoding="utf-8"))
    except yaml.YAMLError as exc:
        fail(f"Invalid YAML in {path}: {exc}")
    if not isinstance(parsed, dict):
        fail(f"Expected mapping at top level of {path}")
    return parsed


def verify_triggers(workflow: dict[str, Any]) -> None:
    # PyYAML 1.1 parses an unquoted `on:` key as boolean True.
    triggers = workflow.get("on")
    if triggers is None:
        triggers = workflow.get(True)
    if not isinstance(triggers, dict):
        fail("CI workflow must define `on:` triggers as a mapping.")

    for event_name in ("pull_request", "push"):
        event_cfg = triggers.get(event_name)
        if not isinstance(event_cfg, dict):
            fail(f"CI workflow missing `{event_name}` trigger configuration.")
        branches = event_cfg.get("branches")
        if not isinstance(branches, list) or "main" not in branches:
            fail(f"CI workflow `{event_name}` trigger must target branch `main`.")


def parse_makefile_targets(path: Path) -> dict[str, str]:
    if not path.is_file():
        fail(f"Makefile not found: {path}")
    content = path.read_text(encoding="utf-8")
    targets: dict[str, str] = {}
    current_target: str | None = None
    recipe_lines: list[str] = []

    for line in content.splitlines():
        target_match = re.match(r"^([A-Za-z0-9_.-]+):(?:\s|$)", line)
        if target_match and not line.startswith("."):
            if current_target is not None:
                targets[current_target] = "\n".join(recipe_lines)
            current_target = target_match.group(1)
            recipe_lines = []
        elif current_target is not None and line.startswith("\t"):
            recipe_lines.append(line.lstrip("\t"))
        elif line.strip() == "":
            continue

    if current_target is not None:
        targets[current_target] = "\n".join(recipe_lines)

    return targets


def collect_ci_run_commands(workflow: dict[str, Any]) -> list[str]:
    jobs = workflow.get("jobs")
    if not isinstance(jobs, dict):
        fail("CI workflow must define `jobs` mapping.")

    missing_jobs = [job for job in REQUIRED_CI_JOBS if job not in jobs]
    if missing_jobs:
        fail(f"CI workflow missing required pipeline jobs: {', '.join(missing_jobs)}")

    run_commands: list[str] = []
    for job_name, job_cfg in jobs.items():
        if not isinstance(job_cfg, dict):
            fail(f"CI job `{job_name}` must be a mapping.")
        steps = job_cfg.get("steps")
        if not isinstance(steps, list) or not steps:
            fail(f"CI job `{job_name}` must define non-empty `steps`.")
        for step in steps:
            if isinstance(step, dict) and isinstance(step.get("run"), str):
                run_commands.append(step["run"])

    return run_commands


def verify_makefile_and_ci_parity(
    make_targets: dict[str, str],
    ci_run_commands: list[str],
) -> None:
    missing_targets = [t for t in REQUIRED_MAKE_TARGETS if t not in make_targets]
    if missing_targets:
        fail(f"Makefile missing required targets: {', '.join(missing_targets)}")

    for target in REQUIRED_MAKE_TARGETS:
        recipe = make_targets[target]
        if "./scripts/check.sh" not in recipe:
            fail(f"Makefile target `{target}` must delegate to `./scripts/check.sh`.")

    combined_ci_runs = "\n".join(ci_run_commands)
    invoked_targets = set(re.findall(r"\bmake\s+([A-Za-z0-9_.-]+)\b", combined_ci_runs))

    missing_ci_calls = [t for t in REQUIRED_CI_MAKE_CALLS if t not in invoked_targets]
    if missing_ci_calls:
        fail(
            "CI workflow does not invoke all required Makefile targets: "
            + ", ".join(missing_ci_calls)
        )

    unknown_ci_calls = sorted(t for t in invoked_targets if t not in make_targets)
    if unknown_ci_calls:
        fail(f"CI workflow invokes undefined Makefile targets: {', '.join(unknown_ci_calls)}")


def verify_mandatory_tools() -> None:
    for path in (
        CHECK_SCRIPT_PATH,
        OPENAPI_SCRIPT_PATH,
        DOCKER_SCRIPT_PATH,
        FRONTEND_PACKAGE_JSON_PATH,
    ):
        if not path.is_file():
            fail(f"Required verification file missing: {path}")

    check_sh = CHECK_SCRIPT_PATH.read_text(encoding="utf-8")
    openapi_sh = OPENAPI_SCRIPT_PATH.read_text(encoding="utf-8")
    docker_sh = DOCKER_SCRIPT_PATH.read_text(encoding="utf-8")
    pkg_json = json.loads(FRONTEND_PACKAGE_JSON_PATH.read_text(encoding="utf-8"))
    pkg_scripts = pkg_json.get("scripts", {})
    if not isinstance(pkg_scripts, dict):
        fail("frontend/package.json must contain a `scripts` object.")

    required_check_patterns = {
        "ruff check": r"ruff\s+check\s+\.",
        "ruff format --check": r"ruff\s+format\s+--check\s+\.",
        "mypy": r"mypy\s+app\s+tests",
        "biome check": r"biome\s+check\s+\.",
        "tsc --noEmit": r"tsc\s+--noEmit",
        "OpenAPI sync script": r"\./scripts/check_openapi_sync\.sh",
        "pytest": r"\bpytest\b",
        "frontend test (Vitest)": r"pnpm\s+test\s+--run",
        "frontend build (vite build)": r"pnpm\s+build\b",
        "playwright test": r"playwright\s+test",
        "Docker smoke test script": r"\./scripts/test_docker\.sh",
    }

    for label, pattern in required_check_patterns.items():
        if not re.search(pattern, check_sh):
            fail(f"scripts/check.sh is missing mandatory check: {label}")

    if "vitest" not in str(pkg_scripts.get("test", "")):
        fail("frontend/package.json `test` script must invoke `vitest`.")
    if "vite build" not in str(pkg_scripts.get("build", "")):
        fail("frontend/package.json `build` script must invoke `vite build`.")

    if "export_openapi.py" not in openapi_sh or "openapi-typescript" not in openapi_sh:
        fail("scripts/check_openapi_sync.sh must run export_openapi.py and openapi-typescript.")

    if "docker compose config" not in docker_sh or "docker build" not in docker_sh:
        fail("scripts/test_docker.sh must run `docker compose config` and `docker build`.")


def main() -> None:
    print("Verifying GitHub Actions CI workflow & local check parity...")
    workflow = load_yaml_workflow(CI_WORKFLOW_PATH)
    verify_triggers(workflow)
    print("  [OK] .github/workflows/ci.yml is valid YAML triggered on PR & push to main.")

    ci_run_commands = collect_ci_run_commands(workflow)
    make_targets = parse_makefile_targets(MAKEFILE_PATH)
    verify_makefile_and_ci_parity(make_targets, ci_run_commands)
    print("  [OK] All 5 CI jobs and Makefile targets share identical check entrypoints.")

    verify_mandatory_tools()
    print(
        "  [OK] Every mandatory tool check (Ruff, mypy, Biome, tsc, OpenAPI sync, "
        "pytest, Vitest, vite build, Playwright, Docker) is wired end-to-end."
    )

    print("PASS: GitHub Actions CI and local check parity verified.")


if __name__ == "__main__":
    main()
