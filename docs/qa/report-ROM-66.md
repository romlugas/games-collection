# QA report ROM-66: regression pass 2 on release/0.2.1, commit `184514e43d505fb5621bbb0d2e38331e3ebd307b`

**Verdict: OK to release `184514e`** (head of `origin/release/0.2.1`, ROM-65 merged). B1 to B4 and the "PC (current)" label are fixed; no new blocker found. Two cosmetic remarks below, not blockers.

## Steps
| Step | Result |
|---|---|
| `scripts/check.sh` on `184514e` | **Passed** ("All checks passed"): backend npm ci, typecheck, 86 tests (7 files); frontend npm ci, typecheck, 60 tests (10 files), build; buildx multi-arch (amd64 + arm64). |
| `docker build` of the image from that commit, run with a throw-away `/tmp` data folder on port 18091 (the user's running container and `data/` were not touched) | Passed |
| `/api/health` = `{"ok":true,"metadataEnabled":false}`; `/`, `/stats`, `/wishlist` = 200 | Passed |
| Create 4 fake games via API (owned/playing/completed/wishlist); restart the container; all 4 still listed | Passed. Right after the restart the Docker health state was still `starting`; I did not wait for it to turn `healthy` this time. |
| Visual check `docs/qa/visual-check.mjs` (Playwright 1.60 in Docker), 390 and 1280 px, light and dark, plus extras (PC game Edit, Delete opened from Edit, rating stepper) | Done. 52 screenshots; 14 key ones in `screenshots-ROM-66/`. No horizontal scroll on `/`, `/wishlist`, `/stats`, detail pages at 390 px in either theme. |
| Login (401/429), cover upload, RAWG-enabled flows, keyboard-only pass | **Not run** (not touched by 0.2.1 changes; covered in ROM-55). Only Escape closing the dialog was checked (works). |

## Re-check of ROM-58 findings
| Item | Result |
|---|---|
| B1 Rating control in Add/Edit dialog | **Fixed.** 5 stars on one line, "9/10", visible bordered −/+ buttons (44 px), Clear. Stepper works (9 → 10). Shots: `light-1280-edit-manual`, `dark-1280-edit-manual`, `light-390-edit-manual`. |
| B2 Delete confirmation | **Fixed.** Centred alertdialog over a scrim, Cancel and Delete game separated, page scroll locked. Also verified when opened from inside the Edit dialog (`*-delete-from-edit`). Shots: `light-1280-delete-confirm`, `dark-390-delete-from-edit`. |
| B3 Edit footer at 390 px | **Fixed.** Delete game / Cancel / Save changes sit on the dialog surface with gaps, nothing shows through (buttons 44 px high, no overlap). Shots: `dark-390-edit-footer`, `light-390-edit-footer`. |
| B4 Wishlist overflow at 390 px | **Fixed.** No horizontal scroll, "Add to wishlist" and sort control fully visible, card not clipped (`light-390-wishlist`, `dark-390-wishlist`). |
| "PC (current)" label | **Fixed.** A game with platform "PC" shows plain "PC" in the platform drop-down (`light-1280-edit-pc`). |
| ROM-56 Edit dialog styling | **Still good** in both themes and widths (labels, bordered inputs, segmented Status, genre chips, cover drop zone, red Delete game). |

## Remarks (not blockers, no ticket created)
- At 390 px the "Clear" rating link wraps onto its own line under the stars and the Status segmented control wraps to two rows ("Completed" alone). Layout is clean and usable; the mockup may show them tighter.
- Delete confirmation wording and button label ("Delete game") differ from the mockup; fine if intended (already noted in ROM-58).

## Not covered
RAWG search results list (no key available), real-network slowness, server-down state, empty-collection screens in this pass.

`docs/qa/visual-check.mjs` now takes `BASE`, `MANUAL_ID`, `RAWG_ID`, `PC_ID` env vars and an output folder argument, and includes the PC / Delete-from-Edit / rating checks. Seed: 1 = RAWG-linked PS5, 2 = manual Switch, 3 = wishlist, 4 = PC.
