# QA report ROM-91: re-check of `release/0.5.0` after the ROM-88, ROM-89 and ROM-90 fixes

Commit tested: `13e5c35f` (head of `release/0.5.0`: ROM-90 `7535e03`, ROM-88 `0b9a687`, ROM-89 `13e5c35`).

## Verdict: OK to release (13e5c35)

No bug found. Every item of the targeted re-check passed.

## scripts/check.sh: all steps passed
backend npm ci, typecheck, tests (184), frontend npm ci, typecheck, tests (156), build, `ocr` tests, multi-arch buildx of app and ocr (linux/amd64 + linux/arm64): passed.

## Targeted checks (production image built from 13e5c35, throw-away data in /tmp, `APP_PASSWORD` set to a fake value, port 18591, removed afterwards)
- **ROM-88, condition message.** `POST` and `PATCH` with `condition: "mint"` return 400 `body/condition must be one of: new, like-new, good, worn, faulty` (no trailing `, `). `PATCH {condition: null}` returns 200 and clears the field; `POST` with a valid condition is 201. Also covered by the new backend test. Passed.
- **ROM-89, logo tile on the game sheet.** Chromium (Playwright 1.65.1), light and dark, 390 and 1280 px, motion "full". "PlayStation 5" and "Xbox Series X" stay on one line, "Nintendo Switch" wraps at the space (2 lines). No word is wider than its box, no tile overflow, no horizontal page scroll. The consoles list, a console sheet and the wishlist show no horizontal scroll in any of the four combinations. Passed. Only a glance at the other tiles (no pixel comparison).
- **ROM-90, docs.** README (intro, `IMAGE=`, `OCR_IMAGE=`, buildx tag) and `docker-compose.portainer.yml` say `0.5.0`; no `0.4.0` left in either. `docker compose config` is valid for `docker-compose.yml` (with a copy of `.env.example`, removed afterwards) and for `docker-compose.portainer.yml` (fake `IMAGE`/`OCR_IMAGE`). Passed.
- **Smoke.** Container starts; `/api/health` ok; `/api/consoles` without session 401; login 204; consoles list and one game sheet load; the sidebar shows v0.5.0. Run with `OCR_URL=` empty (single container, photo import off), so the ocr service was not exercised in this pass (its tests are part of check.sh). Passed.

## Not done
No pixel comparison against `design/`, no slow-network or keyboard pass (out of scope of this re-check).
