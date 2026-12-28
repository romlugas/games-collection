# Changelog

Versions follow [semantic versioning](CONTRIBUTING.md#versioning). Tags `vX.Y.Z` live on `main`.

## Unreleased

## 0.20.0

### Upgrade required

- Schedule downtime before upgrading from 0.19.0. Pin the running app and OCR images and keep a complete, verified backup. Starting Atlas on an older database stops with `migration-required` (#219).
- Follow the [offline migration guide](docs/proposals/atlas-v20.0/recette.md). Migrate a stopped copy into a new directory, create the first administrator, check the collection and test the old image on a separate restore. Activate only after validation. The old image must never open the migrated data.
- Use matching `0.20.0` images for the app and OCR. Keep the previous stack configuration for rollback. Remove `APP_PASSWORD` and `STEAM_API_KEY` from the new deployment. Set `ATLAS_PUBLIC_ORIGIN` to the exact HTTPS origin for Steam linking.
- Reload Atlas online on each device. Close older tabs, sign in and enable offline storage again only on trusted devices.

### Added

- Each account has its own private collection, media, statistics and offline copy. The first administrator owns the migrated collection. Invited members start with empty collections. Administrators can manage invitations, suspend access and assist with account recovery.
- Steam imports and synchronization require a personal SteamID64 and Web API key. Existing links and history are preserved. Save your own key to resume synchronization. Back up the entire private data directory, including `steam-vault.key` when present.

## 0.19.0

### Added

- Install **Atlas** on your phone, tablet or computer. When a new version is available, finish your edits and choose **Reload** to update (#216).
- On a trusted device, open **Settings → Offline & sync → Make available offline**. You can then search and browse physical and Steam games, consoles, your wishlist and statistics without a connection. Editing, imports and Steam sync still require the server (#216).

### Changed

- Games Collection is now **Atlas**. The sign-in screen, navigation and app icon use the new branding (#215).

### Upgrade

- Back up the data volume and update both the app and OCR images to `0.19.0`. The image names and data paths stay the same. Upgrading from `0.18.0` requires no database migration or new environment variables.
- Use HTTPS with a trusted certificate on the NAS to install Atlas and browse offline. A LAN address over HTTP still works online.
- Offline storage is optional and specific to each device. The copy can include notes, prices and serial numbers. It excludes personal photos, original artwork and API keys. Sign out or choose **Clear offline data** to remove the copy from that device.

## 0.18.0

### Added

- Import and sync a Steam library in **Virtual collection**. Review matches, choose covers with IGDB, exclude games or schedule updates. Steam games keep their own ratings, notes and progress, separate from physical copies and wishlist entries (#182–#187).
- Explore Steam playtime, genres, ratings and progress in **Statistics → Virtual collection**. Open a chart to see the matching games. The activity calendar shows changes measured between syncs, and the library chart tracks additions and removals (#205–#210).
- Record purchase details, condition, photos and estimated value in **My copy**. Track playthroughs and wishlist preferences, enlarge covers and choose an IGDB cover when adding a game from RAWG (#163).

### Fixed

- Game backdrops keep their framing during transitions. **Choose cover** appears when the opening animation finishes and disappears before the return animation starts (#166, #211, #212).

### Upgrade

- Back up the data volume before updating both the app and OCR images to `0.18.0`. SQLite migrations 8 through 12 run automatically on startup. Existing games stay in their current collection. Restore the backup if rolling back to `0.17.1`.
- Steam is optional. To connect a library, set `STEAM_API_KEY` on the server and enter your SteamID64 in **Settings → Steam**. Automatic sync starts off. Playtime history starts with the first recorded reading.

## 0.17.1

### Fixed

- The hover halo disappears as soon as you open a game or console and returns when you hover over a card back in the collection (#159).

## 0.17.0

### Added

- Owned games now have eight optional progress statuses. Choose **Unplayed**, **Backlog**, **Playing**, **On Hold**, **Completed**, **100% Completed**, **Dropped** or **Replaying**. Use **Not set** to find games without recorded progress (#156).

### Changed

- Choose **Halo**, **Compact bar** or the **Classic** sidebar on desktop and tablet under **Settings → Appearance → Navigation**. The choice applies immediately and is saved on this device (#154).
- All menus include **Settings**. **Sign out** is now at the top of Settings when password protection is enabled.
- **Now Playing** includes replays and scrolls horizontally without a visible scrollbar (#155, #156). The completion rate includes completed games, 100% completions and replays.
- Opening and closing game and console details is smoother on desktop (#156).

### Upgrade

- Back up the data volume before updating both images to `0.17.0`. SQLite migration 7 runs automatically at startup. Playing and Completed games become Owned and keep their progress. Existing Owned games start with no progress set. Moving a game to the wishlist clears progress. Restore the backup if rolling back.
- API clients should use `status` for ownership (`owned` or `wishlist`) and `progress` for play status. See [the API contract](https://github.com/romlugas/games-collection/blob/v0.17.0/ARCHITECTURE.md).

## 0.16.0

### Added

- Photo import can identify individual cases with a local YOLO detector and compare logos and artwork with a bundled visual catalogue. Uncertain titles get a second look in both reading directions (#151).
- The review screen distinguishes visual and catalogue suggestions and shows the original OCR reading when available.

### Changed

- Photo import now supports up to 120 candidates per photo. It checks the platform, episode and confidence before preselecting a match. Substantive catalogue corrections and visual suggestions remain unchecked.
- The supplied Compose files raise the OCR memory limit from 1 GiB to 4 GiB and keep the CPU limit at one core. The service uses memory on demand.

### Upgrade

- Update both the app and OCR images to 0.16.0. If you maintain your own Compose file, check the OCR service memory limit. There is no database migration or change to the data volume or required environment variables.

## 0.15.0

### Added

- The console catalogue includes 81 local hardware images and source credits. Each unit can have its own photo while retaining its IGDB logo (#148).
- A gold halo follows the mouse or pen on game and console cards (#147).

### Changed

- Console cards show larger images without hover zoom. The condition badge stays on the detail page.

### Upgrade

- Stop the app and back up the entire `data/` directory before upgrading. SQLite migration 6 adds the nullable `consoles.photo_url` column at startup. No changes to Compose, the data volume or environment variables are required.

## 0.14.0

### Changed

- Game covers move from the collection or wishlist into the detail view. Opening a game from Now Playing reveals the cover at the end of the transition (#143).
- Console illustrations and logos move from the collection or wishlist into the detail header. Returning to the list brings you back to the selected card (#144).
- Both transitions respect the existing reduced and disabled motion settings.
- No database migration or changes to the API, data volume or required environment variables.

## 0.13.0

### Changed

- Games Collection now uses the Obsidian design system, the Saturne product mark and the 60-icon Prisme catalogue. The Docker build includes the compiled UI package.
- Updated collection, game and console details, wishlist, statistics, settings and sign-in. The mobile add button stays above the navigation. Editors keep the title and actions visible while scrolling, with half-star controls and a masked console serial number.
- No database migration or changes to the API, data volume or required environment variables.

## 0.12.0

Xbox and Sega platforms, for games and consoles (ADR-21, ROM-179). No database migration, no new variable and no compose change. Existing games and consoles are never rewritten.

### Added

- **New platforms** in the Platform lists of games and consoles: Xbox, Xbox 360, Xbox One, Xbox Series X|S, Master System, Mega Drive, Mega-CD, 32X, Saturn and Dreamcast (Home), and Game Gear (Handheld). Filters, sort, grouping, counts, statistics and "games on this console" handle them (ROM-181).
- **RAWG preselection** maps RAWG names to these labels, for example `Genesis` to Mega Drive, `SEGA CD` to Mega-CD and `Xbox Series S/X` to Xbox Series X|S (ROM-181).
- **IGDB** platform ids for covers and console logos, and **console models** for each new console in the Model list (ROM-180).
- **Photo import** platform hints for Xbox words and unambiguous Sega words. A bare "Genesis" or "Saturn" is not a hint, as they are common title words (ROM-180).
- README: new platforms and the 0.12.0 upgrade note (ROM-182).

### Changed

- Entries already stored as `Xbox`, `Xbox 360` or `Xbox One` become listed values. Other spellings (`Xbox Series X`, `Genesis`, ...) stay as typed until you pick the new label in Edit (ROM-181).

### Development

- The QA regression suite checks the new platforms (ROM-183).

## 0.11.0

Console models and editions (ADR-20, ROM-169). **Database migration 5** runs at startup: it adds one `model` column to the consoles table and changes no existing console, game or file. Back up the whole `data/` folder before you update (README section 16). No new variable and no compose change.

### Added

- **Console models** (backend): a model catalogue shipped with the app, `GET /api/console-models`, an optional `model` on consoles checked against the console's platform, suggestions for existing consoles (`/api/consoles/model-suggestions`), and `copyImageFrom` to give a new unit its own copy of another unit's logo (ROM-171).
- **Model** picker in Add a console and Edit, with **Other / not listed**; the free-text edition field is now labelled **Edition / colour**. Units are named "platform model · edition", for example "PS3 Slim · 120 GB" (ROM-172).
- The Consoles page groups units by platform under one header with the console and game counts ("PS3 · 3 consoles · 41 games"). Other sorts show a flat grid. Statistics count games per platform once, however many units you own (ROM-172).
- **Add another PS3** on a console's sheet and card menu: a prefilled Add dialog that leaves serial number, purchase date, price and notes empty and copies the logo to a separate file (ROM-172).
- **Choose logo (IGDB)** lists the logo that matches the unit's model first (ROM-172).
- **Match models**: a one-time review after the upgrade suggests a model for existing consoles. Unclear rows are not ticked, **Keep my text as is** keeps the edition untouched, and nothing is written before Apply (ROM-172).
- README section **Console models and editions** and the 0.11.0 upgrade note (ROM-173).

### Development

- The QA regression suite gains a `console-models` suite, and `scripts/qa-upgrade.sh` checks migration 5 on a 0.10.0 database and that a 0.10.0 image still starts on a migrated one (ROM-174).

## 0.10.0

IGDB images for game covers and console logos (ADR-19, ROM-156). **Database migration 4** runs at startup and keeps all data. Two new optional variables, `IGDB_CLIENT_ID` and `IGDB_CLIENT_SECRET`. Credentials saved from the app are stored in `data/igdb-credentials`, so **backups of `data/` contain them**.

### Added

- **IGDB API** (backend): save or remove Twitch credentials (`/api/settings/igdb`, write-only), search game covers and console logos, get a suggestion per item, pick an image and remove a console logo. Images are downloaded and served from `data/covers`. `/api/health` gains `igdbEnabled` (ROM-157).
- Consoles gain `imageUrl` and `imageSource`; `Game.coverSource` can be `igdb`. RAWG never replaces or removes an IGDB cover (ROM-157).
- The content security policy allows images from `images.igdb.com` (ROM-157).
- **IGDB images card** in Settings, under the RAWG key: Twitch Client ID and Client Secret, checked before saving, the secret is never shown again; Remove; "Images from IGDB.com" (ROM-159).
- **Choose cover (IGDB)** on the game sheet: search IGDB, pick a cover. Replacing a cover you uploaded asks first. The sheet shows where the cover comes from (ROM-159).
- **Console logos:** **Choose logo (IGDB)** and **Remove logo** on the console sheet. The logo shows on console cards, the console sheet, the wishlist and the game sheet, on a light or dark plate chosen per logo so it stays readable in both themes. Consoles without a logo keep the generated tile (ROM-159).
- **Find missing images…** in Settings: fills covers and logos only for items that have no image. Find, then review (sure matches ticked, uncertain ones left for you to choose), then save, then a summary. It never replaces an existing image, and one failure does not stop the rest (ROM-159).
- Every IGDB action is hidden when no IGDB credentials are set; the app then works as in 0.9.0 (ROM-159).
- README section **IGDB images** (how to create Twitch credentials), `IGDB_CLIENT_ID` / `IGDB_CLIENT_SECRET` in `.env.example` and both compose files (ROM-160).

### Development

- The QA regression suite gains an `igdb` suite against a fake Twitch / IGDB / image host (`qa/fake-upstreams.mjs`); no real credential is used (ROM-161).

## 0.9.0

One + button to add games and consoles, and a Settings screen with the theme, the animations and the RAWG key (ADR-18, ROM-140). No database change, no new variable, no breaking change. A RAWG key saved in Settings is stored in `data/rawg-key`, so **backups of `data/` now contain it**.

### Added

- **+ add menu.** A single **+** button at the bottom right of every screen, on desktop and phone. It opens **Add game** and **Add console**; from the Wishlist they add to the wishlist. Esc or a tap outside closes it and focus returns to +. It follows the Animations setting (Full / Reduced / Off) (ROM-142).
- **Settings screen** (`/settings`): **Theme** (System / Light / Dark), **Animations** (Full / Reduced / Off) and the **RAWG key**. Open it from the Settings button at the bottom of the sidebar, or from **More → Settings** on a phone (ROM-143).
- **RAWG key from the app:** new write-only API (`GET`, `PUT`, `DELETE /api/settings/rawg`), behind the login, to save or remove the RAWG key without a restart. The key is checked with RAWG before it is saved, is never sent back to the browser (last 4 characters at most), is stored in `data/rawg-key` and wins over `RAWG_API_KEY`; removing it falls back to the variable (ADR-18, ROM-141).

### Changed

- The **Add game** button in the top bar, **Add console** on the Consoles page, the two add buttons on the Wishlist page and the phone's old + button are replaced by the + menu. The empty-state buttons stay (ROM-142).
- The **Display settings** popover is replaced by the Settings screen (ROM-143).

### Development

- The QA regression suite opens the + menu, then picks **Add game** (ROM-144).

## 0.8.1

Display and accessibility fixes, mostly in the "Add a game" dialog. Frontend only: no API change, no database change, no new setting, no breaking change.

### Fixed

- **Add a game:** Search RAWG and Manual entry now use the From photo frame: same dialog width (560 px on desktop), same tab bar position and spacing. Only the photo check list widens the dialog (ROM-117, ROM-118).
- **Add a game, keyboard:** a control reached with Tab / Shift+Tab is no longer hidden under the sticky tab bar, the photo check list's suggestions notice or the sticky footer (ROM-121, ROM-128).
- **Add a game, no sideways scroll:** the dialog and its tab bar no longer scroll sideways on phones or with the photo badge; on phones the tab labels no longer run into each other, and a label that does not fit wraps inside its own tab (ROM-121, ROM-127).
- **Add from photo:** the check list no longer scrolls sideways at 320 px; long titles or platform names wrap, and "Search something else" may wrap (ROM-130).
- **Filters on phone:** a very long genre or platform chip wraps instead of widening the page or the filter sheet (ROM-116).
- **Primary buttons in dialogs** use the theme's on-accent text colour, so their text keeps its contrast in every theme (ROM-120).
- **Forced colours (Windows high contrast):** primary buttons keep the system Highlight colours, also on hover and in dialogs, with a visible focus ring (ROM-132).
- **Delete confirmation and error toast:** text on the red button and on error toasts now meets 4.5:1 contrast in the System theme on a dark OS (was 2.54:1) (ROM-123).

### Development

- `scripts/check.sh` stops its BuildKit container when it ends, and `scripts/check.sh --prune [--dry-run]` removes the check builders and volumes of worktrees that no longer exist (ROM-133).

## 0.8.0

Filters move to a filter bar above the results, and the Minimum rating filter is removed from the UI (ROM-112). Frontend only: no API change, no database change, no new setting, no breaking change.

- **Filter bar.** On desktop, **Status**, **Platform** and **Genre** are menus above the results, next to sort and Grid/List. Each menu shows the same counts as before. Status and Genre allow several values, Platform one. Active filters stay as removable chips with "Clear all" and the result count. The left sidebar now holds navigation only (ROM-113, ROM-114).
- **Phone:** filters stay in the bottom sheet opened from "Filters" (ROM-114).
- **Minimum rating removed from the UI:** no rating control, no "Rating N+" chip, not counted in the filter badge, not kept in the URL. An old link with `?minRating=` still opens and the value is ignored. The API still accepts `minRating`. Sorting by rating is unchanged (ROM-114).
- Menus are keyboard accessible (arrow keys, Esc returns focus to the button) and follow the Display setting (Full / Reduced / Off) (ROM-114).

## 0.7.0

"Add from photo" becomes a tab of "Add a game" (ADR-15 amendment, ROM-103). No API change, no database change, no new setting, no breaking change.

- **One dialog to add games.** "Add a game" now has three tabs: **From photo** (opens by default), **Search RAWG** and **Manual entry**. The separate "Add from photo" button and the phone's two-option sheet are gone; "Add game", the + button and "Add your first game" open the dialog directly (ROM-104, ROM-105).
- **Wishlist** and "Add …" (from a search with no results) open the dialog on **Search RAWG** (ROM-105).
- **Photo import off** (`GET /api/import/status` returns `enabled: false`): there is no photo tab and the dialog opens on Search RAWG, as before (ROM-105).
- **Leaving mid-flow:** switching tabs keeps the analysis and its suggestions (the tab shows a spinner, then the number to check). Closing the dialog cancels the analysis; closing with ticked rows asks "Discard N suggestions?". The photo is still never stored (ROM-105).
- Tab switches use the existing step-change animation and follow the Display setting (Full / Reduced / Off) (ROM-105).

## 0.6.0

RAWG search & link (ADR-17, ROM-92). No database change, no new setting, no breaking change.

- **Search something else.** In the photo-import check step, every row has a button that opens a RAWG search; the pick replaces that row's suggestion (ROM-95).
- **Link to RAWG / Fix RAWG link** on a game sheet, with a before/after confirmation and a "Keep my title" option. Platform, status, rating, notes, the console link and an uploaded cover are never changed (ROM-94, ROM-95).
- **API:** `GET /api/metadata/games/:rawgId` (preview) and `POST /api/games/:id/rawg-link`, behind the login. Both need `RAWG_API_KEY` (ROM-94).

## 0.5.0

New feature: game consoles (ADR-16), plus motion design and a Display setting (ROM-81). One database change: migration 3 adds a `consoles` table to `games.db` at startup. It only adds a table, so an older image still runs on a migrated database. No new setting, no new volume, no breaking change.

- **Consoles.** A new Consoles section (sidebar item, 4th tab on the phone bar) lists the consoles you own and the ones you want. Each console has a platform, edition, condition, purchase date, price paid, estimated value, accessories, notes and a serial number (ROM-82, ROM-85).
- **Serial number hidden by default.** The console sheet shows it only after you press "Show"; "Copy" appears once it is shown. It never appears on cards or in search (ROM-85).
- **Link with games by platform.** A console and a game are linked when their platform is exactly the same (no backward compatibility: PS4 games do not show on a PS5). The console card and sheet show how many Collection games you have for it, and a game's sheet shows "Plays on your console" when you own a console for its platform (hidden for PC) (ROM-84, ROM-85).
- **Wishlist:** a Games | Consoles switch. **Statistics:** owned and wished consoles, total paid, total estimated value, games with and without a matching console (ROM-85).
- **API:** `GET/POST /api/consoles`, `GET/PATCH/DELETE /api/consoles/:id`, behind the login. Each console carries a computed `gameCount` (ROM-84).
- **Motion and Display setting.** Subtle animations across the app, with a Display setting (Full / Reduced / Off), saved per device. Only this setting counts: the system "reduce motion" preference is not used (ROM-81).
- Consoles live in `games.db`, so backing up `data/` still backs up everything.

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
