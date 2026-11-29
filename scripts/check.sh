#!/usr/bin/env bash
# Local check: the only gate before a release (no hosted CI, see ADR-8).
# Runs backend + frontend checks, then a multi-arch docker build that is
# never pushed or loaded. Stops at the first failure.
set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BUILDER="games-collection-check"
PLATFORMS="linux/amd64,linux/arm64"

PASSED=()
SKIPPED=()
CURRENT=""

summary() {
  echo
  echo "==== Check summary ===="
  for s in ${PASSED[@]+"${PASSED[@]}"}; do echo "  ok       $s"; done
  for s in ${SKIPPED[@]+"${SKIPPED[@]}"}; do echo "  skipped  $s"; done
}

fail() {
  summary
  echo "  FAILED   $CURRENT"
  echo
  echo "Check failed at: $CURRENT"
  exit 1
}

# step "<name>" <dir> <command...>
step() {
  CURRENT="$1"
  local dir="$2"; shift 2
  echo
  echo "==> $CURRENT"
  (cd "$dir" && "$@") || fail
  PASSED+=("$CURRENT")
}

has_script() { # <dir> <npm script name>
  (cd "$1" && node -e 'process.exit(require("./package.json").scripts?.[process.argv[1]] ? 0 : 1)' "$2")
}

step "backend: npm ci"        "$ROOT/backend" npm ci
step "backend: typecheck"     "$ROOT/backend" npm run typecheck
step "backend: tests"         "$ROOT/backend" npm test

step "frontend: npm ci"       "$ROOT/frontend" npm ci
step "frontend: typecheck"    "$ROOT/frontend" npm run typecheck
if has_script "$ROOT/frontend" test; then
  step "frontend: tests"      "$ROOT/frontend" npm test
else
  echo
  echo "==> frontend: tests"
  echo "    skipped: frontend/package.json has no \"test\" script yet (ticket F9)"
  SKIPPED+=("frontend: tests (no npm test script yet)")
fi
step "frontend: build"        "$ROOT/frontend" npm run build

CURRENT="docker: preflight"
if ! docker info >/dev/null 2>&1; then
  echo
  echo "Docker daemon is not reachable. Start Docker, then re-run."
  fail
fi

# Multi-platform builds need a docker-container builder; the default
# "docker" driver cannot do them without --load/--push.
CURRENT="docker: builder setup"
DRIVER="$(docker buildx inspect 2>/dev/null | sed -n 's/^Driver:[[:space:]]*//p' | head -n1)"
BUILDER_ARGS=()
if [ "$DRIVER" = "docker" ] || [ -z "$DRIVER" ]; then
  if ! docker buildx inspect "$BUILDER" >/dev/null 2>&1; then
    docker buildx create --name "$BUILDER" --driver docker-container >/dev/null || fail
  fi
  BUILDER_ARGS=(--builder "$BUILDER")
fi

# No --push, no --load: build only, result stays in the build cache.
step "docker: buildx build ($PLATFORMS)" "$ROOT" \
  docker buildx build ${BUILDER_ARGS[@]+"${BUILDER_ARGS[@]}"} --platform "$PLATFORMS" .

summary
echo
echo "All checks passed."
