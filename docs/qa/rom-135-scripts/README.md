# ROM-135 browser scripts

Run with `pwrun.sh` (Playwright 1.65.1 in Docker, `--network host`). Throw-away data only.

| Script | Server | Checks |
|---|---|---|
| `prod.mjs` | production compose stack, port 18135, `APP_PASSWORD=fake-qa-password`, RAWG off, real ocr | main flows at 1280 and 390 px, login, 429 |
| `explore.mjs` | the same, plus `EMPTY=<url of an empty app>` | empty pages, API down, slow API, back/forward, sign out |
| `checks.mjs` | `startb.sh` (image with `fake.mjs` preloaded), `B=<url>` | primary / danger / toast contrast, forced colours, dialog frame, long filter chips |
| `verdana.mjs` | `BASES=head=<url>,old=<url>` with `fake.mjs` | photo check list with Verdana: sideways scroll and focus rings (ROM-130) |
| `widen.mjs`, `picked.mjs`, `detail.mjs` | `BASES=...` | long free-text overflows (ROM-136, ROM-137, ROM-138) |

The `notice`, `walk`, `tabs` and `picker` scripts of `../rom-122-scripts` and `dialog`, `behaviour` of `../rom-119-scripts`
were run against `../rom-119-scripts/fake-upstreams.mjs`.
`prod.mjs` is committed without its first back-button assertion, which was wrong (a filter change replaces the history
entry by design); back/forward is checked in `explore.mjs`.
