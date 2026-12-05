#!/usr/bin/env bash
# Browser regression suite (qa/): builds the production image, starts it with fake
# RAWG and ocr services and throw-away data, and runs the checks with Playwright.
# The host needs only Docker. No RAWG key, no secret, no published port.
#
# Usage:
#   scripts/qa.sh                      run every suite
#   scripts/qa.sh overflow keyboard    run only these suites
#   QA_SELFTEST_FAIL=1 scripts/qa.sh   add one deliberate failure
#
# Exit code: 0 all checks passed, 1 a check failed, 2 the suite could not run.
set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
OUT="$ROOT/qa/out"
# Names are unique per run, so two worktrees can run the suite at the same time.
RUN="games-collection-qa-$(printf '%s' "$ROOT" | cksum | cut -d' ' -f1)-$$"
PLAYWRIGHT="$(sed -n 's/.*"playwright": "\([0-9.]*\)".*/\1/p' "$ROOT/qa/package.json")"
RUNNER_IMAGE="mcr.microsoft.com/playwright:v$PLAYWRIGHT-noble"
APPS=(qa-app qa-auth qa-off)

die() { echo "qa: $*" >&2; exit 2; }
docker info >/dev/null 2>&1 || die "Docker is not available. Start it and run this again."
mkdir -p "$OUT" || die "cannot create $OUT"
rm -f "$OUT"/*.log "$OUT"/*.png

cleanup() {
  docker rm -f "$RUN-runner" "${APPS[@]/#/$RUN-}" >/dev/null 2>&1
  docker network rm "$RUN" >/dev/null 2>&1
  docker image rm "$RUN" >/dev/null 2>&1
}
trap cleanup EXIT
trap 'exit 2' INT TERM

echo "qa: building the production image (log: qa/out/build.log)"
if ! docker build -t "$RUN" "$ROOT" >"$OUT/build.log" 2>&1; then
  tail -n 30 "$OUT/build.log"
  die "image build failed"
fi

# --internal: the app containers cannot reach the internet, whatever the code does.
docker network create --internal "$RUN" >/dev/null || die "cannot create the test network"

# start_app <alias> [docker run options...]
start_app() {
  local alias="$1"; shift
  docker run -d --name "$RUN-$alias" --network "$RUN" --network-alias "$alias" \
    --tmpfs /data:mode=1777 \
    -v "$ROOT/qa/fake-upstreams.mjs:/qa/fake-upstreams.mjs:ro" \
    -e NODE_OPTIONS=--import=/qa/fake-upstreams.mjs \
    -e UPDATE_CHECK=false -e TRUST_PROXY=true "$@" "$RUN" >/dev/null || die "cannot start $alias"
}
# Every value below is fake.
start_app qa-app -e RAWG_API_KEY=fake-qa-env-key-e1v9 -e OCR_URL=http://fake-ocr.invalid
start_app qa-auth -e APP_PASSWORD=fake-qa-password
start_app qa-off

for alias in "${APPS[@]}"; do
  ready=0
  for _ in $(seq 60); do
    docker exec "$RUN-$alias" node -e "fetch('http://127.0.0.1:8080/api/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))" >/dev/null 2>&1 && { ready=1; break; }
    sleep 1
  done
  if [ "$ready" = 0 ]; then
    docker logs --tail 20 "$RUN-$alias"
    die "$alias did not answer /api/health"
  fi
done

echo "qa: running the checks in $RUNNER_IMAGE"
# The runner starts on the default network (to install Playwright) and also joins the test network.
docker create --name "$RUN-runner" --init --shm-size=1g --user "$(id -u):$(id -g)" \
  -v "$ROOT/qa:/src:ro" -v "$OUT:/out" -e HOME=/tmp -e QA_OUT=/out -e QA_SELFTEST_FAIL="${QA_SELFTEST_FAIL:-}" \
  -e QA_APP=http://qa-app:8080 -e QA_AUTH=http://qa-auth:8080 -e QA_OFF=http://qa-off:8080 \
  "$RUNNER_IMAGE" bash -c '
    mkdir /tmp/qa && cd /tmp/qa && cp -r /src/*.mjs /src/package*.json /src/checks . &&
    PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 npm ci --no-audit --no-fund >/out/install.log 2>&1 ||
      { tail -n 20 /out/install.log; exit 2; }
    exec node run.mjs "$@"' qa "$@" >/dev/null || die "cannot create the test runner"
docker network connect "$RUN" "$RUN-runner" || die "cannot connect the runner to the test network"
docker start --attach "$RUN-runner"
status=$?
if [ "$status" -ne 0 ]; then
  for alias in "${APPS[@]}"; do docker logs "$RUN-$alias" >"$OUT/$alias.log" 2>&1; done
  echo "qa: screenshots and app logs are in qa/out/"
fi
exit "$status"
