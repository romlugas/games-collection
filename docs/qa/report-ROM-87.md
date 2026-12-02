# QA report ROM-87: regression pass on `release/0.5.0` (consoles)

Commit tested: `9dfb8aa47b8c6e808a7efa43dad41e89f0ffc989` (release PR #45 into `main`).

## Verdict: OK to release (head `9dfb8aa`)

No blocking bug found. Six non-blocking observations are listed at the end. Any new non-docs commit on the release branch needs a new verdict.

## scripts/check.sh: all steps passed
backend npm ci, typecheck, tests (183, 12 files), frontend npm ci, typecheck, tests (156, 19 files), build, `ocr` tests, multi-arch buildx of app and ocr (linux/amd64 + linux/arm64): passed (log "All checks passed").

## Test gaps
Backend `backend/test/consoles.test.ts` already covers: migration 3 on a v2 database keeps games, defaults and full shape, every field, partial PATCH, null clearing, filters and sort, 404/400, validation table (POST and PATCH), boundaries, exact-platform "N games" count (owned, playing, completed only), delete/edit leave games alone, 401 without a session. Frontend has `consoleModel`, `consoleUi` (static markup), `wishlistModel`, `motion` tests. Not covered by any automated test (no DOM in the frontend test setup): "I got it" + Undo, serial Show/Copy behaviour, Wishlist Games|Consoles switch, motion levels in the browser. I checked those by hand (below). No tests added.

## Smoke test of the production image
Images built locally from the tested commit (`gcqa87:050`) and from tag `v0.4.0` (`gcqa87:040`), throw-away data in /tmp, ports 18487-18489, all containers and networks removed afterwards. No real `data/` touched.

- **Upgrade 0.4.0 -> 0.5.0:** a 0.4.0 container created 5 games (owned, completed, wishlist, playing, PC) in a temp folder and was stopped; the 0.5.0 image started on the same folder: version 0.5.0, 5 games kept, `/api/consoles` empty (migration 3 ran, no error in the log). Passed, twice (login off and login on, from a copy of the same 0.4.0 folder).
- **Consoles API:** create owned (all fields, accessories) and wishlist; status owned <-> wishlist keeps fields; PATCH null clears serial/edition; 404 unknown id (GET, PATCH, DELETE, second DELETE). Validation 400 with readable messages: missing platform, blank platform, status `playing`, 2024-02-31, negative price, unknown condition, accessory quantity 0. Passed.
- **"N games" counts:** a PS5 console counts only the owned PS5 game; the wishlist PS5 game and the PS4 game are not counted; a PS4 console counts the PS4 game. A game with platform `PS5` does not count towards a console with platform `PlayStation 5` (exact match, by design). Passed.
- **Delete console leaves games:** confirm text "Your 1 PlayStation 5 game stays in your collection"; Esc keeps the console; confirm deletes it; games 6 -> 6. Passed.
- **Login:** `APP_PASSWORD` set: `/api/consoles`, `/api/games`, `/api/version` 401 without a session, `/api/health` 200, create and delete console 401; login 200 with right password; wrong password 401 x3 then 429; password not in the app log. Login off: everything open. Passed.
- **0.4.0 regression (API):** cover upload 200 and served as image/png, a text file sent as a cover 415, metadata refresh with RAWG disabled 503 and `/api/health` `metadataEnabled:false`, filters (`q`, `status`), photo import: with the unchanged `ocr` image on an internal network `/api/import/status` `{"enabled":true}` and a tiny PNG gives `{"candidates":[]}` 200; with `OCR_URL=` empty import is disabled. `ocr/`, `backend/src/ocr.ts`, `routes/import.ts`, `Dockerfile` and `docker-compose.yml` are unchanged since v0.4.0 (git diff empty), so the full photo accuracy pass of ROM-77 still applies; I did not repeat it with real photos.
- **Compose files:** `docker compose config -q` valid for `docker-compose.yml` and `docker-compose.portainer.yml`. I did not run the real compose project on the repo folder (fixed container names, would collide with a user's stack); I ran the same images with equivalent settings by hand (read-only ocr, cap_drop ALL, no-new-privileges, 1 GiB, 1 CPU, internal network).

## Browser pass (Chromium via Playwright 1.65 in the official Docker image; script `docs/qa/browser-pass-ROM-87.mjs`; a few screenshots in `docs/qa/screenshots-ROM-87/`)
- Views: Collection, Consoles, Wishlist (Games and Consoles tabs), Statistics, console sheet, game sheet at 390 and 1280 px, light and dark. **No horizontal scroll in any of them**, no JS error or console error in the whole run.
- Display setting Full / Reduced / Off: all views rendered at 390 light and 1280 dark for each level (via `localStorage gc.motion`). I did not measure the animations themselves; screenshots only.
- Add console dialog: empty submit shows "Choose a platform"; price `-5` shows "Enter an amount like 449 or 449,99"; `120,50` accepted; quick-add "Controller" works; owned console added (totals grew from 479.99 to 600.49); wishlist console added with the "Add to wishlist" button.
- Serial: hidden as bullets, text absent from the page until "Show"; "Copy serial number" only exists while shown (clipboard held the exact value); "Hide" removes Copy again. 390 and 1280.
- "I got it" on a wished console moves it to Consoles, shows a toast with "Add details" and "Undo". Undo returned it to the wishlist (API confirms, no purchase date). "Add details" opens the edit dialog with focus on the purchase date.
- Wishlist: Games | Consoles tabs with counts; a wished PS4 console says "1 game of yours already run on it". Nav counts follow the data.
- Game sheet "Plays on your console": shows the owned PS5 console with its condition. Statistics has the Consoles section (owned count, wishlist count, paid, value).
- Empty states: "No consoles on your wishlist" renders and is aligned.

## Not run
- Keyboard-only pass through every new screen (only the focus after "Add details" and Esc on dialogs were checked).
- Slow network / server down for the new Consoles screens.
- Real photo import after the upgrade (see above), real NAS (DS218+) behaviour.
- The reference mockups in `design/` were not compared pixel by pixel; screenshots were read by eye.

## Observations (non-blocking, no ticket filed)
1. 400 message for a bad condition ends with a stray separator: `body/condition must be one of: new, like-new, good, worn, faulty, ` (the `null` entry in the enum list is printed as empty). Cosmetic, owner Backend.
2. On the game sheet, the console chip's 64 px logo tile wraps "PlayStation 5" as "PlaySta / tion 5" (see `light-1280-full-game-sheet.png`). Cosmetic, owner Frontend.
3. The console dialog's platform list is the fixed list (no PC, no Xbox), but the API accepts any platform text. A console with a platform outside the list can exist only via the API; fine for the UI, noted.
4. Exact platform match means games stored with an older long name (e.g. `PlayStation 5`) are not counted for a console created from the dropdown (`PS5`). By design (ADR-16); worth one line in the release notes if the user's 0.4.0 data contains long names (I could not tell: I never read the real data).
5. `docker-compose.portainer.yml` (line 13) and README (lines 249, 302) still use `0.4.0` in the pin-a-version examples. Harmless examples; DevOps/CTO may bump them.
6. An unknown property in a console POST body is silently dropped (201), consistent with the game routes.

## Bugs found
None blocking, no tickets created.
