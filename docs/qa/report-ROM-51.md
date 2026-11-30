# QA report ROM-51: regression pass on `main` (8b7c3fc)

## scripts/check.sh: all steps passed
backend npm ci, backend typecheck, backend tests (77 tests, 6 files), frontend npm ci, frontend typecheck, frontend tests (44 tests, 8 files), frontend build, multi-arch buildx (linux/amd64 + linux/arm64): passed. Nothing skipped.

## Tests added
`backend/test/regression.test.ts` (9 tests): status transitions, rating set/clear/out of range, free-text platform kept and filterable, wishlist and playing filters, delete, RAWG disabled. Full backend suite after the addition: 86 tests pass.

## Smoke test of the production image (throw-away data, ports 18091/18092; container on 8085 untouched)
Passed: healthy container, health, SPA and client route, create / patch / list / filter / delete, free-text platform listed, cover upload (coverSource upload), RAWG disabled 503, persistence after restart (db and cover file), security headers, 401 without session, wrong password 401, 429 after the 5th attempt.
Not verified on the image: successful login with the right password (limit was already exhausted by my wrong-password test; covered by `auth.test.ts`); RAWG enabled (no key used); anything in a browser (no Playwright allowed by the ticket), so mobile 390 px, keyboard, light/dark and the UI itself were NOT checked.

## Gaps remaining
No component or end-to-end test of the React UI (only pure model tests): add/edit forms, platform drop-down rendering, login screen, stats page. Needs jsdom/Testing Library or Playwright, a decision for the board.

## Bugs found
None.
