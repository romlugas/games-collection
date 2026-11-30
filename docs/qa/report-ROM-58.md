# QA report ROM-58: release/0.2.1, commit `6627750`

**Verdict: NOT OK to release `6627750`.** The unstyled Edit dialog (ROM-56) is fixed, but the new visual check found 4 defects in the same screens (blockers B1, B2, B3; B4 should-fix).

## Steps
| Step | Result |
|---|---|
| `scripts/check.sh` on `6627750` | **Passed** ("All checks passed"): backend typecheck + 86 tests, frontend typecheck + 55 tests (9 files, includes `stylesheets.test.ts`), frontend build, multi-arch buildx (amd64 + arm64). |
| Image `docker build -t games-collection:qa-smoke .` from the release branch | Passed |
| Container healthy, `/api/health` = `{"ok":true,"metadataEnabled":false}`, `/`, `/stats`, `/wishlist` = 200 | Passed |
| Data survives `docker restart` (games listed after restart) | Passed (games only; no cover upload tried) |
| API create game with fake data | Passed (rating must be an integer 1-10; `7.5` is refused, as designed) |
| Login (401/429), cover upload, RAWG-key-enabled flows, `/covers` auth | **Not run** (not in scope of this release; the 0.2.0 pass ROM-55 covered them, and 0.2.1 only touches `Modal.tsx` / `legacy.css`) |
| Test-gap review | **Not done in depth.** Observation only: no automated test renders RatingEditor, ConfirmDelete or the dialog footer, which is why B1-B3 slipped through. A CSS-string guard cannot see layout; they need the browser check. |
| Visual check (new checklist section 4), Playwright 1.65.1 (Chromium) in Docker, throw-away data in `/tmp/qa-data`, fake games only | Done: Add (Search RAWG + Manual), Edit (manual + RAWG-linked), Detail, Wishlist, Delete confirmation; 390 and 1280 px; light and dark (44 screenshots; 8 key ones in `screenshots-ROM-58/`). The RAWG search results list was not seen (no key). Keyboard and exploratory pass not redone. |

## What is fixed
The Edit and Add dialogs are styled again (labels, bordered inputs, segmented Status with no fieldset border, full-width genres input with chips, cover drop zone, red Delete game / Cancel / Save with gaps on desktop). Detail page is two columns on desktop, one on mobile, in both themes.

## Defects found
All reproduced on the production image. Screenshots are in `docs/qa/screenshots-ROM-58/`.

**B1 (high, blocker): Rating control broken in the Add and Edit dialogs** (RatingEditor inside the modal), all widths and both themes.
Steps: open any game, Edit (or Add game, Manual entry). Expected (`design/edit-game.html`): 5 stars on one line, "7/10", visible bordered −/+ buttons, Clear. Actual: the 5th star wraps onto a second line next to "7/10", the −/+ buttons are not visible, and ~100 px of empty space is left around the control. The same component on the detail page is correct. Probe: `.stepper` and its buttons exist (44x44) but draw nothing; `.rating-edit` is 82 px high. Likely cause: dialog `.legacy` rules (global `button`/`span` styling) win over `detail.css`/`shelf.css` for `.stepper`, `.icon-btn`, `.rstars`. Shots: `edit-manual-1280-light-bottom.png`, `edit-manual-390-light-bottom.png`, `edit-rawg-390-dark.png`, `add-manual-1280-dark.png`.

**B2 (high, blocker): Delete confirmation is not a dialog** (`ConfirmDelete`), all widths and themes.
Steps: detail page, Delete. Expected (`design/edit-game.html`): centred alertdialog over a scrim, separate Cancel / Delete buttons. Actual: the box is rendered inline below the detail card, with no scrim and no overlay (page stays scrollable and clickable), and the Cancel and Delete buttons touch each other (no gap). Likely the same root cause as ROM-56: `ConfirmDelete` uses `.modal-backdrop` outside the `.legacy` scope, so the backdrop has no styles. Shots: `delete-confirm-1280-light.png`, `delete-confirm-390-dark.png`. (Not checked: the confirmation opened from inside the Edit dialog's "Delete game" button.)

**B3 (high, blocker): Edit/Add dialog footer unusable at 390 px.**
Steps: 390x844 viewport, open Edit on a manual game, scroll to the bottom. Expected: Delete game / Cancel / Save changes fully visible on the dialog surface. Actual: the dialog is only as tall as the viewport (`.modal` 900 px with `overflow: visible`, body 1069 px), so the lower part of the form has no background; the page and the bottom navigation (Collection / Wishlist / Stats) show through and overlap the buttons, making them hard to read and tap. Same on the RAWG-linked game in dark theme (footer sits at the bottom edge). Shot: `edit-manual-390-light-bottom.png`.

**B4 (medium): Wishlist overflows at 390 px** (light and dark).
Steps: open `/wishlist` at 390 px with one game. Expected: no horizontal scroll. Actual: horizontal scroll; the "Add to wishlist" button is cut off at the right edge, the sort control is squeezed behind it, and the game card is clipped on the right. Shot: `wishlist-390-light.png`.

**Minor (not blockers):**
- Edit dialog Platform shows "PC (current)" for a game whose platform is the plain "PC", as if "PC" were not in the fixed list (RAWG game with "PS5" shows no suffix). Needs checking by the owner against `platformList.ts`.
- Delete confirmation wording differs from the mockup ("Delete game" button vs "Delete", longer text); fine if intended.

## Pass / fail summary of the new visual checklist
| Check | Result |
|---|---|
| Dialogs styled, spacing between fields, Status segmented without fieldset border | Pass |
| Full-width genres input, cover picker | Pass |
| Half-star rating control with stepper | **Fail (B1)** |
| Delete / Cancel / Save visible and not touching | Pass at 1280; **Fail at 390 (B3)** |
| Delete confirmation dialog | **Fail (B2)** |
| Detail page two-column on desktop | Pass |
| Wishlist at 390 px | **Fail (B4)** |

Bugs have no ticket yet: the CTO asked to turn them into tickets for the Frontend Engineer.

`docs/qa/visual-check.mjs` is the Playwright script used (needs a collection with ids 1 = RAWG-linked, 3 = manual; adapt the ids).
