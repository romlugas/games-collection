# Steam virtual collection QA

Epic [#165](https://github.com/romlugas/games-collection/issues/165) · Branch `feature/steam-integration`

Run `npm run build` and `npm test` in both backend and frontend. With the QA dependencies and Chrome installed, run `node qa/steam.mjs` from the repository root. The script starts a temporary Fastify server on loopback with an in-memory SQLite database. Screenshots are saved under `qa/out/steam/`.

## Results

- The fixture loads 5,000 Steam games, including a title already owned physically. One desktop run took 76 ms from click to preview and 79 ms from confirmation to the first visible game. These are local observations with simulated Steam data and IGDB disabled. They exclude third-party latency.
- Chrome at 1440, 820, 390 and 320 px passed the grid, search, list, keyboard opening, notes, sync and back-navigation checks. The browser test compares physical rows before and after sync and checks that the original collection still displays one game.
- The API suite covers hidden libraries, key rejection, rate limiting, malformed data, duplicate AppIDs, account access, IGDB selection and correction, exclusions, cancellation, simultaneous reads, scheduled sync and pause. UI tests distinguish an unknown duration from zero and verify selection and filtered results.

## Live validation remaining

Use a test Steam account and server-side Web API key. Check that the returned library and minutes match the account, then verify both a direct IGDB AppID match and a manual correction with configured Twitch credentials. Confirm a second sync creates no duplicate. No live credentials, production data or external calls are needed for the automated suite.
