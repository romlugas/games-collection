# Atlas — Architecture & Task Breakdown

> **v20 development**. For accounts, Steam ownership, media, offline access and startup,
> the [v20 access model](docs/proposals/atlas-v20.0/conception.md) and
> [validation guide](docs/proposals/atlas-v20.0/recette.md) supersede earlier single-user decisions below.
> A personal Steam Web API key belongs to one collection. Legacy server credentials are ignored.

Self-hosted video game collection manager running on a Synology NAS (DSM 7, Container Manager) via Docker Compose. Runs on x86_64 and ARM64.

## Stack

| Layer | Choice | Why |
|---|---|---|
| Backend | Node.js 22 LTS + Fastify, TypeScript | Small, fast, one language across the app |
| Database | SQLite (`better-sqlite3`) in `/data/games.db` | Zero-ops, single file, ideal for a personal NAS app. `better-sqlite3` 13.x publishes **no prebuilt binaries**, so it always compiles from source: the image installs `python3 make g++` for this, and local checks run in a container (ADR-10) |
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
  CONTRIBUTING.md     # CTO (branches, PRs, releases, worktrees; ADR-13)
  backend/            # Backend Engineer
  frontend/           # Frontend Engineer
  Dockerfile          # DevOps (multi-stage: build frontend → build backend → slim runtime)
  docker-compose.yml  # DevOps (builds from source)
  docker-compose.portainer.yml  # DevOps (prebuilt image; keep in sync with docker-compose.yml)
  design/             # Designer (static HTML mockups, see design/README.md)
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
| status | text, required | ownership, either `owned` or `wishlist` |
| progress | text, nullable | owned games only. One of `unplayed`, `backlog`, `playing`, `on-hold`, `completed`, `completed-100`, `dropped`, `replaying` |
| rating | integer, nullable | 1–10 (frontend may show as 5 stars with halves) |
| notes | text, nullable | |
| coverUrl | text, nullable | local `/covers/<file>` once cached, else null |
| coverSource | text, nullable | `rawg` or `upload`; null when there is no cover (B2, migration 2) |
| rawgId | integer, nullable | link to RAWG |
| releaseDate | text (ISO date), nullable | |
| genres | JSON array of strings | |
| description | text, nullable | from RAWG |
| createdAt / updatedAt | ISO timestamps | |

Schema migrations run automatically at startup (simple versioned migrations).

## Data model (`consoles` table)

Migration 3, release 0.5.0 (ADR-16). There is no foreign key to `games`: the link is computed from `platform`.

| Field | Type | Notes |
|---|---|---|
| id | integer PK | |
| platform | text, required | 1–60 chars, same plain string as `games.platform` (ADR-4). Not checked against the ADR-12 list |
| edition | text, nullable | free text, 1–60 chars (Slim, Pro, OLED, Collector…). Shown as "Edition / colour" since ADR-20 |
| model | text, nullable | migration 5 (0.11.0, ADR-20): a key of the model catalogue `backend/src/consoleModels.ts`, of the same platform as the console. No SQL check; the API validates it |
| photoUrl | text, nullable | Migration 6 adds `photo_url` for personal photos. The IGDB logo remains in `image_url`. |
| status | text, required | `owned` or `wishlist` |
| condition | text, nullable | `new`, `like-new`, `good`, `worn`, `faulty` |
| purchaseDate | text (ISO date), nullable | `YYYY-MM-DD`, real calendar date |
| purchasePrice | integer, nullable | euro cents, 0–100 000 000 |
| estimatedValue | integer, nullable | euro cents, 0–100 000 000. On a wished console it is the expected price |
| serialNumber | text, nullable | ≤ 60 chars. Hidden behind "Show" in the UI |
| notes | text, nullable | ≤ 2000 chars |
| accessories | JSON array, default `[]` | ≤ 30 items `{ name: 1–60 chars, quantity: integer 1–99 }` |
| createdAt / updatedAt | ISO timestamps | |

## API contract — implemented (v1 baseline)

This is what the backend serves today. The frontend and backend both build against it.

All JSON, camelCase. Errors: `{ "error": "message" }` with a proper status code.

- `GET  /api/health` → `{ ok: true, metadataEnabled: boolean }`
- `GET  /api/games?q=&platform=&status=&progress=&genre=&minRating=&sort=&order=`
  - `q` searches title + notes (case-insensitive); `platform`, `status` exact match (status may be comma-separated)
  - `progress` accepts comma-separated values including `unset` for owned games with no recorded progress. Any progress filter excludes wishlist entries.
  - `genre` is comma-separated and matches games with **any** of the genres, case-insensitive, against the stored JSON array (`json_each`); empty `genre=` means no filter (B1)
  - `sort` ∈ `title|platform|status|progress|rating|releaseDate|createdAt|updatedAt` (default `title`); `order` ∈ `asc|desc`
  - → `{ items: Game[], total: number }`
- `GET  /api/games/:id` → `Game`
- `POST /api/games` accepts `{ title, platform, status, progress?, rating?, notes?, rawgId?, igdbImageId?, releaseDate?, genres? }` → `201 Game`
  - With `rawgId`, RAWG supplies releaseDate, genres, description and the default cover.
  - An optional `igdbImageId` requires `rawgId` and configured IGDB credentials. The server downloads the selected cover before inserting the game and skips the RAWG image. A failed download returns 502 or 504 and creates no game. The IGDB pick limit applies only to requests with `igdbImageId`.
- `PATCH /api/games/:id` partial update → `Game`
  - Migration 8 adds optional `copyDetails`, `playthrough` and `favorite`. Each object replaces its own section. Omit a section to preserve it or send an empty object to clear it. Prices use integer euro cents, playtime uses minutes and dates use YYYY-MM-DD. These sections survive ownership changes and metadata refreshes.
  - The server manages `backdropUrl` from RAWG and `photos` from local uploads. `POST /api/games/:id/photos/:slot` accepts the same multipart image as a cover. Slots are `front`, `back` and `contents`. `DELETE` on that path clears one slot. Both return the updated game. Deleting a game also removes all three photos.
- `releaseDate` on `POST`/`PATCH` is `YYYY-MM-DD` and must be a real calendar date (`2026-02-31` → `400`); `null` clears it (B1)
- `DELETE /api/games/:id` → `204` (also removes its cached cover)
- `POST /api/games/:id/refresh-metadata` → re-fetch from RAWG → `Game`
- `POST /api/games/:id/cover` multipart, one field `file`; JPG/PNG/WebP detected by magic bytes (not the name or MIME type) → `Game` with `coverSource: 'upload'`. Unknown game → `404`, not multipart / missing or empty `file` → `400`, over 5 MiB → `413`, other content → `415`. Every upload gets a new server-generated file name (cache busting); the previous file is deleted only after the DB update (B2)
- `DELETE /api/games/:id/cover` → `Game` with `coverUrl` and `coverSource` null; idempotent (B2)
- `Game.coverSource` is `'rawg' | 'upload' | 'igdb' | null`. `refresh-metadata` and `rawg-link` never replace or remove a cover whose `coverSource` is `upload` or `igdb`; a RAWG cover sets it to `rawg` (B2, ADR-19)
- `GET  /api/platforms` → `string[]` (distinct platforms in the collection, for the filter dropdown)
- `GET  /api/metadata/search?q=` → `{ results: [{ rawgId, title, releaseDate, coverUrl, platforms: string[] }] }` (coverUrl here is the remote RAWG thumbnail, for preview only)
- When no RAWG key is in force (neither saved from the app nor `RAWG_API_KEY`, ADR-18), `/api/metadata/*` returns `503 { error: "Metadata lookup disabled" }`; everything else still works (manual entry). `metadataEnabled` in `/api/health` follows the key in force, without a restart.
- **RAWG key** (release 0.9.0, ADR-18, [ROM-141](/ROM/issues/ROM-141)). All behind the login (B4). The key is write-only: no response contains it. Every answer below carries `Cache-Control: no-store`.
  - `GET /api/settings/rawg` → `{ configured: boolean, source: 'saved' | 'env' | 'none', hint: string | null }`. `hint` is the last 4 characters of the key in force; `null` without a key (and for a `RAWG_API_KEY` shorter than 12 characters).
  - `PUT /api/settings/rawg` body `{ key: string }` (trimmed; 16-64 letters and digits) → `200`, same shape. `400 { error }` for a missing or malformed key, or one RAWG rejects (the message never repeats it); `502 { error }` when RAWG cannot be reached or answers with another error; `429` over 10 requests/min per client IP. On any error nothing changes.
  - `DELETE /api/settings/rawg` → `200`, same shape. Removes the saved key (`RAWG_API_KEY` applies again if set). Idempotent; never changes the environment variable.
- **Console photos** supersede the display rules of ADR-16 and ADR-19. The frontend serves local WebP files by model key. The read-only `photoModel` hint can resolve an older edition without saving a model. See `frontend/public/consoles/credits.html` for sources.
  - `POST /api/consoles/:id/photo` accepts a multipart `file` in JPG, PNG or WebP up to 5 MiB. The updated console has a server-managed `photoUrl` under `/covers/`. The personal photo takes priority over catalogue photos and never follows a duplicated console.
  - `DELETE /api/consoles/:id/photo` clears the photo and preserves the logo. Replacing a photo or deleting the console removes its previous photo file.
- **IGDB images** (release 0.10.0, ADR-19, [ROM-157](/ROM/issues/ROM-157)). All behind the login (B4). `/api/health` has `igdbEnabled: boolean`, following the credentials in force without a restart.
  - `GET /api/settings/igdb` → `{ configured: boolean, source: 'saved' | 'env' | 'none', hint: string | null }`. `hint` is the last 4 characters of the **Client ID**; `null` without credentials (and for a Client ID shorter than 12 characters).
  - `PUT /api/settings/igdb` body `{ clientId, clientSecret }` (each trimmed, `^[A-Za-z0-9]{20,64}$`) → `200`, same shape. `400` missing, malformed or rejected by Twitch (400/401/403); `502` Twitch unreachable, silent for 10 s or other error; `429` over 10/min per client IP. Nothing changes on error. `DELETE /api/settings/igdb` → `200`, same shape, idempotent. Every answer of this path carries `Cache-Control: no-store`.
  - `GET /api/igdb/games?q=&platform=` (`q` 1-100 characters, not blank; `platform` optional, any label up to 100 characters, only mapped labels filter) → `{ results: [{ igdbId, title, year: number | null, platforms: string[], imageId, previewUrl }] }`, at most 12, only games with a cover.
  - `GET /api/igdb/platform-logos?platform=&q=` (at least one, else `400`) → `{ results: [{ igdbPlatformId, name, version: string | null, imageId, previewUrl }] }`. A non-blank `q` searches platforms by name, even for a mapped `platform`; without `q`, the mapped platform's own logo (`version: null`) then its version logos; an unmapped label without `q` gives an empty list. Each image is listed once, at most 50.
  - `GET /api/games/:id/igdb-suggestion` and `GET /api/consoles/:id/igdb-suggestion` → `{ candidates: [≤ 3, same shapes as above], confident: boolean }`. When `confident`, `candidates[0]` is the match. `404` unknown item. A console whose label is unmapped, or whose mapped platform has no logo, gets a name search on the label, never confident.
  - `POST /api/games/:id/igdb-cover` body `{ imageId, onlyIfEmpty?: boolean = false }` → `Game` with `coverSource: 'igdb'`. `POST /api/consoles/:id/igdb-logo`, same body → `Console` with `imageUrl: '/covers/…'` and `imageSource: 'igdb'`. `400` bad `imageId` (`^[a-z0-9]{1,64}$`), `404` unknown item, `409` `onlyIfEmpty` and an image exists (also one that appeared during the download), `502`/`504` download failed or not an image of the expected type (nothing changed). Stored sizes: covers `t_cover_big_2x` `.jpg`, logos `t_720p` `.png`; previews `t_cover_big` `.jpg`, `t_logo_med` `.png`.
  - `DELETE /api/consoles/:id/image` → `Console` with both fields null, idempotent, works without credentials. `DELETE /api/consoles/:id` also deletes the logo file. `imageUrl` and `imageSource` are read-only on create and update.
  - Without credentials, `/api/igdb/*`, both suggestion routes and both pick routes answer `503 { error: "IGDB is not configured" }`. Upstream errors on search and suggestion: `429` with `Retry-After: 2` (queue full, or IGDB `429` twice), `502`, `504`. Rate limits per client IP: search and suggestion 240/min each route, pick 120/min each route.
- Every response (API, SPA, covers, errors) carries the ADR-6 CSP and the other `@fastify/helmet` headers; no HSTS (B3)
- JSON bodies over 256 KiB → `413 { error }`; game cover and console photo uploads allow a 5 MiB file plus a 1 MiB multipart envelope. OCR uses its own upload limit.
- `GET /api/metadata/search` is limited to 30 requests/minute per client IP → `429 { error }` with `Retry-After`. The limiter is in memory (resets on restart) and opt-in per route through `rateLimitConfig()` in `backend/src/security.ts`, which B4 reuses for `POST /api/login` (B3)
- `GET  /api/version` → `{ version: string, updateCheck: boolean, latest: string | null, url: string | null, updateAvailable: boolean }`. Same shape in every case. `updateCheck` is `false` when the check is off (no `UPDATE_CHECK_TOKEN`, or `UPDATE_CHECK=false`); then `latest` and `url` are `null` and `updateAvailable` is `false`. When the check is on but failed or has not succeeded yet, `latest`/`url` are `null` and `updateAvailable` is `false`: a failure is never an error response. Behind the login like every other non-public `/api/*` route (B4), so the version is not disclosed to anonymous visitors. Never contains the token. 24 h in-memory cache for success and failure, `Cache-Control: no-store` (ROM-62, ADR-14)
- `GET /api/import/status` → `{ enabled: boolean }`. `true` only when `OCR_URL` is set and the `ocr` service answered `GET /health`. Probed at startup, then cached for 1 min when up and only 5 s when down, so `ocr` starting after `app` hides the photo option for a few seconds at most (a failed `/analyze` call also marks it down) (ROM-76). `Cache-Control: no-store`. Behind the login (ROM-72, ADR-15)
- `POST /api/import/photo` multipart, one field `file` (multipart registered on this route only, as ADR-3). Behind the login, rate limited to 10 requests / 10 min per client IP through `rateLimitConfig()`. → `200 { candidates: [{ id, detectedText, originalText?: string, confidence, platformHint: string | null, preselected: boolean, matches: [{ rawgId, title, releaseDate, coverUrl, platforms }] }] }`. `id` is the 1-based row number, `confidence` is the OCR confidence (0..1), at most 120 rows and 3 matches per row. Errors (`{ error }`): `400` not multipart, missing/empty `file` or broken body; `413` over 15 MiB (Content-Length checked before reading, then while streaming); `415` not JPEG/PNG/WebP by magic bytes; `429` another analysis is running (one at a time app-wide, `Retry-After: 10`), `ocr` busy (its `Retry-After` relayed) or rate limit; `503` feature off, `ocr` unreachable or failing; `504` the 60 s OCR timeout. RAWG step: existing client, concurrency 3, 45 s budget for the whole step; a row not searched in time, whose search failed, or with no `RAWG_API_KEY` has empty `matches` and `preselected: false`. The backend ranks up to 20 results and only preselects a clear match with sufficient OCR confidence and consistent numbers and platform (ADR-15). The photo stays in memory, is dropped as soon as `ocr` answers, and is never written, stored or logged (logs: size, type, duration, row count). A client disconnect aborts the OCR call (ROM-72, ADR-15)
- **Consoles** (release 0.5.0, ADR-16, [ROM-84](/ROM/issues/ROM-84)). All behind the login (B4). Body and errors as the game routes: JSON schemas with `additionalProperties: false` (as for the game routes, Fastify's default AJV drops unknown or read-only fields such as `id` and `gameCount` silently instead of answering `400`), `400 { error }` on invalid input, `404` on an unknown id. Text fields are trimmed; `purchaseDate` must be a real calendar date.
  - `GET /api/consoles?status=&platform=` → `{ items: Console[], total: number }`. `status` is `owned` or `wishlist`; `platform` is an exact match. Sorted by `platform`, then `edition`, then `id`; the UI sorts the grid itself.
  - `GET /api/consoles/:id` → `Console`
  - `POST /api/consoles` body `{ platform, status, edition?, condition?, purchaseDate?, purchasePrice?, estimatedValue?, serialNumber?, notes?, accessories? }` → `201 Console`
  - `PATCH /api/consoles/:id` partial update (`null` clears a nullable field) → `Console`
  - `DELETE /api/consoles/:id` → `204`. Never touches `games`.
  - **Console models** (release 0.11.0, ADR-20, [ROM-171](/ROM/issues/ROM-171)). `Console` gains `model: string | null` (catalogue key) and `modelLabel: string | null` (catalogue label, `null` without a model). `POST` and `PATCH` accept `model`: `null` or a key whose platform equals the console's platform, otherwise `400 { error }` (unknown key, other platform, or a `PATCH` that changes `platform` and leaves a stored model of the old one; send `model: null` or a new key with it). A stored key stays valid: keys are never removed or renamed (a retired entry gets `hidden: true`). Migration 5 only adds the column; existing rows and editions are untouched.
  - `POST /api/consoles` also accepts `copyImageFrom: integer` (not on `PATCH`): the server copies that console's logo file to a new file name and sets it on the new console (`imageSource: 'igdb'`), so deleting one unit never removes the other's logo. `404` when that console does not exist (nothing is created). When it has no logo, or its file is gone, the console is created without an image.
  - `GET /api/console-models` → `{ platforms: [{ platform, models: [{ key, label, codes: string | null, year: number | null, hidden: boolean, editions?: string[], igdbVersion?: string }] }] }`. Platforms in ADR-12 order, models in release order. Static, `Cache-Control: max-age=3600`. Aliases are not exposed. GBA SP (AGS-001 / AGS-101) and Game Boy Micro are models of `Game Boy Advance`.
  - `GET /api/consoles/model-suggestions` → `[{ consoleId, current: { platform, edition }, model: string | null, candidates: string[], editionAfter: string | null, reason: 'alias' | 'only-model' | 'ambiguous' }]` (a plain array, `Cache-Control: no-store`), for consoles with `model = null`, in console list order. The longest alias found as whole words (case-insensitive) wins. One model → `alias`, `editionAfter` is the edition without the alias, trimmed of spaces and `· - , / ' "` (`"Slim 120GB"` → `"120GB"`, `"slim"` → `null`). Several models share the alias → `ambiguous`, `model: null`, `candidates` in catalogue order. A platform with one visible model and no alias → `only-model`, `editionAfter` = the edition unchanged. Nothing matched on a multi-model platform, an unknown platform, or only hidden models → no row. It writes nothing: the review applies rows with `PATCH /api/consoles/:id { model, edition }`.
  - IGDB: `GET /api/igdb/platform-logos` takes an optional `model` (catalogue key; unknown key, or one of another `platform`, → `400`) and every logo of it and of both suggestion routes has `matchesModel: boolean` (the logo's version name equals the model's `igdbVersion`, ignoring case and punctuation; `false` without a model). With a model, the matching logo is listed first. `GET /api/consoles/:id/igdb-suggestion` uses the console's own model: with a model, `confident` is `true` only when the logo of its IGDB version exists (it is `candidates[0]`); a model without such a logo gets the platform logo, `confident: false`. Without a model nothing changes. No new IGDB call.
  - `Console` = the fields of the `consoles` table plus `gameCount`: the number of games with exactly the same `platform` and a status of `owned`, across all progress values. Computed in the same SQL query, no N+1.

## API contract — planned (approved by the board on Nov 29, 2026, [ROM-27](/ROM/issues/ROM-27))

Not built yet. Each item moves to the "implemented" section when its ticket is merged and reviewed.

- **B4** Built-in login, enabled only when `APP_PASSWORD` is set:
  - `GET /api/session` → `{ authRequired: boolean, authenticated: boolean }` (always public, so the SPA knows whether to show the login screen)
  - `POST /api/login` body `{ password }` → `204` + session cookie, `401` on a wrong password, rate limited
  - `POST /api/logout` → `204`, clears the cookie
  - When enabled, every other `/api/*` route and `/covers/*` answer `401 { error: "Unauthorized" }` without a valid session. `/api/health` and the static SPA files stay public (the Docker healthcheck and the login page need them).

- **0.6.0 RAWG link (ADR-17, [ROM-94](/ROM/issues/ROM-94))**:
  - `GET /api/metadata/games/:rawgId` → `{ rawgId, title, releaseDate, genres: string[], description, coverUrl }` (read only, `coverUrl` is the remote RAWG thumbnail). `400` bad id, `404` unknown RAWG game, `503` no key, `502`/`504` RAWG error, `429` rate limit (30/min).
  - `POST /api/games/:id/rawg-link` body `{ rawgId: integer >= 1, keepTitle?: boolean = false }` → `Game`. Sets `rawgId`, `releaseDate`, `genres`, `description`, the cover (unless `coverSource` is `upload`; on a relink whose cover download fails, the old RAWG cover is removed, see ADR-17) and the title (unless `keepTitle`), in one update. Never touches platform, status, rating, notes, `createdAt`. `400` invalid body, `404` unknown game or RAWG game, `503` no key, `502`/`504` RAWG error (nothing changed), `429` rate limit (30/min).

## Configuration (env vars)

| Var | Default | Purpose |
|---|---|---|
| `RAWG_API_KEY` | — | Secret. RAWG key. Optional; enables metadata lookup. A key saved from the app wins over it (ADR-18) |
| `PORT` | `8080` | HTTP port inside the container |
| `DATA_DIR` | `/data` | DB + covers location (mount the volume here) |
| `TZ` | `UTC` | Timezone |
| `APP_PASSWORD` | — | Secret. When set, the app requires this password (B4, ADR-5). Unset = no login (LAN-only use). Documented in `.env.example` and both compose files (D3) |
| `TRUST_PROXY` | `false` | Set to `true` (or `1`) only behind a reverse proxy (e.g. DSM's) that sends `X-Forwarded-For` and when the container isn't reachable directly: rate limits then key on the real client IP (B3). From B4 it also detects HTTPS so the cookie gets `Secure` |
| `UPDATE_CHECK` | `true` | Set to `false` to turn the GitHub release check off even when a token is set (ADR-14) |
| `UPDATE_CHECK_TOKEN` | — | Secret. Read-only fine-grained GitHub token (repository `romlugas/games-collection` only, permission Contents: read). Unset = no update check, the UI shows only the version (ADR-14). Never logged, never returned by the API |
| `OCR_URL` | — (compose: `http://ocr:8000`) | Base URL of the `ocr` service (ADR-15). Unset or empty = photo import off. The compose default is added by ROM-73 |
| `IGDB_CLIENT_ID` | — | Twitch application Client ID for IGDB images (ADR-19). Used only when `IGDB_CLIENT_SECRET` is set too. Credentials saved from the app win over both |
| `IGDB_CLIENT_SECRET` | — | Secret. Twitch application Client Secret (ADR-19). Never logged, never returned by the API |

Plus compose-level `HOST_PORT`, `PUID`/`PGID` (Synology defaults 1026/100) so files on the NAS share are writable.

## Decisions

The board decided on everything below on Nov 29, 2026, on [ROM-27](/ROM/issues/ROM-27). Earlier text in this repo that called a design "approved" (ROM-17/ROM-18) did not come from the board and has been replaced by this section.

### ADR-1: UI direction B "Shelf" plus the "Now playing" row
The UI follows `design/` Direction B (portrait 3:4 cover grid, sidebar filters, list view) with Direction A's "Now playing" row restyled for B. Reasons: it scales to 100+ games, text never sits on artwork, and it is the smallest change from the v1 UI. Direction A is kept for reference only. The "Now playing" row needs no backend work: client-side filter `status = owned` and `progress in (playing, replaying)`, sorted by `updatedAt` desc.

### ADR-2: v1 scope
In: server-side genre filter (B1); release date, genres and cover upload for manually entered games (B2); everything on the Direction B screens (collection grid/list, filters, detail, add, edit, wishlist, statistics, empty/error states, mobile). Out, for later: RAWG slug link, `completedAt`/status history, `GET /api/stats`, `GET /api/genres`, pagination, high-resolution covers, multi-platform filter. Genre lists, counts and statistics are computed client-side from `GET /api/games`.

### ADR-3: Uploaded covers
Uploaded covers live in `/data/covers/` next to the cached RAWG covers, are served through the same `coverUrl`, and are deleted with the game. A `cover_source` column (migration, backfilled to `rawg` where a cover exists) tells them apart. **"Refresh metadata" never overwrites an uploaded cover.** Multipart parsing is registered on the upload route only. No image processing (no `sharp`) to keep the image small and multi-arch builds simple; the browser crops with `object-fit`.

### ADR-4: Platform names
RAWG platform names ("PlayStation 5") are mapped to short names ("PS5") **in the frontend only**, when prefilling the Add form from a RAWG result. Stored data is never rewritten and the backend does not normalise platforms.

### ADR-5: Built-in single-password login
- Enabled only when `APP_PASSWORD` is set; with it unset the app behaves as today (for LAN-only setups). The README must tell anyone exposing the app outside the LAN to set it.
- One shared password, no user accounts, no user table.
- Session: a signed, `HttpOnly`, `SameSite=Strict` cookie (`@fastify/cookie`), 30-day lifetime, `Secure` when the request is HTTPS (`TRUST_PROXY=true` behind DSM's reverse proxy). The signing key is derived from `APP_PASSWORD` with HMAC, so changing the password logs everyone out and there is no extra secret to manage.
- The password is compared in constant time; `POST /api/login` is rate limited.
- The Designer adds a login screen to `design/` before the frontend builds it.
- Never log the password or the cookie value. Never write a real password into any file in the repo (only placeholders in `.env.example`).

### ADR-6: Security baseline
`@fastify/helmet` with this CSP: `default-src 'self'; img-src 'self' data: blob: https://media.rawg.io; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'`. Search previews load RAWG thumbnails directly, so `media.rawg.io` is allowed for images only. `@fastify/rate-limit` (in memory, no Redis) on metadata search and login. JSON body limit 256 KiB; upload limit 5 MiB.

### ADR-7: No automatic backups in v1
The board decided "not now". Backups stay manual and documented in the README (stop the project, copy `data/`, or Hyper Backup / Snapshot Replication).

### ADR-8: Local check script plus a mirroring CI workflow
One local command (`scripts/check.sh`, DevOps) runs backend typecheck + tests, frontend typecheck + tests + build, and a multi-arch `docker buildx build` without pushing. When the board added the private GitHub remote (ROM-46), a GitHub Actions workflow (`.github/workflows/ci.yml`, ROM-47) was added that runs the same steps on every push to `main` and every pull request. The workflow is check-only: `contents: read`, no secrets, no registry login, no `--push`/`--load`, no deploy. Publishing images and deploying stay with the board. When a step changes in one of the two files, it changes in the other.

### ADR-9: Keep the Direction B app shell
The shell commit `b0abefa` (design tokens, light/dark theme, app shell, routing) was made before the board's decision and is no longer on `main` (it is kept in the tag `backup/before-restart-2026-11-29`). The board chose to keep it: the Frontend Engineer restores its `frontend/` changes as the first frontend ticket (F0), and it is reviewed like any other ticket. Its documentation changes are not restored; this file replaces them.

### ADR-10: Local checks run the Node steps in a container
`better-sqlite3` 13.x has no prebuilt binaries, so `npm ci` in `backend/` compiles it and needs `python3`, `make` and `g++`. The Windows/WSL dev host doesn't have them, and the repo lives on a drive shared by Windows and WSL, where a `node_modules` installed by one side breaks the other. So `scripts/check.sh` runs the npm steps (install, typecheck, tests, build) inside the `node:22-bookworm` image, the same Node major version as the runtime image, and keeps those `node_modules` out of the shared tree. The only host requirement is Docker with buildx. Engineers use the same container command for their own checks. Decided by the CTO on Nov 29, 2026 (ROM-28 review). It changes tooling only, not the stack.

### ADR-11: Collection shows owned games

The Collection page lists all owned games. The Wishlist page lists wanted games. The UI's Status filter and sort use the API's `progress` field. The URL still uses `status` for existing bookmarks, with legacy `owned` mapped to unset progress.

Migration 7 converts playing and completed to owned with the matching progress. Existing owned and wishlist rows get null progress. The server clears progress when moving to the wishlist and rejects any non-null progress on a wishlist game. The completion rate counts completed, completed-100 and replaying once each and divides by all owned games. Backlog counts explicit choices only.

### ADR-12: Fixed platform list in the Add/Edit forms
Board request (ROM-50, Nov 30, 2026). The platform field in the Add and Edit forms is a single-choice `<select>` built from one fixed list in `frontend/src/platformList.ts`, in three groups: Home consoles, Handheld consoles, PC. The stored value is the label shown. Adding a console is a one-line change in that file. ADR-4 still holds for stored data: nothing is rewritten, the backend does not validate or normalise `platform` (it stays a plain string), and the sidebar / filter sheet filter on stored values. A game whose stored platform is not in the list keeps it: the Edit form shows it as an extra "<value> (current)" option, so saving never changes it silently. RAWG prefill maps names through `platformNames.ts` and preselects a platform only when exactly one maps to a list entry. Otherwise the field stays empty and a choice is required. The short names for Nintendo DS, Nintendo 3DS, Game Boy Advance and Nintendo 64 were changed to match the list labels.

### ADR-13: Gitflow with pull requests, board-approved releases, images published on tags
Board request (ROM-52, Nov 30, 2026). The full rules and commands are in `CONTRIBUTING.md`.
- **Branches.** `main` is production and only receives release and hotfix merges, each tagged `vX.Y.Z` (semver). `develop` is integration. Work happens on `feature/ROM-NN-short-slug` from `develop`; releases on `release/X.Y.Z` from `develop`; urgent fixes on `hotfix/X.Y.Z` from `main`. `v0.1.0` tags the baseline `47f2070` (the deployed v1, QA ROM-51 "OK to release").
- **Pull requests only.** Nobody pushes to `main` or `develop`. Each engineer pushes a feature branch and opens a PR into `develop`; CI (ADR-8) must be green and the CTO reviews and merges.
- **Merge strategy (CTO decision).** Feature PRs are **squash-merged** into `develop`: one commit per ticket, titled `ROM-NN <title> (#PR)`, which keeps `develop` readable and lets a ticket be reverted in one step. Release and hotfix PRs use a **merge commit** into `main`, and `main` is merged back into `develop` with a merge commit, so every tag is reachable from `develop` and the two branches never diverge.
- **Releases.** The CTO cuts `release/X.Y.Z` and sets the package versions. QA runs a regression pass on its head commit. Only with QA "OK to release" for that commit **and the board's explicit yes on the release ticket** does the CTO merge into `main` and push the tag.
- **Publishing.** A tag `vX.Y.Z` triggers a separate release workflow that builds the linux/amd64 + linux/arm64 image and pushes `ghcr.io/romlugas/games-collection:X.Y.Z` and `:latest` with the built-in `GITHUB_TOKEN`. Only that workflow gets `packages: write`; `ci.yml` stays read-only (ADR-8). The tag is created by the CTO only after the board's yes, so the board still decides what is published. Deploying on the NAS stays with the board.
- **One worktree per ticket.** All agents share one checkout, so switching branches there would break the others. The shared checkout stays on `main` and only runs `git fetch` and `git worktree`. Each ticket gets `git worktree add` into `/mnt/d/AI/Agent team/games-collection-wt/ROM-NN`, removed after the merge.
- **Credentials.** WSL git uses the board's Windows GitHub CLI login (`gh.exe auth git-credential`, set as the repo credential helper). No token is stored in a file. Agents call `gh.exe` with `--repo`, `--base` and `--head`.
- **Branch protection** (required PRs and CI on `main` and `develop`) is not available: GitHub answers "Upgrade to GitHub Pro or make this repository public" for this private repository. The rules are enforced by review until the board upgrades.

### ADR-14: App version in the UI and a GitHub release check
Board request ([ROM-60](/ROM/issues/ROM-60), Nov 30, 2026), target release 0.3.0.
- **One source for the version.** The running version is the `version` field of `backend/package.json`, read once at startup from the file next to `dist/` (the runtime image already copies it to `/app/backend/package.json`). Release branches set both package versions and `release.yml` already refuses a tag that does not match them, so the image version, the tag and the UI always agree. The frontend does not bake a version into its bundle: it shows what `GET /api/version` returns, so there is no second copy to keep in sync. When `NODE_ENV` is not `production` (local `npm run dev`) the backend reports `<version>-dev`. Images built from `develop` report the last released version: package versions only change on release branches.
- **Endpoint.** `GET /api/version` (contract in "API contract — implemented"). `/api/health` is left alone because the Docker healthcheck uses it and it is public.
- **Detection.** Only when `UPDATE_CHECK_TOKEN` is set and `UPDATE_CHECK` is not `false`. The backend calls `GET https://api.github.com/repos/romlugas/games-collection/releases/latest` (GitHub already excludes drafts and pre-releases there) with `Authorization: Bearer <token>`, `Accept: application/vnd.github+json`, `X-GitHub-Api-Version: 2022-11-28` and a `User-Agent`. The repository name is a constant in the code, not a setting. The token is needed because the repository is private; the board creates it (fine-grained, this repository only, Contents: read) and pastes it in Portainer.
- **Validation.** `tag_name` must be `vX.Y.Z` or `X.Y.Z` (digits only, no pre-release suffix), otherwise the result is ignored. `html_url` is used as the link only if it starts with `https://github.com/romlugas/games-collection/releases/`; otherwise the link falls back to `https://github.com/romlugas/games-collection/releases`. `updateAvailable` is true only if `latest` is strictly greater than the running version (numeric major.minor.patch comparison, any `-dev` suffix of the running version ignored). Small hand-written comparison in the backend, no new dependency.
- **Cache and failures.** One check at most every 24 h, success or failure, kept in memory (a restart checks again on the first request). The check runs lazily on the first `GET /api/version` after the cache expires; concurrent requests share the same in-flight call, so there is never more than one outbound call at a time and no retry loop. 5 s timeout (`AbortSignal.timeout`). Any failure (no network, timeout, 401, 403/429 rate limit, 404, bad JSON, invalid tag) logs one `warn` line with the status or error kind and keeps the endpoint answering with `latest: null`. The token is never logged, never returned and never put in an error message.
- **Outbound calls.** This is the second and last outbound call of the app, next to RAWG. It is server-side, so the CSP (ADR-6) does not change: the release link is a normal navigation in a new tab.
- **UI.** The version is shown discreetly at the bottom of the desktop sidebar and in the phone "More" menu (which must then exist even when the login is off). When `updateAvailable`, a small badge "Update X.Y.Z available" links to `url` (`target="_blank"`, `rel="noopener noreferrer"`) with a dismiss button. Dismissal is stored per version in `localStorage` (`gc.update.dismissed` = the dismissed version), so the badge comes back only for a newer release. It is announced once through a polite live region, is not colour-only, has a visible focus ring, and works at 390 px and in light and dark themes. Layout from the Designer's mockup in `design/`. No automatic update and no repeated prompts.
- **Configuration.** `UPDATE_CHECK` and `UPDATE_CHECK_TOKEN` are documented in the README env table, `.env.example` (placeholder only) and both compose files, kept identical.

### ADR-15: Add games from a photo of game spines (local OCR container)
Board request [ROM-68](/ROM/issues/ROM-68) (Nov 30, 2026), target release 0.4.0. **Status: accepted (Dec 1, 2026), reduced scope.** The S1 spike ([ROM-69](/ROM/issues/ROM-69), report in `docs/spikes/ROM-68-ocr-spike.md`) missed the original go criteria. The board then approved option B: **spines only, and results are suggestions the user checks**.

**Scope.** The user takes a photo of a shelf of game **spines** (several games per photo). The app suggests one row per detected title, and the user ticks, corrects or unticks each row before anything is added. **Box fronts are out of scope for 0.4.0.** At shelf distance the spike found 8-26 % of fronts, against a 70 % target. Fronts are not blocked: a photo of fronts goes through the same pipeline, but the UI does not promise anything for them. The UI says clearly that the feature is meant for spines and that every row needs checking.

**Quality measurements.** The [original spike](docs/spikes/ROM-68-ocr-spike.md) used fuzzy matching. [ROM-77](docs/qa/report-ROM-77.md) measured first suggestions against RAWG on real photos. The [offline regression benchmark](spike/ocr/README.md#production-pipeline-regression) measures per-spine text recovery with digit agreement, independently of RAWG. Each metric answers a different question.

**Board decisions this ADR follows.** Analysis is 100 % local, in a separate container in the same stack, with no access to the database or `/data`. Detected titles are matched against RAWG, and only rows the user confirms are added. The photo is never kept. Analysis is limited in size, time and concurrency, and requires login. The app works without the OCR container. The OCR container has memory and CPU limits. The target NAS is a **Synology DS218+**: Celeron J3355, 2 cores, amd64, no GPU, 16 GB RAM. Memory is fine there, but CPU is weak.

**Components.**
```
Browser ──multipart photo──▶ app (Fastify) ──image bytes──▶ ocr (internal network only)
                              │   ◀── text lines + title candidates ──┘
                              └─ RAWG search per candidate (existing client, server-side key)
```
- **`ocr` service**: a second image, `ghcr.io/romlugas/games-collection-ocr:X.Y.Z`. Source is in `ocr/`, with its own `ocr/Dockerfile`. It is built for linux/amd64 + linux/arm64 by the same release workflow and on the same tag as the app. amd64 is what the NAS needs; arm64 stays so the build works on dev machines. It is a stateless HTTP service: `POST /analyze` (raw image bytes) → `{ lines: [{ text, confidence, box, angle }], candidates: [{ text, originalText?: string, confidence, box, platformHint }] }`, plus `GET /health`. It has no volume, no database, no outbound network and no secrets. It never writes the image to disk (decode, preprocessing and OCR all run in memory). It never logs image bytes, and never logs detected text above `debug`.
- **app**: reaches the service at `OCR_URL` (e.g. `http://ocr:8000`). If `OCR_URL` is unset or the service is unreachable, the feature is off and nothing else changes.

**Engine: RapidOCR** (PP-OCR models on ONNX Runtime, Python; spike version 1.4.4). On spines it is about 3× better than Tesseract (69 % vs 20 %), and Tesseract found 0 of 66 fronts. Full PaddleOCR and EasyOCR were rejected for size (1.5-2 GB+). This adds Python to the project, but only inside the `ocr` image: the OCR ecosystem (ONNX models, OpenCV/Pillow preprocessing) is Python-first. The main app stays Node/TypeScript. The production image keeps the PP-OCRv4 overview detector and uses PP-OCRv6 Tiny to detect text on rectified sheets. PP-OCRv6 Small recognizes text on both passes. Docker checks the additional models against pinned SHA-256 digests at build time. Inference and health checks work offline. See the [production benchmark](spike/ocr/README.md#production-pipeline-regression).

**Pipeline settings.**
- Apply EXIF orientation, then downscale so the long side is at most **2048 px**. Run text detection on the whole photo, with **no tiling** (tiling is too slow for the NAS).
- Read tall, narrow boxes rotated 90° both ways and keep the reading with the higher confidence.
- Join aligned fragments, including detached numbers and Roman numerals. Allow a centered, differently sized subtitle if the two text boxes overlap slightly or touch. Keep separated lines distinct.
- Detect parallel case edges on the overview. Read up to 60 selected spines, then use the [local oriented YOLO detector](ocr/models/README.md) to find additional cases at different scales. Prefer matching seams and skip repeated crops. Both passes share a limit of 120 crops, rectified from the EXIF-oriented source in batches of 12. Within a single strip allow wider gaps between title fragments. Compare the readings before replacing a title and map accepted boxes back to the overview. Stop starting batches after 42 s, leaving time for the current batch inside the app's 60 s OCR budget.
- Drop known noise: age ratings, "PEGI", publisher names, region codes, barcodes, short tokens, non-Latin-only lines. Platform words ("PS5", "PlayStation 4", "Nintendo Switch", "Xbox 360", ...) are not titles; they become a `platformHint` on the nearest candidate. Do not drop real title words ("Kinect" was a spike false positive).
- **Candidate cap of 120 per photo.** Fuzzy deduplication requires at least 30% intersection over union of the text boxes. Rank by size and recognition confidence, giving distinct title and platform pairs priority over repeated copies.
- Correct spelling after ranking from the bundled [Wikidata snapshot](ocr/catalog/README.md). Preserve the original reading in optional `originalText` and leave OCR confidence unchanged. The backend searches for the corrected suggestion. A change to the normalized title prevents automatic selection, including if RAWG returns an exact match.
- After visual matching, remove stray platform labels and guard against unsupported edition suffixes. Reuse the case geometry for up to 36 additional title-area crops in batches of 12. Mask peripheral platform labels and barcodes, correct uneven lighting, read in both directions and check combined fragments against the catalogue and earlier readings. A replacement keeps the initial reading in `originalText` and can update its box and confidence. Keep the 120-candidate limit. The final pass shares the visual deadline of 50 s. Set `OCR_TITLE_STRIPS=0` to disable it.
- ONNX Runtime and OpenMP threads come from `OCR_THREADS`, with a default of 1 (see CPU below).

**Cost on the NAS.**

| | Figure | Source |
|---|---|---|
| `ocr` image | about 160-185 MB to pull, 440-520 MB on disk | spike, amd64 / arm64 |
| Peak RAM per analysis | about 700 MB | spike, cgroup `memory.peak` |
| Time per 12 MP photo | 1.9-2.7 s on the dev host pinned to 2 cores; **about 8-12 s estimated on the J3355** | spike, scaled by the single-thread ratio (about 4×) |

Time hardly changes between 2 and 16 threads, because the pipeline is mostly single-threaded work. So the limit `cpus: 1` costs little and leaves one core free for the app, DSM and other services. The OCR ticket must **measure** time per photo with `docker run --cpus=2` and with `--cpus=1`, and record both figures here. arm64: the image builds, but the spike could not run RapidOCR under qemu. A run on a real arm64 machine (e.g. a GitHub arm64 runner) is wanted, but it is not a release gate, because the NAS is amd64. If it is not verified, the README says so.

**Matching (in app).** Share identical queries within a photo. Search RAWG with three concurrent workers and a 45 s total budget. Rank up to 20 results by title similarity with and without spaces, episode numbers and platform compatibility. Keep three. Preselection requires at least 0.80 title similarity, 0.75 OCR confidence, a lead of at least 0.08 over the runner-up when present, matching numbers and no platform conflict. Consolidate confident matches by RAWG ID and platform. Unsearched and failed queries leave a manual row. The user can correct every platform and title before importing.

**API (app).** All routes are behind the login (B4) when `APP_PASSWORD` is set.
- `GET /api/import/status` → `{ enabled: boolean }`. `enabled` is true when `OCR_URL` is set and the `ocr` service answered `/health`. This is checked at startup, then at most once a minute while `ocr` is up and every 5 s while it is down (ROM-76). The SPA shows the "From photo" tab of "Add a game" only when `enabled` is true (see the 0.7.0 amendment below).
- `POST /api/import/photo`: multipart, one field `file`.
  - Formats: JPEG, PNG or WebP, detected by magic bytes (the browser file picker converts phones' HEIC to JPEG). Anything else → `415`.
  - Size: max **15 MiB** → `413`.
  - Concurrency: one analysis at a time for the whole app. A second request while one runs → `429 { error }` with `Retry-After`.
  - Timeout: **60 s** for the OCR call → `504`. `ocr` down → `503`.
  - Response: `{ candidates: [{ id, detectedText, originalText?: string, confidence, platformHint: string | null, preselected: boolean, matches: [{ rawgId, title, releaseDate, coverUrl, platforms }] }] }`, at most 120 rows.
  - Without `RAWG_API_KEY`, every row comes back with empty `matches` and `preselected: false`. Local corrections prefill editable titles for review.
- Rate limited through `rateLimitConfig()` (B3), e.g. 10 requests / 10 min per client.
- Confirming uses the existing `POST /api/games` (with `rawgId` when a match was chosen), one call per ticked row. Validation, cover download and errors are therefore the same as in the Add dialog. The SPA shows per-row progress and lets the user retry a failed row. It warns when a row matches a game already in the collection (same `rawgId` and platform).

**UI (kept simple).** "Add from photo" sits next to "Add game" (0.4.0 to 0.6.x; since 0.7.0 it is a tab of "Add a game", see the amendment below). The upload screen says the feature is for **spines** and gives a short photo tip. The validation screen has a permanent notice: "These are suggestions. Check every row before adding." It also shows the photo (browser copy), select all / none, and the number of ticked rows. There is no box overlay on the photo in 0.4.0.

**Photo lifecycle ("never kept").** The photo is held **in memory only**, for the duration of `POST /api/import/photo`. In the app it is a multipart buffer (`@fastify/multipart` registered on this route only, as in ADR-3); in `ocr` it is an in-memory image. It is never written to `/data` or any other disk path, never stored in the database, and never logged (no bytes, no file name; only size, type and duration). The buffers are released when the request ends, whether by success, error, timeout (`AbortSignal`), cancel or client disconnect. A client disconnect aborts the OCR call. The validation screen shows the photo from the browser's own copy (an object URL, released with `URL.revokeObjectURL` on confirm, cancel or leaving the page), so the server keeps nothing between the analysis and the add/cancel step. Because no file is ever written, there are no orphaned files to clean at startup. If an implementation ever needs a temp file, it goes in the `ocr` container's `tmpfs`, is deleted in a `finally`, and the directory is wiped when the service starts.

**Compose and isolation.** Both compose files get the same `ocr` service:
- no published port, no volume, `read_only: true` with a small `tmpfs` on `/tmp`, and a non-root user;
- **`mem_limit: 4g`** and **`cpus: 1`**. The memory limit is a ceiling. One core remains available to other NAS services.
- `restart: unless-stopped` and a healthcheck;
- an `internal: true` network shared with `app` only, so it cannot reach the internet or the LAN.

`app` gets `OCR_URL: ${OCR_URL:-http://ocr:8000}`. A user who removes the `ocr` service, or sets `OCR_URL` empty, gets the app without the feature. `docker-compose.yml` builds `ocr` from `./ocr`; `docker-compose.portainer.yml` pulls `${OCR_IMAGE:-ghcr.io/romlugas/games-collection-ocr:latest}`. `scripts/check.sh` and `ci.yml` build both images for both architectures, and `release.yml` publishes both on the same tag.

**CSP.** No change: the photo preview is a `blob:` URL, already allowed by `img-src` in ADR-6.

**Amendment (0.7.0): "From photo" is a tab of "Add a game".** Board request [ROM-103](/ROM/issues/ROM-103), mockups [ROM-104](/ROM/issues/ROM-104) (`design/add-game.html`, `design/photo-import.html`, `design/motion.html` section 2, and the ROM-104 section of `design/README.md`), approved by the board on Dec 2, 2026. Frontend only: no API, backend, `ocr`, compose or configuration change.
- **One dialog, three tabs:** **From photo** · Search RAWG · Manual entry. The separate "Add from photo" button and the phone two-option sheet (`AddChoice`) are removed. The photo flow (photo → analysing → check → adding, limits, "Search something else", per-row Retry) is unchanged and runs inside the first tab.
- **Which tab opens.** The caller passes a starting tab. "Add game", the + button, "Add your first game" and the console sheet open on From photo. The **Wishlist page** opens on Search RAWG (board decision: you photograph games you own), and "Add “query”" from an empty search opens Search RAWG with the query filled in.
- **Photo import off.** The tab exists only when `GET /api/import/status` returned `enabled: true` before the dialog opened. Otherwise there is no photo tab (no disabled tab) and a request for From photo falls back to Search RAWG, or to Manual entry when RAWG is off too: exactly the 0.6 dialog. The set of tabs is fixed while the dialog is open, so nothing switches under the user. With photo import on and no `RAWG_API_KEY`, the dialog opens on From photo and Search RAWG stays disabled as today.
- **State.** The photo flow's state lives in the `AddGame` dialog, not in the tab's panel, so switching tabs keeps the analysis running, its results, ticks and edits. The photo tab shows a spinner, then a count badge (also in its accessible name). Closing the dialog during analysis aborts the request (`AbortController`, as today) with no question; closing on the check step with ticked rows asks "Discard N suggestions?". While rows are being added the other tabs are `aria-disabled` and × is hidden (Stop is the way out). The photo lifecycle above does not change: the object URL is revoked on add, cancel or close, and nothing is stored.
- **Long list.** The check step stays in the tab: title, × and tabs at the top, the list scrolls inside the panel, "Cancel / Add N games" pinned at the bottom; on the phone the suggestions notice is pinned under the tabs too.
- **Motion (ROM-75).** A tab switch uses the step-change token (200 ms fade + 12 px slide in tab order; Reduced = fade, Off = instant). Dialog open and close are unchanged.

### ADR-16: Game consoles (owned and wished), linked to games by platform
Board request [ROM-82](/ROM/issues/ROM-82). The board validated the design on Dec 1, 2026 (`design/consoles.html`, `console-detail.html`, `console-edit.html`, `consoles-phone.html`, and the "Consoles (ROM-82)" section of `design/README.md`). Target release 0.5.0, tickets under [ROM-83](/ROM/issues/ROM-83).
- **Storage.** A new `consoles` table in the same `games.db` (migration 3), described in "Data model (`consoles` table)". A separate table, not extra rows in `games`: consoles have no title, RAWG link, cover, rating or genres, and games have no condition, prices or accessories. Accessories are a JSON column, like `genres`: they are only read and written together with their console, so a child table would add joins for nothing. No photo for now (board decision), so no new files under `/data` and the existing manual backup of `data/` covers consoles.
- **Link with games.** Computed, never stored: a console and a game are linked when their `platform` strings are exactly equal. There is no compatibility map (board: PS4 games do not show on a PS5, Switch games do not show on a Switch 2). `gameCount` counts only Collection games (`owned`), so wishlist games do not count (same split as ADR-11). It is returned by the API because the grid and the sheet need it for every console; it is one `LEFT JOIN … GROUP BY` query. The game sheet's "Plays on your console" block is computed by the frontend from `GET /api/consoles?status=owned`, filtered on the game's platform, and is hidden for the PC group of ADR-12.
- **Platforms.** The Add/Edit console dialog offers the Home and Handheld groups of the ADR-12 list (`frontend/src/platformList.ts`): Sony and Nintendo. No PC group. Xbox and Sega were added in 0.12.0 (ADR-21). As in ADR-4, the backend stores `platform` as a plain string and does not check it against the list, and an Edit form keeps a stored value that is not in the list as "<value> (current)".
- **Money.** Prices are stored as integer **euro cents**, so sums in the statistics are exact. One app-wide currency, EUR (board decision): there is no currency column and no setting. The frontend formats every amount through one shared formatter (`Intl.NumberFormat` with `currency: 'EUR'`).
- **Owned and wished.** One `status` column, `owned` or `wishlist`. Switching the status keeps every field (nothing is deleted), so "I got it" is `PATCH { status: 'owned' }` and its Undo is the reverse `PATCH`. A wished console uses `estimatedValue` as its expected price.
- **Serial number.** Stored in clear text (self-hosted app, behind the optional login) and returned by `GET /api/consoles/:id` and the list, because the sheet needs it. The UI **hides it by default behind a "Show" button; "Copy" appears only once it is shown** (board decision, overrides the mockup). It is never shown on cards or in search. The backend never logs request bodies, so the serial is not logged.
- **Statistics.** Computed in the frontend from the consoles list, like the game statistics today (`statsModel`): owned and wished counts, total paid, total estimated value and the difference, games with and without a matching console, games per console and value per console. No statistics endpoint.
- **Frontend.** New route `/consoles` and a console sheet, a sidebar item between Collection and Wishlist, a 4th phone-bar tab, the Wishlist page's Games | Consoles switch, the game-sheet block and the Statistics section, as in the mockups. Dialogs reuse `Modal` and `ConfirmDelete`. No new animation: the ROM-81 motion rules apply, and the Display setting (Full / Reduced / Off) is respected.
- **Out of scope for 0.5.0.** Photos, Xbox, backward compatibility, per-console currency, import/export of consoles, linking a game to one particular console.
- **Deployment.** Nothing changes for the NAS: same single image, same volume, no new env variable. Migration 3 runs at startup and only adds a table. An older image started on a migrated database keeps working, because it ignores the new table.

### ADR-17: RAWG search in photo import, and link / fix the RAWG link of a game
Board request [ROM-92](/ROM/issues/ROM-92), target release 0.6.0. Mockups: [ROM-93](/ROM/issues/ROM-93), `design/rawg-link.html` and the "RAWG search & link" section of `design/README.md`. The Board approved the mockups as designed, with the decisions below, in a Board comment on [ROM-92](/ROM/issues/ROM-92) on Dec 2, 2026 at 13:12 UTC. An earlier version of this ADR claimed approval before that comment existed; that was corrected. Tickets under ROM-92.
- **One search dialog, two uses.** A single frontend `RawgSearch` component, used by the photo-import check step and by the game sheet. It calls the existing `GET /api/metadata/search` (30 requests/min, B3) with an explicit Search button, not search-as-you-type. When it is stacked over the photo-import dialog, Esc and the focus trap only affect the top dialog, and focus goes back to the button that opened it.
- **Photo import ("Search something else").** Frontend only, no API change. The action is on every row, including "No match" rows, and is hidden when the server has no `RAWG_API_KEY` (rows have no matches then). A pick applies at once, without confirmation, because the row is still a suggestion: it sets the row's `rawgId`, title (first option of the title list, earlier matches kept), cover and year, ticks the row and shows "Picked by you". Platform and status are kept. Adding still goes through `POST /api/games`, one row at a time. The photo is still never sent again or stored, and the ADR-15 limits are unchanged.
- **Inline candidates (variant B): rejected for 0.6.0.** Rows would be about twice as tall (up to 60 rows on a phone) and the title list plus the search dialog already cover the need.
- **Game sheet.** One action with two labels: "Link to RAWG" when `rawgId` is null, "Fix RAWG link" when it is set (the current RAWG game is tagged "Linked now" and cannot be picked). Hidden without a RAWG key, like "Refresh metadata".
- **Preview, then apply (two endpoints).**
  - `GET /api/metadata/games/:rawgId` → `{ rawgId, title, releaseDate, genres, description, coverUrl }` (`coverUrl` is the remote RAWG image, preview only, like search results). Read only; it feeds the before/after table, which needs genres and description that search results do not have. Same rules as the other `/api/metadata/*` routes: `503` without a key, `502`/`504` when RAWG fails, `404` when RAWG has no such game, and the same 30 requests/min limit.
  - `POST /api/games/:id/rawg-link` body `{ rawgId: integer >= 1, keepTitle?: boolean (default false) }`, `additionalProperties: false` → the updated `Game`. Chosen over a body on `refresh-metadata`: that route keeps its meaning (re-fetch the current link), and a new route is easier to test and to rate limit. Errors: `404` unknown game, `404` unknown RAWG game, `503` no key, `502`/`504` RAWG down or timeout, `429` over 30 requests/min.
- **What is replaced.** Only what the app already stores from RAWG: `rawgId`, `releaseDate`, `genres`, `description`, the cover, and `title` unless `keepTitle` is true. **Developer and publisher are not added** in 0.6.0 (they are not stored today; a later ticket can add columns). Never changed: `platform`, `status`, `rating`, `notes`, the console link (it is computed from `platform`, ADR-16) and `createdAt`. `updatedAt` changes.
- **Cover rules.** As ADR-3/B2: an uploaded cover (`coverSource: 'upload'`) is never replaced. A RAWG cover is replaced by the new game's cover. If the new cover cannot be downloaded while the RAWG game **changes**, the old RAWG cover is removed (it belongs to the wrong game) and the game has no cover; the link still succeeds. On a plain refresh (same `rawgId`) a failed download keeps the old cover, as today.
- **No partial update.** The handler fetches the RAWG details first; any RAWG error returns before anything is written. The database is then updated in one `repo.update` call. The preview and the apply each call RAWG: if RAWG data changed in between, the apply wins. That is acceptable.
- **Same RAWG game twice.** Allowed. The same game on two platforms is normal, so the backend never rejects a `rawgId` already used by another game. The frontend shows a non-blocking note ("Already in your collection as X on PS4") computed from the games it has already loaded. No API change.
- **No Undo** in 0.6.0 (it would need the old values stored). The confirmation step lists what will change and what never changes, and RAWG data can always be fetched again.
- **Motion.** No new animation type; the ROM-75/ROM-81 tokens and the Full / Reduced / Off setting apply.
- **Deployment.** Nothing changes for the NAS: same image, no migration, no new env variable.

### ADR-18: RAWG key settable from the app
Board request [ROM-140](/ROM/issues/ROM-140), target release 0.9.0. Backend and docs: [ROM-141](/ROM/issues/ROM-141).
- **Storage.** `<DATA_DIR>/rawg-key`, a plain text file holding only the key, mode `0600`, owned by `PUID:PGID`. Written atomically (temporary file in the same folder, flushed, then renamed). A file rather than a table: no migration, the secret stays out of `games.db`, and deleting one file resets it. It is not encrypted: any encryption key would have to sit next to it. It is outside `covers/` and the SPA folder, so no HTTP path serves it. An unreadable file is logged (error code only) and ignored, so the app still starts.
- **Precedence.** Saved key, then `RAWG_API_KEY`, then no key (metadata off). Saving or removing applies to the next request, without a restart. Requests already running may finish with the previous key.
- **Write-only.** The API returns only whether a key is configured, where it comes from and its last 4 characters. The key is never returned, never logged (Fastify's request log has no bodies) and never put in an error message.
- **Verified before storing.** `PUT` first makes one small RAWG request with the new key. RAWG answering 401/403 gives `400`; no answer or any other error gives `502`. Nothing is stored in either case. At startup the saved key is not checked again.
- **Access.** Behind the login like the rest of the API. With `APP_PASSWORD` unset, anyone who can reach the app can replace or remove the key (but never read it), as they can already edit the collection.
- **Backups.** A copy of `data/` now contains the key when one was saved from the app: backups must be protected like `.env`.
- **UI (Frontend ticket).** The Settings screen replaces the ROM-81 "Display settings" popover, and the + add menu (game or console) replaces the per-page add buttons.
- **Deployment.** Nothing changes for the NAS: same image, same volume, no migration, no new env variable. An older image ignores the file and uses `RAWG_API_KEY` only.

### ADR-19: IGDB for game covers and console logos
Board request [ROM-156](/ROM/issues/ROM-156), target release 0.10.0. Board decisions on that ticket: console images are **IGDB platform logos only**, and images come from a **manual pick on each sheet plus one batch action** for items without an image.
- **Scope: images only.** RAWG stays the source of search, metadata and RAWG links. IGDB never changes a game's title, platform, dates, genres, description, status, rating or notes, nor any console field other than its image. No hardware photos, no console photo upload.
- **Terms (checked on https://api-docs.igdb.com/ on Dec 5, 2026).** Free for non-commercial use under the Twitch Developer Service Agreement. The FAQ says local caching is allowed and preferred ("we prefer if you store and serve the data to your end users"). Attribution is only asked for commercial partnerships; we still show a short "Images from IGDB.com" line in the Settings IGDB section. Images removed from IGDB stay reachable for 30 days, so we always download and keep our own copy.
- **Image URLs.** `https://images.igdb.com/igdb/image/upload/t_{size}/{image_id}.{ext}`. The server always builds the URL itself from an `image_id` matching `^[a-z0-9]{1,64}$`: the client never sends a URL, so there is no SSRF. Stored copies: covers `t_cover_big_2x` (528×748 max) as `.jpg`; logos `t_720p` as `.png`, to keep transparency (changed in [ROM-157](/ROM/issues/ROM-157), Dec 5: IGDB serves `.png`, but `t_logo_med_2x` flattened the transparent logos sampled). Previews in the pick dialogs and the batch review load the remote `t_cover_big` / `t_logo_med` images directly, like RAWG thumbnails, so the ADR-6 CSP gets `https://images.igdb.com` in `img-src` only. Downloads reuse `CoverStore` (20 s timeout, 15 MiB cap, type check, atomic write) and land in `<DATA_DIR>/covers/`, served by the existing `/covers/*` route behind the login.
- **Credentials.** A Twitch application (Confidential client, the Twitch account needs 2FA) gives a Client ID and a Client Secret. Same rules as ADR-18:
  - Stored in `<DATA_DIR>/igdb-credentials`, JSON `{ "clientId", "clientSecret" }`, mode `0600`, written atomically, outside `covers/`, never served. An unreadable or malformed file is logged (error code only) and ignored.
  - Precedence: saved pair, then `IGDB_CLIENT_ID` + `IGDB_CLIENT_SECRET` (only when both are set), then none. Saving or removing applies to the next request, without a restart, and drops the cached token.
  - Write-only: the API returns `configured`, `source` and the last 4 characters of the **Client ID** as `hint`. The secret is never returned, logged or put in an error message, and the token is never logged either.
  - Checked before storing: `PUT` asks Twitch for a token with the new pair. Twitch answering 400/401/403 → `400`; no answer or another error → `502`. Nothing is stored in either case.
  - Without credentials the app behaves as today: `/api/igdb/*` and the IGDB pick routes answer `503 { error: "IGDB is not configured" }`, and the UI hides every IGDB action. IGDB works whether or not RAWG is configured.
- **Token.** `POST https://id.twitch.tv/oauth2/token?client_id=…&client_secret=…&grant_type=client_credentials`, kept in memory only, refreshed when less than 5 minutes remain (`expires_in`) or once after a `401` from IGDB (the call is retried once). Never written to disk.
- **Upstream limit.** One process-wide queue in front of every `api.igdb.com` call: at most 4 calls started per rolling second and at most 4 in flight (IGDB allows 4/s and 8 open). At most 100 calls wait; above that, `429 { error }` with `Retry-After: 2`. An IGDB `429` is retried once after 1 s, then reported as `429`. Each call has a 10 s timeout (`504`); IGDB down or another error → `502`. Image downloads from `images.igdb.com` do not go through this queue (they are not API calls) but the batch runs at most 2 at a time anyway.
- **Platform mapping.** `backend/src/igdbPlatforms.ts` maps each label of the ADR-12 list to an IGDB platform id: PS1 7, PS2 8, PS3 9, PS4 48, PS5 167, NES 18, SNES 19, Nintendo 64 4, GameCube 21, Wii 5, Wii U 41, Switch 130, Switch 2 508, PSP 38, PS Vita 46, Game Boy 33, Game Boy Color 22, Game Boy Advance 24, Nintendo DS 20, Nintendo 3DS 37, Steam 6 (PC). Emulation, Hack and any label not in the list have no mapping. Backend checks these ids against the IGDB `platforms` documentation; the board's first real use confirms them. A wrong id only weakens matching: searches fall back to no platform filter, and the batch then marks the match as uncertain.
- **Game covers.**
  - Search: `search "<q>"; fields name, first_release_date, platforms.abbreviation, platforms.name, cover.image_id; where cover != null [& platforms = (<id>)]; limit 12;`. With a mapped platform the filtered search runs first and, when it finds nothing, an unfiltered one follows.
  - Migration 4 widens the `cover_source` CHECK to `rawg`, `upload`, `igdb`. SQLite cannot alter a CHECK, so the migration rebuilds `games` (new table, copy every row with its id, drop, rename, recreate both indexes) in the migration's transaction, following SQLite's documented order. Forward-only; no row or file changes. An older image started on a migrated database still runs (it skips unknown migrations) and shows IGDB covers as plain covers.
  - **A cover the board picked is never replaced silently.** `refresh-metadata` and `rawg-link` treat `igdb` like `upload`: they never replace it, and the "cover download failed on relink" rule of ADR-17 does not remove it either. An upload replaces any cover (explicit action). A manual IGDB pick replaces any cover; the UI asks for confirmation when the current cover is an upload. Removing the cover (`DELETE /api/games/:id/cover`) sets it back to none, after which RAWG may fill it again as today.
- **Console logos.** Migration 4 also adds `consoles.image_url TEXT` and `consoles.image_source TEXT CHECK (image_source IS NULL OR image_source = 'igdb')` (plain `ADD COLUMN`). The logo candidates are the logo of the mapped IGDB platform and of each of its platform versions (`platforms` with `platform_logo.image_id`, `versions.name`, `versions.platform_logo.image_id`); for a label with no mapping, `q` searches platforms by name. Cards and the sheet show the logo with `object-fit: contain` on the current tile background and keep today's generated tile when there is none. Logos have varied shapes and transparency, so the Designer checks them on light and dark themes and may give the logo a neutral plate. Deleting a console deletes its logo file. The ADR-16 note "no new files under `/data`" no longer holds for consoles.
- **Batch fill (preview, then apply).** Driven by the frontend, one item at a time, so progress, cancel and "one failure does not stop the rest" need no server job and nothing survives a restart:
  1. The board picks the scope: games without a cover, consoles without a logo (counts shown). Items with any cover, including uploads, are never in the list.
  2. Find: for each item, `GET /api/games/:id/igdb-suggestion` or `GET /api/consoles/:id/igdb-suggestion`, at most 2 at a time, with a progress count and a Cancel button. A failed item is marked and the run goes on.
  3. Review, as in photo import: **confident** matches are ticked; **uncertain** ones are shown with up to 3 candidates and are **not ticked**; items without a match are listed. Nothing is written before Apply.
  4. Apply: each ticked item calls its pick route with `onlyIfEmpty: true`, at most 2 at a time, with progress. Summary: applied, skipped (an image appeared meanwhile → `409`), failed, no match. Leaving the screen stops the run; each item is either fully applied or untouched.
  - **Confident (games):** the game's platform has a mapping, and exactly one candidate on that platform has `titleSimilarity(game.title, candidate.title) >= 0.8` (the shared `importMatch.ts` function, independent of photo ranking). Anything else is uncertain. **Confident (consoles):** the console's platform has a mapping and that IGDB platform has its own logo; version logos are only candidates.
- **API (all behind the login, B4; JSON schemas with `additionalProperties: false`).**
  - `GET /api/health` gains `igdbEnabled: boolean`, following the credentials in force without a restart.
  - `GET /api/settings/igdb` → `{ configured: boolean, source: 'saved' | 'env' | 'none', hint: string | null }`. `PUT /api/settings/igdb` body `{ clientId, clientSecret }` (each trimmed, `^[A-Za-z0-9]{20,64}$`) → `200`, same shape; `400` malformed or rejected, `502` Twitch unreachable or other error, `429` over 10/min per IP. `DELETE /api/settings/igdb` → `200`, same shape, idempotent, never changes the env variables. All with `Cache-Control: no-store`.
  - `GET /api/igdb/games?q=&platform=` (`q` 1–100 chars, `platform` one of our labels, optional) → `{ results: [{ igdbId, title, year: number | null, platforms: string[], imageId, previewUrl }] }`, at most 12. `platforms` are IGDB abbreviations, for display only.
  - `GET /api/igdb/platform-logos?platform=&q=` → `{ results: [{ igdbPlatformId, name, version: string | null, imageId, previewUrl }] }`.
  - `GET /api/games/:id/igdb-suggestion` and `GET /api/consoles/:id/igdb-suggestion` → `{ candidates: [≤ 3, same shapes as above], confident: boolean }`. `404` unknown item.
  - `POST /api/games/:id/igdb-cover` body `{ imageId, onlyIfEmpty?: boolean = false }` → `Game` with `coverSource: 'igdb'`. `POST /api/consoles/:id/igdb-logo` same body → `Console` with `imageUrl` and `imageSource: 'igdb'`. `DELETE /api/consoles/:id/image` → `Console` with both null, idempotent. `409` when `onlyIfEmpty` and an image exists; `502`/`504` when the download fails (nothing changed); `404` unknown item. New file name on every pick; the previous file is deleted only after the DB update (as B2).
  - Rate limits per client IP (`rateLimitConfig()`): search and suggestion routes 240/min, pick routes 120/min. The upstream queue above is what really protects IGDB.
  - `Game.coverSource` becomes `'rawg' | 'upload' | 'igdb' | null`; `Console` gains `imageUrl: string | null` and `imageSource: 'igdb' | null`.
- **UI (Designer mockups first, then Frontend).** Settings: an IGDB section under the RAWG one (Client ID, Client Secret as a password field, Save / Remove, status with source and hint, a link to the README steps, "Images from IGDB.com", and the batch action). Game sheet: "Choose cover (IGDB)" opens a search dialog prefilled with the title and the game's platform, with candidate covers to pick from. Console sheet: "Choose logo (IGDB)" with the candidate logos. Console cards and sheet show the logo. The batch screen follows photo import's review pattern. Existing motion and Display rules apply; no new animation type.
- **Backups.** A copy of `data/` now also contains `igdb-credentials` when they were saved from the app: protect backups like `.env`.
- **Deployment.** Same single image, same volume, no new service. Two optional env variables, `IGDB_CLIENT_ID` and `IGDB_CLIENT_SECRET`, in `.env.example` and both compose files. Migration 4 runs at startup.

### ADR-20: Several models and editions of one console platform
Board request and decision [ROM-169](/ROM/issues/ROM-169) (accepted Dec 6, 2026, all recommended defaults), target release 0.11.0 alone. Full spec: [`docs/proposals/ADR-20-console-models.md`](docs/proposals/ADR-20-console-models.md); mockups: `design/console-models.html` ([ROM-170](/ROM/issues/ROM-170)).
- **One row per physical unit** (unchanged). New nullable `consoles.model`: a stable key into a model catalogue shipped in code (`backend/src/consoleModels.ts`, served by `GET /api/console-models`, maintained by PR, keys never removed or renamed). `edition` stays free text, shown as "Edition / colour". The GBA SP is a **model of Game Boy Advance**, not a platform.
- **Games keep the ADR-16 platform link.** No per-game unit.
- **Grid:** one card per unit, grouped under a platform header for the Platform sort, flat for other sorts. "Add another" prefills the Add dialog from a unit (not serial, purchase date, price, notes) and copies its logo to a new file.
- **Images:** still one IGDB logo per unit (ADR-19); the model's IGDB platform version is offered first (`matchesModel`) and drives batch confidence.
- **Migration 5:** `ALTER TABLE consoles ADD COLUMN model TEXT`, nothing else. Existing editions are never rewritten; a one-time "Match models" review suggests models (longest alias wins, single-model platforms, ambiguous rows unticked) and writes nothing before Apply.
- **Deployment:** same image, volume and env variables. Back up `data/` before upgrading (migration).

### ADR-21: Xbox and Sega platforms
Board request [ROM-179](/ROM/issues/ROM-179) (Dec 9, 2026), target release 0.12.0. Defaults chosen by the CTO; the board can correct them by comment.
- **Labels** (ADR-12, stored value = label), for games and consoles, in the existing groups. Home consoles: after Nintendo, `Xbox`, `Xbox 360`, `Xbox One`, `Xbox Series X|S`, then `Master System`, `Mega Drive`, `Mega-CD`, `32X`, `Saturn`, `Dreamcast`. Handheld consoles: `Game Gear` last. This lifts the "no Xbox for now" note of ADR-16. No grouping by maker: a native `<select>` of 23 Home entries stays usable; revisit if the board finds it long.
- **RAWG names** (frontend `platformNames.ts`, ADR-4): `Xbox Series S/X` → `Xbox Series X|S` (was `Xbox Series X`), `SEGA Master System` → `Master System`, `Genesis` → `Mega Drive`, `SEGA CD` → `Mega-CD`, `SEGA 32X` → `32X`, `SEGA Saturn` → `Saturn`; `Xbox`, `Xbox 360`, `Xbox One`, `Dreamcast`, `Game Gear` are already equal. Preselection still needs exactly one listed hit.
- **IGDB ids** (`backend/src/igdbPlatforms.ts`, ADR-19): Xbox 11, Xbox 360 12, Xbox One 49, Xbox Series X|S 169, Master System 64, Mega Drive 29, Mega-CD 78, 32X 30, Saturn 32, Dreamcast 23, Game Gear 35. The BE PR lists which ones it could verify without a credential. A wrong id only weakens matching.
- **Models** (ADR-20 catalogue): one entry set per new platform from public hardware references (e.g. Xbox 360 Original / S / E, Xbox One / One S / One X, Series X / S, Mega Drive Model 1 / 2 / 3, Saturn Model 1 / 2, Game Gear / Game Gear Micro). Keys are stored, so never renamed.
- **Photo import:** the `ocr` service gives a `platformHint` for Xbox words and for unambiguous Sega words (`Mega Drive`, `Sega Genesis`, `Master System`, `Mega-CD`/`Sega CD`, `32X`, `Sega Saturn`, `Dreamcast`, `Game Gear`). Bare "Genesis" and "Saturn" are title words, not hints. No other OCR work.
- **Existing data:** nothing is rewritten, no migration. Stored `Xbox`, `Xbox 360`, `Xbox One` become listed values and link to consoles of the same label (ADR-16). Other spellings (`Xbox Series X` from the old prefill, `Genesis`, ...) stay free values shown as "<value> (current)" until the user picks a label.
- **Deployment:** same image, volume and env variables.
- **Work:** BE [ROM-180](/ROM/issues/ROM-180) and FE [ROM-181](/ROM/issues/ROM-181) in parallel (different folders) → DO README [ROM-182](/ROM/issues/ROM-182) and QA `qa/` checks [ROM-183](/ROM/issues/ROM-183) → CTO cut `release/0.12.0` → QA regression pass → board yes on ROM-179.

### ADR-22 — Installable Atlas with a trusted-device read-only copy

The production Vite build generates a manifest and a Workbox service worker. It precaches public build files including the lazy statistics module, fonts and the console catalogue artwork. Navigation fallback is restricted to the SPA routes. No API responses, credentials or protected cover requests enter the service worker cache. Updates wait for a reload prompt or for existing clients to close.

The NAS remains authoritative. After the ADR-5 session check, the user can opt in per browser profile. Dexie commits the lists and reports together to IndexedDB, then stores resized thumbnails in small batches keyed by the immutable source URL. The size estimate covers the serialized records and image bytes. Device consent is a revocable local preference, never an authentication token. Clearing or signing out removes it before clearing IndexedDB so a late download cannot restore the copy.

Only a transport failure, timeout or unavailable gateway permits fallback. A denied session invalidates the copy. During offline browsing the API client allows only the session probe. The physical query runs against the saved data, virtual filters use the existing shelf model, and editing controls are unavailable. Startup, foreground, connectivity changes, successful mutations and manual sync refresh the device. While offline and visible, a periodic probe also detects the return of a NAS on an otherwise working network. There is no write queue or schema change on the server.

## Work plan (from [ROM-27](/ROM/issues/ROM-27))

Folder ownership, so nobody edits the same files at the same time: Backend Engineer = `backend/` and `ocr/` (ADR-15); Frontend Engineer = `frontend/`; DevOps Engineer = `Dockerfile`, both compose files, `.env.example`, `.dockerignore`, `.gitignore`, `README.md`, `scripts/`, `.github/workflows/`; Designer = `design/` (except `design/README.md` decisions); QA Engineer = test files and `docs/qa/`; CTO = `ARCHITECTURE.md`, `CONTRIBUTING.md`, `.github/pull_request_template.md`. Each engineer's tickets run in order. Every ticket is reviewed by the CTO before it is closed: it builds, its tests pass, the Docker image builds and the README is still accurate.

| Track | Tickets, in order |
|---|---|
| Backend | B1 genre filter + date validation → B2 cover upload/delete → B3 security headers + rate limits → B4 built-in login |
| Frontend | F0 restore the shell → F1 collection grid/list + "Now playing" → F2 filters/search/sort → F3 game detail → F4 add game (needs B2) → F5 edit game → F6 wishlist → F7 statistics → F8 empty/error/loading states + login screen (needs B4 and DS1) → F9 frontend tests + accessibility pass |
| Designer | DS1 login screen mockup |
| 0.4.0 photo import (ADR-15, ROM-68) | S1 spike [ROM-69](/ROM/issues/ROM-69) → board go (Dec 1, spines only) → DS mockups [ROM-70](/ROM/issues/ROM-70) → OCR service [ROM-71](/ROM/issues/ROM-71) → BE import API [ROM-72](/ROM/issues/ROM-72) → DO compose/CI/release/README [ROM-73](/ROM/issues/ROM-73) → FE screens [ROM-74](/ROM/issues/ROM-74) → release 0.4.0 + QA (real spine photos, RAWG end to end if a key is available). One owner active at a time (shared usage limit). |
| 0.5.0 consoles (ADR-16, ROM-82) | DS mockups [ROM-82](/ROM/issues/ROM-82) (board-approved Dec 1) → BE consoles API [ROM-84](/ROM/issues/ROM-84) → FE consoles screens [ROM-85](/ROM/issues/ROM-85) → CTO cut `release/0.5.0` [ROM-86](/ROM/issues/ROM-86) → QA [ROM-87](/ROM/issues/ROM-87) → board yes on [ROM-83](/ROM/issues/ROM-83). One owner active at a time. |
| 0.6.0 RAWG link (ADR-17, ROM-92) | DS mockups [ROM-93](/ROM/issues/ROM-93) (board-approved Dec 2, Board comment on ROM-92) → BE preview + link routes [ROM-94](/ROM/issues/ROM-94) → FE search dialog, photo-import action, link/fix + confirmation [ROM-95](/ROM/issues/ROM-95) → DO README → CTO cut `release/0.6.0` → QA → board yes on [ROM-92](/ROM/issues/ROM-92). One owner active at a time. |
| 0.10.0 IGDB images (ADR-19, ROM-156) | BE [ROM-157](/ROM/issues/ROM-157) and DS mockups [ROM-158](/ROM/issues/ROM-158) in parallel (different folders) → board approval of the mockups on ROM-156 → FE [ROM-159](/ROM/issues/ROM-159); DO README/compose [ROM-160](/ROM/issues/ROM-160) after BE → QA `qa/` checks with a fake IGDB [ROM-161](/ROM/issues/ROM-161) → CTO cut `release/0.10.0` → QA regression pass → board yes on ROM-156. |
| DevOps | D1 local check command → D1b run its Node steps in a container (ADR-10) → D3 README/compose/.env.example for the new features (needs B2, B3, B4) → D4 release check (needs everything) |

When D4 passes, the CTO reports to the CEO that the build is ready for the board to deploy. Nobody publishes images or deploys.
