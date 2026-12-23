// Build backend and frontend first. No remote Steam or IGDB requests.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { mkdtemp, rm, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { buildApp } from '../backend/dist/app.js';
import { createRequire } from 'node:module';
import { migrate } from '../backend/dist/db.js';

const out = 'qa/out/steam';
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });
const dataDir = await mkdtemp(path.join(tmpdir(), 'gc-steam-'));
const games = Array.from({ length: 5000 }, (_, i) => ({
  appId: i + 1,
  title: ['Aurora', 'Beyond the Horizon', 'City of Glass', 'Drift', 'Echo', 'Freefall'][i] ?? 'Game ' + i,
  minutes: i % 5 === 0 ? 0 : 60 + i,
}));
const Database = createRequire(new URL('../backend/package.json', import.meta.url))('better-sqlite3');
const db = new Database(':memory:');
migrate(db, 8);
db.exec(`INSERT INTO games(title,platform,status,progress,notes,rating,created_at,updated_at,copy_details,playthrough,photos,cover_source,cover_url)
 VALUES ('Aurora','Switch','owned','playing','Physical only',7,'2026-01-02','2026-01-02','{"format":"Physical","value":4500}','{"minutes":120}','{"front":"box.jpg"}','upload','/covers/box.jpg');
 INSERT INTO games(title,platform,status,created_at,updated_at) VALUES ('Aurora','PC','wishlist','2026-01-03','2026-01-03');`);
const baseline = db.prepare('SELECT * FROM games').all();
migrate(db);
assert.deepEqual(db.prepare('SELECT * FROM games').all(), baseline);
const app = await buildApp({
  db,
  dataDir,
  staticDir: path.resolve('frontend/dist'),
  igdb: {
    envClientId: 'a'.repeat(30),
    envClientSecret: 'b'.repeat(30),
    client: {
      fetchFn: async (url, init) => {
        if (String(url).includes('oauth2')) return Response.json({ access_token: 'fixture', expires_in: 3600 });
        if (String(url).endsWith('/external_games')) {
          const ids = [...String(init.body).matchAll(/"(\d+)"/g)].map((m) => Number(m[1]));
          return Response.json(
            ids.filter((id) => id > 100).map((id) => ({ uid: String(id), game: { id, name: games[id - 1].title } })),
          );
        }
        return Response.json([{ id: 88, name: 'Aurora', genres: [{ name: 'Puzzle' }], cover: { image_id: 'co88' } }]);
      },
    },
  },
  steam: { provider: { library: async () => ({ games, invalid: 0, duplicates: 0 }) } },
});
try {
  const origin = await app.listen({ host: '127.0.0.1', port: 0 });
  assert.equal(
    (await app.inject({ method: 'POST', url: '/api/consoles', payload: { platform: 'Switch', status: 'owned' } }))
      .statusCode,
    201,
  );
  const snapshot = async () => {
    const read = async (url) => {
      const response = await app.inject(url);
      assert.equal(response.statusCode, 200);
      return response.json();
    };
    const physical = await read('/api/games');
    const owned = physical.items.filter((g) => g.status === 'owned');
    return {
      physical,
      wishlist: await read('/api/games?status=wishlist'),
      playing: await read('/api/games?progress=playing'),
      consoles: await read('/api/consoles'),
      value: owned.reduce((sum, g) => sum + g.copyDetails.value, 0),
    };
  };
  const expected = await snapshot();
  assert.equal(expected.value, 4500);
  assert.equal(expected.wishlist.total, 1);
  assert.equal(expected.playing.total, 1);
  assert.equal(expected.consoles.items[0].gameCount, 1);
  const unchanged = async () => {
    assert.deepEqual(db.prepare('SELECT * FROM games').all(), baseline);
    assert.deepEqual(await snapshot(), expected);
  };
  for (const width of [1440, 390, 820, 320]) {
    const p = await browser.newPage({
      viewport: { width, height: 900 },
      hasTouch: width < 1000,
      colorScheme: width === 820 ? 'light' : 'dark',
    });
    p.setDefaultTimeout(5000);
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    await p.route('**/*', (r) => (new URL(r.request().url()).origin === origin ? r.continue() : r.abort()));
    await p.route('https://images.igdb.com/**', (r) =>
      r.fulfill({
        contentType: 'image/svg+xml',
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="400"><rect width="300" height="400" fill="navy"/></svg>',
      }),
    );
    const button = (name) => p.getByRole('button', { name, exact: true });
    const capture = async (name) => {
      await p.evaluate(async () => {
        await document.fonts.ready;
        await Promise.all(
          [...document.querySelectorAll('img.shelf-cover')]
            .filter((img) => img.getBoundingClientRect().top < innerHeight)
            .map((img) => img.decode()),
        );
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        await Promise.allSettled(
          document
            .getAnimations()
            .filter((a) => a.effect.getTiming().iterations !== Infinity)
            .map((a) => a.finished),
        );
      });
      await p.screenshot({ path: out + '/' + width + '-' + name + '.png' });
      assert.equal(
        await p.evaluate(() => document.documentElement.scrollWidth - innerWidth),
        0,
        name + ' overflow ' + width,
      );
    };
    if (width === 1440) {
      await p.goto(origin + '/settings');
      await p.getByLabel('SteamID64').fill('76561198000000000');
      await button('Test and save').click();
      await p.getByText(/5000 games available/).waitFor();
    }
    if (width === 1440)
      await p.route('**/api/virtual/library', (r) => r.fulfill({ status: 503, json: { message: 'Offline' } }), {
        times: 1,
      });
    await p.goto(origin + '/virtual');
    if (width === 1440) await button('Retry').click();
    if (width === 1440) {
      await button('Import from Steam').waitFor();
      await capture('empty');
      const start = Date.now();
      await button('Import from Steam').press('Enter');
      await p.getByText(/Checking IGDB by AppID/).waitFor();
      // 25 AppID batches plus a PC title query for 100 unmatched games.
      await button('Import into Virtual collection (5000)').waitFor({ timeout: 20000 });
      const ready = Date.now();
      await capture('preview');
      await p.getByLabel('Needs review').check();
      assert.equal(await p.locator('.v-entry').count(), 1);
      await p.getByLabel('Needs review').uncheck();
      const save = Date.now();
      await button('Import into Virtual collection (5000)').click();
      await p.locator('.shelf-grid .card-link').first().waitFor();
      console.log('5000 games, preview (ms)', ready - start, 'import and render (ms)', Date.now() - save);
      await unchanged();
      const request = async (name, payload) => {
        const response = await app.inject({ method: 'POST', url: '/api/steam/' + name, payload });
        assert.equal(response.statusCode, 200);
        return response.json();
      };
      const { token } = await request('preview', { sync: false, free: false });
      assert.equal((await request('import', { token, include: [], exclude: [] })).duplicates, 5000);
      await unchanged();
      for (const g of games.slice(0, 6)) {
        const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 400">
          <defs><linearGradient id="sky" x2="0" y2="1"><stop stop-color="hsl(${g.appId * 51},44%,19%)"/>
          <stop offset="1" stop-color="hsl(${g.appId * 51 + 51},90%,72%)"/></linearGradient></defs>
          <rect width="300" height="400" fill="url(#sky)"/><circle cx="150" cy="170" r="80" fill="#ffedbf"/>
          <path d="M0 225L85 154L187 249L300 130V400H0" fill="#152342"/>
          <path d="M0 267L76 221L145 282L300 223V400H0" fill="#0c1123"/>
          <text x="150" y="338" text-anchor="middle" fill="white" font-size="21" font-family="sans-serif">${g.title}</text></svg>`;
        const cover = 'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64');
        db.prepare('UPDATE virtual_games SET metadata=? WHERE appId=?').run(
          JSON.stringify({ igdbId: g.appId, title: g.title, cover, year: 2024, genres: ['Adventure', 'RPG'] }),
          g.appId,
        );
      }
      await p.reload();
    }
    await p.locator('.shelf-grid .card-link').first().waitFor();
    assert.ok(await p.locator('a[href="/virtual"][aria-current="page"]').count());
    assert.equal(await p.locator('.shelf-grid .steam-badge').first().textContent(), 'Steam');
    // Hold the library response to inspect the actual frame on a slow connection.
    const transition = async (cold, list = false) => {
      if (cold) await p.goto(origin + '/');
      else await p.locator('a[href="/"]:visible').last().click();
      await p.locator('#main .shelf-grid .card').first().waitFor();
      const release = Promise.withResolvers();
      await p.route(
        '**/api/virtual/library',
        async (route) => {
          await release.promise;
          await route.continue();
        },
        { times: 1 },
      );
      const requested = p.waitForRequest('**/api/virtual/library');
      await p.locator('a[href="/virtual"]:visible').last().click();
      await requested;
      const frame = () =>
        p.evaluate(() => {
          const top = (selector) => document.querySelector(selector)?.getBoundingClientRect().top;
          return {
            heading: top('#main h1'),
            filters: top('#main .fbar'),
            shelf: top('#main .shelf-grid, #main table.games'),
            cards: document.querySelectorAll('#main .steam-badge').length,
            skeleton: !!document.querySelector('#main .skel-grid'),
          };
        });
      const before = await frame();
      release.resolve();
      await p.locator('#main .library[aria-busy="false"]').waitFor();
      await p
        .locator(list ? 'table.games .steam-badge' : '.shelf-grid .steam-badge')
        .first()
        .waitFor();
      const after = await frame();
      console.log(width, cold ? 'first visit' : list ? 'return to list' : 'return to grid', before.shelf, after.shelf);
      assert.equal(before.heading, after.heading);
      assert.equal(before.filters, after.filters);
      assert.equal(before.shelf, after.shelf);
      if (!cold) assert.deepEqual(before, after);
    };
    await transition(true);
    await transition(false);
    await p.locator('.view-switch button').last().click();
    await p.locator('table.games .steam-badge').first().waitFor();
    await transition(false, true);
    await p.locator('.view-switch button').first().click();
    await capture('grid');
    if (width === 390) {
      await button('Filters & sort').tap();
      await button('Steam').and(p.locator('.sheet button')).tap();
      await p.getByRole('button', { name: /Show 5000 games/ }).tap();
      await p.waitForURL(/store=Steam/);
      await p.locator('.sheet').waitFor({ state: 'detached' });
      await button('Clear all').tap();
      await p.waitForURL(origin + '/virtual');
      games.push({ appId: 5001, title: 'New acquisition', minutes: null });
      await button('Steam').tap();
      await button('Import from Steam').tap();
      await p.getByLabel('Action for New acquisition').selectOption('exclude');
      await capture('preview');
      await button('Cancel').tap();
      games.pop();
      assert.equal(db.prepare('SELECT COUNT(*) FROM steam_exclusions').pluck().get(), 0);
      assert.equal(db.prepare('SELECT COUNT(*) FROM virtual_games').pluck().get(), 5000);
    }
    if (width === 1440) {
      const card = p.locator('.shelf-grid .card-link').nth(30);
      await card.scrollIntoViewIfNeeded();
      const top = await p.evaluate(() => scrollY);
      assert.ok(top > 0);
      await card.press('Enter');
      await p.locator('.game-page').waitFor();
      await p.waitForSelector('.game-transition, .game-flying-cover, main[data-unfold]', { state: 'detached' });
      await p.locator('.detail-back').click();
      await p.waitForFunction((y) => Math.abs(scrollY - y) < 2, top, { timeout: 4000 });
      await button('Store').click();
      await p.getByRole('option', { name: /Steam/ }).click();
      await p.waitForURL(/store=Steam/);
    }
    const searchStart = Date.now();
    await p.locator('#global-search').fill('Aurora');
    await p.locator('.shelf-grid .card-link').nth(1).waitFor({ state: 'hidden' });
    assert.equal(await p.locator('.shelf-grid .card-link').count(), 1);
    console.log(width, 'search (ms)', Date.now() - searchStart);
    const settle = () =>
      p.waitForSelector('.game-transition, .game-flying-cover, main[data-unfold]', { state: 'detached' });
    const first = p.locator('.shelf-grid .card-link').first();
    if (width < 1000) await first.tap();
    else await first.press('Enter');
    await p.locator('.game-page .game-poster img').waitFor();
    await settle();
    assert.match(p.url(), /[?&]game=1/);
    assert.equal(await p.locator('.copy-photos').count(), 0);
    await capture('details');
    if (width === 320) {
      await button('Choose cover (IGDB)').click();
      await p.locator('.ig-grid label').first().click();
      await button('Use this cover').click();
      await p.locator('.game-heading').getByText('Puzzle').waitFor();
      assert.equal(JSON.parse(db.prepare('SELECT metadata FROM virtual_games WHERE appId=1').pluck().get()).igdbId, 88);
    }
    await button('Edit').click();
    await p.locator('.edit-game').waitFor();
    assert.equal(await p.locator('.edit-game .ownership').count(), 0);
    assert.ok(await p.locator('.edit-game .form-platform select').isDisabled());
    await p.keyboard.press('Escape');
    await p.locator('.edit-game').waitFor({ state: 'detached' });
    await button('View full cover').click();
    await p.locator('.cover-viewer img').waitFor();
    await p.keyboard.press('Escape');
    await p.locator('.cover-viewer').waitFor({ state: 'detached' });
    const before = db.prepare('SELECT favorite FROM virtual_games WHERE appId=1').pluck().get();
    await button('Favorite').click();
    await p.getByRole('button', { name: /^(Edit|Add) notes$/ }).click();
    await p.locator('#notes-ta').fill('Only here ' + width);
    await button('Save notes').click();
    await p.locator('.game-tools .btn-primary:enabled').waitFor();
    await p.locator('.detail-back').click();
    await settle();
    await unchanged();
    const listStart = Date.now();
    await p.locator('.view-switch button').last().click();
    await p.locator('table.games .steam-badge').first().waitFor();
    console.log(width, 'list (ms)', Date.now() - listStart);
    await p.locator('table.games .title-info a').first().press('Enter');
    await p.locator('.game-page').waitFor();
    await settle();
    await p.reload();
    await p.getByText('Only here ' + width, { exact: true }).waitFor();
    await p.locator('.detail-back').click();
    await settle();
    await p.locator('.view-switch button').first().click();
    await button('Steam').click();
    await capture('steam');
    await button('Sync Steam').click();
    await button('Sync Virtual collection (0)').click();
    await p
      .getByText(/5000 updated/)
      .first()
      .waitFor();
    await unchanged();
    assert.equal(db.prepare('SELECT favorite FROM virtual_games WHERE appId=1').pluck().get(), 1 - before);
    await p.locator('a[href="/"]:visible').last().click();
    await p.locator('#main .card').first().waitFor();
    assert.equal(await p.locator('#main .card').count(), 1);
    await p.goBack();
    await p.locator('.shelf-grid .card-link').first().waitFor();
    assert.equal(await p.locator('#global-search').inputValue(), 'Aurora');
    assert.equal(db.prepare('SELECT notes FROM virtual_games WHERE appId=1').pluck().get(), 'Only here ' + width);
    assert.ok(await p.locator('a[href="/virtual"][aria-current="page"]').count());
    // Keep the original Steam data for the next viewport's import and edit checks.
    db.exec(`CREATE TEMP TABLE before_stats AS SELECT provider, appId, progress, minutes, rating, metadata FROM virtual_games;
      UPDATE virtual_games SET rating=CASE WHEN appId=3 THEN 10 WHEN appId<2500 THEN 1 + appId % 9 END;
      UPDATE virtual_games SET metadata=json_set(COALESCE(metadata,'{}'),'$.genres',
        json_array(CASE WHEN appId <= 1100 THEN 'Adventure'
          WHEN appId <= 2000 THEN 'Role-playing (RPG)' WHEN appId <= 2700 THEN 'Strategy'
          WHEN appId <= 3300 THEN 'Platform' WHEN appId <= 3700 THEN 'Simulator'
          WHEN appId <= 4000 THEN 'Puzzle' ELSE 'Racing' END))
        WHERE appId BETWEEN 7 AND 4200;`);
    // Mix all statuses, unknown durations and a top five with and without artwork.
    db.exec(`UPDATE virtual_games SET progress = CASE
      WHEN appId = 1 THEN NULL
      WHEN appId <= 50 THEN 'playing'
      WHEN appId <= 450 THEN 'backlog'
      WHEN appId <= 600 THEN 'replaying'
      WHEN appId <= 900 THEN 'on-hold'
      WHEN appId <= 1600 THEN 'completed-100'
      WHEN appId <= 3300 THEN 'completed'
      WHEN appId <= 3900 THEN 'dropped'
      ELSE 'unplayed' END;
      UPDATE virtual_games SET minutes = CASE
        WHEN appId = 1 THEN NULL WHEN appId = 6 THEN 15 ELSE 9900 - appId * 900 END
        WHERE appId <= 6`);
    await p.goto(origin + '/stats');
    await p.getByText('Stats need a few more games').waitFor();
    await button('Virtual collection').click();
    await p.locator('.virtual-stats .hero-num').waitFor();
    assert.equal(new URL(p.url()).search, '?collection=virtual');
    assert.equal(await p.locator('.virtual-stats .hero-num').textContent(), '5000');
    assert.equal(await p.locator('.virtual-stats .panel').count(), 11);
    assert.equal(await p.getByLabel('Store', { exact: true }).count(), 0);
    assert.equal(await p.getByText('Stats need a few more games').count(), 0);
    await capture('virtual-statistics');
    assert.equal(await p.locator('.time-buckets li:last-child .muted').textContent(), '<0.1%');
    await p.locator('.status-breakdown').evaluate(el => el.scrollIntoView({ block: 'center' }));
    await capture('charts');
    await p.locator('.most-played').evaluate(el => el.scrollIntoView({ block: 'center' }));
    await capture('ranking');
    const art = p.locator('.most-played img.shelf-cover');
    assert.equal(await art.count(), 4);
    assert.ok(await art.evaluateAll(images => images.every(img => img.naturalWidth > 0)));
    const rank = p.locator('.most-played li a');
    assert.equal(await rank.count(), 5);
    assert.equal(await p.locator('.time-buckets li').count(), 7);
    assert.equal(await p.locator('.status-breakdown .legend a').count(), 9);
    assert.equal(await rank.first().getAttribute('href'), '/virtual?store=Steam&game=2');
    await p.locator('.virtual-genres').evaluate(el => el.scrollIntoView({ block: 'center' }));
    await capture('genres');
    assert.equal(await p.locator('.genre-row').count(), 12);
    await p.getByRole('button', { name: /Show all .* genres/ }).click();
    assert.ok(await p.locator('.genre-row').count() > 12);
    await button('Show top 6').click();
    assert.equal(await p.locator('.virtual-ratings .col').count(), 10);
    await p.locator('.virtual-ratings').evaluate(el => el.scrollIntoView({ block: 'center' }));
    await capture('ratings');
    const readable = await p.locator('.virtual-ratings').evaluate(panel => {
      const bottom = panel.querySelector('.rating-average').getBoundingClientRect().bottom;
      return [...panel.querySelectorAll('.col-val')].every(label => {
        const rect = label.getBoundingClientRect();
        const col = label.closest('.col').getBoundingClientRect();
        return rect.top >= bottom && rect.width <= col.width && rect.height <= parseFloat(getComputedStyle(label).fontSize) * 1.6;
      });
    });
    assert.ok(readable, 'Rating counts fit above each column at ' + width);
    await p.locator('.virtual-highlights').evaluate(el => el.scrollIntoView({ block: 'center' }));
    await capture('highlights');
    const best = p.locator('.record-link').filter({ hasText: 'Highest rated' });
    assert.equal(await best.getAttribute('href'), '/virtual?store=Steam&game=3');
    assert.equal(await p.locator('.record-link').first().getAttribute('href'), await rank.first().getAttribute('href'));
    if (width < 1000) await best.tap();
    else await best.press('Enter');
    await p.locator('.game-page .game-heading').getByText('City of Glass', { exact: true }).waitFor();
    await p.goBack();
    await p.locator('.virtual-stats .hero-num').waitFor();
    const lines = await p.locator('.virtual-stats .hero-num').evaluate(el =>
      Math.round(el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight)));
    assert.equal(lines, 1, 'Owned count should fit on a single line at ' + width);
    await p.reload();
    await p.locator('.virtual-stats').waitFor();
    await p.goBack();
    await p.getByText('Stats need a few more games').waitFor();
    await p.goForward();
    await p.locator('.virtual-stats').waitFor();
    const unset = p.locator('.status-breakdown a[href$="status=unset"]');
    if (width < 1000) await unset.tap();
    else await unset.press('Enter');
    await p.locator('.virtual-shelf .shelf-grid .card-link').first().waitFor();
    assert.equal(new URL(p.url()).pathname, '/virtual');
    assert.equal(await p.locator('.virtual-shelf .shelf-grid .card-link').count(), 1);
    assert.equal(await p.locator('.virtual-shelf .page-head .sub b').textContent(), '1');
    await p.goBack();
    await button('Top 10').click();
    assert.equal(await rank.count(), 10);
    await button('Top 20').click();
    assert.equal(await rank.count(), 20);
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
    if (width < 1000) await rank.first().tap();
    else await rank.first().press('Enter');
    await p.locator('.game-page .game-heading').getByText('Beyond the Horizon', { exact: true }).waitFor();
    assert.equal(new URL(p.url()).search, '?store=Steam&game=2');
    await p.goBack();
    await rank.first().waitFor();
    assert.equal(await rank.count(), 20);
    // A previous calendar month, independent of the current sync date.
    const jan = day => new Date(2025, 0, day, 12).getTime();
    const sample = db.prepare('INSERT INTO virtual_playtime_samples(provider,appId,observationId,observedAt,minutes) VALUES (?,?,?,?,?)');
    for (let id = 2; id <= 6; id++) {
      let minutes = 120;
      for (const day of [0, 2, 3, 5, 6, 9, 11, 12, 14, 17, 18, 19, 20, 22, 27, 30]) {
        minutes += (day % 5) ** 2 * (7 - id);
        sample.run('Steam', id, 'qa-' + day, jan(day), minutes);
      }
    }
    db.exec(`CREATE TEMP TABLE saved_changes AS SELECT * FROM virtual_library_changes;
      DELETE FROM virtual_library_changes;
      INSERT INTO virtual_library_changes(provider,at,initial,added,removed) VALUES
        ('Steam',${jan(1)},4920,0,0), ('Steam',${jan(8)},0,60,0),
        ('Steam',${jan(13)},0,0,10), ('Steam',${jan(25)},0,30,0);`);
    await p.goto(origin + '/stats?collection=virtual&store=Steam&period=month&anchor=' + jan(1));
    const cells = p.locator('.heat-cell');
    await cells.first().waitFor();
    assert.equal(await cells.count(), 31);
    assert.equal(await p.locator('.activity-ranking li').count(), 5);
    assert.equal(await p.locator('.activity-ranking a').first().getAttribute('href'), '/virtual?store=Steam&game=2');
    assert.equal(await cells.first().getAttribute('data-level'), '0');
    assert.equal(await cells.nth(4).getAttribute('data-level'), '1');
    if (width < 1000) await cells.nth(1).tap();
    else await cells.nth(1).press('Enter');
    assert.match(await p.locator('.reading-detail').innerText(), /31 Dec 2024/);
    await cells.nth(1).press('ArrowRight');
    assert.equal(await cells.nth(2).getAttribute('aria-pressed'), 'true');
    await p.locator('.activity-calendar').evaluate(el => el.scrollIntoView({ block: 'center' }));
    await capture('activity');
    await p.locator('.library-trend').evaluate(el => el.scrollIntoView({ block: 'center' }));
    await capture('inventory');
    assert.match(await p.locator('.size-endpoints').innerText(), /5000 games/);
    const table = p.locator('.library-trend details');
    await table.locator('summary').click();
    assert.equal(await table.locator('tbody tr').count(), 31);
    assert.equal(await table.locator('tbody tr:last-child td:last-child').textContent(), '5000');
    await capture('inventory-table');
    await table.locator('summary').click();
    const total = await p.locator('.activity-summary .val').innerText();
    assert.equal(total, '22 h');
    await button('Year').click();
    await p.locator('.year .heat-cell').first().waitFor();
    assert.equal(await cells.count(), 365);
    assert.equal(await p.locator('.activity-summary .val').innerText(), total);
    await p.locator('.activity-calendar').evaluate(el => el.scrollIntoView({ block: 'center' }));
    await cells.nth(1).press('End');
    assert.equal(await cells.last().getAttribute('aria-pressed'), 'true');
    await capture('year');
    await cells.last().press('Home');
    assert.equal(await cells.first().getAttribute('aria-pressed'), 'true');
    await button('Week').click();
    await p.locator('.week .heat-cell').first().waitFor();
    assert.equal(await cells.count(), 7);
    await button('Physical collection').click();
    db.exec(`DELETE FROM virtual_playtime_samples WHERE observationId LIKE 'qa-%';
      DELETE FROM virtual_library_changes;
      INSERT INTO virtual_library_changes SELECT * FROM saved_changes;
      DROP TABLE saved_changes;`);
    await p.getByText('Stats need a few more games').waitFor();
    assert.equal(new URL(p.url()).search, '');
    assert.equal(await p.locator('.virtual-stats').count(), 0);
    await unchanged();
    db.exec(`UPDATE virtual_games AS g SET progress=b.progress, minutes=b.minutes, rating=b.rating, metadata=b.metadata
      FROM before_stats AS b WHERE g.provider=b.provider AND g.appId=b.appId;
      DROP TABLE before_stats;`);
    assert.deepEqual(errors, []);
    await p.close();
    console.log(width, 'ok');
  }
  assert.equal((await app.inject({ method: 'DELETE', url: '/api/steam/games/1' })).statusCode, 200);
  assert.equal(db.prepare('SELECT COUNT(*) FROM virtual_games').pluck().get(), 4999);
  await unchanged();
} finally {
  await browser.close();
  await app.close();
  db.close();
  await rm(dataDir, { recursive: true, force: true });
}
