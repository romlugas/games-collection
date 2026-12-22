// Build backend and frontend first. No remote Steam or IGDB requests.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { mkdtemp, rm, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { buildApp } from '../backend/dist/app.js';
import { openDatabase } from '../backend/dist/db.js';

const out = 'qa/out/steam';
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });
const dataDir = await mkdtemp(path.join(tmpdir(), 'gc-steam-'));
const games = Array.from({ length: 5000 }, (_, i) => ({
  appId: i + 1,
  title: ['Aurora', 'Beyond the Horizon', 'City of Glass', 'Drift', 'Echo', 'Freefall'][i] ?? 'Game ' + i,
  minutes: i % 5 === 0 ? 0 : 60 + i,
}));
const db = openDatabase(':memory:');
const app = await buildApp({
  db,
  dataDir,
  staticDir: path.resolve('frontend/dist'),
  igdb: {
    envClientId: 'a'.repeat(30),
    envClientSecret: 'b'.repeat(30),
    client: {
      fetchFn: async (url) => {
        if (String(url).includes('oauth2')) return Response.json({ access_token: 'fixture', expires_in: 3600 });
        if (String(url).endsWith('/external_games')) return Response.json([]);
        return Response.json([{ id: 88, name: 'Aurora', genres: [{ name: 'Puzzle' }], cover: { image_id: 'co88' } }]);
      },
    },
  },
  steam: { provider: { library: async () => ({ games, invalid: 0, duplicates: 0 }) } },
});
try {
  const origin = await app.listen({ host: '127.0.0.1', port: 0 });
  const physical = await app.inject({
    method: 'POST',
    url: '/api/games',
    payload: { title: 'Aurora', platform: 'Switch', status: 'owned', notes: 'Physical only', rating: 7 },
  });
  assert.equal(physical.statusCode, 201);
  const baseline = db.prepare('SELECT * FROM games').all();
  for (const width of [1440, 390, 820, 320]) {
    const p = await browser.newPage({
      viewport: { width, height: 900 },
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
    await p.goto(origin + '/virtual');
    if (width === 1440) {
      await button('Import from Steam').waitFor();
      await capture('empty');
      const start = Date.now();
      await button('Import from Steam').click();
      // 25 batches of 200 games share the four requests per second IGDB queue.
      await button('Import into Virtual collection (5000)').waitFor({ timeout: 20000 });
      const ready = Date.now();
      await capture('preview');
      const save = Date.now();
      await button('Import into Virtual collection (5000)').click();
      await p.locator('.shelf-grid .card-link').first().waitFor();
      console.log('5000 games, preview (ms)', ready - start, 'import and render (ms)', Date.now() - save);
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
    await capture('grid');
    await p.locator('#global-search').fill('Aurora');
    await p.locator('.shelf-grid .card-link').nth(1).waitFor({ state: 'hidden' });
    assert.equal(await p.locator('.shelf-grid .card-link').count(), 1);
    const settle = () =>
      p.waitForSelector('.game-transition, .game-flying-cover, main[data-unfold]', { state: 'detached' });
    await p.locator('.shelf-grid .card-link').first().press('Enter');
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
    await p.locator('.view-switch button').last().click();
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
    assert.deepEqual(db.prepare('SELECT * FROM games').all(), baseline);
    assert.equal(db.prepare('SELECT favorite FROM virtual_games WHERE appId=1').pluck().get(), 1 - before);
    await p.locator('a[href="/"]:visible').last().click();
    await p.locator('#main .card').first().waitFor();
    assert.equal(await p.locator('#main .card').count(), 1);
    await p.goBack();
    await p.locator('.shelf-grid .card-link').first().waitFor();
    assert.equal(await p.locator('#global-search').inputValue(), 'Aurora');
    assert.equal(db.prepare('SELECT notes FROM virtual_games WHERE appId=1').pluck().get(), 'Only here ' + width);
    assert.deepEqual(errors, []);
    await p.close();
    console.log(width, 'ok');
  }
} finally {
  await browser.close();
  await app.close();
  db.close();
  await rm(dataDir, { recursive: true, force: true });
}
