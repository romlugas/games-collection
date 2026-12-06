# Games Collection — design mockups

Static HTML/CSS mockups for the Games Collection UI. Nothing here is wired to the backend, and no frontend or backend source code was changed.

**Status: direction chosen by the board on Nov 29, 2026 ([ROM-27](/ROM/issues/ROM-27)): Direction B "Shelf" plus the "Now playing" row from Direction A.** The engineering decisions that follow from it are recorded in `ARCHITECTURE.md` (section "Decisions"). The login screen is done (`login.html`). RAWG search & link (`rawg-link.html`, ROM-92 / ROM-93, release 0.6.0) was approved by the board on Dec 2, 2026; engineering decisions in ADR-17.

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
| **Direction B — "Shelf"** (main screen, **chosen by the board**) | `b-collection-grid.html` | **"Now playing" row** (landscape cards, text under the art, "Done" button, can be hidden), then the **filter bar** (Status ▾, Platform ▾, Genre ▾, sort, Grid/List, ROM-112) and the portrait cover grid. The sidebar is navigation only |
| Collection — list view | `b-collection-list.html` | Sortable table with thumbnails |
| Game detail | `game-detail.html` | Cover, one-tap status, inline rating, notes, RAWG description, actions |
| Add game | `add-game.html` | **Three tabs (ROM-104, for 0.7.0, approved by the board on Dec 2): From photo (default when photo import is on) · Search RAWG · Manual entry.** Which tab opens from where, photo import / RAWG off, phone, motion. Search RAWG (results → short form) and manual entry with **release date, genres (tag input) and cover upload** unchanged |
| Edit game + delete confirm | `edit-game.html` | Pre-filled form, refresh metadata, delete confirmation. Manual games also get the release date, genres and cover fields |
| **Filters, search & sort** (ROM-112, release 0.8.0) | `filters-search.html` | Filter bar above the results: Status (multi), Platform (single), Genre (multi, scrolls) menus with counts, sort and Grid/List on the right; chips row with Clear all; live count. States board: idle, each menu open, chips, sort open, light + dark at 1280 px; phone 390 px light + dark with the bottom sheet **without Minimum rating** |
| Wishlist | `wishlist.html` | Wanted games, "Out now / Not released yet", "I got it" → owned |
| Statistics | `statistics.html` | Hero number, tiles, status split, platforms, genres, ratings, games added per month |
| Empty / error / loading states | `empty-states.html` | First run (ROM-104: one “Add your first game” button when photo import is on; unchanged when off), no results, empty wishlist, RAWG off, RAWG no match, skeleton, server down |
| Mobile layout | `mobile.html` | Seven 390 × 844 phone screens (grid with Now playing row, filter sheet with genres, detail, add, list, sign in, Sign out in the "More" menu) |
| Sign in (built-in password) | `login.html` | Only when `APP_PASSWORD` is set. One password field with show/hide, no user name, no "forgot password" (hint: the NAS owner sets it). States: default, signing in, wrong password (401), too many attempts (429, countdown from `Retry-After`), server unreachable, signed out, session ended. Light/dark, desktop/phone. "Sign out": bottom of the sidebar on desktop, "More" (⋯) menu in the phone top bar; both hidden when no password is set. API: `GET /api/session`, `POST /api/login`, `POST /api/logout` |
| App version and update badge (ADR-14, release 0.3.0) | `version.html` | Version (`v0.3.0`, 13 px muted) as the last line of the desktop sidebar footer and of the phone "More" panel. When `updateAvailable` and not dismissed: a soft accent badge with an arrow icon, the underlined link "Update X.Y.Z available ↗" to the release notes (new tab) and a × Dismiss button. States: version only, update, update + Sign out, focus on link / Dismiss, `-dev` build; light/dark; desktop and 390 px phone. API: `GET /api/version` |
| “From photo” tab of Add game (ADR-15, release 0.4.0; tab since ROM-104) | `photo-import.html` | Reduced scope (board, Dec 1): a photo of a shelf of game **spines**, rows are **suggestions**. Four steps: photo → analysing → check → adding, now inside the first tab of “Add a game” (no separate button or phone sheet any more). Leaving mid-flow (tab switch keeps the analysis, close discards, “Discard N suggestions?”), the 20-row list on the phone. Check step: permanent notice, photo thumbnail, N of M selected, Select all / none, "Platform for all", rows with detected text, cover, title (up to 3 matches or typed), platform (ADR-12), status. Empty states, per-row adding with Retry, errors 413 / 415 / 429 / 503 / 504. Light/dark, desktop and 390 px phone. API: `GET /api/import/status`, `POST /api/import/photo`, existing `POST /api/games` |
| Motion and the Animations setting (ROM-75, after 0.4.0) | `motion.html` | Animated, interactive mockup. A sticky preview bar switches **Full / Reduced / Off**, the width (Desktop / Phone 390) and the theme; "Slow motion ×4" is a review aid only. Shows (1) the grid: cover fade-in, hover lift, filter/sort reordering; (2) Add a game with its three tabs (photo step change and tab switch, ROM-104), Filters side panel / phone bottom sheet, Delete confirmation; (3) feedback: game added / deleted with Undo, status change, rating stars, toasts; (4) where the setting lives: the Appearance card of the **Settings** screen since 0.9.0 (the ROM-81 "Display" popover is gone), light and dark; (5) the spec table, with the **+ add menu** row. A live + menu sits in the dialogs stage of section 2. Backend: none |
| **Consoles** grid (ROM-82) | `consoles.html` | New section between Collection and Wishlist. Generated tiles (no photo), condition, year, estimated value, “N games” link to the Collection filtered by platform, totals strip, sort, mockup-only motion preview (Full / Reduced / Off) |
| Console sheet | `console-detail.html` | Status Owned / Wishlist, condition, purchase date, price, estimated value, serial (Copy), accessories with quantities, notes, “Your games for this console” |
| Add / edit console + delete | `console-edit.html` | Reuses the game dialog: owned form, wishlist short form, accessories editor, “N games will show on this console” note, delete confirmation (“your games stay”) |
| Consoles on the phone | `consoles-phone.html` | 12 phone screens, light and dark: 4-tab bottom bar, grid, sheet, add, Wishlist › Consoles, “I got it” toast, game sheet, statistics |
| **RAWG search & link** (ROM-92, release 0.6.0) | `rawg-link.html` | One shared search dialog (phone: bottom sheet). (1) Photo import check step: “Search something else” on every row, including “No match”; a pick updates and ticks the row. Variant B (3 inline candidates) shown for the ADR, not recommended. (2) Game sheet: “Link to RAWG” (not linked) / “Fix RAWG link” (linked). (3) Before/after confirmation with “Your cover is kept”, “Keep my title” and the “Already in your collection as X on PS4” note. (4) Errors: no RAWG key (actions hidden), RAWG down / timeout, 429. (5) Live motion demo, Full / Reduced / Off. Light/dark, desktop and 390 px phone |
| **+ add menu** (ROM-142, release 0.9.0; mockup ROM-155) | `add-menu.html` | The single + button at the bottom right of every screen, desktop and phone. Two choices, **Add game** / **Add console**; on the Wishlist page **Add game to wishlist** / **Add console to wishlist**. Live page (Collection / Wishlist switch, Full / Reduced / Off), states board at 1280 px light + dark (closed, open, keyboard focus, Wishlist, toast) and six 390 px phones. Backend: none |
| **IGDB images: Settings** (ROM-158, release 0.10.0) | `igdb-settings.html` | New **IGDB images** card under the RAWG one: Client ID (text) + Client Secret (password), status (not configured / saved, Client ID ends with … / from env), Save with “Checking…”, Twitch errors, Remove with a confirmation, “Images from IGDB.com”, and the **Find missing images…** entry with counts. Live card, states board 1280 px light + dark, four phones |
| **IGDB images: Choose cover** (ROM-158) | `igdb-cover.html` | Game sheet action “Choose cover (IGDB)”, also inside an empty cover; “Cover: From RAWG / From IGDB / Uploaded by you” line. Dialog prefilled with title + platform, portrait cover grid (radio group), select then “Use this cover”; loading, no result, IGDB down, 429; extra step when replacing an uploaded cover. Phone sheets |
| **IGDB images: Console logos** (ROM-158) | `igdb-logos.html` | Logo study (5 placeholder logos × 4 backgrounds × light / dark) and the **plate decision**; console cards, sheet (Choose logo, Remove logo), “Choose logo (IGDB)” dialog with a Light / Dark preview switch; phones. Cards without a logo keep the generated tile |
| **IGDB images: Find missing images** (ROM-158) | `igdb-batch.html` | Batch fill in one dialog: Choose (counts) → Find (progress, Cancel / Stop and review) → Review (sure ticked, to check with up to 3 candidates, no match, failed) → Save (progress, Stop) → Summary (Saved / Skipped / Failed / Not changed, Retry). Desktop light + dark and six phones |
| **Console models** (ROM-169 proposal, mockups ROM-170) | `console-models.html` | Several models / editions of one platform (draft ADR-20): grid grouped by platform (“PS3 · 3 consoles · 41 games”) and a flat sort, console sheet with “Add another PS3” and the logo picker “Matches your model”, Add / Edit dialog with the model picker and edition suggestions, “Add another PS3” prefilled, the one-time “Match models” banner + review, game sheet “Plays on your console”, statistics “8 consoles · 4 platforms” and “Games per platform”. Desktop 1280 px and 390 px phone, light and dark. `?shot=<frame id>` shows one frame alone (PNG export) |
| **Settings screen** (ROM-143, release 0.9.0; mockup ROM-155) | `settings.html` | `/settings`: **Appearance** (Theme System / Light / Dark, Animations Full / Reduced / Off) and the **RAWG API key** card (ADR-18). Sidebar → Settings, phone More (⋯) → Settings. Live page (theme and animations apply, fake key save / remove), states board at 1280 px light + dark: key from the variable, no key, saved, checking, wrong format, rejected, remove confirmation, status unknown, server unreachable, keyboard focus; six 390 px phones. Backend: the shipped `GET/PUT/DELETE /api/settings/rawg` |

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

- **Navigation:** four areas: Collection (owned + playing + completed), Consoles (owned consoles, ROM-82), Wishlist (games and consoles with status = wishlist) and Statistics. On desktop they sit in the sidebar; on phones they move to a bottom tab bar, with a floating "+" button for Add. Since 0.9.0 the + is on every screen, desktop included, and opens Add game / Add console (`add-menu.html`); Settings sits at the bottom of the sidebar and in the phone More panel (`settings.html`).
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

## "From photo" as the default tab of "Add game" (ROM-104, for ROM-103, release 0.7.0)

Board brief (ROM-103): remove the separate "Add from photo" entry and make it a new tab of "Add game", opened by default. Status: **approved by the board on Dec 2, 2026** (ADR-15 amendment in ARCHITECTURE.md). See `add-game.html` (tabs, which tab opens, fallbacks, phone) and `photo-import.html` (the flow inside the tab, leaving mid-flow, 20-row list on the phone).

- **Tabs:** **From photo** (camera) · Search RAWG · Manual entry. The dialog title ("Add a game") and the two existing tabs keep their current names. Phone: three equal tabs, text only, 48 px high.
- **Which tab opens:** From photo when photo import is on, from "Add game", the + button, "Add your first game" and the console sheet. A caller that asks for a tab keeps it ("Add “zelda”" → Search RAWG with the query). **Board decision:** on the Wishlist page, open on Search RAWG, because you photograph games you own; the photo tab stays one tap away.
- **Photo import off** (`/api/import/status` → `enabled: false`): no photo tab at all, the dialog opens on Search RAWG (Manual entry if RAWG is off too): exactly today's dialog. The set of tabs is fixed when the dialog opens; if the status is not known yet, no photo tab this time, and nothing switches under the user.
- **RAWG key missing, photo import on:** opens on From photo, Search RAWG disabled as today, and one line in the upload step says titles are read but not matched.
- **Check step (long list):** inside the tab. Title, × and the tab strip stay at the top; the list scrolls inside the panel; "Cancel / Add N games" stays at the bottom. On the phone the "These are suggestions…" notice is pinned under the tabs too. About five rows are visible at a time on a 390 × 844 phone (20-row sample in the mockup).
- **Leaving mid-flow:** switching tab keeps the analysis running and the results, ticks and edits. The photo tab then shows a spinner, later a count badge (also in its accessible name), and a polite status line in the open tab offers "Check them". Nothing switches tab by itself. Closing the dialog during analysis aborts the request without a question; on the check step with ticked rows it asks "Discard N suggestions?" (focus on "Keep checking"). The photo is never stored.
- **While adding:** the other tabs are `aria-disabled` and × is hidden (Stop is the way out); they come back on "Done".
- **Entry points removed:** the desktop "Add from photo" button and the phone two-option sheet (`AddChoice`). Updated pages: `add-game.html`, `photo-import.html`, `empty-states.html`, `mobile.html`, `motion.html`, `rawg-link.html` (check step header), `index.html`.
- **Motion:** tab switch = the step-change token (200 ms, fade + 12 px slide, direction by tab order; Reduced = fade, Off = instant). Dialog open / close unchanged. Live in `motion.html`, section 2.
- **Backend / API:** none. Frontend: `PhotoImport` becomes a panel of `AddGame` (state kept in `AddGame` so it survives tab switches), remove `photoOpen`, the top-bar button and `AddChoice`.
- Also fixed in the mockup: the photo thumbnail of the desktop check step overlapped the count bar (CSS only).

## Add from photo (ROM-70, ADR-15)

- **Kept simple:** one modal dialog in four steps, with the same look as "Add game". *(Since ROM-104 these steps live in the "From photo" tab of "Add a game", see above.)* Full-screen on the phone, buttons pinned to the bottom. No box overlay on the photo, no second screen.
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
| `genre` filter param on `GET /api/games` | Filters (filter bar since ROM-112), mobile filter sheet | Server-side, comma-separated like `status` (`genre=Action,RPG`), matches games with **any** of the selected genres, case-insensitive on the stored JSON array. Genre list and counts can be computed client-side or come from a small `GET /api/genres` → `[{ name, count }]` |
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

## Motion (ROM-75)

Board brief: subtle and fluid, 150–300 ms, fades and light slides, no bounce, never slows use. Priority: grid and cards, dialogs and panels, action feedback. **No page-to-page transitions.** Always on by default, with a per-device setting to reduce or turn it off. Implementation is a separate Frontend ticket after release 0.4.0, planned by the CTO. See `motion.html`.

### Rules

- **Only `transform` and `opacity` are animated.** Never width, height, top/left, colours or `box-shadow`. The bigger hover shadow is a pre-drawn layer whose opacity changes (today's frontend transitions `box-shadow` on `.card` and `.np-card`; change that).
- **Nothing waits for an animation.** Focus moves into a dialog at once and back to the opener on close. A closing dialog or sheet stops catching clicks immediately. A new filter or sort cancels running animations and starts from the current state.
- **Exits are shorter than entrances.** Enter with ease-out, leave with ease-in, move with ease-in-out. No spring, no overshoot, no bounce, no loops (except loading indicators).
- **No library.** CSS transitions for hover and press; the Web Animations API (`element.animate`) for enter/exit and FLIP reordering. A ~60-line `motion.ts` helper is enough: `level()`, `play(el, keyframes, duration, easing)`, `flip(container, mutate)`. `motion.html` contains a working reference of the three functions.
- **Phone and iPad:** FLIP only for cards in or near the viewport, and skipped above ~150 visible cards. Stagger is capped at the first 10 covers (≤ 300 ms in total). No permanent `will-change`.

### Tokens

```css
:root {
  --dur-fast: 120ms;  --dur-base: 200ms;  --dur-slow: 280ms;
  --ease-out:  cubic-bezier(.2, .8, .2, 1);   /* things that enter */
  --ease-in:   cubic-bezier(.4, 0, 1, 1);     /* things that leave */
  --ease-move: cubic-bezier(.4, 0, .2, 1);    /* things that move */
  --m-move: 1;                                 /* multiplies every translate / scale distance */
}
:root[data-motion="reduced"] { --m-move: 0; }
:root[data-motion="off"] { --dur-fast: 0ms; --dur-base: 0ms; --dur-slow: 0ms; --m-move: 0; }
:root[data-motion="off"] *, :root[data-motion="off"] *::before, :root[data-motion="off"] *::after { transition: none !important; animation: none !important; }
```

### What animates where

| What | Duration | Easing | Full (default) | Reduced | Off |
|---|---|---|---|---|---|
| Card hover (desktop) | 120 ms | `out` | Cover lifts 3 px; a pre-drawn shadow layer fades in; quick-action button fades in | Shadow and button fade, no lift | Instant |
| Button / chip press | 120 ms | `out` | Scale to 97 % while pressed | None | None |
| Cover appears (image ready) | 240 ms | `out` | Fade in + rise 8 px; space is reserved, no layout shift. Stagger 30 ms, first 10 visible covers only (≤ 300 ms) | Fade only | Instant |
| Filter / sort / search change | 150 + 280 ms | `in, move` | Leaving cards fade + shrink to 96 % (150 ms), the others glide to their new place (FLIP, 280 ms), new ones fade in | Leaving cards fade; moved and new cards fade in (200 ms) | Instant |
| Dialog open (Add a game, Edit) | 220 ms | `out` | Backdrop fades; dialog fades in, rises 8 px from 98 %. Phone (full screen): rises 24 px, 260 ms | Fade only | Instant |
| Dialog close | 150 ms | `in` | Fade + 98 % (phone: drop 16 px). The page behind is usable at once | Fade only | Instant |
| Confirmation (Delete) | 160 ms / 150 ms | `out / in` | Fade + scale from 96 % | Fade only | Instant |
| Filter bar menus (Status / Platform / Genre) and sort menu, desktop (ROM-112) | 120 ms / 120 ms | `out / in` | Menu fades in and rises 4 px under its trigger; closes with a fade; the trigger chevron turns 180°. Same token for the sort menu | Fade only | Instant |
| Side panel (desktop) / filter sheet (phone) | 280 ms / 200 ms | `out / in` | Panel slides 32 px from the right + fades. Phone: sheet slides up from the bottom edge | Fade only | Instant |
| Step change inside a dialog (photo import) and tab switch in “Add a game” (ROM-104) | 200 ms | `out` | New step / panel fades in, slides 12 px (forward or to a tab on the right: from the right; back or to a tab on the left: from the left) | Fade only | Instant |
| Toast in / out | 200 ms / 150 ms | `out / in` | Rises 12 px + fades in; leaves by fading and dropping 8 px; other toasts glide (FLIP) | Fade only | Instant |
| Game added | 240 ms + ring 1.6 s | `out` | New card fades/scales in at its sorted place, neighbours glide; accent ring fades out; toast | Card and ring fade | Card appears, no ring; toast still shown |
| Game deleted / Done (Now playing) | 150 + 280 ms | `in, move` | Card fades + shrinks to 96 %, neighbours close the gap (FLIP); Undo toast | Card fades; neighbours fade in place | Instant; Undo toast still shown |
| Status change | 180 ms | `out` | Badge cross-fades and settles from 92 % (no overshoot), on the detail and the card | Fade only | Instant |
| Rating stars | 180 ms | `out` | Newly filled stars scale in from 80 %, 25 ms apart; number fades | Fade only | Instant |
| Loading: skeleton / spinner / photo progress | 1.4 s loop | `linear` | Shimmer, spinner, sliding bar (unchanged) | No shimmer; spinner slowed to 2.4 s; bar pulses | Static: plain skeleton, static ring + “Loading…”, striped bar + elapsed time |

Not animated on purpose: page navigation, focus rings, text, colours, layout size, scrolling.

### The "Animations" setting

- **Values:** Full (default) / Reduced (fades only: nothing slides, scales or moves) / Off (nothing animates; toasts, Undo and loading text still appear).
- **Stored per device** in `localStorage` `gc.motion` = `full | reduced | off`, like the theme (`gc-theme`) and the view (`gc.view`). Applied as `<html data-motion="reduced|off">` before first paint (same place as the theme) and updated at once when it changes. No backend.
- **Default when nothing is stored:** Full on every device (board decision, ROM-81). The setting does **not** follow the OS `prefers-reduced-motion` preference; only the user picks Reduced or Off. Every OS reduced-motion rule in the stylesheets is gone: `<html data-motion>` is the single source.
- **Where it lives (superseded in 0.9.0):** since release 0.9.0 (ROM-143) Theme and Animations are the **Appearance** card of the **Settings** screen, see `settings.html` and the 0.9.0 section below. The original ROM-81 design, kept for history: a new **"Display"** settings group with **Theme** and **Animations**, the two per-device display preferences. *Desktop:* the theme icon button in the top bar becomes a **"Display settings"** button (sliders icon) that opens a small popover (Theme: System / Light / Dark; Animations: Full / Reduced / Off; "Saved on this device only"). *Phone (390 px):* the same two groups replace the "Theme" row at the top of the "More" (⋯) panel, above Sign out and the version.
- **Why a popover, not a settings page:** the app has no settings page and these are the only two display preferences; a page would add navigation for two controls. The cost is one more click to change the theme on desktop (two instead of one). If the board prefers to keep the one-click theme button, the alternative is to keep it and add the sliders button next to it, with the popover holding only Animations.
- **Accessibility:** native radio groups in a `fieldset` with a `legend` (arrow keys move, visible 2 px focus ring), 36 px segments on desktop and 40 px in the phone panel (each panel row is ≥ 44 px), and a one-line description linked with `aria-describedby`. The popover is a disclosure like the phone "More" panel: Esc and an outside click close it, and focus returns to the button.

### Frontend work to flag for the estimate (no backend work)

1. Motion tokens and `data-motion` in `theme.css`; boot code applies the stored level before first paint.
2. `motion.ts` helper (`level`, `play`, `flip`) on the Web Animations API.
3. **Exit animations:** `Modal`, `FilterSheet`, `ConfirmDelete`, toasts and removed cards unmount at once today. They need a short "closing" state (stay mounted ~150 ms, then unmount; skipped in Off).
4. FLIP on the grid, list rows and Now playing row, keyed by game id.
5. Hover shadow as an opacity layer instead of a `box-shadow` transition.
6. ~~The Display popover (desktop) and the two radio groups in the phone "More" panel.~~ Replaced in 0.9.0 by the Settings screen (ROM-143).

## Consoles (ROM-82)

Board brief: consoles can be owned or wished for, like games; no photo; automatic link to games by platform; a new Consoles section with its own grid and dialog; statistics cover consoles. Validated by the board on Dec 1, 2026 (see "Board answers" below).

### Decisions

- **Navigation:** Consoles sits between Collection and Wishlist in the sidebar (count = owned consoles) and becomes the **4th tab of the phone bar** (Collection, Consoles, Wishlist, Stats), so it is one tap away. The phone “More” menu is unchanged. The + button adds a console on the Consoles tab and a game everywhere else. The desktop top-bar button reads “Add console” on Consoles pages.
- **No photo → generated tile:** 16:10 tile with the platform label in large white type, the edition under it, a console icon, on a colour band per family (PlayStation blue, Nintendo red, Super Nintendo / GameCube violet, Game Boy green). No logos or artwork. White text on the bands is ≥ 5.8:1 (Game Boy green, the lightest), ≥ 8:1 for the others.
- **Name = platform + edition.** The platform comes from the ADR-12 list (Home + Handheld groups; the PC group Steam / Emulation / Hack is left out for consoles). Edition / model is free text with suggestions (Slim, Pro, Digital edition, OLED, Lite, Collector). Two consoles of the same platform are allowed.
- **Condition:** New (sealed), Like new, Good, Worn, Faulty. Shown as a badge with a dot and the word, never colour only.
- **Accessories:** a list of `{ name, quantity }` the user owns (“Controller (DualSense) × 2”, “Original box × 1”), edited as rows with a stepper, plus quick-add chips. Not listed = not owned, so there is no “missing” state to maintain.
- **Link with games:** exact match on the stored `platform` string. Console card and sheet: “31 games” (link to the Collection filtered on the platform, existing filter) and the first 5 covers on the sheet. Game sheet: a “Plays on your console” block with the matching owned consoles, or “No Switch console in your collection. Add a console”. Hidden for the PC group. The Add/Edit dialog says “31 PS5 games will show on this console” before saving, so the automatic link is visible.
- **Wishlist:** a **Games | Consoles** switch on the Wishlist page (`wishlist.html#consoles` opens the Consoles tab). The game filters and sort only show on the Games tab. Wished consoles have a short form (platform, edition, expected price stored as `estimatedValue`, notes). “I got it” sets the status to owned at once; the toast offers **Add details** (opens Edit on the purchase section) and **Undo**. The sidebar Wishlist count is games + consoles (24).
- **Owned → Wishlist** keeps the hidden purchase fields and accessories (nothing is deleted by a status switch).
- **Delete** says “Your 31 PS5 games stay in your collection”. Games are never touched by console actions.
- **Statistics:** a “Consoles” section at the end of `statistics.html`: consoles owned (+ wished), total paid, estimated value with the difference (arrow + sign + words), games with / without a console, “Games per console” bars and “Value per console” paired bars (paid grey, estimated accent, legend, tooltips, “Show as table”). Hidden when there are no consoles.
- **Motion (ROM-75):** no new animation. Console cards use the game-card rules (hover lift 3 px with a pre-drawn shadow layer, appear fade + 8 px rise with a 30 ms stagger, FLIP on sort, removal fade + 96 % with Undo). Add/Edit and Delete use the existing Modal / ConfirmDelete animations; the phone full-screen dialog rises 24 px. Reduced = fades only, Off = instant. `consoles.html` has a mockup-only preview bar to switch the level and replay the grid.

### Backend work for the CTO (flagged **NEW** in the screen notes)

| Item | Notes |
|---|---|
| Table `consoles` | `id, platform, edition, status (owned \| wishlist), condition (new \| like-new \| good \| worn \| faulty \| null), purchaseDate, purchasePrice, estimatedValue, serialNumber, notes, accessories (JSON [{ name, quantity }]), createdAt, updatedAt` |
| Routes | `GET/POST /api/consoles`, `GET/PATCH/DELETE /api/consoles/:id`, optional `?status=` filter. Behind the login like the game routes |
| Validation | `platform` non-empty string, not checked against the list (ADR-4 / ADR-12). Money as integer cents ≥ 0 or null. Real calendar date or null. ≤ 30 accessories, name 1–60 chars, quantity 1–99. Serial ≤ 60, notes ≤ 2000 |
| Game counts | Client-side from the games list (exact `platform` match), or a `gameCount` field in `GET /api/consoles`. CTO to choose |
| Frontend | New route + nav item (sidebar and 4-tab phone bar), console card/tile, sheet, dialog (reuse `Modal`), Wishlist tab switch, game-sheet block, stats section. New icons `console` and `copy` in the mockup sprite |

### Board answers (Dec 1, 2026) and validation

The board validated the consoles mockups on Dec 1, 2026 with these answers. Where a mockup differs, **these answers win**:

1. **Currency:** one app-wide currency, **EUR**. No per-console currency and no setting.
2. **Backward compatibility:** exact platform match only. PS4 games do not show on a PS5, Switch games do not show on a Switch 2.
3. **Xbox:** not added for now. Consoles use the Sony and Nintendo entries of the ADR-12 list (Home + Handheld groups). If an Xbox is needed later, a small ticket adds Xbox One and Xbox Series X|S to the list.
4. **Serial number: hidden by default** on the console sheet behind a **Show** button; **Copy** appears only once it is shown. `console-detail.html` still shows the serial in clear text: implement the hidden version. The serial never appears on cards or in search.

Implementation: ADR-16 in `ARCHITECTURE.md`, tickets under [ROM-83](/ROM/issues/ROM-83).

## RAWG search & link (ROM-92 / ROM-93, release 0.6.0)

Board brief: in the photo-import check step, let the user search RAWG for any row ("Search something else"), and let a game sheet be linked to RAWG or re-linked when the link is wrong, with a confirmation that shows what will be replaced. See `rawg-link.html`.

### Decisions

- **One search dialog for both features.** 560 px dialog on desktop, bottom sheet (up to 92 % high) on the phone. Pre-filled with the OCR text (photo import) or the game's title (game sheet). An explicit Search button (Enter works) instead of search-as-you-type, so typing does not spend the 30 searches a minute rate limit. Results show a 16:9 cover, title, year and up to 4 platforms.
- **Photo import, row action:** a small text button "Search something else" (search icon) under the detected text of **every** row, including "No match" rows. The same button on the phone (44 px high): one tap, no overflow menu. A pick **applies at once** without a confirmation, because the row is still only a suggestion: new title (first option of the title list, earlier matches kept), cover and year; the row is ticked; a "Picked by you" tag replaces "Unsure match". Platform and status stay as they were.
- **Inline candidates (optional in the brief):** shown as **variant B** for the ADR. **Not recommended for 0.6.0**: the rows get about twice as tall (up to 60 rows on a phone) and long titles wrap badly. The title list and the search dialog already cover the need.
- **Game sheet:** one action with two labels, in the action column (desktop) and the actions grid (phone), with a new `link` icon. **"Link to RAWG"** when `rawgId` is null (after Edit), **"Fix RAWG link"** when it is set (after "Refresh metadata"). In "Fix", the current RAWG game is tagged "Linked now" and cannot be picked. A result already in the collection gets an amber "In your collection (PS4)" tag.
- **Confirmation** is step 2 of the same dialog (Back keeps the query). A real table, Field / Now / After, for title, cover, release date, genres and description. Each change says "Replaced" or "Added", or "No change", so it does not rely on colour. Uploaded cover: "Your cover is kept" (ADR-3). **"Keep my title"** is unticked by default; when ticked, the RAWG title is struck through. **"Already in your collection as X on Wii U"** is an amber note and never blocks. A line lists what is never changed: platform, status, rating, notes, console link, dates added. Buttons: Cancel and **Replace**. Replace is the primary button, not red: the user's own data is untouched and RAWG data can be fetched again.
- **After Replace:** the changed fields cross-fade on the sheet, and a toast says "Game data replaced from RAWG". No Undo in 0.6.0 (it would need the previous values to be stored).
- **Errors:** no RAWG key → Link / Fix are **hidden** (like "Refresh metadata" today), and the Metadata line says "Not linked · RAWG search is off on this server". In photo import there are no matches without a key, so the row action is not shown either. RAWG down or timeout → an inline message in the dialog with "Try again", and nothing is changed. 429 → "wait a few seconds".
- **Motion (ROM-75):** no new animation type. The dialog, bottom sheet, step change, toast and "game added" ring use the existing tokens. The table and a live demo (Full / Reduced / Off, Desktop / Phone 390) are in section 5 of the page.

### Board decision and ADR

Approved by the board on Dec 2, 2026 (ROM-93). The CTO chose the dedicated `POST /api/games/:id/rawg-link` route and the `GET /api/metadata/games/:rawgId` preview, and **rejected variant B** (inline candidates) for 0.6.0. Details: ADR-17 in `ARCHITECTURE.md`, tickets [ROM-94](/ROM/issues/ROM-94) (backend) and [ROM-95](/ROM/issues/ROM-95) (frontend).

### Backend work for the CTO (flagged in the screen note)

| Item | Notes |
|---|---|
| Preview of the chosen game | **New:** `GET /api/metadata/games/:rawgId` → `{ rawgId, title, releaseDate, genres, description, coverUrl }`. Read only. The confirmation needs genres and description, which the search results do not have. 503 without a key, 502/504 when RAWG fails |
| Link / relink | **New:** `POST /api/games/:id/rawg-link` `{ rawgId, keepTitle }` → the updated game. Reuses `applyMetadata`. Never touches platform, status, rating, notes, console link or `createdAt`. Keeps an uploaded cover. On a RAWG error it changes nothing (no partial update). ADR-17 chose this new route |
| Duplicate note | Client-side, from the `rawgId` of the games already loaded. No API change |
| Photo import pick | No change: the row keeps `rawgId` + title, and the existing `POST /api/games` adds it |
| Frontend | One `RawgSearch` component used by PhotoImport and GameDetail. A dialog stacked over the photo-import dialog: focus trap and Esc close only the top one, and focus goes back to the button that opened it. New `link` icon |

## Filter bar above the results, no Minimum rating (ROM-112 / ROM-113, release 0.8.0)

Board decision (ROM-112, option 1): move the game filters out of the left sidebar into a bar above the results, and remove "Minimum rating" from the UI. See `filters-search.html` (live page + states board). Also updated: `b-collection-grid.html`, `b-collection-list.html`, `mobile.html` (sheet), `motion.html` (menu row), `index.html`; every page's sidebar is now navigation only.

### Decisions

- **Desktop bar, one row:** `Status ▾` `Platform ▾` `Genre ▾` on the left, then the existing sort menu and Grid / List on the right. It sits right under the page head ("Collection", live count) and above the chips row and the results. At 1280 px it fits on one row with room to spare.
- **Search stays in the top bar (deviation from the CTO note).** Today the search box is global (`/` focuses it), also used on Consoles and on the phone. Moving it into the bar would mean two search boxes or a different top bar per page. The top bar is directly above the filter bar, so search, filters and sort still read as one block.
- **Trigger labels:** idle "Status"; one value "Status: Completed" / "Platform: Switch" / "Genre: Action" (value bold, ellipsis after 13 characters); two or more values "Status" + a count badge. An active trigger has the accent-soft fill; an open one an accent border and a turned chevron.
- **Menus keep today's semantics:** Status multi-select (checkbox, status dot, count); Platform single choice ("All platforms" + platforms with counts; closes on pick; a platform from the URL that is not in the collection is listed with 0); Genre multi-select. Changes apply at once, as today.
- **Genre menu (deviation from the CTO note):** all genres in one scrolling list (selected first, then by count, max height 340 px), instead of "top genres + Show all genres". One click less, and arrow keys reach every genre without a hidden step. The menu scrolls inside itself and never pushes the page.
- **Chips row:** the existing `ActiveFilters`: one chip per value, "Clear all". No "Rating N+" chip. The live count stays in the page head (`aria-live="polite"`).
- **Sidebar:** navigation only (Collection / Consoles / Wishlist / Statistics with counts). No empty filters block.
- **Tablet (761–1100 px):** values collapse to the count badge, sort and view show icons only, so the bar stays on one row.
- **Phone (≤ 760 px):** unchanged "Filters · N" button + bottom sheet. Only the Minimum rating group is removed, and the badge counts status + platform + genre values.
- **Rating:** removed from the filter UI everywhere (control, chip, badge count, URL). Sorting by rating stays.
- **Keyboard / a11y:** triggers are buttons with `aria-haspopup="listbox"`, `aria-expanded`, `aria-controls`; menus are listboxes (`aria-multiselectable` for Status and Genre) with `aria-activedescendant`. Arrows move, Space/Enter toggle, Esc closes and returns focus to the trigger, Tab closes and moves on, outside click closes. Selection is shown by a check mark and bold text, not colour alone.
- **Motion (ROM-75):** see the new row in the motion table: `--dur-fast` + `--ease-out`, fade + 4 px rise; Reduced = fade; Off = instant. Today's sort menu opens without animation; the same rule should apply to it so all four menus behave alike.

### Backend work

None. The UI stops sending `minRating`; the API keeps accepting it. A bookmarked URL with `minRating` is parsed and the value dropped. Frontend scope: three menu triggers replacing `SidebarFilters` (reuse the `SortMenu` listbox logic), remove `RatingControl` from `FilterSheet`, drop `minRating` from `url.ts`, `filterModel.ts` and the active count in `App.tsx`, update the tests.

## + add menu and Settings screen (release 0.9.0, mockups ROM-155)

QA (ROM-145) found that `design/` had no mockup of these two 0.9.0 features and that `motion.html` still showed the ROM-81 Display popover. These mockups were drawn **after** the release, to match what shipped (CHANGELOG 0.9.0, `AddMenu.tsx`, `fab.css`, `Settings.tsx`, `settings.css`, `Shell.tsx`). They do not propose changes, so there is no board decision to take; the only open point is the small contrast follow-up below.

### What the mockups show

- **Shell in 0.9.0:** the top bar holds only search (plus More ⋯ on the phone). No theme button, no Add button. The desktop sidebar footer is **Settings** (a nav link, highlighted on `/settings`), then Sign out (password on only), then the version. The phone More panel is Settings, Sign out, then the version (update badge first when there is one).
- **+ add menu:** 60 × 60 px accent button, 24 px from the bottom-right corner (phone: 16 px, just above the tab bar). It opens a scrim and two 60 px choices above itself, the first one (Add game) next to the button; the + turns into a × on a grey layer. On the Wishlist page the button and the group are named "Add to wishlist" and the choices say "… to wishlist". It replaces the top-bar Add game, Add console on Consoles, the Wishlist page's two add buttons and the old phone +. The empty-state buttons stay. The page keeps 112 px (phone 168 px) of space at the bottom, and phone toasts move above the button.
- **+ menu accessibility:** a disclosure (`aria-expanded` / `aria-controls`, `role="group"`), not an ARIA menu. Focus goes to the first choice on open and back to + on Esc, on a scrim click and when the opened dialog closes. Tab past the last choice closes it.
- **+ menu motion:** a new row in the `motion.html` table: 200 ms in / 150 ms out; the choices rise 14 px from 94 % with a 45 ms stagger; the + turns 45°. Reduced = fades only; Off = instant.
- **Settings:** one column, at most 640 px wide. **Appearance** has Theme and Animations as native radio groups that apply at once, each with a description line, plus "Saved on this device only." **RAWG API key** has a status line (source and last 4 characters at most), a password field with an eye toggle ("New key" when a key is in force, "Key" otherwise), Save key ("Checking…" while RAWG verifies it), and Remove saved key (only for a key saved in the app) with a confirmation. Errors drawn: "Paste a key first.", "That does not look like a RAWG API key", "RAWG rejected this key", status unknown + Try again, server unreachable banner. The "RAWG unreachable while saving" message belongs to ROM-153 and is not drawn.
- **Secrets:** the mockups never contain a key. Typed text is "sample-text", masked fields hold "sampletextsampletext", and the hints "9c1e" / "4f2a" are made up.

### Open points (small, for the CTO)

- **Contrast of the console icon in the + menu:** on its orange tile it is 2.7:1 in the light theme (3.8:1 dark). The icon is decorative (`aria-hidden`; the words carry the meaning), so this passes WCAG. A darker orange for the icon only (`#c2491a`) gives 4.1:1. Optional follow-up.
- **Other mockup pages still draw the 0.8 top bar** (the theme button and "Add game" at the top right, and the old phone +). `add-menu.html` and `settings.html` are the reference for the 0.9.0 shell. Updating the shared shell of every page is a separate design ticket if the board wants it.

## IGDB images (ROM-156, mockups ROM-158, release 0.10.0)

Design for ADR-19 (`ARCHITECTURE.md`): IGDB gives **game covers and console platform logos only**; RAWG keeps search, details and links. Four pages, all in light and dark, desktop and 390 px phone. Covers and logos are **placeholders drawn for the mockups**, not IGDB artwork (the “Switch” mark is an abstract shape on purpose).

### Decisions

- **Settings:** one more card, “IGDB images”, under “RAWG API key”, built from the same parts (status line with source and last 4 characters of the **Client ID**, write-only fields, Checking…, Remove with a confirmation). The Client ID is a plain text field (not secret, easier to paste right); the secret is a password field with the eye toggle. Twitch's 400 is one message for the pair (“Twitch rejected this Client ID and Secret.”), since Twitch does not say which value is wrong. “Images from IGDB.com” sits at the bottom of the card. The batch entry (“Find missing images…”, with counts) lives in this card and only shows when IGDB is configured.
- **Choose cover:** one action on the game sheet, after the RAWG actions, also shown inside an empty cover. The dialog is the RAWG search dialog made wider, with a **Platform** menu next to the title (prefilled with the game's platform, “Any platform” available). A click **selects**, “Use this cover” applies: a mis-tap on a phone costs nothing. Replacing an **uploaded** cover adds a step that says the photo is deleted from the server (danger button, focus on Cancel). RAWG and IGDB covers are replaced at once with a toast; no Undo (as the RAWG link). The sheet shows the cover's source.
- **Console logos sit on a neutral plate chosen per logo, not per theme.** Light plate (#eef0f3) for dark and coloured logos, dark plate (#1d2027) for white logos, so a logo looks the same in both themes. The study on `igdb-logos.html` shows why: on today's colour tile dark and red logos disappear; straight on the card surface white logos vanish in light theme and dark ones in dark theme; a light plate always loses white logos. The frontend measures the downloaded PNG once (same-origin canvas, cached; light plate if it fails). A 4 px band in the console's family colour keeps the grid's colour cues. **A console without a logo keeps today's generated tile.**
- **Choose logo:** candidates are the platform logo first, then its versions (“Version: OLED Model”). Remote previews cannot be measured, so the dialog has a Light / Dark preview switch. Remove logo needs no confirmation (it can be picked again) and stays available when IGDB is off.
- **Batch fill** reuses the photo-import review pattern in one dialog with five visible steps (Choose, Find, Review, Save, Summary). Sure matches are ticked; rows to check show up to 3 candidates as a small radio group and are ticked only when you pick one; no match and failed rows cannot be ticked and offer “Search IGDB…” / “Try again”. Find can be cancelled (nothing saved) or stopped early to review what was found. Save can be stopped after a question; what is saved stays. The UI says “Save” rather than “Apply”.
- **Motion:** no new animation type. Dialogs, bottom sheets, step changes, cross-fades and toasts use the ROM-75 tokens and the Full / Reduced / Off setting.

### Backend work for the CTO

Nothing beyond ADR-19. Two optional points, flagged in the screen notes:

- `GET /api/igdb/games`: a `platformFallback: true` flag would let the dialog say “Nothing on PS4: showing every platform”. Without it the UI says nothing.
- `PUT /api/settings/igdb`: an `error` text that tells a format error from a Twitch refusal would make the message exact (the UI checks the format first, so it works without it).

DevOps (ROM-160): the Settings link points to a README anchor `#igdb-images`.

## Console models (ROM-169)

Mockups for the **proposal** in `docs/proposals/ADR-20-console-models.md` (branch `feature/ROM-169-console-models-proposal`). Nothing is built until the board decides on ROM-169. This section describes the layout only; the decisions stay with the board and the CTO.

Sample data: 3 PS3 (Original “Fat” 60 GB, Slim 120 GB, Super Slim 500 GB), 2 Game Boy Color (Atomic Purple, Pokémon edition), 2 Game Boy Advance SP (AGS-001 Platinum, AGS-101 NES Classic), a Switch OLED, and a wished GBA SP AGS-101. That is 8 owned consoles on 4 platforms. Some units have a placeholder logo; the others keep the generated tile, which shows the model under the platform.

### Layout

- **Names:** the card title is the platform and the subtitle is model · edition. The full name, used on the sheet, game sheet, statistics and for screen readers, looks like “PS3 Slim · 120 GB” or “Game Boy Advance SP (AGS-101) · NES Classic”. When a model label only repeats the platform (Game Boy Color), it is left out.
- **Grid:** with the Platform sort (the default), the grid has one `h2` header per platform: a family colour mark, then the platform, “N consoles” and an “N games” link. A platform with one unit gets a header too. Inside a group, units follow catalogue order and then edition. The game count moves from the cards to the header. Other sorts stay a flat grid where every card keeps its count. The totals strip gets a “Platforms” figure.
- **Sheet:** the details show a Model fact (label, codes, year) next to “Edition / colour”, plus a “Your other PS3 consoles” list. The actions are Edit, Delete, **Add another PS3**, Choose logo (IGDB) and Remove logo. In the logo picker, the IGDB version that matches the model comes first, with the badge “Matches your model”.
- **Dialog:** Platform, then **Model** (a custom listbox using the sort-menu keyboard pattern: label, codes in small text, year, and “Other / not listed” last; a bottom sheet on the phone), then **Edition / colour** (free text with suggestion chips where the catalogue has some). A platform with one model gets that model preselected. In “Add another PS3”, a note says what was copied. Serial number, purchase date, price paid and notes are empty (dashed fields), and focus is on Edition / colour.
- **Match models:** a dismissible banner on the Consoles page opens a review dialog (a bottom sheet on the phone) built like the photo-import / IGDB batch review. Filter chips (All / Sure / To check), then one row per console: Now → After, with the matched words highlighted and underlined. Sure rows are already ticked. A row to check offers the candidate models as radios. Each row has a “Keep my text as is” switch. Nothing is saved before “Apply to N consoles”.
- **Game sheet:** “Plays on your console” lists every owned unit of the platform by full name. Wished units are not listed. There is no per-game unit picker.
- **Statistics:** a tile reads “8 consoles · 4 platforms”. **Games per platform** has one bar per platform with the unit count under the label, so each game is counted once. **Value per console** stays per unit, labelled with the full name.

### Points for the CTO (flagged in the screen note)

- **Check rows:** “SP Platinum” matches the alias “sp” of two models. The ADR drops such rows; the mockup shows them as “Check: pick a model”. Showing them needs `candidates` in `model-suggestions`.
- **Platforms with one model** (Game Boy Color): the mockup suggests that model with the edition unchanged. The ADR's alias rule would not.
- **Overlapping aliases:** “Super Slim” also contains “slim”, so the matcher should prefer the longest alias. `editionAfter` should also trim leftover separators (“OLED · White” → “White”).
- **Logo picker:** the frontend needs to know which result matches the model: a `matchesModel` flag, or a comparison with the catalogue's `igdbVersion`.
