# Browser regression suite

Run it from the repository root with `scripts/qa.sh`. Usage and requirements: CONTRIBUTING.md, "Browser regression suite".

| Suite (`checks/`) | What it checks |
|---|---|
| `crud` | add, edit, delete, status, rating; an uploaded cover survives a metadata refresh; RAWG disabled |
| `auth` | `APP_PASSWORD`: 401, login, cookie, sign out, 429 |
| `filters` | filters, search and sort in the address; back; old `?minRating=` links; wishlist, consoles, Now playing, statistics |
| `keyboard` | filter menus, sort popover, phone sheet focus trap, Add a game tabs, discard question |
| `motion` | Full / Reduced / Off on the filter menus and the dialog tabs |
| `overflow` | no sideways scroll: long titles, platforms and genres; Add a game dialog; filter bar and menus from 320 to 1280 px |
| `resilience` | empty collection, server down and retry, slow network |

## Adding a check

- Add it to the suite it belongs to. A new suite is a file in `checks/` with a default async function, listed in `ALL` in `run.mjs`.
- Each suite creates its own data (`reset`, `seedLibrary`, `add`), so it can run alone.
- Use `expect` / `equals`, which retry until a timeout, instead of fixed delays. `section` keeps one broken step from hiding the others.
- No real upstream calls: extend `fake-upstreams.mjs`. Passwords and keys are obviously fake.

## Apps under test

`scripts/qa.sh` starts the production image three times, with data in memory, on a network without internet access:

| Name | Configuration |
|---|---|
| `qa-app` | fake RAWG and fake ocr |
| `qa-auth` | `APP_PASSWORD` set |
| `qa-off` | no RAWG key, no ocr |
