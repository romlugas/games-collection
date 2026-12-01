# QA report ROM-77: regression pass on `release/0.4.0` (468d872)

Commit tested: `468d872d405a024972a85c786ff339203c6aef8d` (release PR #35 into `main`).

## Verdict: OK to release, with three checks NOT run (listed below)

No bug found in what I ran. I did not run the browser pass, real spine photos, or the 390 px / light / dark review of the new screens. The board should decide whether those are needed before tagging.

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

## NOT run
- **Real spine photos**: I have none and did not source any. No per-photo accuracy report, no check of low-confidence rows coming unticked on real input.
- **Browser pass** of the new screens (upload, analysis, validation) at 390 / 1280 px, light and dark, the "These are suggestions. Check every row before adding." notice, only ticked rows added, and the 0.2.1 / 0.3.0 regression flows by hand. Only the API and static-markup tests cover these.
- Real 12 MP photo timing on the NAS.
