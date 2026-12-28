#!/usr/bin/env bash
# Local, synthetic verification only. No container, NAS volume or environment file.
set -euo pipefail
root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$root"
if [[ $# != 1 || ! -f "$1/app.js" || ! -f "$1/db.js" ]]; then
  echo 'Usage: scripts/qa-upgrade.sh /path/to/compiled-v19/backend/dist' >&2
  exit 64
fi
previous="$(cd "$1" && pwd)"
unset DATA_DIR STATIC_DIR APP_PASSWORD STEAM_API_KEY ATLAS_PUBLIC_ORIGIN ATLAS_VALIDATION
unset RAWG_API_KEY IGDB_CLIENT_ID IGDB_CLIENT_SECRET OCR_URL UPDATE_CHECK_TOKEN
cd backend
npm run test:maintenance
npm test -- test/maintenance.test.ts test/migration13.test.ts test/instance.test.ts
./node_modules/.bin/tsx test/rehearsal.ts "$previous"
