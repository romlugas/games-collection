// Run from the project root after both production builds. Uses only synthetic
// data in a new OS temp directory, no environment keys and a loopback listener.
import { chromium, webkit } from 'playwright';
import { strict as assert } from 'node:assert';
import { mkdtempSync, rmSync, mkdirSync, cpSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { makeCandidate } from '../backend/dist/maintenance/candidate.js';
import { openInstance, activate } from '../backend/dist/maintenance/instance.js';
import { buildApp } from '../backend/dist/app.js';

const root = mkdtempSync(join(tmpdir(), 'atlas-browser-'));
const out = resolve('qa/out/multiuser');
mkdirSync(out, { recursive: true });
try {
  for (const [name, engine] of [
    ['chromium', chromium],
    ['webkit', webkit],
  ]) {
    const dataDir = join(root, name);
    const password = randomUUID();
    const { report } = await makeCandidate(null, dataDir, async () => ({ login: 'Alex', password }));
    activate(dataDir, report);
    const db = openInstance(dataDir);
    const legacy = process.env.ATLAS_QA_V19_DIST;
    const staticDir = join(root, name + '-assets');
    cpSync(legacy || resolve('frontend/dist'), staticDir, { recursive: true });
    const app = await buildApp({ db, dataDir, staticDir });
    const url = await app.listen({ port: 0, host: '127.0.0.1' });
    const browser = await engine.launch({ headless: true });
    const errors = [];
    const context = await browser.newContext({ viewport: { width: 1366, height: 900 } });
    const page = await context.newPage();
    const watch = (p) => {
      p.setDefaultTimeout(8000);
      p.on('pageerror', (err) => errors.push(err.message));
    };
    watch(page);
    const button = (p, name) => p.getByRole('button', { name, exact: true });
    async function signIn(p, user) {
      await p.getByLabel('Username', { exact: true }).fill(user);
      await p.getByLabel('Password', { exact: true }).fill(password);
      await p.getByLabel('Password', { exact: true }).press('Enter');
      await button(p, 'My account · ' + user).waitFor();
    }
    const width = async (p) =>
      assert(
        await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
        'Horizontal overflow',
      );
    try {
      await page.goto(url + '/api/health');
      // Old clients left a database with no owner. No part of it can be adopted.
      await page.evaluate(async () => {
        localStorage.setItem('atlas.offline', 'legacy');
        await new Promise((ok, fail) => {
          const r = indexedDB.open('atlas-offline', 1);
          r.onupgradeneeded = () =>
            r.result.createObjectStore('copy').put({ games: ['Legacy private game'] }, 'current');
          r.onsuccess = () => {
            r.result.close();
            ok();
          };
          r.onerror = fail;
        });
      });
      if (legacy) {
        await page.goto(url);
        await page.waitForFunction(() => navigator.serviceWorker.controller);
        assert.equal(await page.evaluate(() => localStorage.getItem('atlas.offline')), 'legacy');
        assert.equal(await page.evaluate(async () => (await fetch('/api/session')).status), 426);
        cpSync(resolve('frontend/dist'), staticDir, { recursive: true });
        await page.evaluate(async () => {
          await (await navigator.serviceWorker.ready).update();
        });
        const switched = page
          .evaluate(
            () =>
              new Promise((resolve) => {
                navigator.serviceWorker.addEventListener('controllerchange', () => resolve(true), {
                  once: true,
                });
                setTimeout(() => resolve(false), 5000);
              }),
          )
          .catch(() => true);
        await button(page, 'Reload').click();
        assert(await switched, 'New PWA did not take control');
        await page.reload({ waitUntil: 'domcontentloaded' });
      } else await page.goto(url);
      await page.getByLabel('Username').waitFor();
      assert.equal(await page.evaluate(() => localStorage.getItem('atlas.offline')), null);
      assert(
        await page.evaluate(
          () =>
            new Promise((resolve) => {
              const db = indexedDB.open('atlas-offline');
              let fresh = false;
              db.onupgradeneeded = () => {
                fresh = true;
              };
              db.onsuccess = () => {
                db.result.close();
                indexedDB.deleteDatabase('atlas-offline');
                resolve(fresh);
              };
            }),
        ),
      );
      await page.screenshot({ path: join(out, name + '-login.png') });
      await signIn(page, 'Alex');
      const created = await page.evaluate(async () => {
        const s = await fetch('/api/session', { headers: { 'X-Atlas-Protocol': '20' } }).then((r) =>
          r.json(),
        );
        const res = await fetch('/api/games', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Atlas-Protocol': '20',
            'X-Atlas-Context': s.contextId,
            'X-Atlas-CSRF': s.csrfToken,
          },
          body: JSON.stringify({ title: 'Alex private game', platform: 'PC', status: 'owned' }),
        });
        return res.status;
      });
      assert.equal(created, 201);
      const tab = await context.newPage();
      watch(tab);
      await tab.goto(url);
      await tab.getByText('Alex private game', { exact: true }).first().waitFor();
      await button(page, 'My account · Alex').click();
      await page.getByText('Manage users', { exact: true }).click();
      await button(page, 'Create invitation').click();
      const code = await page.locator('.account-code').textContent();
      await button(page, 'Done').click();
      await width(page);
      const second = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
      const mobile = await second.newPage();
      watch(mobile);
      const restricted = [];
      mobile.on('request', (req) => {
        if (/\/api\/(settings|admin)\//.test(req.url())) restricted.push(req.url());
      });
      await mobile.goto(url);
      await button(mobile, 'Use invitation').click();
      await mobile.getByLabel('Invitation code').fill(code);
      await mobile.getByLabel('Username').fill('Bea');
      await mobile.getByLabel('New password', { exact: true }).fill(password);
      await button(mobile, 'Create account').click();
      await button(mobile, 'I saved my code').click();
      await signIn(mobile, 'Bea');
      await width(mobile);
      assert.equal(await mobile.getByText('Alex private game', { exact: true }).count(), 0);
      await button(mobile, 'My account · Bea').click();
      await mobile.getByText('My Steam library', { exact: false }).first().waitFor();
      await width(mobile);
      assert.deepEqual(restricted, []);
      await mobile.screenshot({ path: join(out, name + '-member.png'), fullPage: true });
      await page.setViewportSize({ width: 820, height: 1180 });
      await width(page);
      await button(page, 'Make available offline').click();
      await page.waitForFunction(() => localStorage.getItem('atlas.offline.v20') !== null);
      await page.waitForFunction(() => document.querySelector('.offline-counts dd')?.textContent === '1');
      await page.screenshot({ path: join(out, name + '-tablet.png'), fullPage: true });
      await page.bringToFront();
      await context.setOffline(true);
      await page.goto(url, { waitUntil: 'domcontentloaded' });
      await page.getByText('Alex private game', { exact: true }).first().waitFor();
      await button(page, 'My account · Alex').click();
      await button(page, 'Switch account').click();
      await page.getByText('Can’t reach the server', { exact: true }).waitFor();
      assert.equal(await page.evaluate(() => !!localStorage.getItem('atlas.logout.pending')), true);
      await tab.getByLabel('Username').waitFor();
      assert.equal(await page.evaluate(() => localStorage.getItem('atlas.offline.v20')), null);
      await context.setOffline(false);
      if (await button(page, 'Try again').isVisible())
        await button(page, 'Try again')
          .click({ timeout: 1500 })
          .catch(() => {});
      await signIn(page, 'Bea');
      assert.equal(await page.getByText('Alex private game', { exact: true }).count(), 0);
      assert.equal(await page.evaluate(() => localStorage.getItem('atlas.logout.pending')), null);
      assert.deepEqual(errors, []);
      console.log(
        JSON.stringify({
          name,
          updatedWorker: !!legacy,
          legacyInvalidated: true,
          twoAccounts: true,
          sizes: [1366, 820, 390],
          offlineReload: true,
          offlineSignOut: true,
          tabLocked: true,
          privateAdminRequests: restricted.length,
        }),
      );
    } catch (e) {
      console.error(
        name,
        errors,
        (await page.locator('body').innerText()).slice(-540).replace(/[\w-]{40,}/g, '[redacted]'),
      );
      throw e;
    } finally {
      await browser.close();
      await app.close();
      db.close();
    }
  }
} finally {
  rmSync(root, { recursive: true, force: true });
}
