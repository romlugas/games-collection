# QA report ROM-106 (re-test): regression pass on release/0.7.0 at `c670a59`

- Commit tested: **`c670a59`** (`c670a59`, "ROM-109 Add a game tabs: keep focus on the tablist, focus selected tab on open (#70) (#72)"), a detached worktree on `origin/release/0.7.0`.
- Changes since the first pass (`f08abaf`, report `report-ROM-106.md`): ROM-107 fix `db9d3a4`, ROM-108 fix `af12592`, ROM-109 fix `c670a59`, plus docs only (#67, #71). Only `frontend/src/add.css` and `frontend/src/components/AddGame.tsx` changed in product code.
- Production image built from the commit (`docker build`, amd64), throw-away data in `/tmp/qa106b`. A node stub stands in for the `ocr` service (24 fake titles after 4 s). The only RAWG key used was an obviously fake string; with it the app sent a metadata request that RAWG answered 401 (no real key, no real data).
- Browser: Chromium via Playwright 1.49.1 in Docker, scripts in `docs/qa/rom-106-scripts/`, key screenshots in `docs/qa/screenshots-ROM-106-c670a59/`.

## Verdict: **OK to release** for `c670a59`

ROM-107, ROM-108 and ROM-109 are fixed and verified. No new bug found. Observations (not blockers) are in section 5.

## 1. `scripts/check.sh`

`scripts/check.sh` in a worktree on `c670a59`: **"All checks passed."** (exit 0)

| Step | Result |
|---|---|
| backend: npm ci, typecheck, tests | passed (13 files, 195 tests) |
| frontend: npm ci, typecheck, tests, build | passed (23 files, 190 tests) |
| ocr: tests (docker build --target test) | passed |
| docker: buildx build app, linux/amd64 + linux/arm64 | passed |
| docker: buildx build ocr, linux/amd64 + linux/arm64 | passed |

## 2. Smoke test of the production image (HTTP)

| Check | Result |
|---|---|
| Container healthy, `/api/health` ok, `/`, `/stats`, `/wishlist` 200 | passed |
| `/api/import/status`: enabled with the ocr stub, `enabled:false` with `OCR_URL=` | passed |
| Add / edit (status playing, rating 7) / delete; rating 11 and 7.5 refused (400) | passed |
| Cover upload PNG 200, text file refused 415 | passed |
| RAWG disabled: metadata search 503 | passed |
| Data survives `docker restart` | passed |
| Login (`APP_PASSWORD`): API without cookie 401, `/api/health` public, 5 wrong passwords 401 and the 6th 429, right password 204 with HttpOnly SameSite=Strict cookie | passed |
| Cover not overwritten by refresh, platform drop-down, filters in URL, statistics | not run in the browser: no code in these areas changed since 0.6.0; covered by the green automated suites |

## 3. Re-verification of the three bugs

| Bug | Result |
|---|---|
| ROM-107 long list bounded to the viewport | **fixed.** 24 rows, header, tabs and footer stay put and only `.modal-body` scrolls (scrollHeight 3416, clientHeight 735). Desktop 1280x900: header 46-119, tabs 119-168, notice directly under the tabs (168-217), footer 785-854, same positions at scroll 0, 800 and at the end. 390x844: header 0-73, tabs 73-122, notice 122-193, footer 771-844 (full width), same at every scroll. No list rows show above the tabs or below the footer. Light and dark. |
| ROM-108 "Manual entry" clipped at 390 px | **fixed.** Three equal tabs, 113 px each at 390 and 89 px at 320, no clipped label, no horizontal page scroll (light and dark). |
| ROM-109 keyboard on the tabs | **fixed.** Focus on open is the selected tab (`tab-photo`) in Full, Reduced and Off motion. ArrowRight selects Search RAWG and focus stays on `tab-search`, End goes to `tab-manual`, Home to `tab-photo`. |

Motion (computed animations on the tab panel): Full `m-step-fwd` 200 ms translate 12 px (back: -12 px), Reduced the same 200 ms fade with translate 0, Off no animation. The matrix run covered light and dark at 390 and 1280 px; motion Full, Reduced and Off were measured by script and not by eye.

## 4. Rest of the Add game flow (browser, production image)

All passed: opens on **From photo**; "Add your first game" opens the dialog; no "Add from photo" button; Wishlist opens on Search RAWG; "Add “query”" opens Search RAWG with the query filled; import off gives no photo tab and opens on Manual (RAWG off too); import on without RAWG gives From photo selected, Search RAWG `aria-disabled`, one-line note, a click on the disabled tab does not switch; spinner then badge (24), "24 suggestions are ready", never switches tab on its own; ticks and edits kept across tab switches; close during analysis (×, Esc) aborts with no question and a new analysis starts at once; close on the check step asks "Discard 3 suggestions?" with focus on "Keep checking"; while adding, other tabs disabled and × hidden; closing on Done with the backdrop, the Close button, × and Esc each gives the "Added 1 game" toast and reloads the list (4 of 4); phone + opens the dialog directly. The search query is kept across tab switches.

One run of `close.mjs` timed out (15 s wait for the analysis while `check.sh` was loading the machine); the rerun passed all steps.

## 5. Observations and test gaps (none is a blocker, no ticket)

- Manual entry: the title typed by hand is replaced by the Search RAWG query ("mario") after switching to another tab and back. The spec only promises that the photo state is kept; if "Manual keeps what I typed" is wanted, the Frontend Engineer should decide. Not filed as a bug.
- The tab buttons have a doubled text content ("From photoFrom photo") in `textContent`, probably a visually hidden duplicate for the badge; harmless, only visible to scripts.
- Disabled tabs stay disabled on the Done step (harmless).
- The three fixes came without tests: nothing covers arrow keys / Home / End and focus on open (ROM-109), and layout cannot be covered in jsdom (a Playwright smoke suite would; `docs/qa/rom-106-scripts/` is a start). Still open from the first report: Wishlist / "Add “query”" tab selection, the import-status race, backdrop / × / button close on Done, Esc while adding.
- Not run: slow network and server-down states of the dialog; pixel comparison with `design/`.
