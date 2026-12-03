# QA report ROM-106: regression pass on release/0.7.0

- Commit tested: **`f08abaf`** (`f08abaff30153595686a829b97dde9ffc1316868`, "ROM-103 Release 0.7.0"), worktree on `origin/release/0.7.0`.
- Change under test: ROM-105 / PR #65 (From photo is the first tab of "Add a game").
- Production image built from that commit (`docker build`, host arch amd64), run with throw-away data in `/tmp/qa106/data-*`. A node stub stands in for the `ocr` service (`docs/qa/rom-106-scripts/ocr-stub.mjs`, 24 fake titles after 4 s). RAWG was never called (no key, or an obviously fake key).
- Browser: Chromium via Playwright 1.49.1 (Docker), scripts in `docs/qa/rom-106-scripts/`, screenshots in `docs/qa/screenshots-ROM-106/`.

## Verdict: **Not OK** for `f08abaf`

Blockers (both are deviations from the approved mockups / ADR-15 amendment, not data or flow failures):
1. [ROM-107](/ROM/issues/ROM-107): long photo list on desktop is not bounded to the viewport (header scrolls away, 44 px / 45 px strips of list visible above the tabs and below the footer); same strip effect at 390 px.
2. [ROM-108](/ROM/issues/ROM-108): at 390 px the third tab "Manual entry" is clipped ("Manu"), tabs are not the equal text-only tabs of the mockup.

Not a blocker (low): [ROM-109](/ROM/issues/ROM-109), arrow keys land in the search box; focus on open is the dialog, not the selected tab.

The CTO can waive 1 and 2 as cosmetic and ask for them in 0.7.1; I did not find any functional or data problem. Any fix commit needs a new QA verdict for its head commit.

## 1. `scripts/check.sh`

`scripts/check.sh` in a worktree on `f08abaf`: **"All checks passed."**

| Step | Result |
|---|---|
| backend: npm ci, typecheck, tests | passed (13 files, 195 tests) |
| frontend: npm ci, typecheck, tests, build | passed (23 files, 190 tests) |
| ocr: tests (docker build --target test) | passed |
| docker: buildx build app, linux/amd64 + linux/arm64 | passed |
| docker: buildx build ocr, linux/amd64 + linux/arm64 | passed (about 25 min under arm64 emulation) |

## 2. Smoke test of the production image (checklist section 2 and 3, HTTP)

| Check | Result |
|---|---|
| Container `healthy`, `/api/health` `{"ok":true,...}`, `/`, `/stats`, `/wishlist` answer 200 | passed |
| `/api/import/status`: `{"enabled":true}` with the ocr stub, `{"enabled":false}` with `OCR_URL=` | passed |
| Add / edit (status, rating 7, notes) / delete a game; rating 11 refused (400); rating must be an integer | passed |
| Cover upload PNG 200, non-image refused 415 | passed |
| RAWG disabled: metadata search 503, refresh 404 for a manual game; manual add works | passed |
| Data survives `docker restart` | passed |
| Login (APP_PASSWORD): API without cookie 401, `/api/health` public, 5 wrong passwords 401 then 429 on the 6th, right password 204 with HttpOnly cookie | passed |
| Cover not overwritten by a refresh, platform drop-down, filters in the URL, statistics | not run in the browser this time: no code of these areas changed in 0.7.0; covered by the automated suites (all green, section 1) |
| Backend: nothing changed since 0.6.0 (ROM-105 is frontend only) | not re-verified beyond the suites above |

## 3. ROM-105 behaviour (browser, production image)

| Requirement | Result |
|---|---|
| Opens on **From photo** (import on); "Add your first game" opens the dialog; no "Add from photo" button anywhere | passed |
| Wishlist page opens on Search RAWG; "Add “query”" opens Search RAWG with the query filled | passed |
| Import off: no photo tab, no disabled tab; opens on Manual when RAWG is off too (Search RAWG `aria-disabled`, as in 0.6) | passed |
| Import on, no RAWG key: From photo selected, Search RAWG `aria-disabled` and not selectable, one-line note shown | passed |
| Tab switch keeps analysis, results, ticks and edits (3 rows ticked + titles typed, away and back, same state) | passed |
| Spinner in the tab during analysis, then count badge (24), polite "24 suggestions are ready" line, never switches tab on its own | passed |
| Close (×, Esc) during analysis: no question, request aborted, a new analysis starts at once (no 429 "busy") | passed |
| Close on check step with ticked rows: "Discard 3 suggestions?", focus on "Keep checking", Keep returns to the list | passed |
| While adding: other tabs disabled, × hidden | passed (disabled tabs stay disabled on the Done step too; harmless) |
| Close on Done with the backdrop, Esc, × and the Close button: "Added 1 game" toast, list reloaded (total grows) | passed (4 of 4) |
| Phone `+` opens the dialog directly (no sheet) | passed |
| Tab switch motion: Full 200 ms `m-step-fwd` translate 12 px (back: -12 px); Reduced: same 200 ms fade, translate 0; Off: no animation | passed |
| ARIA tabs keys (ArrowRight/Left/Home/End) | **failed in practice**, see ROM-109 |

## 4. Visual pass

Combinations run: light and dark x 390 px and 1280 px (16 shots per combination in `/tmp`, key ones kept in `docs/qa/screenshots-ROM-106/`), upload, chosen, analysing, check (top, scrolled, end), Done, after close, Search RAWG and Manual tabs. Motion Full / Reduced / Off measured by script (section 3), not by eye. No horizontal page scroll at 390 px in any shot.

| Item | Desktop 1280 | 390 px |
|---|---|---|
| Tabs sticky | works, but stick 44 px below the viewport top, with list rows showing above them (ROM-107) | works, stick 15 px under the header, rows show in the gap (ROM-107) |
| Footer pinned with 24 rows | pinned, but 45 px of rows show below it; at the end of the list it floats 45 px above the edge (ROM-107) | pinned, 24 px strip of rows below it (ROM-107) |
| `.pi-notice` under the tabs | at the tabs' bottom edge (tabs 44-93, notice 94-143), correct; computed top 49 px as specified | correct (tabs 88-137, notice 138-209) |
| Title and × while scrolling | scroll away with the page (header top -754 after 800 px) so × is out of reach (ROM-107) | stay pinned |
| Three equal tabs | n/a | **no**: "Manual entry" clipped (ROM-108) |
| Light / dark contrast | readable, notice, badge and tabs fine in both themes | same |
| Not done | Slow network / server-down states of the dialog, and `design/` side-by-side at pixel level: not run (time); motion judged from computed animations only | |

## 5. Test gaps in `addTabs.test.ts` and `addGameTabs.test.tsx`

Both files are deterministic (fetch stubbed, no clock) and cover the main paths. Gaps I see, none added in this ticket:
- No test that arrow keys / Home / End move between tabs and that focus stays on the tab (it does not for Search RAWG, ROM-109). A jsdom test would have caught it.
- No test that focus is on the selected tab when the dialog opens.
- No test for Wishlist page → Search RAWG and "Add “query”" → Search RAWG with the query (App-level; I verified them in the browser). `addTabs.test.ts` only covers `firstTab`.
- No test for the import-status race (dialog opened before `/api/import/status` answered gets no photo tab and keeps it, ADR "set of tabs is fixed").
- Switching away from Manual entry drops what was typed there (the form is unmounted; its title is reset to the search query). The ADR only promises the photo state; add a test or keep the behaviour documented.
- Search RAWG: the query and the picked game survive a tab switch (verified in the browser), no test.
- Closing on the Done step is tested with Esc only; backdrop, × and button give the same result in the browser, no test.
- No test for "Stop" during adding with the new close rules, or that Esc is ignored while rows are being added.
- Layout (sticky tabs, pinned footer, `top: 49px`) cannot be tested in jsdom; a Playwright smoke test would be the way (the scripts here are a start: `matrix.mjs`).

## 6. Bugs

| Ticket | Severity | Owner | Title |
|---|---|---|---|
| [ROM-107](/ROM/issues/ROM-107) | medium | Frontend | Long photo list not bounded to the viewport on desktop, strips around tabs and footer |
| [ROM-108](/ROM/issues/ROM-108) | low-medium | Frontend | Third tab clipped at 390 px |
| [ROM-109](/ROM/issues/ROM-109) | low | Frontend | Arrow keys land in the search box, focus on open is not the selected tab |

## 7. Clean-up

Containers `qa106-*`, the `qa106-net` network, the image `games-collection:qa-0.7.0` and `/tmp/qa106` throw-away data were removed after the run. The user's `data/` folder and the running deployment were not touched.
