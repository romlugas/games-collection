# QA report: ROM-145, release 0.9.0

- **Tested commit:** `259d356e75c80c7f87955d1e3e16ce3178114a60` (`release/0.9.0`, "ROM-140 Release 0.9.0", PR #105)
- **Date:** 2026-12-05
- **Verdict:** **OK to release** for `259d356`. No blocker. One low-severity focus defect and one wording nit.

Three phases: ROM-146 (checks, image, RAWG key security), ROM-147 (browser), ROM-148 (report).
Image under test: `games-collection:qa-090` (id `7662582b2c12`), built with `docker build` from a detached worktree of `259d356`.

## Results

| Step | Result |
|---|---|
| CI on PR #105, [run 47532658847](https://github.com/romlugas/games-collection/actions/runs/47532658847), head `259d356` | **Passed**: backend typecheck and 209 tests (14 files); frontend typecheck, 288 tests (26 files) and build; ocr tests (64); app and ocr multi-arch builds (amd64 + arm64) |
| `scripts/check.sh` locally | **Not run**: `ci.yml` runs the same steps on the same commit |
| `docker build` of the production image | **Passed** |
| `scripts/qa.sh` (browser regression suite, not in CI) | **Passed**, 192/192 |
| RAWG key security on the image (`rawg-security.sh`) | **Passed**, 102/102 |
| + add menu (`menu.mjs`, `create.mjs`) | **Passed**: 1453/1455; both stops were wrong platform names in the script, `create.mjs` rerun 33/33 |
| `/settings` (`settings.mjs`) | **Passed**, 175/175 |
| Exploratory (`explore.mjs`, `explore2.mjs`) | **Passed** except the focus defect below: 79/81 (two script errors), rerun of those blocks 9/9 |
| Restart persistence on the image (`persist.sh`, checklist section 2) | **Passed**: `healthy`, version 0.9.0, `/`, `/stats`, `/settings`, `/wishlist`, `/consoles` 200; a game and its uploaded cover survive `docker restart` |
| `docker compose up` of the full stack with the real ocr service | **Not run** (`ocr/` unchanged since 0.8.1; the browser checks used a fake ocr) |
| Upgrade of a 0.8.1 data folder | **Not run** (no database change in 0.9.0) |
| Visual check of checklist section 4 by hand (all dialogs, 16 combinations) | **Not run** as a separate pass; `scripts/qa.sh` overflow checks ran |
| Real phone, browsers other than Chromium, NAS hardware, arm64 run of the image | **Not run** |
| Save of a valid key against the real RAWG | **Not run**: no real key is used in QA |

## RAWG key (ROM-141)

With a fake `APP_PASSWORD`, on the real image:

- Unauthenticated `GET`, `PUT`, `DELETE /api/settings/rawg`, including encoded and case variants, never reach the API; a
  forged cookie is refused; nothing is saved.
- An obviously invalid key was refused by the real RAWG, not saved and not echoed. Malformed keys and broken JSON: 400, no echo.
- `GET` and `PUT` never return the key (last 4 characters at most) and answer `no-store`.
- `data/rawg-key` has mode 0600 and no temporary file is left. `/rawg-key`, `/data/rawg-key` and traversal or encoded
  variants never return it, signed in or not (some answer 200 with the SPA page).
- `PUT` is rate limited. The keys and the password are absent from the logs of both containers.
- Success path (save, search, restart, remove, fall back to `RAWG_API_KEY` without restart) used `qa/fake-upstreams.mjs`,
  which accepts any key. Which key goes out on the call is covered by `backend/test/settings.test.ts` (CI).

## + menu and Settings (ROM-142, ROM-143)

- + menu at 390 and 1280 px, light and dark, Animations Full, Reduced and Off: Add game and Add console, wishlist from the
  Wishlist, Esc and outside click close the menu and focus returns to +, keyboard only, no horizontal scroll. The old
  top-bar, Consoles, Wishlist head and phone add buttons are gone; empty-state buttons remain.
- `/settings`: sidebar button and More → Settings, Theme and Animations apply and survive reload; RAWG key invalid, save,
  remove and fallback without reload, loading, 500, server down, slow network, 429, login. The old popover is gone.
- Exploratory, 320 to 1280 px and 844×390: no overflow, nothing covered, no uncaught page error. The + button matches the
  board's reference frames.

## Bugs

| Severity | Finding |
|---|---|
| Low | **Focus lost after closing "Add a game" by backdrop click.** 1280 px, Animations Off: open +, Add game, click the backdrop. Expected: focus returns to +. Actual: focus is on `body`. Check: `explore2.mjs`, "focus on +: false tag=BODY". `Modal.tsx` is unchanged since 0.8.1. Other animation modes and 0.8.1 were not run. At 390 px a click at the same kind of spot leaves the dialog open. |
| Nit | When RAWG is down, saving a key says "Metadata provider unreachable", which does not name RAWG. |

Not a product defect, but out of date: `design/` has no mockup of the + menu or of Settings, and `design/motion.html` still
shows the old Display settings popover.

## Test gaps worth filing

| Priority | Gap |
|---|---|
| Medium | `qa/checks` has no browser check of `/settings` (320 and 390 px layout, keyboard, themes, key save and remove) or of the + menu's "Add console" and wishlist choices. `rom-145-scripts/menu.mjs`, `create.mjs` and `settings.mjs` are a starting point. |
| Low | No test that photo import picks up a saved key without a restart. |
| Low | No test of a RAWG 403 or 500 answer while saving a key. |
| Low | No test of removing the key while a RAWG request is in flight. |

## Scripts and logs

Scripts are in `docs/qa/rom-145-scripts/`. After the runs, only the paths in `run.sh` and `rawg-security.sh` were made
portable; those two edited copies were syntax-checked (`bash -n`), not rerun.

```
WT=<worktree of 259d356> docs/qa/rom-145-scripts/run.sh menu.mjs      # also create, settings, shots, explore, explore2
WT=<worktree of 259d356> docs/qa/rom-145-scripts/rawg-security.sh     # sends one invalid key to the real RAWG
docs/qa/rom-145-scripts/persist.sh
```

All three need the image `games-collection:qa-090`. Logs and screenshots of this pass are on the QA machine in
`~/qa-logs/ROM-145/`. All data was throw-away; all keys and passwords were fake.
