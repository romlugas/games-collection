# Browser regression suite

Run it from the repository root with `scripts/qa.sh`. Usage and requirements: CONTRIBUTING.md, "Browser regression suite".

| Suite (`checks/`) | What it checks |
|---|---|
| `crud` | add, edit, delete, status, rating; an uploaded cover survives a metadata refresh; RAWG disabled |
| `auth` | `APP_PASSWORD`: 401, login, cookie, sign out, 429 |
| `filters` | filters, search and sort in the address; back; old `?minRating=` links; wishlist, consoles, Now playing, statistics |
| `addmenu` | the + menu: its choices on every page, Add console and Add game from the collection, consoles and wishlist pages (saved status), Esc, outside click and keyboard, 320 and 390 px |
| `settings` | `/settings`: ways in, theme and animations (applied and kept), 320 to 1280 px, RAWG key save and remove without reload, refused keys, loading, server errors, double submit, 429, login |
| `igdb` | IGDB images (ADR-19): save, refused, unreachable and removed credentials, the secret never shown or returned; no IGDB action without them; cover picker (uploaded cover asks first, failures change nothing, metadata refresh and RAWG relink keep it); console logos on cards in light and dark; batch fill (only items without an image, uncertain matches not ticked, `onlyIfEmpty`, a failure does not stop the run, summary counts, retry) |
| `console-models` | Console models (ADR-20): catalogue endpoint, a model of another platform is refused (400), "Match models" suggestions, review, Apply and "Keep my text as is" (ambiguous row stays unticked), "Add another" (serial, price and date empty, logo copied to a distinct file, deleting one unit keeps the other's logo), grouped grid headers and counts (41 games once), flat sorts, statistics per platform |
| `platforms` | Xbox and Sega (ADR-21): RAWG prefill (`Genesis` → Mega Drive, `Xbox Series S/X` → Xbox Series X\|S, two Xbox hits preselect nothing), the new labels in the Add form, a console and a game on the same platform (group count, games link, statistics), filter and sort with `\|` in the address, legacy `Genesis` kept on game and console save, model picker, IGDB platform ids |
| `keyboard` | filter menus, sort popover, phone sheet focus trap, Add a game tabs, discard question |
| `motion` | Full / Reduced / Off on the filter menus and the dialog tabs |
| `overflow` | no sideways scroll: long titles, platforms and genres; Add a game dialog; filter bar and menus from 320 to 1280 px |
| `resilience` | empty collection, server down and retry, slow network |

## Virtual statistics

Run the standalone [virtual statistics checks](virtual-stats.md) against local builds to exercise both stores, large histories, touch navigation and delayed responses. The tests use isolated SQLite fixtures.

## Adding a check

- Add it to the suite it belongs to. A new suite is a file in `checks/` with a default async function, listed in `ALL` in `run.mjs`.
- Each suite creates its own data (`reset`, `seedLibrary`, `add`), so it can run alone.
- Use `expect` / `equals`, which retry until a timeout, instead of fixed delays. `section` keeps one broken step from hiding the others.
- No real upstream calls: extend `fake-upstreams.mjs`. Passwords and keys are obviously fake. The fake RAWG accepts any key, except one that contains `rejected` (401), `unreachable` (network error) or `slowkey` (answers after 2.5 s).
- A key or IGDB credentials saved from `/settings` stay in that app: a suite that saves them removes them before and after.
- The fake Twitch accepts any pair, except one that contains `rejected` (403) or `unreachable` (network error).
- The fake IGDB picks its answer from the searched text, so from the game title: `nomatch` (nothing), `igdbdown` (500), `flaky` (500 on the first search of that text only), `twin` (two equal covers: uncertain), `brokenimg` (the image download fails), `elsewhere` (nothing on the platform); anything else gives one sure match. Logo image ids that start with `logowhite` are a white logo, others a dark one, both transparent PNGs.
- Pick dialogs load previews from `images.igdb.com` in the browser: `page()` answers those requests, so none leaves the runner.

## Apps under test

`scripts/qa.sh` starts the production image three times, with data in memory, on a network without internet access:

| Name | Configuration |
|---|---|
| `qa-app` | fake RAWG (fake `RAWG_API_KEY`), fake Twitch and IGDB (no IGDB credentials until a suite saves some) and fake ocr |
| `qa-auth` | `APP_PASSWORD` set |
| `qa-off` | no RAWG key, no ocr |

## Upgrade checks

`scripts/qa-upgrade.sh` (not part of `scripts/qa.sh`: it needs two images and the git tag of the previous release) seeds a database with the previous release (`OLD_REF`, default `v0.10.0`; with a baseline that already has the model column, e.g. `v0.11.0`, the migration checks become "nothing changed" checks), starts the current image on it and checks that migrations 5 through 7 preserved consoles, games and stored files after accounting for the new `model` and `photo_url` columns and the split into ownership and progress, then starts the previous image again on the migrated database and checks that it still runs and that its edits leave `model` alone. Throw-away Docker volume, no published port, no internet. Steps: `qa/upgrade/`. Run it before a release that has a migration.
