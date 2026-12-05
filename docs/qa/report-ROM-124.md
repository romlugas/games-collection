# QA report — ROM-124: primary button contrast (PR #85)

- **Tested commit:** `e981ff349297a4f7c67a49d34afb037e9c10b609` (`feature/ROM-120-primary-button-contrast`)
- **Compared with:** `7ba31ac` (`develop`, its merge base)
- **Date:** 2026-12-04
- **Verdict:** **OK to release** (the CSS fix). The guard test shipped in the PR does not guard anything; see finding 1.

## Results

| Step | Result |
|---|---|
| `scripts/check.sh` on a clean `git archive` copy of the commit (WSL disk) | **Passed** to the end: backend typecheck and 195 tests; frontend typecheck, 243 tests, build; 64 ocr tests; multi-arch app and ocr builds (amd64 + arm64) |
| Contrast, active primary buttons, light / dark / system light / system dark / theme opposite to the OS, 1280 and 390 px | **Passed**: none below 4.5:1 |
| Before/after screenshots (330 states, empty and seeded library, login) | **Passed**: no change in button geometry, font, background or text; no colour change outside dialogs |
| Buttons below the fold, keyboard focus, forced-colours emulation | **Passed** (same behaviour as `develop` apart from the text colour) |
| Smoke test of the production compose stack, throw-away data | **Passed** (details below) |
| Real browsers other than Chromium, real phone, NAS hardware | **Not run** |

### Contrast measured

| Theme | Dialog buttons before (rest / hover) | After (rest / hover) | Outside dialogs (unchanged) |
|---|---|---|---|
| Light, system light | 2.92 / 2.27 | **6.47 / 8.31** | 6.47 / 8.31 |
| Dark, system dark | 7.52 / 9.43 | **7.40 / 9.28** | 7.40 / 9.28 |

Covered: Add to collection (manual and RAWG), Choose a photo, Choose from library, Analyse photo, Add 1 game, View collection (after really adding), Add manually, Add console, Save changes.
Inactive buttons are exempt from the 4.5:1 rule and were not counted.
`docs/qa/rom-119-scripts/contrast.mjs` gives 6.47 (light) and 7.40 (dark) on the commit, 2.92 and 7.52 on `develop`.

The only pixel differences outside primary button rectangles were 1 to 8 isolated anti-aliasing pixels in a few states; the crops look identical.

### Smoke test

`docker compose up -d` with images built from the commit, temporary data folder, no RAWG key: app and ocr healthy; version 0.8.0; SPA root and deep link 200; add, list, edit status and rating, status + text filter, cover upload, add console; RAWG search 503 "disabled"; photo import reads a generated spine ("ZELDA"); data and cover survive a restart; delete 204 then 404; with a fake `APP_PASSWORD`: 401 without cookie, `/api/health` public, wrong password 401, right password 204, then 429 after repeated attempts.
The only traceback in the logs is a `ConnectionResetError` in ocr when the app container was restarted. `/api/import/status` said `false` just after the first start and `true` after a later restart; the result of the startup probe is cached for up to a minute.

### Notes on the check run

Earlier attempts did not complete: Vite failed once with `ENOMEM ... scandir '/repo/frontend/public'` and a Docker build context was cancelled once while reading from `/mnt/d`; other attempts were cut off when the QA run was interrupted; one stopped at `npm ci` with a missing lockfile on a temporary copy. The final run above passed every step.

## Findings

1. **Medium, test only: the stylesheet tests pass on empty input.** Under Vitest, `import.meta.glob('../*.css', { query: '?raw' })` returns empty strings. Both the new ROM-120 guard and the older ROM-56 brace check therefore cannot fail. Reproduce: put `color: #0d1020` back in `.btn-primary` in `frontend/src/legacy.css`, run `npx vitest run src/__tests__/stylesheets.test.ts`: all 29 tests pass.
   **Fix (test file):** read the files with `node:fs` and assert they are not empty. Merged with PR #85: 244 frontend tests, typecheck and build pass, and the guard fails on the reverted colour, `.btn.btn-primary:hover { color: red }`, an `!important` override and `.btn-primary svg { color: #000 }`.
2. **Low, pre-existing, same on `develop`:** inside dialogs, `.legacy .btn-primary` is more specific than the forced-colours rule in `a11y.css`, so in forced-colours emulation these buttons keep the theme colours instead of `Highlight` / `HighlightText`. Contrast stays above 4.5:1. Not checked on real Windows high contrast.

## After merge: rebase of the QA branch (2026-12-05)

PR #85 was merged into `develop` as `dad4780`, after ROM-123 (PR #87, `9efbca9`) had already changed `stylesheets.test.ts` to read the CSS with `node:fs`. Finding 1 is therefore fixed on `develop` by that change. The QA branch keeps that loading code and only tightens the not-empty assertion (`legacy.css` and `theme.css` must be listed, every sheet must contain a rule). The results above are for `e981ff3` and were not rerun, except the frontend checks and the revert checks listed in the pull request.

## Remaining test gaps

- The guard still does not see a nested `& span { color }`, `-webkit-text-fill-color`, another selector that targets the same button, or a redefinition of `--on-accent`. Only a computed-style check in a browser covers those; there is no browser test in CI.
- No automated test measures rendered contrast. `.btn-danger` / `.toast-error` in system dark mode was out of scope here (ROM-123, which adds a token-level contrast test).
