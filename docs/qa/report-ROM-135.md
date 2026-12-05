# QA report: ROM-135, release 0.8.1

- **Tested commit:** `14625427d9782b1c83654addae165d77da5a6c2d` (`release/0.8.1`, "ROM-134 Release 0.8.1")
- **Date:** 2026-12-05
- **Verdict:** **OK to release** for `1462542`. No regression found. Three low-severity layout defects with very long free text, all present on 0.8.0.

## Results

| Step | Result |
|---|---|
| `scripts/check.sh` in a worktree on the commit | **Passed**, all 10 steps, exit 0: backend typecheck and 195 tests (13 files); frontend typecheck, 259 tests (25 files) and build; ocr tests; multi-arch app and ocr builds (amd64 + arm64) |
| Check builder after the run (ROM-133) | **Passed**: `buildx_buildkit_games-collection-check-11775327980` is `Exited` |
| `scripts/check.sh --prune --dry-run` | **Passed**: exit 0, nothing of an existing worktree listed. The real `--prune` was **not run** |
| Production compose stack built from the commit, temporary data, fake `APP_PASSWORD`, RAWG off, real ocr (`prod.mjs`, 1280 and 390 px) | **Passed** (details below) |
| ROM-130 with Verdana | **Passed** (numbers below) |
| Add a game: frame, sideways scroll, keyboard, tabs, file picker | **Passed**, except the unbroken-title case (ROM-137, also on 0.8.0) |
| Contrast and forced colours | **Passed** |
| Long filter chips (ROM-116) | **Passed** |
| Real browsers other than Chromium, real phone, real Windows high contrast, NAS hardware, arm64 run of the image | **Not run** |

A second check builder (`...-35076405870`) was running before and after this pass. Its checkout id is the removed ROM-130
worktree, whose `check.sh` predates ROM-133. It was left alone; `--prune` would remove it.

## Production smoke test

`/api/version` = 0.8.1; 401 without cookie on games, version and covers, `/api/health` public; wrong password refused,
login sets an HttpOnly cookie, sign out gives 401; 401 then 429 on repeated wrong passwords.
At both widths: manual add; Search RAWG tab disabled with an explanation (no key); photo import through the real ocr
(3 rows, 3 added); Collection; edit; status and rating; cover upload and serving; refresh metadata 503; delete
confirmation (Cancel keeps, Delete removes the game and its cover file); filter chips from the URL, kept on reload;
desktop Platform menu and phone sheet write the URL; Wishlist (moving to owned removes the item); add a console;
Statistics; no page error and no sideways scroll.
Back after a section change restores the filter. 8 games and an uploaded cover survive `restart app`.
Error-level log lines: only the two expected "Metadata lookup disabled" 503s; the ocr log has `ConnectionResetError`
tracebacks around app restarts (seen before, ROM-124).
Empty collection, Wishlist, Consoles and Statistics, API unreachable ("Can't reach the server", Try again recovers)
and a 3 s slow API (busy state): passed, light and dark, 390 and 1280 px.

Search RAWG with results was covered with a faked RAWG on the same image. No real RAWG call was made.

## ROM-130: photo check list with Verdana

Real Verdana (Windows font files) confirmed as the rendering font. 10 rows, long titles, one 86-character word, a typed
175-character title, all rows selected and one platform applied. Dialog body `scrollWidth - clientWidth`, and the
smallest horizontal room around a focus ring over 145 Tab / Shift+Tab stops (negative = clipped):

| Width | `1462542` scroll | `1462542` ring room | `e73c71e` (before ROM-130) scroll | `e73c71e` ring room |
|---|---|---|---|---|
| 320 | **0** | **16 px** | 8 | -11 px (clipped) |
| 360 | **0** | **16 px** | 0 | 16 px |
| 375 | **0** | **16 px** | 0 | 16 px |
| 390 | **0** | **16 px** | 0 | 16 px |

Same numbers on `1462542` with `--font: Verdana` and with `font-family: Verdana` forced on every element. The old build
reproduces the overflow, so the measurement does detect it.

## Add a game

- Frame: at 1280 px, From photo, Search RAWG (empty, results, picked) and Manual entry are 560 px with the tab bar at the
  same height, also with the photo badge; the check list is 1080 px.
- Sideways scroll at 320, 360, 375, 390 and 1280 px: 0 in every state with ordinary and long spaced titles.
  `rom-119-scripts/dialog.mjs` 1665/1665; `rom-122-scripts/tabs.mjs` 64/64 (with Verdana and with the container font).
- Keyboard: `notice.mjs` no fully covered control at 320x568, 375x667, 768x600, 1280x600 (both fonts); `walk.mjs`
  (7 states, same sizes) nothing hidden, focus never leaves the dialog. Notes is partly cut going forward (51 of 90 px
  at 375, 29 px on the picked game at 768 and 1280), as already recorded in ROM-122.
- `picker.mjs` 16/16; arrows, Esc and focus return, add from Manual and Search, slow and failing search
  (`behaviour.mjs`): as expected.

## Contrast and forced colours

Themes light, dark, system on a light and a dark OS, and the theme opposite to the OS; 1280 and 390 px. No value below 4.5:1.

| Element | Light (rest / hover) | Dark (rest / hover) |
|---|---|---|
| Primary buttons in dialogs (manual add, RAWG add, Analyse photo, Add N games, Save changes) | 6.47 / 8.31 | 7.40 / 9.28 |
| Danger button of the delete confirmation | 5.52 | 7.20 |
| Error toast | 5.52 | 7.20 |

System theme on a dark OS gives the dark values. Forced colours (emulated; light, dark and system): the five primary
buttons use `HighlightText` on `Highlight` at rest and on hover, with a solid 2 px `Highlight` focus ring.

## Long filter chips

320 and 390 px, light and dark; 90-character genre with and without spaces, 60-character platform without spaces: chips
wrap inside the screen, page and filter sheet do not scroll sideways. (The platform case was measured with an empty
result list, because the game card itself overflows: ROM-136.)

## Defects (all low, all identical or near-identical on `v0.8.0`, none blocking)

| Ticket | Summary |
|---|---|
| ROM-136 | A very long platform name without spaces widens the phone Collection (497 px at 390) and Wishlist (638 px) pages |
| ROM-137 | A picked RAWG result with a long unbroken title makes the Add a game dialog scroll sideways |
| ROM-138 | A very long genre is not wrapped on the game sheet and is cut off on the phone |

## Test gaps

- Nothing in CI measures layout, focus position or rendered colours. ROM-116 (chip wrap), ROM-130 (grid tracks),
  ROM-121/128 (scroll padding under the notice) and ROM-132 (forced colours) are guarded only by the browser scripts.
  A small Playwright job would cover them; that needs a ticket allowing the dependency.
- `scripts/check.sh --prune` (ROM-133) has no automated test; it deletes Docker volumes, so a test with a fake `docker`
  on `PATH` would be worth a DevOps ticket.
- No test was added in this pass: the release branch only takes this docs-only change.
