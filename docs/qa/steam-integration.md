# Steam virtual collection QA

Epic [#165](https://github.com/romlugas/games-collection/issues/165) · Branch `feature/steam-integration`

Run `npm run build` and `npm test` in both backend and frontend. With the QA dependencies and Chrome installed, run `node qa/steam.mjs` from the repository root. The script starts a temporary Fastify server on loopback with an in-memory SQLite database. Screenshots are saved under `qa/out/steam/`.

## Results

- The fixture loads 5,000 Steam games, including a title already owned physically. With simulated Steam and IGDB data, one desktop run took 6.45 seconds from click to preview and 102 ms from confirmation to the first visible game. The preview includes 25 batches through the IGDB request queue. Both times exclude third-party network latency.
- Chrome at 1440, 820, 390 and 320 px passed the grid, search, list, keyboard opening, cover zoom, edit dialog, favorites, notes, sync and back-navigation checks. At 320 px the test also applies a different IGDB cover and checks the updated metadata. The browser test compares physical rows before and after sync and checks that the original collection still displays one game.
- The API suite covers hidden libraries, key rejection, rate limiting, malformed data, duplicate AppIDs, account access, IGDB selection and correction, exclusions, cancellation, simultaneous reads, scheduled sync and pause. UI tests distinguish an unknown duration from zero and verify selection and filtered results.

## Live validation remaining

Use a test Steam account and server-side Web API key. Check that the returned library and minutes match the account, then verify both a direct IGDB AppID match and a manual correction with configured Twitch credentials. Confirm a second sync creates no duplicate. No live credentials, production data or external calls are needed for the automated suite.
