# QA report ROM-115: regression pass on release/0.8.0

- Commit tested: **`a4e9c69`** (`a4e9c6937fe0f9170cec65598b6732fb7c6de212`, "ROM-112 Release 0.8.0").
- Change under test: ROM-114 / PR #78 (filter bar above the results, Minimum rating removed from the UI).
- Production image built from that commit (`docker build`, amd64), run with `docker run` and throw-away data; `/api/version` answers 0.8.0. RAWG disabled (no key), update check off, `OCR_URL=` empty. The real `data/` folder was not touched.
- A v0.7.0 image built the same way was used to tell new problems from old ones.
- Browsers: Chromium and WebKit from Playwright 1.65.1 (Docker). Scripts in `docs/qa/rom-115-scripts/`, screenshots in `docs/qa/screenshots-ROM-115/`.

## Verdict: **OK to release** `a4e9c69`

No blocker and no bug introduced by 0.8.0. One low, pre-existing layout problem: ROM-116.

## 1. `scripts/check.sh` on `a4e9c69`: "All checks passed"

| Step | Result |
|---|---|
| backend: npm ci, typecheck, tests | passed (13 files, 195 tests) |
| frontend: npm ci, typecheck, tests, build | passed (24 files, 221 tests) |
| ocr: tests (docker build --target test) | passed |
| docker: buildx build app, linux/amd64 + linux/arm64 | passed |
| docker: buildx build ocr, linux/amd64 + linux/arm64 | passed |

## 2. Production image, real backend

| Script | Chromium | WebKit | Covers |
|---|---|---|---|
| `flows.mjs` | 82/82 | 82/82 | load, three menus (results and counts, legacy platform value, genre case merge, wishlist not counted), combinations, search, chips, Clear all, live count, every sort, Asc/Desc, Grid/List and persistence, old `minRating` links, Wishlist (games and consoles), Consoles and its "N games" link, Statistics, Now playing |
| `ux.mjs` | 250/250 | 250/250 | keyboard (arrows with wrap, Home/End, Space, Enter, Esc to trigger, Tab and Shift+Tab, sort menu order buttons), no horizontal scroll and menus inside the screen at 390, 761, 860, 861, 1100, 1101, 1240 and 1280 px in light and dark, phone sheet (no rating control, badge count 5, search not counted, Esc returns focus), motion Full / Reduced / Off and the Display setting, API down with retry, slow network |
| `extra.mjs` | 25/25 | 25/25 | login (401, 429, HttpOnly cookie, old link while signed out is cleaned after login), empty collection, back/forward, unknown platform/genre from the URL, sheet focus trap, touch at 1024 and 1280 px (44 px options, tap outside closes) |
| `crud.mjs` (HTTP) | 9/9 | n/a | add, edit, rating 11 refused, cover upload, refresh with RAWG off 503, data and cover survive `docker restart`, delete removes the cover |

Run notes: `ux.mjs` expects a fresh collection from `seed-real.mjs`; `flows.mjs` one from `seed.mjs` (it also holds very long free-text values). The only console messages were the expected 401 (signed out) and the aborted request of the "API down" case.

Specific checks asked in the ticket:
- `/?minRating=8` (also `abc`, `99`, with other parameters, with `game=`, on `/wishlist#consoles`): opens without error, all other parameters and the hash kept, parameter dropped from the address, no API request carries it. Passed.
- `GET /api/games?minRating=8` still filters (3 games rated 8 or more); `minRating=99` answers 400. Passed.
- Phone 390 px: bottom sheet, no rating control, badge correct. Passed.
- No horizontal scroll at 390 and 1280 px, light and dark: passed with the fixed platform list and ordinary genre names. With very long free-text values see ROM-116.
- Display Full (fade and 4 px rise, 120 ms) / Reduced (fade, no movement) / Off (instant) on the menus: passed.

Visual comparison with `design/filters-search.html`: bar, triggers, chips and menus match.

## 3. Findings

| Id | Severity | New in 0.8.0? | Summary |
|---|---|---|---|
| ROM-116 | low | No (same on v0.7.0) | At 390 px a very long genre chip scrolls the page by 9 px; a very long legacy platform makes the filter sheet scroll by 18 px |

Observation, no ticket: at 761 px the top-bar search box is 145 px wide and its placeholder is cut to "Se" (same width on v0.7.0).

## 4. Test gaps closed in this ticket

- `filterBar.test.tsx`: Shift+Tab, closing when focus leaves, "Clear all" resetting the triggers, phone "Filters · N" button, menus of an empty collection.
- `oldLink.test.tsx` (new): the whole app opened on `?minRating=8` (address cleaned, never sent to the API) and the live result count. Before this, nothing tested the effect in `App.tsx`.
- `filterModel.test.ts` and `url.test.ts`: nothing important missing.
- Frontend after the additions, on `a4e9c69` plus these tests: typecheck passed, 25 files, 228 tests passed.

## Not run

- Real iPhone/iPad Safari (Playwright WebKit on Linux only; in particular "tap outside closes the menu" is not verified on iOS).
- Screen reader (the live region and accessible names were checked in the DOM only).
- `docker compose up` (the compose file is unchanged and sets a fixed container name; the same Dockerfile was run with `docker run`).
- arm64 runtime on the NAS (build only). Real RAWG and photo import (unchanged since 0.7.0).
