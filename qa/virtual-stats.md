# Virtual statistics — Lot 5 validation

Tested locally on 23 December 2026 with Playwright, a production frontend build, the local backend and SQLite fixtures. The tablet runs simulate touch, screen size, orientation and color scheme on Windows. Physical iPad hardware, iPadOS Safari, a live Steam account and the NAS were outside these checks.

## Reproduce

Build the backend and frontend with `npm run build` in each directory. Install the QA dependencies in `qa` with `npm ci`. Use a local Chrome installation and run `npx playwright install webkit` in `qa` for the WebKit run. From the repository root, run each check separately.

```sh
node qa/steam.mjs
node qa/virtual-stats.mjs
node qa/virtual-stats.mjs --webkit
```

The statistics script generates snapshots under `qa/out/virtual-stats` and prints timings. The Steam suite covers import, edits, reloads, rankings, accessibility and calendar navigation at 320, 390, 820 and 1440 CSS pixels.

## Measurements

The fixture includes 4,500 Steam copies, 500 copies from a simulated second store and 4 physical games. There are 159,936 readings over 32 dates, including the previous day's baseline. Each run starts with a new page and reseeded data. Times are single local observations in milliseconds, including browser automation overhead. Device performance and network latency will vary.

| Engine | Viewport | Theme | Load | Filter | To physical | To virtual |
|---|---|---|---:|---:|---:|---:|
| WebKit | 820 × 1180 | Dark | 479 | 275 | 59 | 148 |
| WebKit | 820 × 1180 | Light | 452 | 260 | 60 | 162 |
| WebKit | 1180 × 820 | Dark | 460 | 261 | 64 | 95 |
| WebKit | 1180 × 820 | Light | 466 | 264 | 56 | 99 |
| WebKit | 1440 × 900 | Dark | 487 | 385 | 59 | 165 |
| WebKit | 390 × 844 | Light | 463 | 278 | 58 | 116 |
| Chrome | 820 × 1180 | Dark | 280 | 200 | 43 | 69 |
| Chrome | 820 × 1180 | Light | 288 | 236 | 44 | 80 |
| Chrome | 1180 × 820 | Dark | 286 | 201 | 47 | 83 |
| Chrome | 1180 × 820 | Light | 286 | 203 | 44 | 70 |
| Chrome | 1440 × 900 | Dark | 336 | 279 | 43 | 77 |
| Chrome | 390 × 844 | Light | 328 | 203 | 44 | 67 |

Load measures direct navigation to January 2025 through the appearance of the 5,000 count. Filter measures selecting Steam through the 4,500 count. The switch columns measure activating the corresponding button until the target count appears. Switching back to virtual statistics opens the default current month. The script runs with reduced motion.

## Results

The [acceptance audit](audit-188.md) links the 16 tickets to the tests. The two test suites passed all 852 tests (374 backend and 478 frontend). Both browser engines passed all six viewport and theme combinations.

- Before loading the large fixture, the script checks four physical games and an empty virtual library. It then imports four Steam games through the local API, edits their progress and scores and runs two syncs. All physical panel texts match the initial snapshot at each checkpoint. The virtual report shows 120 minutes across three known durations, two completed games and one recorded zero. Aurora has a 45-minute baseline, a gain of 45 minutes and then a measured zero. Editing the physical copy changes its own report while preserving the virtual panels and full API response, including history.
- The reports use matching grid gaps, panel padding, corner radius, panel background, heading fonts and legend styles. Checks include long unbroken titles, missing covers, large durations, touch, desktop keyboard focus and no page-level horizontal overflow.
- Selecting Steam then opening a genre containing a comma produced 562 matches. Score 10, unknown time, zero minutes, missing genre and Playing each produced one match. Both the legend and the status table led to the same Steam copy. Reloading a direct link retained the filter. Back restored the store, month, Top 10, expanded genres and vertical position with an absolute error below three CSS pixels. A second Forward and Back also preserved the open table, expanded genres and scroll position.
- The title Aurora has ID 1 in the physical collection and both virtual stores. The Steam link opens its own details. The second store has no Steam edit actions. The shelf reads all copies from `GET /api/virtual/library`. `GET /api/steam/library` remains scoped to Steam. A delayed virtual response after switching to physical left the physical count at four. The physical page made no history request.
- The integration suite in `backend/test/steam.test.ts` checks physical data across imports, edits and repeated syncs. After a physical edit and a database backup reopened in a new app instance, both store reports still match their references, including the Steam increase of 45 minutes.
- The frontend loads the virtual report module on demand. The backend reuses the all-time summary across period changes and caches up to four selections per reader. Local writes and commits by other connections invalidate cached results. The period ranking now resolves all positive gains with one database query instead of a lookup for each active game. An earlier separate local activity-only benchmark with 5,000 copies and 160,000 samples exercised all stores, Steam, all stores, one week and the original month. The original single-entry cache took 595–808 ms per sequence in three runs. With four entries the first sequence took 443 ms and repeated sequences took under 1 ms. These timings exclude network and rendering.
