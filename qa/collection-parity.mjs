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
    const progress = ['playing', 'completed', 'backlog'][i] ?? null;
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
    ).run(title, progress, rating, date, date, date, cover);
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
  for (const width of [1440, 1024, 820, 768, 600, 390, 320]) {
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
            [...document.images].filter((el) => el.getBoundingClientRect().top < innerHeight).map((el) => el.decode()),
          );
          await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
          await Promise.allSettled(
            document
              .getAnimations()
              .filter((a) => a.effect.getTiming().iterations !== Infinity)
              .map((a) => a.finished),
          );
        });
        const metrics = await p.evaluate((list) => {
          const selectors = [
            '.page-head',
            'h1',
            '.page-head .sub',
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
                  b.y,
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
          const fab = document.querySelector('.fab').getBoundingClientRect();
          const thumb = document.querySelector(list ? '.thumb' : '.card .shelf-cover').getBoundingClientRect();
          return {
            styles,
            button: [fab.x, fab.y, fab.width, fab.height],
            cover: [thumb.x, thumb.y, thumb.width, thumb.height],
            heights: [...document.querySelectorAll(list ? 'table.games tbody tr' : '.shelf-grid .card')].map(
              (el) => el.getBoundingClientRect().height,
            ),
            overflow: document.documentElement.scrollWidth - innerWidth,
          };
        }, list);
        views.push(metrics);
        if ([1440, 820, 390, 320].includes(width))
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
      console.log(label, 'OK');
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
