# games-collection backend

Fastify + TypeScript API backed by SQLite (`better-sqlite3`). Implements the v1 API contract in
[`../ARCHITECTURE.md`](../ARCHITECTURE.md), caches RAWG covers locally and serves the built SPA.

Requires Node.js 22+. `better-sqlite3` ships prebuilt binaries for linux amd64/arm64 (glibc and musl),
so no compiler toolchain is needed in the image.

## Scripts

| Script | What it does |
|---|---|
| `npm run dev` | Run `src/server.ts` with `tsx watch` (auto-reload) |
| `npm run build` | Compile TypeScript to `dist/` |
| `npm start` | Run the compiled server (`node dist/server.js`) |
| `npm test` | Run the Vitest suite (in-memory DB, RAWG mocked, no network) |
| `npm run typecheck` | Type-check sources and tests |

For local dev, point the data dir somewhere writable, e.g. `DATA_DIR=../data npm run dev`.

## Environment variables

| Var | Default | Purpose |
|---|---|---|
| `PORT` | `8080` | HTTP port |
| `HOST` | `0.0.0.0` | Bind address |
| `DATA_DIR` | `/data` | Holds `games.db` and `covers/`; created if missing |
| `STATIC_DIR` | `../frontend/dist` (relative to the backend) | Built SPA; if `index.html` is missing the server runs API-only |
| `RAWG_API_KEY` | (none) | Enables `/api/metadata/*` and metadata fill. Without it those return `503` and everything else works |
| `LOG_LEVEL` | `info` | Pino log level (`debug`, `info`, `warn`, …) |
| `TZ` | `UTC` | Process timezone (stored timestamps are always UTC ISO-8601) |

The RAWG key is only used for outbound requests from the server. It is never logged or returned by the API.

## Behaviour notes

- **Migrations**: versioned via SQLite `PRAGMA user_version`, applied automatically at startup (`src/db.ts`).
  Add new migrations by appending to the list; never edit existing ones.
- **Routing**: `/api/*` is the REST API (unknown routes give a JSON 404), `/covers/*` serves cached covers, and any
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
