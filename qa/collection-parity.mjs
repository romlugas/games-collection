// Build frontend and backend first, then run node qa/collection-parity.mjs.
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';
import { buildApp } from '../backend/dist/app.js';
import { openDatabase } from '../backend/dist/db.js';

const out = 'qa/out/collection-parity';
await mkdir(out, { recursive: true });
const dataDir = await mkdtemp(path.join(tmpdir(), 'gc-parity-'));
const db = openDatabase(':memory:');
const app = await buildApp({ db, dataDir, staticDir: path.resolve('frontend/dist') });
const browser = await chromium.launch({ channel: 'chrome' });
try {
  const origin = await app.listen({ host: '127.0.0.1', port: 0 });
  const titles = [
    'Aurora',
    'Beyond the Horizon',
    'City of Glass',
    'Drift',
    'Echo',
    'Freefall',
    'Glacier',
    'Harbor',
    'Iris',
    'Journey to the Edge of the Universe',
    'Knight',
    'Lighthouse',
  ];
  for (const [i, title] of titles.entries()) {
    // The physical row includes a two-line title off screen. Both Steam titles fit one line.
    const progress = ['playing', 'completed', 'backlog', 'playing'][i] ?? null;
    const date = '2024-01-02';
    const rating = i % 2 ? null : 8;
    const cover =
      i === 2
        ? null
        : 'data:image/svg+xml;base64,' +
          Buffer.from(
            `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 400"><rect width="300" height="400" fill="hsl(${210 + i * 48},38%,33%)"/><circle cx="150" cy="170" r="80" fill="#ffedbf"/><path d="M0 225L85 154L187 249L300 130V400H0" fill="#152342"/></svg>`,
          ).toString('base64');
    db.prepare(
      `INSERT INTO games(title,platform,status,progress,rating,created_at,updated_at,release_date,cover_url) VALUES (?,'PC','owned',?,?,?,?,?,?)`,
    ).run(title, [5, 9].includes(i) ? 'playing' : progress, rating, date, date, date, cover);
    db.prepare(
      `INSERT INTO virtual_games(provider,appId,title,progress,rating,imported,synced,minutes,metadata) VALUES ('Steam',?,?,?,?,?,?,?,?)`,
    ).run(
      i + 1,
      title,
      progress,
      rating,
      Date.parse(date),
      Date.parse(date),
      i === 2 ? null : ([90, 0, 60, 605999][i] ?? 60),
      JSON.stringify({ title, releaseDate: date, genres: [], cover }),
    );
  }
  for (const width of [1366, 1440, 1280, 1024, 820, 768, 600, 390, 320]) {
    const p = await browser.newPage({
      viewport: { width, height: 1000 },
      colorScheme: width === 820 ? 'light' : 'dark',
    });
    p.setDefaultTimeout(5000);
    await p.route('**/*', (r) => (new URL(r.request().url()).origin === origin ? r.continue() : r.abort()));
    const samples = [];
    for (const route of ['/', '/virtual']) {
      await p.goto(origin + route);
      const views = [];
      if (route === '/virtual') {
        await p.locator('.page-head .steam-access:enabled').waitFor();
        assert.equal(await p.locator('.fab').count(), 0);
      }
      for (const list of [false, true]) {
        if (list) await p.locator('.view-switch button').last().click();
        await p
          .locator(list ? 'table.games tbody tr' : '.shelf-grid .card')
          .last()
          .waitFor();
        await p.locator('.np-card').first().waitFor();
        await p.evaluate(async () => {
          await document.fonts.ready;
          await Promise.all(
            // Off-screen carousel covers can stay lazy until the user scrolls.
            [...document.images]
              .filter((el) => {
                const rect = el.getBoundingClientRect();
                return rect.top < innerHeight && rect.left < innerWidth && rect.right > 0 && rect.bottom > 0;
              })
              .map((el) => el.decode()),
          );
          await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
          await Promise.allSettled(
            document
              .getAnimations()
              .filter((a) => a.effect.getTiming().iterations !== Infinity)
              .map((a) => a.finished),
          );
        });
        const cards = await p.locator('.np-card').evaluateAll((nodes) =>
          nodes.map((node) => {
            const { width, height } = node.getBoundingClientRect();
            return [width, height];
          }),
        );
        assert.equal(cards.length, route === '/' ? 4 : 2);
        for (const size of cards) assert.deepEqual(size, cards[0]);
        const metrics = await p.evaluate((list) => {
          const header = document.querySelector('#main .page-head').getBoundingClientRect();
          // On phones Steam shares a second header line with the game count.
          const narrow = header.width <= 500;
          const origin = narrow ? header.bottom : 0;
          const selectors = [
            ...(narrow ? [] : ['.page-head', '.page-head .sub']),
            'h1',
            '.np-head h2',
            '.np-card',
            '.np-card .card-title',
            '.fbar',
            '.view-switch',
            '.fbar button',
            ...(list
              ? ['table.games th', 'table.games tbody tr', '.title-info a', '.thumb']
              : ['.shelf-grid', '.card', '.card .shelf-cover', '.card .card-title', '.card-meta', '.card-tools']),
          ];
          const styles = Object.fromEntries(
            selectors.map((selector) => {
              const el = document.querySelector('#main ' + selector);
              const s = getComputedStyle(el),
                b = el.getBoundingClientRect();
              return [
                selector,
                [
                  selector === 'h1' ? b.y : b.y - origin,
                  b.height,
                  s.fontFamily,
                  s.fontSize,
                  s.fontWeight,
                  s.lineHeight,
                  s.letterSpacing,
                  s.padding,
                  s.gap,
                ],
              ];
            }),
          );
          const banner = document.querySelector('.np-card').getBoundingClientRect();
          const thumb = document.querySelector(list ? '.thumb' : '.card .shelf-cover').getBoundingClientRect();
          return {
            styles,
            banner: [banner.x, banner.width, banner.height],
            cover: [thumb.x, thumb.y - origin, thumb.width, thumb.height],
            heights: [...document.querySelectorAll(list ? 'table.games tbody tr' : '.shelf-grid .card')].map(
              (el) => el.getBoundingClientRect().height,
            ),
            overflow: document.documentElement.scrollWidth - innerWidth,
          };
        }, list);
        views.push(metrics);
        if ([1366, 1440, 820, 390, 320].includes(width))
          await p.screenshot({
            path:
              out +
              '/' +
              width +
              '-' +
              (route === '/' ? 'physical' : 'virtual') +
              '-' +
              (list ? 'list' : 'grid') +
              '.png',
          });
      }
      samples.push(views);
    }
    for (const i of [0, 1]) {
      const [a, b] = samples.map((v) => v[i]);
      const label = width + ' px ' + (i ? 'list' : 'grid');
      assert.equal(a.overflow, 0, label + ' overflow');
      assert.deepEqual(b, a, label + ' should use matching typography, vertical spacing, artwork and row sizes');
      console.log(label, 'OK, Now playing', b.banner[1], 'x', b.banner[2]);
    }
    await p.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
    await p.getByRole('button', { name: 'Steam', exact: true }).click();
    await p.getByRole('dialog', { name: 'Steam', exact: true }).waitFor();
    await p.close();
  }
} finally {
  await browser.close();
  await app.close();
  db.close();
  await rm(dataDir, { recursive: true, force: true });
}
