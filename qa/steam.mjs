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
  steam: { provider: { library: async () => ({ games, invalid: 0, duplicates: 0 }) } },
});
try {
  const origin = await app.listen({ host: '127.0.0.1', port: 0 });
  const physical = await app.inject({
    method: 'POST', url: '/api/games',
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
    const button = (name) => p.getByRole('button', { name, exact: true });
    const capture = async (name) => {
      await p.evaluate(() => document.fonts.ready);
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
    await button('Import from Steam').waitFor();
    if (width === 1440) {
      await capture('empty');
      const start = Date.now();
      await button('Import from Steam').click();
      await button('Import into Virtual collection (5000)').waitFor();
      const ready = Date.now();
      await capture('preview');
      const save = Date.now();
      await button('Import into Virtual collection (5000)').click();
      await p.locator('.v-tile').first().waitFor();
      console.log('5000 games, preview (ms)', ready - start, 'import and render (ms)', Date.now() - save);
    }
    await p.locator('.v-tile').first().waitFor();
    await capture('grid');
    await p.locator('#global-search').fill('Aurora');
    await p.locator('.v-tile').nth(1).waitFor({ state: 'hidden' });
    assert.equal(await p.locator('.v-tile').count(), 1);
    await button('List').click();
    await p.locator('.v-tile').first().press('Enter');
    await p.getByLabel('Personal notes').fill('Only here');
    await capture('details');
    await button('Save changes').click();
    await p.locator('dialog').waitFor({ state: 'hidden' });
    await button('Sync Steam').click();
    await button('Sync Virtual collection (0)').click();
    await p
      .getByText(/5000 updated/)
      .first()
      .waitFor();
    assert.deepEqual(db.prepare('SELECT * FROM games').all(), baseline);
    await p.locator('a[href="/"]:visible').last().click();
    await p.locator('#main .card').first().waitFor();
    assert.equal(await p.locator('#main .card').count(), 1);
    await p.goBack();
    await p.locator('.v-tile').first().waitFor();
    assert.equal(await p.locator('#global-search').inputValue(), 'Aurora');
    assert.equal(db.prepare('SELECT notes FROM virtual_games WHERE appId=1').pluck().get(), 'Only here');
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
