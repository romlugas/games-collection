# QA report ROM-122: "Add a game" dialog fixes (PR #86, ROM-121)

- Commit tested: **`07c8b6f`** (branch `feature/ROM-121-add-dialog-a11y`), detached worktree. Compared with `develop` `7ba31ac`.
- Date: 2026-12-04.

## Verdict: **Not OK** for `07c8b6f`

Blocker: **ROM-128**. On the photo check list, Shift+Tab puts the focus completely under the sticky "These are suggestions" notice, at all four sizes. At 1280x600 `develop` did not hide any control completely in that direction, and at 768x600 it hid far fewer.

After this pass the PR head moved to `0856099` (the ROM-128 fix). **`0856099` was not tested here**, so this verdict says nothing about it; it needs its own QA pass before the merge.

## 1. Checks

| Step | Result |
|---|---|
| `scripts/check.sh` | **passed**, all 10 steps, exit 0: backend typecheck and tests (195/195, 13 files), frontend typecheck, tests (229/229, 25 files) and build, ocr tests, multi-arch builds of app and ocr. A first run was cut off during the arm64 ocr build by an agent run failure; this is the complete rerun |
| Production image (`docker compose build`, `up`, app and real ocr, temporary data folder) | passed, see section 5 |
| `rom-119-scripts/behaviour.mjs` | `hidden` empty on Search RAWG and Manual entry (1280x600, 375x667); `photo body sideways` 0 (was 19 on `develop`) |
| `rom-119-scripts/dialog.mjs` | 3709/3709 passed |

Browser checks: headless Chromium 159 (Playwright 1.65.1) against the built backend and SPA (`NODE_ENV=production`, Node 24, temporary data, RAWG and ocr faked in process).

## 2. ROM-121 issues

| Issue | Result on `07c8b6f` |
|---|---|
| 1. Focus under the sticky tabs | Fixed for Search RAWG and Manual entry. **Not fixed on the photo check list** (now under the notice, ROM-128) |
| 2. 19 px sideways scroll on photo upload | Fixed (0 at 320, 375, 768, 1280) |
| 3. Tab labels collide | Fixed: no overlap or clipping |

## 3. Tab / Shift+Tab walks (`rom-122-scripts/walk.mjs`)

320x568, 375x667, 768x600, 1280x600; photo upload, photo chosen, photo check list, search results, picked game, manual, manual with errors. Focus never left the dialog.

- Photo upload, chosen, Search RAWG, Manual entry: no control completely hidden. `develop` hid some on Manual entry.
- Partly hidden, not blocking: the Notes field going forward (51 of 90 px cut on Manual entry at 375x667; 29 px on the picked game at 768 and 1280). `develop` also cut it at 375 (43 px).
- Photo check list: forward Tab hides nothing completely (`develop` did at all four sizes); at 768x600 Platform and Status are 23 of 40 px cut. **Shift+Tab hides controls completely** at all four sizes.

Focus stops completely covered in 90 Shift+Tab presses from "Add N games" (`rom-122-scripts/notice.mjs`, 10 rows, nine sample points per control):

| Size | `develop` 7ba31ac | `07c8b6f` (all by the notice) |
|---|---|---|
| 320x568 | 25 (tabs, notice) | 30 |
| 375x667 | 27 (tabs, notice) | 20 |
| 768x600 | 2 (tabs) | 18 |
| 1280x600 | 0 | 15 |

Screenshots: `screenshots-ROM-122/notice-1280x600.png`, `notice-375x667.png` (the focused control is behind the notice). Cause: `scroll-padding-top: 57px` covers the tab bar only. Setting it to 57 px plus the notice height in the browser gave 0 hidden and 0 clipped at all four sizes.

## 4. Tabs and file picker

`rom-122-scripts/tabs.mjs`: 320, 360, 361, 375, 390, 700, 701, 1280; light and dark; photo import and RAWG on/off; states open, analysing, badge, check list. 150/160 passed. No label overlap or clipping, bar 49 px, no page or dialog scroll. The `-20px` margins put the bar flush with the dialog edges at 700 and below. The 10 failures are two older defects, both also on `develop`:

- 10 px sideways scroll of the tab bar at 701 and above while the badge shows (ROM-127).
- 10 px sideways scroll of the dialog body on the photo check list at 320 (ROM-129).

At 320 while analysing, labels wrap to two lines inside their tabs (`screenshots-ROM-122/tabs-on-on-320-light-analysing.png`): readable.

`rom-122-scripts/picker.mjs`: 16/16. "Choose a photo", "Take a photo" (`capture=environment`) and "Choose from library" open the file chooser by click, tap, Enter and Space; "Choose another" too; drag and drop works.

Rest of the dialog: arrows, Home, End, Esc and focus return; add from Manual and from Search at 1280 and 375; slow then failing search at both widths: passed.

## 5. Production image smoke test (`rom-122-scripts/smoke.mjs`)

Built from `07c8b6f` with compose project `rom122`, own image names, port 8791, temporary data; removed afterwards. At 1280 and 375: manual add, photo import through the real ocr service (3 titles read, typed, 3 games added). Then edit (rating, status), cover upload, Collection / Wishlist / Statistics pages, delete, data still there after `restart app`, no error-level log line, no page error. Tab walks on photo upload and manual entry on this image match section 3. RAWG was off (no key).

## 6. Bugs

| Ticket | Severity | From PR #86? | Summary |
|---|---|---|---|
| ROM-128 | medium, **blocker** | Incomplete fix; worse than `develop` at 768x600 and 1280x600 | Photo check list: Shift+Tab focus under the notice |
| ROM-129 | low | No | 10 px sideways scroll of the check list at 320 |
| ROM-127 | low | No (already filed) | 10 px sideways scroll of the tab bar with the badge |

## 7. Not run

- Real iOS Safari or an iPhone (picker with `display:none` inputs, camera), WebKit, Firefox.
- Login and RAWG on the production image: not touched by this PR.
