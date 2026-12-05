#!/usr/bin/env bash
# start.sh <repo copy with built backend and frontend> <port> <photo on|off> <rawg on|off>
set -eu
ROOT="$1"; PORT="$2"; HERE="$(cd "$(dirname "$0")" && pwd)"
DATA="$(mktemp -d)"
ENVS=(PORT="$PORT" HOST=127.0.0.1 DATA_DIR="$DATA" UPDATE_CHECK=false TRUST_PROXY=1 NODE_ENV=production LOG_LEVEL=warn)
[ "$3" = on ] && ENVS+=(OCR_URL=http://fake-ocr.invalid)
[ "$4" = on ] && ENVS+=(RAWG_API_KEY=fake-qa-key)
cd "$ROOT/backend"
exec env -u RAWG_API_KEY -u OCR_URL -u APP_PASSWORD "${ENVS[@]}" node --import "$HERE/fake-upstreams.mjs" .
