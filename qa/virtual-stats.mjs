// Run after building frontend and backend. Fixtures and HTTP traffic stay local.
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { chromium, webkit, devices } from 'playwright';
import { buildApp } from '../backend/dist/app.js';
import { openDatabase } from '../backend/dist/db.js';

const safari = process.argv.includes('--webkit');
const engine = safari ? 'webkit' : 'chrome';
const browser = safari ? await webkit.launch() : await chromium.launch({ channel: 'chrome' });
const dir = await mkdtemp(path.join(tmpdir(), 'gc-virtual-stats-'));
const out = 'qa/out/virtual-stats';
const db = openDatabase(':memory:');
const app = await buildApp({ db, dataDir: dir, staticDir: path.resolve('frontend/dist') });
try {
  await mkdir(out, { recursive: true });
  const origin = await app.listen({ host: '127.0.0.1', port: 0 });
  for (const title of ['Aurora', 'Skyline', 'Drift', 'Echo']) {
    const res = await app.inject({ method: 'POST', url: '/api/games',
      payload: { title, platform: 'PC', status: 'owned', rating: 10, progress: 'completed' } });
    assert.equal(res.statusCode, 201);
  }
  const jan = day => new Date(2025, 0, day, 12).getTime();
  const insert = db.prepare(`INSERT INTO virtual_games(provider,appId,title,minutes,imported,synced,metadata,progress,rating)
    VALUES(?,?,?,?,?,?,?,?,?)`);
  const genres = ['Strategy', 'Puzzle', 'Sports', 'Action', 'Racing', 'Shooter', 'Fighting', 'Adventure, RPG'];
  const seed = db.transaction(() => {
    for (let i = 1; i <= 5000; i++) {
      const other = i > 4500;
      const id = other ? i - 4500 : i;
      const title = id === 1 ? 'Aurora' : id === 2 ? 'SuperLongTitle'.repeat(10) : 'Library game ' + i;
      const minutes = id === 1 ? 0 : id === 2 ? 9876543 : id === 3 ? null : id * 3;
      insert.run(other ? 'Test Store' : 'Steam', id, title, minutes, jan(0), jan(31),
        JSON.stringify({ genres: [genres[(id - 1) % genres.length]], cover: null }),
        id === 1 ? 'playing' : 'backlog', id % 4 === 0 ? null : id === 1 ? 10 : 8);
    }
    const sample = db.prepare(`INSERT INTO virtual_playtime_samples
      SELECT provider,appId,?, ?, max(0,minutes-?) FROM virtual_games WHERE minutes IS NOT NULL`);
    for (let day = 0; day <= 31; day++) sample.run('day-' + day, jan(day), 31 - day);
  });
  const url = '/stats?collection=virtual&period=month&anchor=' + jan(1) + '&top=10';
  for (const [width, height, theme] of [[820,1180,'dark'], [1180,820,'light'], [820,1180,'light'],
    [1180,820,'dark'], [1440,900,'dark'], [390,844,'light']]) {
    db.exec('DELETE FROM virtual_games; DELETE FROM virtual_library_changes;');
    seed();
    const touch = width !== 1440;
    const page = await browser.newPage({
      ...(touch ? devices['iPad (gen 11)'] : {}), viewport: { width, height }, screen: { width, height },
      deviceScaleFactor: 1, colorScheme: theme, reducedMotion: 'reduce',
    });
    page.setDefaultTimeout(7500);
    const errors = [];
    const requests = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('request', req => {
      if (req.url().includes('/api/virtual/stats')) requests.push(req.url());
    });
    await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    const btn = name => page.getByRole('button', { name, exact: true });
    const hero = page.locator('.virtual-stats .hero-num');
    const physical = page.locator('.stats:not(.virtual-stats) .hero-num');
    const check = async (target, expected) => {
      await page.waitForFunction(([selector, value]) => document.querySelector(selector)?.textContent === value,
        [target, String(expected)]);
    };
    const screenShot = async (name, target) => {
      if (target) await page.locator(target).evaluate(el => el.scrollIntoView({ block: 'center' }));
      await page.evaluate(async () => {
        await document.fonts.ready;
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0, name + ' overflow');
      await page.screenshot({ path: out + '/' + engine + '-' + width + '-' + theme + '-' + name + '.png' });
    };
    const style = () => page.evaluate(() => {
      const read = (selector, props) => {
        const s = getComputedStyle(document.querySelector(selector));
        return props.map(key => s[key]);
      };
      return [
        ...read('.stats', ['gap']), ...read('.stats .panel', ['padding', 'borderRadius', 'backgroundColor']),
        ...read('.stats .panel h2', ['fontSize','fontFamily','color']), ...read('.stats .legend', ['fontSize','color']),
      ];
    });
    const activate = async link => {
      await link.evaluate(el => el.scrollIntoView({ block: 'center' }));
      if (touch) await link.tap();
      else await link.press('Enter');
    };
    await page.goto(origin + '/stats');
    await physical.waitFor();
    assert.equal(await physical.textContent(), '4');
    const physicalStyle = await style();
    assert.equal(requests.length, 0);
    await screenShot('physical');
    const t0 = performance.now();
    await page.goto(origin + url);
    await check('.virtual-stats .hero-num', 5000);
    const load = Math.round(performance.now() - t0);
    assert.deepEqual(await style(), physicalStyle);
    assert.equal(requests.length, 1);
    assert.equal(await physical.count(), 0);
    await screenShot('virtual');
    const t1 = performance.now();
    await page.getByLabel('Store', { exact: true }).selectOption('Steam');
    await check('.virtual-stats .hero-num', 4500);
    const filter = Math.round(performance.now() - t1);
    assert.equal(await page.locator('.most-played li').count(), 10);
    const reportUrl = page.url();
    assert.ok(reportUrl.includes('period=month') && reportUrl.includes('top=10'));
    await screenShot('activity', '.activity-calendar');
    await screenShot('ranking', '.most-played a:first-child >> nth=0');
    await screenShot('ratings', '.virtual-ratings');
    await page.getByRole('button', { name: /Show all .* genres/ }).click();
    await screenShot('genres', '.virtual-genres');
    const drill = async (link, param, value, count) => {
      await link.evaluate(el => el.scrollIntoView({ block: 'center' }));
      const scroll = await page.evaluate(() => scrollY);
      await activate(link);
      await check('.virtual-shelf .sub b', count);
      const dest = new URL(page.url());
      assert.equal(dest.pathname, '/virtual');
      assert.equal(dest.searchParams.get('store'), 'Steam');
      assert.equal(dest.searchParams.get(param), value);
      if (param === 'status') {
        const card = page.locator('.shelf-grid .card-link').first();
        assert.equal(await card.getAttribute('href'), '/virtual?store=Steam&game=1');
        await activate(card);
        await page.locator('.game-page .game-heading').waitFor();
        await btn('Back to virtual collection').click();
        await check('.virtual-shelf .sub b', 1);
        await btn('Back to statistics').click();
      } else if (param === 'playtime') {
        await page.reload();
        await check('.virtual-shelf .sub b', count);
        await btn('Back to statistics').click();
      } else await page.goBack();
      await check('.virtual-stats .hero-num', 4500);
      assert.equal(page.url(), reportUrl);
      assert.equal(await page.locator('.genre-row').count(), 16);
      await page.waitForFunction(y => Math.abs(scrollY - y) < 3, scroll);
      if (!touch) assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('href')), await link.getAttribute('href'));
    };
    await drill(page.locator('.genre-row[href*="tag="]').first(), 'tag', 'Adventure, RPG', 562);
    await drill(page.locator('.column-link[href*="rating=10"]'), 'rating', '10', 1);
    await drill(page.locator('.time-row[href*="playtime=unknown"]'), 'playtime', 'unknown', 1);
    await drill(page.locator('.time-row[href*="playtime=zero"]'), 'playtime', 'zero', 1);
    await drill(page.locator('.legend a[href*="status=playing"]'), 'status', 'playing', 1);
    await activate(page.locator('.most-played a').first());
    await page.locator('.game-page .game-heading').waitFor();
    await btn('Back to statistics').click();
    await check('.virtual-stats .hero-num', 4500);
    await page.getByLabel('Store', { exact: true }).selectOption('Test Store');
    await check('.virtual-stats .hero-num', 500);
    await activate(page.locator('.time-row[href*="playtime=zero"]'));
    await check('.virtual-shelf .sub b', 1);
    assert.equal(await page.locator('.shelf-grid .card-link').getAttribute('href'), '/virtual?store=Test+Store&game=1');
    assert.equal(await page.getByLabel('Quick actions for Aurora').count(), 0);
    await page.goBack();
    await check('.virtual-stats .hero-num', 500);
    await activate(page.locator('.record-link').last());
    await page.getByText('Aurora', { exact: true }).first().waitFor();
    assert.equal(new URL(page.url()).searchParams.get('store'), 'Test Store');
    assert.equal(await page.locator('.game-tools').count(), 0);
    await btn('Back to statistics').click();
    await check('.virtual-stats .hero-num', 500);
    const t2 = performance.now();
    await btn('Physical collection').click();
    await physical.waitFor();
    const physicalSwitch = Math.round(performance.now() - t2);
    const t3 = performance.now();
    await btn('Virtual collection').click();
    await hero.waitFor();
    const virtualSwitch = Math.round(performance.now() - t3);
    await btn('Physical collection').click();
    await physical.waitFor();
    // Hold an old response while the user switches back to physical statistics.
    let release;
    const gate = new Promise(resolve => { release = resolve; });
    await page.route('**/api/virtual/stats?*', async route => {
      const response = await route.fetch();
      await gate;
      await route.fulfill({ response }).catch(() => {});
    }, { times: 1 });
    const pending = page.waitForRequest('**/api/virtual/stats?*');
    await btn('Virtual collection').click();
    await pending;
    assert.equal(await physical.count(), 0);
    await btn('Physical collection').click();
    await physical.waitFor();
    release();
    await page.waitForLoadState('networkidle');
    assert.equal(await hero.count(), 0);
    assert.equal(await physical.textContent(), '4');
    assert.deepEqual(errors, []);
    console.log(JSON.stringify({ engine, width, height, theme, load, filter, physicalSwitch, virtualSwitch }));
    await page.close();
  }
} finally {
  await browser.close();
  await app.close();
  db.close();
  await rm(dir, { recursive: true, force: true });
}
