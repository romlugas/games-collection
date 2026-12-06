# Regression checklist

Run before every deploy. **A** = covered by automated tests (`scripts/check.sh`), **M** = check by hand.
Use throw-away data (temporary `DATA_DIR`, free port). Never use `data/` or its backups, and never stop the running container.

## 1. Automated (about 10 min)
- [ ] `scripts/check.sh` ends with "All checks passed" (backend and frontend typecheck + tests, frontend build, multi-arch build).
- [ ] `scripts/qa.sh` (browser regression suite, CONTRIBUTING.md) ends with "OK".
- [ ] Any bug fixed since the last release has a test.

## 2. Smoke test of the real image
```
docker build -t games-collection:qa-smoke .
mkdir /tmp/qa-data && chmod 777 /tmp/qa-data
docker run -d --name qa-smoke -p 18091:8080 -e DATA_DIR=/data -v /tmp/qa-data:/data games-collection:qa-smoke
```
Second container with `-e APP_PASSWORD=fake-qa-password` on another port for the login checks. Remove both containers, the image and the folders afterwards.
- [ ] Container becomes `healthy`; `/api/health` answers `{"ok":true,...}`; `/` and a client route (`/stats`) answer 200.
- [ ] Data survives `docker restart` (games and uploaded covers still there).

### Upgrade (when the release adds a database migration)
On a throw-away data folder created by the previous release, then copied (`rom-162-scripts/upgrade.mjs` is the 0.9.0 → 0.10.0 example).
- [ ] The migration runs once: every row, id and cover is kept, deleted ids are not reused, integrity and foreign keys are OK.
- [ ] The container is `healthy` after the upgrade and after a restart, with no error in the logs.

## 3. Flows (browser, mobile 390 px and desktop; layout is checked in section 4)
| Flow | What to check | Auto |
|---|---|---|
| + add menu | One **+** at the bottom right on every screen; Add game and Add console, from the Wishlist they add to the wishlist; Esc and outside click close it and focus returns to +; closing the dialog it opened returns focus too; follows Full / Reduced / Off; no other add buttons except in empty states (`rom-145-scripts/menu.mjs`, `create.mjs`) | A (component) + M |
| Add game | From the + menu, manual add works without RAWG; the new game appears in the list | A (API) |
| Add a game dialog | From photo, Search RAWG and Manual entry share one width and tab position; only the photo check list is wider; tabs stay put while scrolling; space under the last button, phone included (`rom-119-scripts/dialog.mjs`) | A (classes) + M |
| Edit game | Title, notes, rating, platform saved; other fields untouched | A (API) |
| Delete game | Confirmation shown; game gone; its uploaded cover file gone | A (API) |
| Status | owned / playing / completed / wishlist changes show up in the right place | A (API) |
| Rating | 1-10 in half stars, can be cleared, out-of-range refused | A |
| Filters and search | Filter bar menus (Status multi, Platform single, Genre multi) with counts; platform, status, genre, search and sort are in the URL; reload and back/forward restore them; chips and "Clear all" remove filters; result count is announced; an old `?minRating=` link opens and the parameter is dropped; no rating filter in bar or phone sheet; menus follow Full / Reduced / Off | A (model, bar, old link) + M |
| Settings | `/settings` from the sidebar button and from More → Settings on a phone; Theme (System / Light / Dark) and Animations apply at once and survive reload (`rom-145-scripts/settings.mjs`) | A (component) + M |
| RAWG key | Save and remove apply without restart or reload; invalid or malformed key refused and nothing saved; a saved key wins over `RAWG_API_KEY`, removing it falls back; only the last 4 characters are shown; server down, 500 and 429 give a readable message | A (API, component) + M |
| Wishlist | Separate page; "out now" vs "not released"; moving to owned removes it | A (model, API) |
| Now playing | Only `playing` games, most recently updated first | A (model) |
| Statistics | Counts, completion %, average rating, platforms, genres, monthly chart; wishlist counted apart; empty collection OK | A (model) + M |
| Cover upload | JPG/PNG/WebP up to 5 MiB; other content refused; replaced file removed | A |
| Cover and refresh | A uploaded cover is NOT replaced by "refresh metadata"; a RAWG cover is | A |
| Platform drop-down | Fixed list (3 groups); a game with an old free-text value (e.g. "Amiga 500") shows that value, keeps it when other fields are edited, and it can be filtered | A (list, API) + M |
| RAWG disabled | No key: search and refresh say "disabled" (503), manual add/edit still work | A |
| IGDB credentials | Settings card: save and remove apply without restart or reload; refused, malformed or unreachable pair saves nothing; a saved pair wins over `IGDB_CLIENT_ID` / `IGDB_CLIENT_SECRET`, removing it falls back; the secret is never shown | A (API, component, `qa` igdb) |
| IGDB disabled | No pair, or only one variable: no IGDB action on any page or dialog, IGDB routes 503, the rest works (`rom-162-scripts/p2.mjs`) | A (API, `qa` igdb) + M |
| IGDB covers | Choose cover: search, pick; an uploaded cover asks first; a failure changes nothing; Refresh metadata and Fix RAWG link keep an IGDB cover | A (API, `qa` igdb) |
| Console logos | Choose and Remove logo; same plate in light and dark on cards, console sheet, wishlist, game sheet and edit dialog | A (`qa` igdb) + M |
| Find missing images | Only items without an image; uncertain matches not ticked; nothing saved before review; never overwrites; cancel and stop; one failure does not stop the run; summary and retry | A (component, `qa` igdb) + M |
| IGDB keyboard and phone | Pickers, confirmation, batch and "Stop saving?": focus trap, Esc, focus returns; search buttons at least 44x44 px at 320 and 390 px (`rom-162-scripts/measure.mjs`) | M |
| Login | Wrong password 401; 5 attempts per minute then 429 with a visible countdown; right password sets an HttpOnly cookie; sign out; API and `/covers` refused without cookie; `/api/health` public | A |

### RAWG key security (real image, when settings, login or file serving change)
`WT=<worktree> docs/qa/rom-145-scripts/rawg-security.sh` (image name is set in the script). Use fake keys only.
- [ ] With `APP_PASSWORD` set, `GET`, `PUT`, `DELETE /api/settings/rawg` are refused without a valid cookie.
- [ ] No response returns the key; `data/rawg-key` is mode 0600 and no path serves it; the key is not in the container logs.

### IGDB credentials security (real image, when settings, login, file serving or CSP change)
`node docs/qa/rom-162-scripts/security.mjs` (image name is set in the script). Use fake values and `qa/fake-upstreams.mjs` only.
- [ ] With `APP_PASSWORD` set, `GET`, `PUT`, `DELETE /api/settings/igdb` and `/api/igdb/*` are refused without a valid cookie.
- [ ] No response returns the secret or the token; `data/igdb-credentials` is mode 0600 and no path serves it; neither is in the container logs.
- [ ] The CSP allows `https://images.igdb.com` in `img-src` only.

## 4. Visual check (real browser, mandatory)
Run against the production image (section 2), never only `vite dev`. Playwright in Docker is fine: `mcr.microsoft.com/playwright` with `--network host`; `docs/qa/visual-check.mjs` is a starting script (it needs a collection with a manual game, a RAWG-linked game and a wishlist game; create them over the API with fake data).
Screens: the **+ menu** (closed and open), **Settings**, **Add game** (opened from +; Search RAWG tab and Manual entry tab), **Edit** opened from the detail page (a RAWG-linked game and a manual game), **Detail page**, **Wishlist**, and the **Delete confirmation** (from the detail page and from the Edit dialog).
Each screen at **390 px and 1280 px**, in **light and dark** theme (every combination; scroll the dialog to the bottom and take a second shot). Take the + menu and Settings at both widths and themes too (`design/` has no mockup of them yet). With a fake IGDB, also the Settings IGDB card, cover picker, logo picker and Find missing images (compare with `design/igdb-*.html`). Compare with `design/edit-game.html`, `add-game.html`, `game-detail.html`, `wishlist.html`.
"Correct" means:
- [ ] The dialog looks like a dialog: opaque surface with a header, a visible scrim behind it, inputs/selects/textarea with borders and padding, labels above fields, even spacing between fields. Nothing looks like raw browser defaults.
- [ ] Status is a segmented control (pill buttons, the selected one highlighted), with no bare `<fieldset>` border or legend.
- [ ] Rating is the half-star control: five stars on ONE line (partly filled for half steps), the value ("7/10" or "Not rated"), visible bordered −/+ stepper buttons and "Clear". No wrapped star, no large empty area around it.
- [ ] Genres input is full width, with chips inside; the cover picker (drop zone + "Choose image", hint) is complete; the RAWG box (RAWG-linked game) shows its info icon and Refresh button where the mockup does.
- [ ] Delete game / Cancel / Save changes are all fully visible (scroll the dialog if needed), have a gap between them, do not overlap the page behind or the mobile bottom nav, and Save is disabled until something changes.
- [ ] Delete confirmation is a centred dialog over a scrim (it is not inline in the page), Cancel and Delete are separate buttons with a gap, text is readable.
- [ ] Detail page: two columns on desktop (cover + Edit/Delete on the left, content on the right), single column on mobile; status segmented control and rating row on one tidy line.
- [ ] Wishlist: no horizontal scroll at 390 px; header controls and rows fit inside the screen, and the + button covers no control.
- [ ] No page has horizontal scroll at 390 px (`document.documentElement.scrollWidth <= innerWidth`).
- [ ] Very long free text without spaces (platform, genre, RAWG title) does not widen a page or dialog (`rom-135-scripts/widen.mjs`, `picked.mjs`, `detail.mjs`).
- [ ] Photo check list at 320 px with Verdana as the font: no sideways scroll (`rom-135-scripts/verdana.mjs`).
- [ ] Both themes: text contrast readable, no light-on-light or dark-on-dark.
- [ ] Primary buttons are at least 4.5:1 at rest and on hover, in light, dark and system theme, including those below the fold of a dialog (scroll to them; `docs/qa/rom-124-scripts/extra.mjs`).
Attach or list the screenshots in the report. Any deviation from the mockup is a finding; say which screen, width and theme.

## 5. Exploratory
- [ ] Mobile width 390 px: no horizontal scroll, filter sheet usable, tap targets large enough.
- [ ] Keyboard only: every control reachable, visible focus, dialogs trap focus and close with Esc.
- [ ] Add a game, Tab **and Shift+Tab** on every tab and on the photo check list: the focused control is never behind the tabs, the sticky notice or the footer (`rom-122-scripts/walk.mjs`, `notice.mjs`).
- [ ] Photo upload: both buttons open the file picker, by pointer and keyboard (`rom-122-scripts/picker.mjs`).
- [ ] Light and dark theme: both readable; contrast and cover placeholders fine; compare with `design/`.
- [ ] Empty collection: friendly empty states on every page.
- [ ] Server down / slow network: error state with retry, no blank page.

## 6. Report
One report per release candidate in `docs/qa/`: commands run, result of each step (passed / failed / not run), bug tickets, verdict "OK to release" or "Not OK: <blockers>".
