#!/usr/bin/env bash
# Local check before a release; .github/workflows/ci.yml mirrors it (ADR-8).
# Runs backend + frontend checks, the ocr tests, then multi-arch docker builds
# (app and ocr) that are never pushed or loaded. Stops at the first failure.
#
# The npm steps run in a node:22-bookworm container (ADR-10): better-sqlite3
# has no prebuilt binaries, so `npm ci` compiles it and needs python3/make/g++,
# which the container provides. The host needs only Docker with buildx.
set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
# Names are unique per checkout (short hash of $ROOT), so two worktrees can run
# the checks at the same time without sharing volumes or a buildx builder.
ID="$(printf '%s' "$ROOT" | cksum | cut -d' ' -f1)"
BUILDER="games-collection-check-$ID"
PLATFORMS="linux/amd64,linux/arm64"
NODE_IMAGE="node:22-bookworm"
# node_modules and the npm cache live in named volumes, not in the working tree.
VOL_BACKEND="games-collection-check-backend-node_modules-$ID"
VOL_FRONTEND="games-collection-check-frontend-node_modules-$ID"
VOL_CACHE="games-collection-check-npm-cache-$ID"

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

# Everything below needs the Docker daemon, so check it first.
CURRENT="docker: preflight"
if ! docker info >/dev/null 2>&1; then
  echo
  echo "Docker daemon is not reachable. Start Docker, then re-run."
  fail
fi

# in_node <dir: backend|frontend> <command...>
# Runs in $NODE_IMAGE with the repo mounted, as the host user so files created
# in the repo (e.g. frontend/dist) are not owned by root.
in_node() {
  local dir="$1"; shift
  local vol="$VOL_BACKEND"
  [ "$dir" = "frontend" ] && vol="$VOL_FRONTEND"
  docker run --rm --user "$(id -u):$(id -g)" \
    -e HOME=/tmp -e npm_config_cache=/npm-cache -e CI=true \
    -v "$ROOT:/repo" \
    -v "$vol:/repo/$dir/node_modules" \
    -v "$VOL_CACHE:/npm-cache" \
    -w "/repo/$dir" "$NODE_IMAGE" "$@"
}

# New named volumes are root-owned; hand them to the host user once.
CURRENT="docker: prepare volumes"
docker run --rm -v "$VOL_BACKEND:/b" -v "$VOL_FRONTEND:/f" -v "$VOL_CACHE:/c" \
  "$NODE_IMAGE" chown "$(id -u):$(id -g)" /b /f /c || fail

# step "<name>" <dir: backend|frontend> <command...>
step() {
  CURRENT="$1"
  local dir="$2"; shift 2
  echo
  echo "==> $CURRENT"
  in_node "$dir" "$@" || fail
  PASSED+=("$CURRENT")
}

has_script() { # <dir> <npm script name>
  in_node "$1" node -e 'process.exit(require("./package.json").scripts?.[process.argv[1]] ? 0 : 1)' "$2"
}

step "backend: npm ci"        backend npm ci
step "backend: typecheck"     backend npm run typecheck
step "backend: tests"         backend npm test

step "frontend: npm ci"       frontend npm ci
step "frontend: typecheck"    frontend npm run typecheck
if has_script frontend test; then
  step "frontend: tests"      frontend npm test
else
  echo
  echo "==> frontend: tests"
  echo "    skipped: frontend/package.json has no \"test\" script yet (ticket F9)"
  SKIPPED+=("frontend: tests (no npm test script yet)")
fi
step "frontend: build"        frontend npm run build

# ocr service (ADR-15): its pytest suite runs as the `test` stage of ocr/Dockerfile,
# so a failing test fails the build. Same two steps as ci.yml.
CURRENT="ocr: tests (docker build --target test)"
echo
echo "==> $CURRENT"
(cd "$ROOT" && docker build --target test ocr) || fail
PASSED+=("$CURRENT")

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
CURRENT="docker: buildx build ($PLATFORMS)"
echo
echo "==> $CURRENT"
(cd "$ROOT" && docker buildx build ${BUILDER_ARGS[@]+"${BUILDER_ARGS[@]}"} --platform "$PLATFORMS" .) || fail
PASSED+=("$CURRENT")

CURRENT="docker: buildx build ocr ($PLATFORMS)"
echo
echo "==> $CURRENT"
(cd "$ROOT" && docker buildx build ${BUILDER_ARGS[@]+"${BUILDER_ARGS[@]}"} --platform "$PLATFORMS" ocr) || fail
PASSED+=("$CURRENT")

summary
echo
echo "All checks passed."
