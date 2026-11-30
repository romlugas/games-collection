# QA report ROM-67: regression pass on `release/0.3.0` (f50dd28)

Commit tested: `f50dd28f80f40d16a211fa94f299287cc22ab8d6` (release PR #18 into `main`).

## Verdict: OK to release

No bug found. Two non-blocking notes at the end.

## scripts/check.sh: all steps passed
backend npm ci, backend typecheck, backend tests (112 tests), frontend npm ci, frontend typecheck, frontend tests (66 tests), frontend build, multi-arch buildx (linux/amd64 + linux/arm64): passed. Nothing skipped.

## Test gaps in the new code
- `backend/src/updateCheck.ts` and `GET /api/version` (`backend/test/version.test.ts`): well covered (comparison, strict tags, no token = no fetch, headers, foreign `html_url`, every failure kind, 24 h cache of success and failure, in-flight sharing, token never in the response or the log, 401 with the login on). No gap found.
- `frontend/src/updateModel.ts`: covered (badge selection, dismiss per version, storage that throws).
- `UpdateBadge.tsx` and `Shell.tsx` (More menu): **no test**. Only static markup can be tested today (no jsdom). I wrote `frontend/src/__tests__/updateUi.test.tsx` (7 tests: link target and rel, accessible names, version in the sidebar, More button state, polite live region, Sign out only with a handler, menu closed at first render). It is in a separate PR into `develop` because this PR is docs only. Behaviour that needs a real DOM (Esc, focus return, Dismiss focus) is NOT covered by any automated test; I checked it by hand below.

## Smoke test of the production image (built locally, not pushed; throw-away data in /tmp, ports 18671/18672; the container on 8085 untouched)
- Image without `UPDATE_CHECK_TOKEN`, login off: healthy; `GET /api/version` = `{"version":"0.3.0","updateCheck":false,"latest":null,"url":null,"updateAvailable":false}`. Passed.
- Image with `APP_PASSWORD` and a fake, invalid `UPDATE_CHECK_TOKEN`: `/api/version` without a session = 401; after login 200 with `updateCheck:true, latest:null, updateAvailable:false`. The check really called GitHub and got 401; the log has one warn `{"kind":"unauthorized","status":401,"msg":"update check failed"}`; the token string appears nowhere in the response or in the logs. Passed.
- UI on that image (login on, bogus token): no badge, no error toast, no console error, version visible in the More menu, Sign out present. Passed.

## Browser pass (real Chrome 158 driven with puppeteer-core from a throw-away folder outside the repo; screenshots checked)
Image for the "no badge" states; `MOCK_UPDATE=1 npm run mock` (with and without `--password`) for the badge.
- 1280 px, light and dark: version `v0.3.0` under the sidebar, badge "Update 0.3.1 available" with Dismiss, correct colours in both themes. Passed.
- 390 px, login off: More menu present, no Sign out, "Theme" + version line. Light and dark pass. Passed.
- 390 px, login on: More shows the badge, Theme, Sign out, version. Passed.
- Keyboard: focus ring (2 px solid) visible on the badge link and on Dismiss in light and dark; Esc closes More and returns focus to the More button; opening More focuses the first item; Dismiss moves focus to the version text (desktop and inside More); More stays open after Dismiss. Passed.
- Dismiss writes `gc.update.dismissed = 0.3.1`; the badge and the dot on the More button stay hidden after a reload; clearing the key brings them back. Passed.
- Live region says "Update 0.3.1 available." when the badge shows. Passed.
- 0.2.1 regression on the image, in the browser: add a game manually (platform drop-down is the fixed list of 24 entries), status change to Playing from the detail page, delete confirmation opens with focus on Cancel, Esc closes it and focus returns to the game title, confirmed delete removes the game. Filters, stats and the rest of the API flows are covered by the 112 backend and 66 frontend tests that ran in `check.sh`; I did not re-test them by hand.

## Not verified
- A successful update check against the real, private repository (needs a real token; none used by design). Badge rendering was checked with the mock only; the real GitHub response path is covered by the unit tests, and the failure path was run for real.
- Slow network and server-down states, empty-collection mockup comparison beyond the 390 px empty shelf.
- Windows Chrome only (no Firefox, no Safari).

## Notes (non-blocking)
1. "PC" is not in the platform drop-down (list has Steam, Emulation, Hack, consoles). By design (fixed list), but the mock data and some tests still use "PC"; existing values are kept as plain names.
2. The Esc / focus behaviours of the More menu rely on manual checks only (see gaps).

## Bugs found
None.
