# games-collection backend

> **v20 development**. See the [operator guide](../docs/proposals/atlas-v20.0/recette.md).
> A missing, old or unapproved data directory stops startup with exit code 78.
> Use a new validation candidate on an isolated volume for rehearsal.

Fastify + TypeScript API backed by SQLite (`better-sqlite3`). Implements the v1 API contract in
[`../ARCHITECTURE.md`](../ARCHITECTURE.md), caches RAWG covers locally and serves the built SPA.

Requires Node.js 22+, the native build toolchain for `better-sqlite3` and the
OpenSSL CLI for the disposable HTTPS test certificate.

## Scripts

| Script | What it does |
|---|---|
| `npm run dev` | Run `src/server.ts` with `tsx watch` (auto-reload) |
| `npm run build` | Compile TypeScript to `dist/` |
| `npm start` | Run the compiled server (`node dist/server.js`) |
| `npm test` | Run Vitest using disposable SQLite stores, mocked services and loopback TLS |
| `npm run test:maintenance` | Build and test both entry points on six temporary legacy configurations |
| `npm run maintenance -- --help` | Show offline operations. Includes inspect, verify, migrate, init, activate and recover |
| `npm run typecheck` | Type-check sources and tests |

Use `npm test` for the HTTP API. The CLI has no default data path.
Use only stopped test copies. Migration requires an existing inventory, an independent
new destination and a local terminal for masked credential entry. Schema 13 is explicit
and never runs from the legacy migrator. Activation requires the schema 13 inspection manifest. Local recovery is for the administrator.

## Environment variables

| Var | Default | Purpose |
|---|---|---|
| `PORT` | `8080` | HTTP port |
| `ATLAS_PUBLIC_ORIGIN` | unset | Public HTTPS origin for Steam verification |
| `ATLAS_DEVELOP_SHA` | unset | Set by the preview image build to isolate its session cookie |
| `ATLAS_VALIDATION` | 0 | Set to 1 only for restricted validation |
| `HOST` | `0.0.0.0` | Bind address |
| `DATA_DIR` | `/data` | Server data directory. Missing storage blocks startup |
| `STATIC_DIR` | `../frontend/dist` (relative to the backend) | Built SPA; if `index.html` is missing the server runs API-only |
| `RAWG_API_KEY` | (none) | Enables `/api/metadata/*` and metadata fill. Without it those return `503` and everything else works |
| `LOG_LEVEL` | `info` | Pino log level (`debug`, `info`, `warn`, …) |
| `TZ` | `UTC` | Process timezone (stored timestamps are always UTC ISO-8601) |

The RAWG key is only used for outbound requests from the server. It is never logged or returned by the API.

## Behaviour notes

- **Migrations**: versioned via SQLite `PRAGMA user_version`. Only in-memory tests migrate automatically.
  Add new migrations by appending to the list; never edit existing ones.
- **Routing**: `/api/*` is the REST API (unknown routes give a JSON 404), `/media/:context/:name` serves authenticated collection images, and any
  other `GET` serves files from `STATIC_DIR`, falling back to `index.html` for client-side routes.
- **Errors**: always `{ "error": "message" }`. 400 for validation (status enum, rating 1–10 integer, `YYYY-MM-DD`
  dates, unknown sort/order), 404 for unknown games, 503 when metadata is disabled, 502 when RAWG fails.
- **Create with `rawgId`**: the game is always saved. Release date, genres, description and the cover are filled in
  from RAWG when available. If RAWG fails, the game is kept as entered and can be fixed later with
  `POST /api/games/:id/refresh-metadata`.
- **Covers** are saved as `<DATA_DIR>/covers/<gameId>-<timestamp>.<ext>` (RAWG's 640px variant). A new file name
  on each refresh means browser caches never show a stale cover. Old files are removed on refresh and on delete.
- **Beyond the contract (additive only)**: `POST`/`PATCH` also accept `releaseDate`, `genres` and `description` for
  manual entry, and `PATCH` can set `rawgId` so an existing game can be linked and then refreshed.
  `id`, `coverUrl` and timestamps are server-managed and dropped if sent. Sorting ties are broken by title, and
  `null` values sort last in both directions.
