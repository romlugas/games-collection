# Changelog

Versions follow [semantic versioning](CONTRIBUTING.md#versioning). Tags `vX.Y.Z` live on `main`.

## 0.4.0

New feature: add games from a photo of a shelf of game spines (ADR-15). No database change. A second, optional container `ocr`. No breaking change: without `ocr` the app works as before.

- **Add from photo (spines only).** Take a photo of a shelf of spines; the app suggests the titles it reads, with RAWG matches and covers. Every row is a suggestion: low-confidence rows come unticked, and you check, correct or untick each row before anything is added. Box fronts are not supported (ROM-69 spike, ROM-70, ROM-74).
- **100 % local OCR.** A new `ocr` service (RapidOCR) reads the photo. It has no volume, no database access, a read-only filesystem and no internet access, and is limited to 1 GB of RAM and 1 CPU. The photo is processed in memory only: never written to disk, never logged, never kept (ROM-71, ROM-73).
- **API:** `GET /api/import/status` (feature on or off) and `POST /api/import/photo` (JPEG/PNG/WebP, 15 MiB max, one analysis at a time, 60 s timeout, rate limited, behind the login) (ROM-72, ROM-76).
- **Settings:** `OCR_URL` (default `http://ocr:8000`, empty turns the feature off) in both compose files and `.env.example`; `OCR_IMAGE` in `docker-compose.portainer.yml`. The release workflow now also publishes `ghcr.io/romlugas/games-collection-ocr` with the same tags. Pin both images to the same version (ROM-73).

## 0.3.0

New feature: app version and "update available" indicator (ADR-14). No database change. New optional settings, no breaking change.

- `GET /api/version` returns the running version and, when the check is on, the latest GitHub release. It is behind the login like the rest of the API (ROM-62).
- The backend checks the GitHub Releases API of `romlugas/games-collection` at most once every 24 hours. It only checks when `UPDATE_CHECK_TOKEN` (read-only fine-grained token, secret) is set and `UPDATE_CHECK` is not `false`. A failure never shows an error (ROM-62, ROM-63).
- The version appears at the bottom of the sidebar on desktop and in the "More" menu on phones. The "More" menu is now there even when the login is off (ROM-64).
- When a newer release exists, an "Update X.Y.Z available" badge links to its release notes. It can be dismissed, and it comes back for the next newer release (ROM-64).
- New settings `UPDATE_CHECK` (default `true`) and `UPDATE_CHECK_TOKEN` (default empty) in both compose files, `.env.example` and the README (ROM-63).

## 0.2.1

Bug fix. No change to the API, the database or the configuration.

- The Edit dialog opened from a game's detail page was unstyled (bare fieldset, tiny genres input, broken rating stars, buttons crammed together). Dialogs now carry their own style scope (ROM-56).
- Fixed a stray line in `legacy.css` that disabled the game detail layout rule (ROM-56).
- Add and Edit dialogs: the rating control no longer wraps the 5th star or hides the -/+ buttons; it is the same control as on the detail page (ROM-65).
- The Delete confirmation is a real modal dialog again, with a backdrop and spaced buttons (ROM-65).
- On phones, the Edit dialog fills the screen, only its body scrolls, and its buttons stay above the bottom navigation (ROM-65).
- The Wishlist page no longer scrolls sideways on phones (ROM-65).
- The Platform select no longer shows "PC (current)" for a game whose platform is "PC" (ROM-65).

## 0.2.0

First release built and published by the release workflow (ADR-13). No change to the app's behaviour, API or database since 0.1.0.

- Official multi-arch image (linux/amd64 + linux/arm64) on `ghcr.io/romlugas/games-collection`, tags `:0.2.0` and `:latest`, built by `.github/workflows/release.yml` on `vX.Y.Z` tags.
- `docker-compose.portainer.yml`: `IMAGE` now defaults to `ghcr.io/romlugas/games-collection:latest`. Pin `:0.2.0` to stay on this version.
- `backend/package.json` and `frontend/package.json` versions follow the release tag (were `1.0.0`).
- Gitflow (`main`, `develop`, `feature/*`, `release/*`, `hotfix/*`), `CONTRIBUTING.md` and a pull request template. CI also runs on `develop`.

## 0.1.0

The v1 deployed by the board (QA ROM-51): collection and wishlist, RAWG search and covers, cover upload, filters and sort, game detail and edit, statistics page, platform drop-down, optional single-password login, SQLite storage.
