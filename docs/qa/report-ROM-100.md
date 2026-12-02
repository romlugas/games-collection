# QA report ROM-100: regression pass of `release/0.6.0` @ `446ada6`

Verdict: **OK to release** `446ada6`. One non-blocking docs finding (version pins still say 0.5.0).

## 1. `scripts/check.sh` on 446ada6
All 10 steps passed (second run): backend npm ci, typecheck, tests (195), frontend npm ci, typecheck, tests (174), build, ocr tests, multi-arch build of the app image and of the ocr image (linux/amd64 + linux/arm64).
The first run failed only at the last step ("no builder ... found": the buildx builder was removed while the run was cut off by an interrupted session). Nothing in the code; a full re-run was green.

## 2. Test gaps (read, not changed)
Backend `backend/test/rawgLink.test.ts` covers: 503 without key, preview, link replacing the title, `keepTitle`, relink with failed cover download (old RAWG cover removed, link saved), relink to a game without image, same rawgId with failed download (old cover kept), uploaded cover kept, RAWG failure/404 leaves the row unchanged, body validation.
Frontend `rawgLinkUi.test.tsx` / `rawgLinkModel.test.ts` cover the dialog, photo-import entry point (every row incl. "No match"), hidden without key, Fix vs Link label, duplicate note, keepTitle, failed preview/apply.
Small gaps, none blocking: no backend test for a 429 from RAWG on `rawg-link` (504 is tested); the "console link and dates unchanged" claim is asserted only for platform/status/rating/notes/createdAt in the backend test.

## 3. Smoke test of the production image (built from 446ada6, throw-away data in /tmp, removed afterwards)
Two containers, `OCR_URL` empty, ports 18601 (real RAWG key passed through the environment, never written to a file) and 18602 (no key).
- **With key, over HTTP (real RAWG):** hand-added game linked (title replaced, cover downloaded, platform/status/rating/notes kept); relinked to another game (old cover replaced, title kept with `keepTitle: true`); uploaded cover kept across two relinks; unknown RAWG id -> 404 and nothing changed. Passed.
- **Without key:** `rawg-link` and `/api/metadata/games/:id` return 503; the sheet shows no "Link to RAWG" / "Fix RAWG link" and the Metadata line says "Not linked · RAWG search is off on this server". Passed.
- **Browser (Playwright 1.65.1, Chromium), phone 390 px light and desktop 1280 px dark:** "Link to RAWG" opens the search with results, a pick opens the before/after confirmation (Title "Keep my title", Cover, Release date, Genres, Description, "Not changed: platform, status, rating, notes, console link and dates added", Cancel/Replace). No horizontal scroll, layout correct in both views. Passed.
- **Not run:** photo import "Search something else" against the real build, because the OCR service was not started (single container). It is covered by `rawgLinkUi.test.tsx` only. Also not run in the browser: confirm-and-apply click, RAWG down/429 in the real UI, keyboard-only, slow network.

## 4. Docs and compose
- `docker-compose.yml`, `docker-compose.portainer.yml`, `Dockerfile` unchanged vs `main`; `docker compose config` valid for both (with a copy of `.env.example` / fake `IMAGE` and `OCR_IMAGE`, removed afterwards).
- README sections 13 and 14 match the UI wording seen above (Search something else, Link to RAWG / Fix RAWG link, Keep my title, needs `RAWG_API_KEY`).
- **Finding (non-blocking, DevOps / docs):** README lines 251, 304, 305, 347 and the comment in `docker-compose.portainer.yml:13` still use `0.5.0` as the version example while the app is 0.6.0 (ROM-90 bumped them for 0.5.0). They are examples, so users are not misled about behaviour, but they should say 0.6.0.
