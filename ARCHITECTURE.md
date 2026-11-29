# Games Collection — Architecture & Task Breakdown

Self-hosted video game collection manager running on a Synology NAS (DSM 7, Container Manager) via Docker Compose. Runs on x86_64 and ARM64.

## Stack

| Layer | Choice | Why |
|---|---|---|
| Backend | Node.js 22 LTS + Fastify, TypeScript | Small, fast, one language across the app |
| Database | SQLite (`better-sqlite3`) in `/data/games.db` | Zero-ops, single file, ideal for a personal NAS app; prebuilt binaries for amd64 + arm64 |
| Metadata | **RAWG API** (`RAWG_API_KEY`) | Free key, simple key auth (IGDB needs Twitch OAuth). Called **server-side only** — key never reaches the browser |
| Covers | Downloaded once and cached in `/data/covers/` | Survive RAWG outages/URL changes; same volume as DB |
| Frontend | React + Vite + TypeScript, static build | Built into the backend image and served by Fastify |
| Packaging | **One image**, multi-stage Dockerfile, `linux/amd64` + `linux/arm64` via `docker buildx` | One container, one port, one volume — simplest possible Synology setup |

```
Browser ──HTTP :8080──▶ app container (Fastify)
                          ├─ /            static SPA (frontend/dist)
                          ├─ /api/*       REST API
                          ├─ /covers/*    cached cover images
                          └─ RAWG API (outbound, server-side, RAWG_API_KEY)
                        volume ./data ──▶ /data  (games.db + covers/)
```

## Repo layout

```
games-collection/
  ARCHITECTURE.md
  backend/            # Backend Engineer
  frontend/           # Frontend Engineer
  Dockerfile          # DevOps (multi-stage: build frontend → build backend → slim runtime)
  docker-compose.yml  # DevOps
  .env.example        # DevOps (never commit .env)
  .gitignore / .dockerignore
  README.md           # DevOps (NAS deployment steps)
```

## Data model (`games` table)

| Field | Type | Notes |
|---|---|---|
| id | integer PK | |
| title | text, required | |
| platform | text, required | free text, e.g. "PS5", "Switch", "PC" |
| status | text, required | one of `owned`, `wishlist`, `playing`, `completed` |
| rating | integer, nullable | 1–10 (frontend may show as 5 stars with halves) |
| notes | text, nullable | |
| coverUrl | text, nullable | local `/covers/<file>` once cached, else null |
| rawgId | integer, nullable | link to RAWG |
| releaseDate | text (ISO date), nullable | |
| genres | JSON array of strings | |
| description | text, nullable | from RAWG |
| createdAt / updatedAt | ISO timestamps | |

Schema migrations run automatically at startup (simple versioned migrations).

## API contract (v1) — the frontend and backend both build against this

All JSON, camelCase. Errors: `{ "error": "message" }` with a proper status code.

- `GET  /api/health` → `{ ok: true, metadataEnabled: boolean }`
- `GET  /api/games?q=&platform=&status=&minRating=&sort=&order=`
  - `q` searches title + notes (case-insensitive); `platform`, `status` exact match (status may be comma-separated)
  - `sort` ∈ `title|platform|status|rating|releaseDate|createdAt|updatedAt` (default `title`); `order` ∈ `asc|desc`
  - → `{ items: Game[], total: number }`
- `GET  /api/games/:id` → `Game`
- `POST /api/games` body: `{ title, platform, status, rating?, notes?, rawgId? }` → `201 Game`
  - If `rawgId` is given, the backend fills releaseDate/genres/description and downloads the cover into `/data/covers`.
- `PATCH /api/games/:id` partial update → `Game`
- `DELETE /api/games/:id` → `204` (also removes its cached cover)
- `POST /api/games/:id/refresh-metadata` → re-fetch from RAWG → `Game`
- `GET  /api/platforms` → `string[]` (distinct platforms in the collection, for the filter dropdown)
- `GET  /api/metadata/search?q=` → `{ results: [{ rawgId, title, releaseDate, coverUrl, platforms: string[] }] }` (coverUrl here is the remote RAWG thumbnail, for preview only)
- When `RAWG_API_KEY` is missing, `/api/metadata/*` returns `503 { error: "Metadata lookup disabled" }`; everything else still works (manual entry).

## Configuration (env vars)

| Var | Default | Purpose |
|---|---|---|
| `RAWG_API_KEY` | — | RAWG key. Optional; enables metadata lookup |
| `PORT` | `8080` | HTTP port inside the container |
| `DATA_DIR` | `/data` | DB + covers location (mount the volume here) |
| `TZ` | `UTC` | Timezone |

Plus compose-level `HOST_PORT`, `PUID`/`PGID` (Synology defaults 1026/100) so files on the NAS share are writable.

## Task breakdown

1. **Backend Engineer — API + database** (`backend/`): Fastify + SQLite, migrations, CRUD, search/filter/sort, RAWG client + cover caching, static serving of `frontend/dist` and `/covers`, tests.
2. **Frontend Engineer — UI** (`frontend/`): React + Vite SPA — collection grid/list with covers, search box, filters (platform, status, rating), sort; add game via RAWG search or manual entry; edit status/rating/notes; delete; responsive (usable on a phone). Dev proxy `/api` → `localhost:8080`.
3. **DevOps Engineer — packaging + docs**: multi-stage multi-arch Dockerfile, `docker-compose.yml` for Container Manager, `.env.example`, `.gitignore`/`.dockerignore`, README with DSM 7 deployment, update and backup steps; verify an end-to-end build.

Backend and Frontend work in parallel against the contract above. DevOps can start the Dockerfile/compose/docs immediately and does the final end-to-end verification once both are in.
