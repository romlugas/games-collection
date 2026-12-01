# QA report ROM-77: regression pass on `release/0.4.0` (468d872, final verdict for 92cd672)

Commit tested: `468d872d405a024972a85c786ff339203c6aef8d` (release PR #35 into `main`).

## Verdict: OK to release (head `92cd672`)

`92cd672` differs from `468d872` only by this report (docs), so the results below apply to it. No blocking bug found. Real-photo accuracy is modest (details below) but the feature presents results as suggestions, only ticked rows are added, and this is not a release gate. Five non-blocking observations are listed at the end. Items 1 to 3 from the CTO's review (real photos, browser pass, timing) were added in the last section, "Second pass".

## scripts/check.sh: all steps passed
backend npm ci, typecheck, tests (151), frontend npm ci, typecheck, tests (104), build, `ocr` tests (`docker build --target test`), multi-arch buildx of app and ocr (linux/amd64 + linux/arm64): passed. A first run failed on the ocr buildx step because its builder was removed while I had a second run in parallel ("no builder ... found"); the second, clean run passed everything.

## Test gaps in the new code (from reading the test names; no new tests added)
- Backend `import` route: covered (413 by size and by Content-Length, 415 by magic bytes, wrong field 400, 429 with Retry-After then recovery, 503 ocr down/failing, 504 slow, abort on client disconnect, status cache, 60-row cap, concurrency 3, RAWG budget, preselected).
- `ocr/`: server and text logic tests plus a smoke test. Not read in depth.
- Frontend: model (limits, preselection, ownership, apply-to-all, validation) and static markup are covered. **Not covered by any test:** object URL revoke, abort on cancel/unmount, the add queue (no DOM in the test setup). Not checked by hand either (no browser pass).

## Smoke test of the production images (built locally from this commit, not pushed; throw-away data in /tmp, project `gcqa77s`, port 18477, deleted afterwards)
- Full stack: both containers healthy; version 0.4.0. `ocr`: read-only root, user 10001, memory 1 GiB, 1 CPU, cap_drop ALL, no-new-privileges, no published port, only on the `internal` network (outbound connection fails: "Network is unreachable"). Passed.
- `GET /api/import/status` = `{"enabled":true}`; login on, no session: 401 on status and on photo; with a session 200. Passed.
- Without ocr: `ocr` stopped, status stays `true` for up to the 60 s cache, then `{"enabled":false}`; `OCR_URL=` empty: `{"enabled":false}`, photo returns 503, `/api/games` still works. `ocr` started again: `enabled:true` within 3 s. Passed.
- Limits: 16 MiB file: 413. Text renamed `.jpg`: 415. Two simultaneous analyses: one 200, one 429 with `Retry-After: 10`. Passed.
- Privacy: after analyses the data folder only holds `games.db*`; `docker diff` of both containers is empty; the ocr `/tmp` is empty; no base64 or JPEG markers in the logs. Passed. Note: the ocr log has one `ConnectionResetError` traceback (client closed the connection, around the stop/start test). Harmless, no image data, but noisy.
- Timing: one 12 MP synthetic JPEG (6 spines, text drawn by me) at `cpus: 1`: 2.8 s through the app. The 6 titles were read correctly, confidences 0.96 to 0.999. This is NOT a real photo: real spines (curved, glare, small print) will be slower and less accurate. No DS218+ figure.
- End-to-end RAWG: `RAWG_API_KEY` was available in my environment (passed through the shell, never written to a file or logged; it does not appear in the app log). All 6 rows got 3 matches, cover URLs and `preselected: true`; 5.2 s total. Passed.

## Second pass (real photos, browser, timing). Replaces the old "NOT run" list.

Setup: same production images as above (built from 468d872, docs-only difference to 92cd672), `cpus: 1`, `mem_limit: 1g`, RAWG on (key from the environment, never written down), throw-away data in /tmp. The 10 spike photos (Wikimedia Commons, freely licensed) were downloaded with `spike/ocr/download.py` into /tmp, not committed. Photos were sent to `POST /api/import/photo` (field `file`).

### 1. Real spine photos (6 photos with spines; 4 fronts-only photos are out of scope)
Ground truth from `spike/ocr/manifest.json` (87 labelled spines in these 6). "Text read" = a detected text is a fuzzy match (ratio >= 0.6) of a labelled title. "Correct" = the first RAWG suggestion is the right game, judged by me by hand (a different edition counted as wrong, listed separately as "near"). Ticked = row preselected by the app.

| Photo | Spines in truth | Rows | Text read | Correct suggestions | Ticked (right / near / wrong) | Time |
|---|---|---|---|---|---|---|
| x360-spines | 8 | 9 | 7 | 3 (Dance Central, Blue Dragon, Halo 3: ODST) | 4 (3 / 0 / 1: "Undercover (itch)") | 5.2 s |
| fifa-spines | 1 | 2 | 1 | 1 (unticked) | 1 (0 / 0 / 1: "Sports") | 6.2 s |
| ffxiii-spines | 1 | 2 | 1 | 1 | 1 (1 / 0 / 0) | 2.2 s |
| madden-mixed | 1 | 8 | 1 | 1 | 2 (1 / 0 / 1: "Sports") | 4.2 s |
| ps3-shelf | 72 | 60 | 54 | 18 | 27 (17 / 3 / 7) | 20.6 s |
| nhl-mixed | 4 | 12 | 4 | 0 (NHL 16-19 all matched "NHL 15") | 2 (0 / 0 / 2: "Ignite", "Sports") | 4.9 s |
| **Total** | **87** | **93** | **68 (78 %)** | **24 (28 %)** | **37: 22 right (59 %), 3 near, 12 wrong** | 2.2 to 20.6 s |

- Compared with the spike's 69 % spine figure: reading the spine text is in the same range (78 % with my fuzzy rule, which is not the same metric as the spike's). Turning text into the right RAWG game is much lower (28 % first suggestion), mainly because the text often loses spaces and RAWG search returns look-alikes.
- Unticked rows were mostly the wrong or uncertain ones. Of the 33 unticked rows in ps3-shelf, about 2 were actually right (e.g. "DRAKES DECEPTION" matched Uncharted 3: Drake's Deception) and about 31 wrong or empty. So the ticking is conservative: 59 % of ticked rows are right, while only about 6 % of unticked rows are.
- Wrong ticked rows are the risk. The word "SPORTS" (EA Sports logo on spines) was read and ticked as RAWG game "Sports" in 3 of 6 photos. Other wrong ticked rows: "Darksouls Klon" for Dark Souls, "Brotherhood (itch)", ".HEADSPACE" for Dead Space, "Resident Evil (2002)" for Resident Evil 5. The user must check each row, as the notice says.
- Duplicates: one spine read twice, e.g. madden-mixed gives "MADDEN NFL11", "MADDENNE", "MADDEN11" (the last two unticked, same game).
- The 4 fronts-only photos (not spines, not supported) were not scored. One (famicom-stack) still returned a ticked row ("MOBROS" matched RoBros): fronts are unsupported and the UI says so.
- Accuracy is not a release gate.

### 2. Browser pass (Chromium headless, Playwright 1.65 run from the official Docker image because the host lacks browser libraries; Playwright lives in /tmp only, nothing added to the repo; screenshots in /tmp/qa77-shots, not committed)
Passed, 390 and 1280 px, light and dark (4 combinations), x360 photo:
- Collection, "Add games" sheet (390) / "Add from photo" button (1280), upload, photo chosen, analysing, validation screens all render. No horizontal scroll in any of them.
- Wording: the upload screen says "Photograph a shelf of game spines" and "Spines upright, side by side. Box fronts are not supported."; the validation screen shows "These are suggestions. Check every row before adding." and "Unsure match" rows start unticked (4 of 9 ticked).
- Only ticked rows are added: after "Select none" and ticking one row, a click on "Add 1 game" without a platform did not add (row marked "Choose a platform"); with PS3 chosen it added exactly that game (collection went 1 to 2), none of the other 8 rows.
- Cancel: during analysis it returns to the upload step, no game added, "Cancel" on the upload step closes the dialog. Closing the validation screen with X opens "Discard these suggestions?", and "keep" returns to the rows.
- The 429 state was seen for real: "Another analysis is running ... Try again in 4:58" disabled button with a countdown (see observation 3).
- Version badge "v0.4.0" shown in the sidebar.
- Short regression (1280, light): add (via photo), edit (note saved), delete with confirm dialog (Esc keeps the game, confirm deletes), filters in the URL (`?status=owned`, `?q=dance` found the game), statistics page (shows "Stats need a few more games" with 2 games), empty search result. All passed. I did not re-run the full 0.2.1 / 0.3.0 visual checklist at every size and theme beyond this.

### 3. Timing (`cpus: 1`, my host, RAWG on)
Real photos: 2.2 s to 6.2 s for 1 to 9 spines (0.9 to 2.3 MiB files), 20.6 s for a 72-spine shelf (0.5 MiB). The earlier synthetic 12 MP image took 2.8 s without RAWG. This is my host, not a DS218+. The NAS figure stays an estimate: the DS218+ has a slower 2-core Celeron, so expect roughly 2 to 4 times these times (my guess, not measured): a few seconds for a small photo, about a minute for a crowded shelf, within the 60 s abort only for small or medium photos. A crowded shelf on the NAS could hit the 60 s limit (504, the UI shows a retry message); the board should test one real photo on the NAS.

### Observations (non-blocking, none filed as blockers)
1. The word "SPORTS" is read from EA Sports spines and ticked as RAWG game "Sports" (3 of 6 photos). Suggest ignoring generic one-word titles or not preselecting single-word matches. Owner: Backend.
2. The platform list (ADR-12) has no Xbox 360 / Xbox entry, but a photo of Xbox 360 spines is the only way I could test; the user must pick a different platform. Pre-existing design, ADR-12.
3. The rate limit is 10 photos per 10 minutes per client, held in memory. During this pass the limit was reached after 10 photos (including mine); the UI countdown showed "4:58", which comes from the limiter, correct but long for a user who only tried a few photos. Not a bug.
4. Aborting an analysis in the browser does not free the server slot immediately: the next "Analyse" gets the 429 "Another analysis is running" until the first one ends (up to ~20 s for a crowded shelf). By design (one slot), noted for the user experience.
5. The `ocr` log still shows the `ConnectionResetError` traceback when a client disconnects (noisy, harmless, to go to the backlog as the CTO said).

Privacy re-checked after all of these analyses: nothing but `games.db*` and an empty `covers/` in the data folder, empty `docker diff` for both containers, no base64 / JPEG data in the logs of `app` and `ocr`.
