# QA report ROM-119: "Add a game" frame on all tabs (PR #83)

- Commit tested: **`aa5a07b`** (`aa5a07b2820a8c8cfbff019afba1eb42ff1ce239`, branch `fix/rom-117-add-game-layout`), detached checkout. Compared with `develop` `11a3426`.
- Date: 2026-12-04.

## Verdict: **OK to merge** `aa5a07b`, with two checks not run locally (Docker)

No blocker and no regression found. **Not run:** `scripts/check.sh` and the smoke test of the production image. The Docker daemon was unreachable (Docker Desktop not running on the host). Run the image smoke test before the next release.

## 1. Checks

| Step | Result |
|---|---|
| `scripts/check.sh` | **not run**: stops at "docker: preflight" (`Docker daemon is not reachable`) |
| GitHub CI `check` on `aa5a07b` (run 47404696680, mirrors `check.sh`) | passed: backend and frontend typecheck and tests, frontend build, ocr tests (64), multi-arch builds of app and ocr |
| Local, Node 24.22.3 (not the Node 22 image) | backend typecheck, 195/195 tests, build; frontend typecheck, 229/229 tests, build: passed |
| Production image: start, `/api/health`, open the dialog | **not run** (no Docker). CI builds the image but does not start it |
| Substitute: built backend + built SPA, `NODE_ENV=production`, temporary `DATA_DIR` | passed: starts, `/api/health` ok in four configurations, dialog opens, games added from Manual entry and Search RAWG at 1280 and 375 |

The PR changes only frontend CSS, `AddGame.tsx`, a test and the CHANGELOG; no Docker or backend file.

## 2. Dialog layout: 3709/3709 checks passed

Headless Chromium 159 (Playwright 1.65.1), real backend, RAWG and ocr faked inside the server process (no outbound call). Photo import on/off x RAWG on/off; widths 1280x800, 1280x560, 761, 760, 730, 701, 700, 390x844, 375x667, 320x568; dark theme at 1280 and 375. States: photo upload, chosen, check, adding; search empty, no match, results, picked; manual, manual with errors; the other tabs after the photo check list. The adding step was reached with RAWG on only.

- Same width, left edge and tab bar position on every tab (560 px on desktop, tab bar 74 px from the dialog top, 73 px at 700 and below). Body padding `0 20px`, tab host `padding-top: 16px`.
- Tab bar does not move when the content is scrolled to the end.
- Search RAWG and Manual entry: 20 px panel bottom padding; at least 19 px under the last control, phone included.
- Photo check list and adding step widen (1080 px at 1280, 698 px at 730); other tabs return to 560 px.
- 700 px and below: full-height sheet. 701 to 760 px: a 560 px dialog, 90% high, on all tabs (as From photo already did on `develop`).
- No page-level horizontal scroll, no result row overflowing, no console error.
- Results at 560 px: usable. Rows are 518 px wide (718 before); long titles and platform lists wrap and stay readable (`screenshots-ROM-119/results-before-1280.png`, `results-after-1280.png`).

## 3. Behaviour

- Arrows, Home, End on the tab list; Esc closes and focus returns to "Add game"; focus stays inside the dialog over 30 Tab + 30 Shift+Tab: passed.
- Slow search, then request failure: "Searching…", then the error state; width unchanged: passed.

## 4. Findings (none blocking)

| Ticket | Severity | From PR #83? | Summary |
|---|---|---|---|
| ROM-120 | medium | No | Light theme: primary button text 2.92:1 |
| ROM-121 | low | No | Shift+Tab hides focus under the tabs; 19 px sideways scroll on photo upload; tab labels collide at 375 and overlap at 320 |

Observation, no ticket: on desktop the dialog height still follows the content, so it changes between tabs (accepted in ROM-118).

## 5. Test gaps (not blocking)

- The new Vitest test covers class names with photo import and RAWG on only. Missing: photo off (two tabs), RAWG off, and the picked-game step of Search RAWG (the old code treated it separately).
- jsdom does no layout: bottom padding, sticky tabs and widths are only covered by `rom-119-scripts/dialog.mjs`, which is not part of `check.sh` or CI.

## 6. Not run

- WebKit / Firefox (system libraries missing on this host), real iPhone or iPad (safe-area inset, on-screen keyboard).
- Empty-collection and login passes outside the dialog: not touched by this PR.

## Reproduce

Build `backend/` and `frontend/`, then `docs/qa/rom-119-scripts/start.sh <repo> <port> <photo on|off> <rawg on|off>` once per configuration and
`BASES=on-on=http://127.0.0.1:8701,on-off=...,off-on=...,off-off=... PW_FROM=<package.json next to playwright> node docs/qa/rom-119-scripts/dialog.mjs`.
