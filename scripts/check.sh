#!/usr/bin/env bash
# Local check before a release; .github/workflows/ci.yml mirrors it (ADR-8).
# Runs backend + frontend checks, the ocr tests, then multi-arch docker builds
# (app and ocr) that are never pushed or loaded. Stops at the first failure.
#
# The npm steps run in a node:22-bookworm container (ADR-10): better-sqlite3
# has no prebuilt binaries, so `npm ci` compiles it and needs python3/make/g++,
# which the container provides. The host needs only Docker with buildx.
#
# Usage:
#   scripts/check.sh                    run the checks
#   scripts/check.sh --prune            remove the check builders and volumes of
#                                       checkouts that no longer exist
#   scripts/check.sh --prune --dry-run  only list what --prune would remove
set -uo pipefail

usage() {
  echo "Usage: scripts/check.sh [--prune [--dry-run]]" >&2
  exit 2
}

MODE=check
DRY_RUN=0
case "$#:$*" in
  "0:") ;;
  "1:--prune") MODE=prune ;;
  "2:--prune --dry-run") MODE=prune; DRY_RUN=1 ;;
  *) usage ;;
esac

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
# Names are unique per checkout (short hash of $ROOT), so two worktrees can run
# the checks at the same time without sharing volumes or a buildx builder.
checkout_id() { printf '%s' "$1" | cksum | cut -d' ' -f1; }
ID="$(checkout_id "$ROOT")"
BUILDER="games-collection-check-$ID"
PLATFORMS="linux/amd64,linux/arm64"
NODE_IMAGE="node:22-bookworm"
# node_modules and the npm cache live in named volumes, not in the working tree.
VOL_BACKEND="games-collection-check-backend-node_modules-$ID"
VOL_FRONTEND="games-collection-check-frontend-node_modules-$ID"
VOL_CACHE="games-collection-check-npm-cache-$ID"

# --prune. A "checkout" is a worktree of this repository (git worktree list).
# Builders are found through their container and state volume, not through
# `docker buildx ls`: builder records live in $HOME/.docker, so they can be
# missing for a builder that another user session created.
prune() {
  local worktrees containers volumes line name id keep=" $ID " failed=0 found=0
  worktrees="$(git -C "$ROOT" worktree list --porcelain)" ||
    { echo "prune: cannot list the git worktrees, nothing removed." >&2; return 1; }
  containers="$(docker ps -a --format '{{.Names}}')" ||
    { echo "prune: cannot list containers, nothing removed." >&2; return 1; }
  volumes="$(docker volume ls --format '{{.Name}}')" ||
    { echo "prune: cannot list volumes, nothing removed." >&2; return 1; }
  while IFS= read -r line; do
    case "$line" in "worktree "*) keep+="$(checkout_id "${line#worktree }") " ;; esac
  done <<<"$worktrees"

  # Anchored patterns: nothing else on the host can match. A name without a
  # -<id> suffix comes from an older check.sh and belongs to no checkout.
  local re_container='^buildx_buildkit_(games-collection-check(-([0-9]+))?)0$'
  local re_state='^buildx_buildkit_games-collection-check(-([0-9]+))?0_state$'
  local re_volume='^games-collection-check-(backend-node_modules|frontend-node_modules|npm-cache)(-([0-9]+))?$'

  # remove <label> <command...>
  remove() {
    local label="$1"; shift
    found=1
    if [ "$DRY_RUN" = 1 ]; then
      echo "would remove $label"
    elif "$@" >/dev/null; then
      echo "removed $label"
    else
      echo "FAILED to remove $label" >&2
      failed=1
    fi
  }
  remove_builder() { # <builder name> <container name>
    # Drop the record too, if this $HOME has one.
    if docker buildx inspect "$1" >/dev/null 2>&1; then
      docker buildx rm --force --keep-state "$1" || return 1
    fi
    # `buildx rm` may already have removed the container.
    ! docker container inspect "$2" >/dev/null 2>&1 || docker rm --force "$2"
  }

  # Containers first: a state volume cannot be removed while its container exists.
  while IFS= read -r name; do
    [[ $name =~ $re_container ]] || continue
    id="${BASH_REMATCH[3]}"
    [ -n "$id" ] && [[ $keep == *" $id "* ]] && continue
    remove "builder   ${BASH_REMATCH[1]}" remove_builder "${BASH_REMATCH[1]}" "$name"
  done <<<"$containers"
  while IFS= read -r name; do
    if [[ $name =~ $re_state ]]; then
      id="${BASH_REMATCH[2]}"
    elif [[ $name =~ $re_volume ]]; then
      id="${BASH_REMATCH[3]}"
    else
      continue
    fi
    [ -n "$id" ] && [[ $keep == *" $id "* ]] && continue
    remove "volume    $name" docker volume rm "$name"
  done <<<"$volumes"

  [ "$found" = 1 ] || echo "Nothing to prune."
  return "$failed"
}

if [ "$MODE" = prune ]; then
  prune
  exit
fi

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

# Remove the builder (container, state volume, record) when the script ends,
# however it ends. It is created fresh for each run and shared by both multi-arch
# builds, so nothing is left behind and no run depends on a builder that an
# earlier run, a prune or a stop left in a half-removed state.
STOP_BUILDER=0
stop_builder() {
  [ "$STOP_BUILDER" = 1 ] || return 0
  docker buildx rm --force "$BUILDER" >/dev/null 2>&1 ||
    echo "Warning: could not remove the builder $BUILDER." >&2
}
trap stop_builder EXIT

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
step "backend: maintenance"   backend npm run test:maintenance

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
  # Clear leftovers of an earlier run of this checkout, then create a new one.
  docker buildx rm --force "$BUILDER" >/dev/null 2>&1 || true
  STOP_BUILDER=1
  docker buildx create --name "$BUILDER" --driver docker-container >/dev/null || fail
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
