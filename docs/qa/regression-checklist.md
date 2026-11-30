# Regression checklist

Run before every deploy. **A** = covered by automated tests (`scripts/check.sh`), **M** = check by hand.
Use throw-away data (temporary `DATA_DIR`, free port). Never use `data/` or its backups, and never stop the running container.

## 1. Automated (about 10 min)
- [ ] `scripts/check.sh` ends with "All checks passed" (backend and frontend typecheck + tests, frontend build, multi-arch build).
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

## 3. Flows (browser, mobile 390 px and desktop)
| Flow | What to check | Auto |
|---|---|---|
| Add game | Manual add works without RAWG; the new game appears in the list | A (API) |
| Edit game | Title, notes, rating, platform saved; other fields untouched | A (API) |
| Delete game | Confirmation shown; game gone; its uploaded cover file gone | A (API) |
| Status | owned / playing / completed / wishlist changes show up in the right place | A (API) |
| Rating | 1-10 in half stars, can be cleared, out-of-range refused | A |
| Filters and search | Platform, status, genre, rating, search and sort are in the URL; reload and back/forward restore them; chips remove filters | A (model) + M |
| Wishlist | Separate page; "out now" vs "not released"; moving to owned removes it | A (model, API) |
| Now playing | Only `playing` games, most recently updated first | A (model) |
| Statistics | Counts, completion %, average rating, platforms, genres, monthly chart; wishlist counted apart; empty collection OK | A (model) + M |
| Cover upload | JPG/PNG/WebP up to 5 MiB; other content refused; replaced file removed | A |
| Cover and refresh | A uploaded cover is NOT replaced by "refresh metadata"; a RAWG cover is | A |
| Platform drop-down | Fixed list (3 groups); a game with an old free-text value (e.g. "Amiga 500") shows that value, keeps it when other fields are edited, and it can be filtered | A (list, API) + M |
| RAWG disabled | No key: search and refresh say "disabled" (503), manual add/edit still work | A |
| Login | Wrong password 401; 5 attempts per minute then 429 with a visible countdown; right password sets an HttpOnly cookie; sign out; API and `/covers` refused without cookie; `/api/health` public | A |

## 4. Exploratory
- [ ] Mobile width 390 px: no horizontal scroll, filter sheet usable, tap targets large enough.
- [ ] Keyboard only: every control reachable, visible focus, dialogs trap focus and close with Esc.
- [ ] Light and dark theme: both readable; contrast and cover placeholders fine; compare with `design/`.
- [ ] Empty collection: friendly empty states on every page.
- [ ] Server down / slow network: error state with retry, no blank page.

## 5. Report
One report per release candidate in `docs/qa/`: commands run, result of each step (passed / failed / not run), bug tickets, verdict "OK to release" or "Not OK: <blockers>".
