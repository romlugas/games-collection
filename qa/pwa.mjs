// Run from the repository root after building both projects. No NAS or third-party calls.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { copyFile, mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { chromium, webkit } from 'playwright';
import { buildApp } from '../backend/dist/app.js';
import { openDatabase } from '../backend/dist/db.js';

const safari = process.argv.includes('--webkit');
const engine = safari ? 'webkit' : 'chrome';
const browser = safari ? await webkit.launch() : await chromium.launch({ channel: 'chrome' });
const dir = await mkdtemp(path.join(tmpdir(), 'atlas-pwa-'));
const out = 'qa/out/pwa';
const db = openDatabase(':memory:');
const password = randomUUID();
const app = await buildApp({ db, dataDir: dir, staticDir: path.resolve('frontend/dist'), appPassword: password });
let gatewayDown = false;
let nextBuild = false;
app.addHook('onRequest', async (req, reply) => {
  if (gatewayDown && req.url.startsWith('/api/')) return reply.code(503).send();
  if (nextBuild && req.url === '/sw.js') {
    const sw = await readFile('frontend/dist/sw.js', 'utf8');
    return reply.type('text/javascript').send(sw + '\n// simulate a new build');
  }
});
try {
  await mkdir(out, { recursive: true });
  await copyFile('frontend/public/atlas-512.png', path.join(dir, 'covers', 'cover.png'));
  db.exec(`INSERT INTO games(title,platform,status,progress,notes,rating,created_at,updated_at,genres,photos,cover_source,cover_url)
    VALUES ('Aurora','Switch','owned','playing','physical edition',7,'2026-01-02','2026-01-02','["Puzzle"]','{"front":"private.jpg"}','upload','/covers/cover.png');
    INSERT INTO games(title,platform,status,created_at,updated_at)
    VALUES ('Terra','PS5','owned','2026-01-02','2026-01-02'),('Wish','PC','wishlist','2026-01-02','2026-01-02');
    INSERT INTO consoles(platform,status,serial_number,created_at,updated_at)
    VALUES ('Switch','owned','test-serial','2026-01-02','2026-01-02'),('PS2','wishlist',NULL,'2026-01-02','2026-01-02');
    INSERT INTO virtual_games(provider,appId,title,minutes,imported,synced,notes)
    VALUES ('Steam',1,'Digital Dawn',123,1700000000000,1700000000000,'digital only');`);
  const origin = await app.listen({ host: '127.0.0.1', port: 0 });
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, colorScheme: 'dark' });
  context.setDefaultTimeout(7500);
  const errors = [];
  const traffic = [];
  context.on('page', p => p.on('pageerror', e => errors.push(e.message)));
  context.on('request', r => {
    const url = new URL(r.url());
    if (url.pathname.startsWith('/api/')) traffic.push(r.method() + ' ' + url.pathname);
  });
  let page = await context.newPage();
  const go = path => page.goto(origin + path, { waitUntil: 'domcontentloaded' });
  const button = name => page.getByRole('button', { name, exact: true });
  const offline = () => page.locator('.offline-status[data-state=offline]').waitFor();
  const saved = () => page.locator('.offline-settings .set-status[data-active=true]').waitFor();
  const login = async () => {
    await page.locator('#login-pw').fill(password);
    await button('Sign in').click();
    await button('Make available offline').waitFor();
  };
  const clear = async () => {
    await button('Clear offline data').click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Clear offline data' }).click();
  };
  const noData = async () => {
    await page.waitForFunction(async () => {
      if (localStorage.getItem('atlas.offline')) return false;
      const db = await new Promise(resolve => {
        const req = indexedDB.open('atlas-offline');
        req.onsuccess = () => resolve(req.result);
      });
      const empty = await Promise.all([...db.objectStoreNames].map(name => new Promise(resolve => {
        const q = db.transaction(name).objectStore(name).count();
        q.onsuccess = () => resolve(q.result === 0);
      })));
      db.close();
      return empty.every(Boolean);
    });
  };
  try {
    await go('/settings');
    await login();
    const manifest = await (await context.request.get(origin + '/manifest.webmanifest')).json();
    assert.equal(manifest.display, 'standalone');
    assert.deepEqual(manifest.icons.map(i => i.sizes), ['192x192', '512x512']);
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);
    assert.equal(await page.evaluate(() => localStorage.getItem('atlas.offline')), null);
    await context.setOffline(true);
    await page.reload();
    await page.locator('.boot-error').waitFor();
    await context.setOffline(false);
    await button('Make available offline').waitFor();
    await button('Make available offline').click();
    await saved();
    await page.getByText('1 / 1', { exact: true }).waitFor();
    await page.locator('.offline-settings').screenshot({ path: out + '/' + engine + '-device.png' });
    // The worker should know only public shell files.
    const cachedPaths = await page.evaluate(async () => {
      const entries = await Promise.all((await caches.keys()).map(async key => (await caches.open(key)).keys()));
      return entries.flat().map(r => new URL(r.url).pathname);
    });
    assert.ok(cachedPaths.includes('/index.html'));
    assert.equal(cachedPaths.some(p => /^\/(api|covers)\//.test(p)), false);
    await context.setOffline(true);
    await offline();
    await page.close();
    page = await context.newPage();
    traffic.length = 0;
    await go('/');
    await offline();
    await page.locator('.shelf-grid img[src^="blob:"]').waitFor();
    assert.equal(await page.locator('.shelf-grid .card').count(), 2);
    await page.getByRole('searchbox').fill('edition');
    await page.waitForFunction(() => document.querySelectorAll('.shelf-grid .card').length === 1);
    await page.locator('.shelf-grid .card-link').click();
    await page.getByText('physical edition', { exact: true }).waitFor();
    assert.equal(await button('Edit').count(), 0);
    await page.waitForFunction(() => !document.querySelector('main[data-unfold]'));
    await page.screenshot({ path: out + '/' + engine + '-game.png', animations: 'disabled' });
    await go('/?genre=Puzzle&status=playing&platform=Switch');
    await page.locator('.shelf-grid .card').waitFor();
    await go('/consoles?console=1');
    await page.locator('#cd-title').waitFor();
    assert.equal(await page.locator('.cdetail-actions').count(), 0);
    await go('/wishlist#consoles');
    await page.getByRole('link', { name: /PS2, wishlist/ }).waitFor();
    assert.equal(await button('I got it').count(), 0);
    await go('/wishlist');
    await page.getByRole('link', { name: 'Wish, PC' }).waitFor();
    await go('/virtual');
    await page.locator('.shelf-grid .card-link').click();
    await page.getByText('digital only', { exact: true }).waitFor();
    await go('/stats');
    await page.locator('.stats .hero-num').first().waitFor();
    await button('Virtual collection').click();
    await page.locator('.virtual-stats .hero-num').waitFor();
    assert.equal(await page.locator('.virtual-stats .hero-num').textContent(), '1');
    await page.setViewportSize({ width: 820, height: 1024 });
    await go('/settings');
    await offline();
    await page.locator('.offline-settings').waitFor();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.screenshot({ path: out + '/' + engine + '-settings.png' });
    assert.deepEqual(traffic.filter(r => r !== 'GET /api/session'), []);
    db.exec("UPDATE games SET title='New Aurora' WHERE id=1");
    await context.setOffline(false);
    await saved();
    await context.setOffline(true);
    await go('/?game=1');
    await page.getByRole('heading', { name: 'New Aurora' }).waitFor();
    await go('/settings');
    await clear();
    await page.locator('.boot-error').waitFor();
    await noData();
    await context.setOffline(false);
    await button('Make available offline').click();
    await saved();
    // The network can work while the NAS is unavailable.
    gatewayDown = true;
    await page.reload();
    await offline();
    gatewayDown = false;
    await button('Reconnect').click();
    await saved();
    if (!safari) {
      nextBuild = true;
      await page.evaluate(async () => { await (await navigator.serviceWorker.ready).update(); });
      await button('Reload').waitFor();
      await Promise.all([page.waitForEvent('domcontentloaded'), button('Reload').click()]);
      await saved();
    }
    await context.clearCookies();
    await page.reload();
    await page.locator('#login-pw').waitFor();
    await noData();
    await login();
    await button('Make available offline').click();
    await saved();
    await button('Sign out').click();
    await page.locator('#login-pw').waitFor();
    await noData();
    assert.deepEqual(errors, []);
    console.log(engine, 'OK — install, opt-in, cold start, read-only routes, reconnect, clear, expiry and sign-out');
  } catch (e) {
    console.error(engine, page.url(), errors, (await page.locator('body').innerText()).slice(0, 1300));
    throw e;
  }
} finally {
  await browser.close();
  await app.close();
  db.close();
  await rm(dir, { recursive: true, force: true });
}
