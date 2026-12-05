#!/usr/bin/env bash
# ROM-147 browser checks of the + menu and /settings. Usage: WT=<worktree> [OUT=<dir>] run.sh <check.mjs>
set -uo pipefail
S="$(cd "$(dirname "$0")" && pwd)"; : "${WT:?}"; OUT="${OUT:-/tmp/qa-rom-145}"; mkdir -p "$OUT"
RUN="gcqa147-$$"; IMAGE=games-collection:qa-090
PW="$(sed -n 's/.*"playwright": "\([0-9.]*\)".*/\1/p' "$WT/qa/package.json")"
APPS=(qa-app qa-auth qa-off)
cleanup() { docker rm -f "$RUN-runner" "${APPS[@]/#/$RUN-}" >/dev/null 2>&1; docker network rm "$RUN" >/dev/null 2>&1; }
trap cleanup EXIT
docker network create --internal "$RUN" >/dev/null || exit 2
start() { local a="$1"; shift; docker run -d --name "$RUN-$a" --network "$RUN" --network-alias "$a" --tmpfs /data:mode=1777 \
  -v "$WT/qa/fake-upstreams.mjs:/qa/fake-upstreams.mjs:ro" -v "$S/preload.mjs:/qa2/preload.mjs:ro" \
  -e NODE_OPTIONS=--import=/qa2/preload.mjs -e UPDATE_CHECK=false -e TRUST_PROXY=true "$@" $IMAGE >/dev/null || exit 2; }
start qa-app -e RAWG_API_KEY=fake-qa-env-key-e1v9 -e OCR_URL=http://fake-ocr.invalid
start qa-auth -e APP_PASSWORD=fake-qa-password
start qa-off
for a in "${APPS[@]}"; do for _ in $(seq 60); do docker exec "$RUN-$a" node -e "fetch('http://127.0.0.1:8080/api/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))" >/dev/null 2>&1 && break; sleep 1; done; done
docker create --name "$RUN-runner" --init --shm-size=1g --user "$(id -u):$(id -g)" -v "$WT/qa:/src:ro" -v "$S:/scripts:ro" -v "$OUT:/out" -e HOME=/tmp -e QA_OUT=/out \
  -e QA_APP=http://qa-app:8080 -e QA_AUTH=http://qa-auth:8080 -e QA_OFF=http://qa-off:8080 mcr.microsoft.com/playwright:v$PW-noble bash -c '
  mkdir /tmp/qa && cd /tmp/qa && cp -r /src/*.mjs /src/package*.json /src/checks /scripts/*.mjs . &&
  PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 npm ci --no-audit --no-fund >/out/install.log 2>&1 || exit 2
  exec node "$@"' x "$@" >/dev/null || exit 2
docker network connect "$RUN" "$RUN-runner"
docker start --attach "$RUN-runner"; s=$?
for a in "${APPS[@]}"; do docker logs "$RUN-$a" >"$OUT/$a.log" 2>&1; done
exit $s
