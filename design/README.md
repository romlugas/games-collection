# Games Collection — design mockups

Static HTML/CSS mockups for the Games Collection UI. Nothing here is wired to the backend, and no frontend or backend source code was changed.

**Status: direction chosen by the board on Nov 29, 2026 ([ROM-27](/ROM/issues/ROM-27)): Direction B "Shelf" plus the "Now playing" row from Direction A.** The engineering decisions that follow from it are recorded in `ARCHITECTURE.md` (section "Decisions"). Still to design: the login screen (see "Board decision" below).

**How to view:** open `index.html` in any browser (double-click it). You don't need a server, a build step or a network connection. Every page has:

- a dark **mockup bar** at the top for moving between screens (not part of the product);
- a **theme button** in the app header that cycles System → Light → Dark. You can also force a theme with `?theme=light` or `?theme=dark` in the URL;
- a yellow **Design note** at the bottom: what is shown, which API data it needs, and any new backend work (marked **NEW**). The note is for the engineers and is not part of the UI.

Resize the browser below 760 px wide to see the responsive phone layout of any page. `mobile.html` shows the main phone screens side by side.

## Screens

| Screen | File | Notes |
|---|---|---|
| Overview and board decision | `index.html` | A vs B comparison, decision, links to every screen |
| Direction A — "Showcase" (not selected, kept for reference) | `a-collection.html` | Dark-first and cinematic: "Continue playing" hero, "Now playing" row, landscape 16:9 tiles with text on the artwork, chip filters |
| **Direction B — "Shelf"** (main screen, **chosen by the board**) | `b-collection-grid.html` | **"Now playing" row** (landscape cards, text under the art, "Done" button, can be hidden), then the portrait cover grid with sidebar navigation and filters (status, platform, rating, **genre**) |
| Collection — list view | `b-collection-list.html` | Sortable table with thumbnails |
| Game detail | `game-detail.html` | Cover, one-tap status, inline rating, notes, RAWG description, actions |
| Add game | `add-game.html` | Tabs: RAWG search (results → short form) and manual entry with **release date, genres (tag input) and cover upload** |
| Edit game + delete confirm | `edit-game.html` | Pre-filled form, refresh metadata, delete confirmation. Manual games also get the release date, genres and cover fields |
| Filters, search & sort | `filters-search.html` | Active filter chips (incl. genre), live count, open sort menu |
| Wishlist | `wishlist.html` | Wanted games, "Out now / Not released yet", "I got it" → owned |
| Statistics | `statistics.html` | Hero number, tiles, status split, platforms, genres, ratings, games added per month |
| Empty / error / loading states | `empty-states.html` | First run, no results, empty wishlist, RAWG off, RAWG no match, skeleton, server down |
| Mobile layout | `mobile.html` | Seven 390 × 844 phone screens (grid with Now playing row, filter sheet with genres, detail, add, list, sign in, Sign out in the "More" menu) |
| Sign in (built-in password) | `login.html` | Only when `APP_PASSWORD` is set. One password field with show/hide, no user name, no "forgot password" (hint: the NAS owner sets it). States: default, signing in, wrong password (401), too many attempts (429, countdown from `Retry-After`), server unreachable, signed out, session ended. Light/dark, desktop/phone. "Sign out": bottom of the sidebar on desktop, "More" (⋯) menu in the phone top bar; both hidden when no password is set. API: `GET /api/session`, `POST /api/login`, `POST /api/logout` |
| App version and update badge (ADR-14, release 0.3.0) | `version.html` | Version (`v0.3.0`, 13 px muted) as the last line of the desktop sidebar footer and of the phone "More" panel. When `updateAvailable` and not dismissed: a soft accent badge with an arrow icon, the underlined link "Update X.Y.Z available ↗" to the release notes (new tab) and a × Dismiss button. States: version only, update, update + Sign out, focus on link / Dismiss, `-dev` build; light/dark; desktop and 390 px phone. API: `GET /api/version` |
| Add from photo (ADR-15, release 0.4.0) | `photo-import.html` | Reduced scope (board, Dec 1): a photo of a shelf of game **spines**, rows are **suggestions**. One dialog, four steps: photo → analysing → check → adding. Entry "Add from photo" next to "Add game" (phone: the + button opens a two-option sheet), hidden when `enabled: false`. Check step: permanent notice, photo thumbnail, N of M selected, Select all / none, "Platform for all", rows with detected text, cover, title (up to 3 matches or typed), platform (ADR-12), status. Empty states, per-row adding with Retry, errors 413 / 415 / 429 / 503 / 504. Light/dark, desktop and 390 px phone. API: `GET /api/import/status`, `POST /api/import/photo`, existing `POST /api/games` |

Shared files: `assets/app.css` (Direction B design tokens and components, light and dark themes) and `assets/mockup.js` (theme toggle and inline icon sprite). Direction A overrides the colour tokens inline in its own page.

## Board decision (Nov 29, 2026, [ROM-27](/ROM/issues/ROM-27))

Earlier versions of this file said the board approved a design on ROM-17. That was not the board's decision. This section replaces it.

1. **Direction B "Shelf", plus the "Now playing" row from Direction A.** The Designer recommended B because it scales to a real collection (6–7 covers per row on desktop, 2–3 on a phone), text never sits on artwork, and it is closest to the current frontend.
2. **"Now playing" in B:** a horizontal row of landscape 16:9 cards (RAWG art is landscape, so it isn't cropped) with the title and "platform · updated X ago" **under** the art, as in the rest of B. It shows above the grid on the unfiltered Collection view only, and is hidden while filters or search are active and when nothing is playing. Each card has a "Done" button (marks the game completed, with an Undo toast). "Hide" collapses the row and the choice is remembered.
3. **In v1 scope:** server-side genre filter, and release date, genres and cover upload for manual entry.
4. **Built-in login:** the app gets an optional single password (`APP_PASSWORD`). **The Designer adds a login screen** (light/dark, desktop and phone, wrong-password and "too many attempts" states) to these mockups before the frontend builds it.
5. **Rules:** "Refresh metadata" never overwrites an uploaded cover. RAWG platform names are shortened ("PlayStation 5" → "PS5") on the client only, when prefilling the Add form; stored data is never rewritten.
6. **Not in v1:** automatic backups and export, RAWG slug link, `completedAt`, stats endpoint, `GET /api/genres`, pagination, high-resolution covers.

## Design decisions

- **Navigation:** three areas: Collection (owned + playing + completed), Wishlist (status = wishlist) and Statistics. On desktop they sit in the sidebar; on phones they move to a bottom tab bar, with a floating "+" button for Add.
- **Status** always shows a coloured dot or icon **and** a text label, never colour alone. The four status colours were run through a colour-blind separation check in both themes. Owned = blue, Playing = orange ▶, Completed = green ✓, Wishlist = violet ♥.
- **Rating:** stored as 1–10 and shown as 5 stars with halves. To set it, use the stars (left half of a star = half star), the −/+ stepper or the arrow keys.
- **Cover format:** portrait 3:4 with a centre crop. RAWG images are mostly landscape, so some art will be cropped. Direction A avoids this by using 16:9 tiles.
- **Covers in mockups** are coloured placeholder blocks, not real cover art. Real covers will replace them. A game without a cover shows a neutral "No cover" placeholder (see "Celeste Classic").
- **Filters** apply instantly. They stay in the URL so a filtered view can be bookmarked, and active filters are repeated as removable chips.
- **Theme:** follows the OS by default. The user can override it and the choice is kept in localStorage.
- **Accessibility:** WCAG AA contrast in both themes (body text ≥ 4.5:1; the lowest text pair is 4.96:1, and control borders and stars are ≥ 3:1). Every interactive element has a visible 2 px focus ring. Body text is 15–16 px, inputs are 16 px (no iOS zoom), touch targets are ≥ 44 px, and reduced-motion and forced-colours modes are respected. Every chart has a "Show as table" view.
- **Sign in:** a full-page screen outside the app shell, in the Direction B style (logo + three placeholder covers). No "remember me" (the session already lasts 30 days) and no confirmation before signing out. Errors stay in the card and are announced through one `role="alert"` region; busy and countdown buttons use `aria-disabled` so focus is not lost. Mockups only contain the placeholder text "sample-text", never a real password.
- **Sample data:** a 126-game collection with 22 wishlist items. The grids show a representative subset.

## Version and update badge (ROM-61, ADR-14)

- **Placement:** desktop: the sidebar footer, now always rendered (badge, then Sign out when a password is set, then the version). Phone: the "More" (⋯) top-bar button is **always present**; its panel holds the badge first, then Theme, Sign out (login on only) and the version.
- **Phone "More" becomes a disclosure, not an ARIA menu** (button with `aria-expanded`/`aria-controls` + a plain panel). A `role="menu"` cannot hold a link with its own Dismiss button or static version text. Flagged for the Frontend estimate.
- **Discoverability on the phone:** while the badge is visible, a small accent dot sits on the "More" button and its name becomes "More, update available". Nothing else: no toast, no modal, no banner.
- **Not colour-only:** arrow icon + words + underlined link + external-link icon; real border, so it survives forced-colours mode.
- **Dismiss** stores `latest` in `localStorage` `gc.update.dismissed` and moves focus to the version text (`tabindex="-1"`). The badge comes back only for a different (newer) release. Announced once per page load through a polite `role="status"` region.
- **Failures:** check off, check failed and up to date all look the same (version only). If `GET /api/version` itself fails, the version line is hidden too.
- Sample data: running `0.3.0`, latest `0.3.1` (0.3.0 is the first release with the feature, so the first badge anyone sees will be for a later version).

## Add from photo (ROM-70, ADR-15)

- **Kept simple:** one modal dialog in four steps, with the same look as "Add game". Full-screen on the phone, buttons pinned to the bottom. No box overlay on the photo, no second screen.
- **The promise is narrow on purpose:** the upload step says "Photograph a shelf of game spines" and "Box fronts are not supported". The check step keeps the notice "These are suggestions. Check every row before adding." visible all the time (sticky on the phone, not dismissible).
- **What was read is shown** under each title in small monospace ("Read: “GRAN TURISMO5”"), so a wrong match is easy to spot.
- **Ticked by default** = backend `preselected` **and** not already in the collection (same `rawgId` and platform, checked in the SPA). Unsure rows are unticked with an "Unsure match" tag (icon + words, never colour only). Selected rows also get a 3 px accent bar.
- **Platform:** starts from the spine hint when it is in the ADR-12 list, otherwise empty. "Platform for all" + "Apply to all" overwrites every row; later per-row edits stay. A ticked row without a platform blocks "Add N games" with a per-row "Choose a platform" message.
- **Analysing** has no fake percentage (one request): indeterminate bar, elapsed time, "up to a minute", Cancel. 429 keeps the photo and counts down from `Retry-After`.
- **Adding** is sequential, one `POST /api/games` per row, with per-row state, Retry on a failed row, Stop, and a summary.
- **Phone camera:** two inputs, "Take a photo" (`capture="environment"`) and "Choose from library", because `capture` alone would force the camera.
- Backend: nothing beyond ADR-15. New icon `camera` in `assets/mockup.js`.

## Backend work for the CTO

### In v1 scope (board decision; specified in `ARCHITECTURE.md`, "API contract — planned")

| Item | Screens | Notes |
|---|---|---|
| `genre` filter param on `GET /api/games` | Filters, grid sidebar, mobile filter sheet | Server-side, comma-separated like `status` (`genre=Action,RPG`), matches games with **any** of the selected genres, case-insensitive on the stored JSON array. Genre list and counts can be computed client-side or come from a small `GET /api/genres` → `[{ name, count }]` |
| `releaseDate` and `genres` on `POST` / `PATCH /api/games` | Add (manual entry), Edit (manual games) | Already accepted by the backend. `releaseDate`: ISO date or null (B1 adds a real-calendar-date check). `genres`: array of strings |
| Cover upload | Add (manual entry), Edit (manual games) | e.g. `POST /api/games/:id/cover` (multipart; JPG, PNG or WebP; ≤ 5 MB) and `DELETE /api/games/:id/cover`. Store it next to the cached RAWG covers on the NAS volume and serve it through the same `coverUrl`. Delete the file when the game is deleted. Confirmed: "Refresh metadata" never overwrites an uploaded cover |

The "Now playing" row needs **no new backend work**. It filters `status = playing` and sorts by `updatedAt`, so check that `GET /api/games` returns `updatedAt`.

### Not in v1 (kept for later)

| Item | Where | Notes |
|---|---|---|
| RAWG slug, for a "View on RAWG" link | Detail | Use `rawg.io/games/<id>` if it redirects, otherwise drop the link |
| Platform-name normalisation (RAWG "PlayStation 5" vs "PS5") | Add game | A small client-side map, not a backend feature (confirmed by the board) |
| `completedAt` / status history | Statistics | Only for "completed this year"; not shown in the mockups |
| `GET /api/stats`, pagination | Stats, grid | Only for very large collections |
| High-resolution cover cache | Direction A only | Not needed, since A was not selected |

## Regenerating

The HTML files are the deliverable. They were generated from `_generator/` so that all screens share the same sample data. To apply a revision, edit the generator and run `python3 design/_generator/build.py`. Engineers can ignore this folder.
