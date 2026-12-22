# Steam virtual collection QA

Epic [#165](https://github.com/romlugas/games-collection/issues/165) · Branch `feature/steam-integration`

Run `npm run build` and `npm test` in both backend and frontend. With the QA dependencies and Chrome installed, run `node qa/steam.mjs` from the repository root. The script starts a temporary Fastify server on loopback with an in-memory SQLite database. Screenshots are saved under `qa/out/steam/`.

## Results on 22 December 2026

[All 59 acceptance criteria](steam-audit.md) are mapped to code and local checks. Both type checks and production builds passed. Vitest passed 361 backend and 450 frontend tests. The simulated DOM reports two unimplemented window scrolling warnings. Chrome verified scroll restoration when returning from a game below the fold.

The fixture starts at schema 8 with a boxed copy of Aurora, a wishlist entry of the same name and personal records. It migrates the database, adds a console and imports 5,000 Steam games. The script compares physical rows and JSON responses after import, repeat import, editing, synchronization and virtual deletion. It checks the wishlist, currently playing titles, physical value and games per console. A separate API test compares the contents of a photo file. There is no dedicated physical file export in this version.

On the final run, the desktop preview took **6,205 ms** from click through 25 simulated IGDB AppID batches and one PC title batch. Importing and rendering the first cards took **161 ms**. The first 60 cards render initially. The measurements include local processing and IGDB queue throttling. They exclude third-party network latency.

| Chrome viewport | Search for Aurora | Switch filtered results to list |
| --- | ---: | ---: |
| 1440 × 900 | 331 ms | 22 ms |
| 820 × 900 | 834 ms | 29 ms |
| 390 × 900 | 327 ms | 23 ms |
| 320 × 900 | 334 ms | 30 ms |

Search runs from filling the input until only the matching card remains, including the input delay. List timing ends when the first row badge appears. These are individual observations. The previous run measured 324 ms for the 820 px search.

Chrome verified keyboard navigation, touch emulation at the three narrower widths, active navigation, grid and list badges, cover zoom, editing, favorites, notes, synchronization, back navigation and horizontal overflow. Additional checks include recovering from a failed library read, filtering suggestions, clearing the mobile store filter, cancelling an exclusion and correcting IGDB artwork at 320 px.

The API tests simulate timeouts, rate limits, interrupted reads, invalid rows, expired selections, a single failed database write and a targeted retry. They also cover schedule persistence, pause, offline reading after restart and the last successful synchronization after a failure.

## Live validation remaining

Use a test Steam account and server-side Web API key. Check that the returned library and minutes match the account, then verify both a direct IGDB AppID match and a manual correction with configured Twitch credentials. Confirm a second sync creates no duplicate. Check the next scheduled run in NAS history and repeat the touch checks on an iPad in Safari. The automated suite uses simulated providers and a controlled clock. No live credentials, production data or external calls are needed.
