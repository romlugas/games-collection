# QA report: ROM-162, release 0.10.0

- **Tested commit:** `305d0d7baa0217633be8fbfce9a7dccbfe1fc23e` (`release/0.10.0`, "ROM-156 Release 0.10.0", PR #118)
- **Date:** 2026-12-05
- **Verdict:** **OK to release** for `305d0d7`. No blocker. Two low-severity UI bugs.

Three phases: ROM-163 (checks, image, upgrade, credentials security), ROM-164 (browser), ROM-165 (report).
All runs used the production image, `qa/fake-upstreams.mjs` for Twitch, IGDB, the image host and RAWG, fake
credentials and throw-away data.

## Results

| Step | Result |
|---|---|
| CI on PR #118, [run 47557828963](https://github.com/romlugas/games-collection/actions/runs/47557828963), head `305d0d7` (re-read in phase 3) | **Passed**: backend typecheck and 276 tests (17 files); frontend typecheck, 318 tests (29 files) and build; ocr tests (64); app and ocr multi-arch builds (amd64 + arm64) |
| `scripts/check.sh` locally | **Not run**: `ci.yml` runs the same steps on the same commit |
| `docker build` of the production image | **Passed** |
| `scripts/qa.sh` (browser regression suite, not in CI) | **Passed**, 713/713 (`igdb` suite 155/155). A first run was cut off by an agent authentication failure; this is a full rerun |
| Upgrade of a 0.9.0 data folder (`upgrade.mjs`) | **Passed**, all checks |
| IGDB credentials security on the image (`security.mjs`) | **Passed**, all checks |
| CSP header | **Passed**: `https://images.igdb.com` added to `img-src` only (`/`, `/settings`, `/api/health`) |
| README, CHANGELOG, `.env.example`, both compose files against the behaviour seen | **Passed** |
| Browser additions (`p2.mjs`) | **Passed**, 159/159 |
| Measurements (`measure.mjs`) | **Failed**, 5/8: ROM-166 and ROM-167, output below |
| Screenshots against `design/igdb-*.html`, 390 and 1280 px, light and dark | **Passed** except ROM-166 |
| `docker compose build && docker compose up -d` of the full stack with the real ocr service | **Not run** (`ocr/` tests and build are in CI; the browser checks used fake upstreams) |
| Real IGDB and Twitch | **Not run**: no real credential is used in QA |
| Visual check of checklist section 4 by hand (non-IGDB dialogs) | **Not run** as a separate pass; `scripts/qa.sh` overflow checks ran |
| Real phone, screen reader, browsers other than Chromium, NAS hardware, arm64 run of the image | **Not run** |

## Upgrade 0.9.0 to 0.10.0

Seed: games with a RAWG cover and uploaded covers, a wishlist game, consoles, a deleted last game.

- Migration 4 ran once. Integrity and foreign keys OK; every game and console row, id, cover (same bytes), platform list
  and the AUTOINCREMENT counter kept; the new console image columns are null; the deleted id is not reused.
- Container `healthy` after the upgrade and after a restart; no error in the logs.
- IGDB save, suggestion, cover pick and console logo work on the upgraded data; refresh keeps a 0.9.0 upload.
- For information: 0.9.0 started on the migrated data still answers `GET /api/games`. Nothing else was tried, so this
  does not show that a rollback is safe.

## IGDB credentials (ROM-157)

With a fake `APP_PASSWORD`, on the real image:

- Unauthenticated `GET`, `PUT`, `DELETE /api/settings/igdb`, including encoded and case variants, never reach the API; a
  forged cookie is refused; nothing is saved. Some `GET` variants (`/API/settings/igdb`) answer 200 with the SPA page.
- Rejected, unreachable, malformed and empty pairs are not saved and not echoed; a rejected pair leaves the saved one.
- `data/igdb-credentials` has mode 0600; 36 requests never returned it (some answer 200 with the SPA page). `PUT` is rate
  limited. Secrets, token and password are absent from the container logs (trace level included) and from all responses.
- Saved pair survives a restart and wins over the environment; removing it falls back to `IGDB_CLIENT_ID` /
  `IGDB_CLIENT_SECRET` without restart.
- No credentials, only one variable or empty strings: `igdbEnabled` false, IGDB routes 503, add, edit and delete work.
- A damaged credentials file: the app starts with IGDB off and logs a warning (`code: MALFORMED`).

## Browser (ROM-159)

- `qa/checks/igdb.mjs` (in `scripts/qa.sh`): Settings card, cover picker and the confirmation before replacing an upload,
  console logos, batch fill, refresh metadata and RAWG relink keep an IGDB cover.
- `p2.mjs`: keyboard only (cover, confirmation, logo, batch, stacked picker, "Stop saving?": focus, trap, Esc, return);
  logos on cards, sheet, wishlist, game sheet and edit dialog at 390 and 1280 px with the same plate in both themes;
  batch cancel and stop while searching and saving; picker with the API down and a slow save (both simulated in the
  browser); relink and refresh in the UI; no IGDB action without credentials on 9 pages and the edit dialog; empty
  collection and nothing-missing state; the fake secret is not in the app log.

## Bugs

Both were filed during phase 2; no further ticket is needed.

| Ticket | Severity | Finding |
|---|---|---|
| ROM-166 | Low | **"Choose logo (IGDB)" search button is 18x44 px on phones.** Steps: configure IGDB, open a console sheet, Choose logo (IGDB) at 390 or 320 px. Expected: at least 44x44 px, 48 px column as in `design/igdb-logos.html`. Actual: 18 px wide; the button and Enter still work. [Screenshot](screenshots-ROM-162/logopicker-390-light.png). |
| ROM-167 | Low | **"Replace the game data?" sheet shows content under its footer on phones.** Steps: 390x844, open a RAWG-linked game, Fix RAWG link, search, pick another result. Expected: footer at the bottom of the sheet. Actual: it ends 16 px higher and the "Genres" chips show below the buttons. Probably older than 0.10.0; not run on 0.9.0. [Screenshot](screenshots-ROM-162/relink-390-dark.png). |

Failing command (the runner `bash ROM-162-qa-logs/p2-measure.sh`, outside git, runs `measure.mjs`):

```
FAIL [p2] logo picker 320: search button at least 44x44 px -> 18x44
FAIL [p2] logo picker 390: search button at least 44x44 px -> 18x44
FAIL [p2] relink 390: footer reaches the bottom of the sheet -> {"cls":"pi-foot","footBottom":828,"dialogBottom":844}
FAILED: 5/8 checks passed in 8 s.
```

## Test gaps worth filing

| Priority | Gap |
|---|---|
| Medium | `scripts/qa.sh` is not in CI: the browser checks only run when someone starts them. |
| Medium | `qa/checks/igdb.mjs` lacks the `p2.mjs` checks: keyboard and focus in the pickers and batch, logos on every placement and theme, batch stop, API down and slow save, no IGDB action on every page. |
| Low | No check of 44x44 px touch targets in the IGDB dialogs (ROM-166 passed the 713 checks) or of sticky footers on phone sheets (ROM-167). |
| Low | The upgrade of a previous release's data folder is a one-off script; CI only has the unit test of migration 4. |
| Low | Nothing verifies the fake upstreams against the real Twitch and IGDB answers. A manual try with a real key after deploy would cover it. |

## Scripts and logs

Scripts: [`rom-162-scripts/`](rom-162-scripts/README.md). Logs and all screenshots, outside git:
`games-collection-wt/ROM-162-qa-logs/` (`qa.log`, `upgrade.log`, `security.log`, `p2.log`, `p2-measure.log`, `p2-shots/`).
