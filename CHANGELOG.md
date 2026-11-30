# Changelog

Versions follow [semantic versioning](CONTRIBUTING.md#versioning). Tags `vX.Y.Z` live on `main`.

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
