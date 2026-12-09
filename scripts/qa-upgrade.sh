#!/usr/bin/env bash
# Upgrade checks of ADR-20 (qa/upgrade/): migration 5 on a copy of a 0.10.0 database keeps every row and
# stored file byte for byte, and a 0.10.0 image still starts on the migrated database. Builds the previous
# release from its git tag and the current tree, with throw-away data in a Docker volume. Needs only Docker and git.
#
# Usage:  scripts/qa-upgrade.sh            (previous release: v0.10.0)
#         OLD_REF=v0.10.0 scripts/qa-upgrade.sh
#         OLD_REF=v0.11.0 scripts/qa-upgrade.sh   (baseline already has the model column: the migration 5 checks
#                                                  become "nothing changed" checks, detected from the seeded database)
# Exit code: 0 all checks passed, 1 a check failed, 2 the checks could not run.
set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
OLD_REF="${OLD_REF:-v0.10.0}"
OUT="$ROOT/qa/out"
RUN="games-collection-upgrade-$(printf '%s' "$ROOT" | cksum | cut -d' ' -f1)-$$"
OLD="$RUN-old"; NEW="$RUN-new"; DATA="$RUN-data"
die() { echo "qa-upgrade: $*" >&2; exit 2; }
docker info >/dev/null 2>&1 || die "Docker is not available."
git -C "$ROOT" rev-parse -q --verify "$OLD_REF^{commit}" >/dev/null || die "git ref $OLD_REF not found (fetch the tags: git fetch --tags)."
mkdir -p "$OUT" || die "cannot create $OUT"
rm -f "$OUT"/upgrade-*.log

cleanup() {
  docker rm -f "$RUN-app" >/dev/null 2>&1
  docker volume rm "$DATA" >/dev/null 2>&1
  docker network rm "$RUN" >/dev/null 2>&1
  docker image rm "$OLD" "$NEW" >/dev/null 2>&1
}
trap cleanup EXIT
trap 'exit 2' INT TERM

echo "qa-upgrade: building $OLD_REF and the current tree (log: qa/out/upgrade-build.log)"
{ git -C "$ROOT" archive "$OLD_REF" | docker build -t "$OLD" - && docker build -t "$NEW" "$ROOT"; } >"$OUT/upgrade-build.log" 2>&1 \
  || { tail -n 30 "$OUT/upgrade-build.log"; die "image build failed"; }
docker network create --internal "$RUN" >/dev/null || die "cannot create the test network"
docker volume create "$DATA" >/dev/null || die "cannot create the data volume"

LOG="$OUT/upgrade-checks.log"; : >"$LOG"
FAILED=0
# start <image>: runs the app on the shared data volume and waits for /api/health.
start() {
  docker rm -f "$RUN-app" >/dev/null 2>&1
  docker run -d --name "$RUN-app" --network "$RUN" -v "$DATA:/data" \
    -v "$ROOT/qa/fake-upstreams.mjs:/qa/fake-upstreams.mjs:ro" -e NODE_OPTIONS=--import=/qa/fake-upstreams.mjs \
    -e UPDATE_CHECK=false "$1" >/dev/null || die "cannot start $1"
  for _ in $(seq 60); do
    docker exec "$RUN-app" node -e "fetch('http://127.0.0.1:8080/api/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))" >/dev/null 2>&1 && return 0
    sleep 1
  done
  docker logs --tail 20 "$RUN-app"; echo "FAIL $1 did not answer /api/health" | tee -a "$LOG"; FAILED=1; return 1
}
# step <name> [VAR=value ...]: runs qa/upgrade/steps.mjs inside the running app, prints and logs its lines.
step() {
  local name="$1"; shift
  local env=(); for v in "$@"; do env+=(-e "$v"); done
  docker exec -i -e STEP="$name" "${env[@]}" "$RUN-app" node --input-type=module - <"$ROOT/qa/upgrade/steps.mjs" 2>&1 | tee -a "$LOG"
  [ "${PIPESTATUS[0]}" = 0 ] || FAILED=1
}
# dump <image>: (the database is opened read-only; SQLite still needs a writable folder for its -shm file) prints ROWS and META lines of the data volume with the app stopped.
dump() { docker run --rm -i -v "$DATA:/data" --entrypoint node "$1" --input-type=module - <"$ROOT/qa/upgrade/dump.mjs"; }
verdict() { if [ "$2" = ok ]; then echo "PASS $1" | tee -a "$LOG"; else echo "FAIL $1 -> $3" | tee -a "$LOG"; FAILED=1; fi; }

echo "qa-upgrade: 1/5 seed a $OLD_REF database"
start "$OLD" || exit 1
step seed
IDS_LINE="$(grep '^IDS ' "$LOG" | tail -n 1)"
docker stop "$RUN-app" >/dev/null
dump "$OLD" >"$OUT/upgrade-before.txt" || die "cannot dump the old database"
grep '^ROWS ' "$OUT/upgrade-before.txt" >"$OUT/upgrade-before.rows"
# Does the baseline already have the model column (>= 0.11.0)? Read it from the database it just created.
if grep -q '"models":null' "$OUT/upgrade-before.txt"; then
  OLD_HAS_MODEL=false
  grep -q '"userVersion":4' "$OUT/upgrade-before.txt" && verdict "seed database is a $OLD_REF one (user_version 4, no model column)" ok || verdict "seed database is a $OLD_REF one" bad "$(grep '^META ' "$OUT/upgrade-before.txt")"
else
  OLD_HAS_MODEL=true
  grep -q '"userVersion":[5-9]' "$OUT/upgrade-before.txt" && grep -q '"model"' "$OUT/upgrade-before.txt" && verdict "seed database is a $OLD_REF one (user_version >= 5, model column, no model set)" ok || verdict "seed database is a $OLD_REF one" bad "$(grep '^META ' "$OUT/upgrade-before.txt")"
fi

echo "qa-upgrade: 2/5 start the current image on it"
start "$NEW" || exit 1
step migrated
docker stop "$RUN-app" >/dev/null
dump "$NEW" >"$OUT/upgrade-after.txt" || die "cannot dump the migrated database"
grep '^ROWS ' "$OUT/upgrade-after.txt" >"$OUT/upgrade-after.rows"
cmp -s "$OUT/upgrade-before.rows" "$OUT/upgrade-after.rows" && verdict "migration 5: every console, game and stored file identical byte for byte (model column aside)" ok || verdict "migration 5: rows or files changed" bad "diff qa/out/upgrade-before.rows qa/out/upgrade-after.rows"
if [ "$OLD_HAS_MODEL" = true ]; then
  grep -q '"model"' "$OUT/upgrade-after.txt" && verdict "schema: the model column is still there" ok || verdict "schema: model column lost" bad "$(grep '^META ' "$OUT/upgrade-after.txt")"
else
  grep -q '"userVersion":5' "$OUT/upgrade-after.txt" && grep -q '"model"' "$OUT/upgrade-after.txt" && verdict "migration 5: user_version 5 and a model column" ok || verdict "migration 5: schema" bad "$(grep '^META ' "$OUT/upgrade-after.txt")"
fi

echo "qa-upgrade: 3/5 set a model with the current image"
start "$NEW" || exit 1
step set-model
MODEL_ID="$(grep '^MODEL_ID ' "$LOG" | tail -n 1 | cut -d' ' -f2)"
docker stop "$RUN-app" >/dev/null

echo "qa-upgrade: 4/5 start the $OLD_REF image on the migrated database"
start "$OLD" || exit 1
step old-again "OLD_HAS_MODEL=$OLD_HAS_MODEL"
docker stop "$RUN-app" >/dev/null

echo "qa-upgrade: 5/5 the model set by the new image survives the old one"
start "$NEW" || exit 1
step final "MODEL_ID=$MODEL_ID"
docker stop "$RUN-app" >/dev/null

[ -n "$IDS_LINE" ] || { echo "FAIL the seed step did not report its console ids" | tee -a "$LOG"; FAILED=1; }
echo
if [ "$FAILED" = 0 ]; then echo "OK: upgrade checks passed ($(grep -c '^PASS' "$LOG") checks). Log: qa/out/upgrade-checks.log"; else echo "FAILED: $(grep -c '^FAIL' "$LOG") check(s) failed. Log: qa/out/upgrade-checks.log"; fi
exit "$FAILED"
