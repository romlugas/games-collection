// Build both packages, then run node qa/game-progress.mjs from the repository root.
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { buildApp } from '../backend/dist/app.js';
import { openDatabase } from '../backend/dist/db.js';
import { GameRepository, PROGRESS } from '../backend/dist/games.js';

const db = openDatabase(':memory:');
const repo = new GameRepository(db);
const app = await buildApp({ db, dataDir: resolve('qa/out/progress'), staticDir: resolve('frontend/dist') });
const origin = await app.listen({ host: '127.0.0.1', port: 0 });
let browser;
try {
  browser = await chromium.launch({ channel: 'chrome' });
  for (const progress of PROGRESS) repo.create({ title: progress, platform: 'PC', status: 'owned', progress });
  const game = repo.create({ title: 'Summit', platform: 'PC', status: 'owned' });
  for (const width of [1440, 820, 390, 320]) {
    const p = await browser.newPage({ viewport: { width, height: 900 }, colorScheme: width === 390 ? 'dark' : 'light' });
    p.setDefaultTimeout(5000);
    const errors = [];
    p.on('pageerror', e => errors.push(e.message));
    const button = name => p.getByRole('button', { name, exact: true });
    const fits = async () => {
      await p.evaluate(() => document.fonts.ready);
      assert.equal(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
    };
    const change = async (label, status, progress) => {
      const saved = p.waitForResponse(r => r.url() === origin + '/api/games/' + game.id && r.request().method() === 'PATCH');
      if (label === 'Wishlist') await p.getByRole('combobox', { name: 'Collection' }).selectOption('wishlist');
      else if (['100% Completed', 'Replaying'].includes(label)) await p.getByRole('combobox', { name: 'Status' }).selectOption(progress);
      else await button(label).click();
      assert.equal((await saved).status(), 200);
      assert.equal(repo.get(game.id).status, status);
      assert.equal(repo.get(game.id).progress, progress);
    };
    await p.goto(origin);
    await p.locator('.shelf-grid .completed-100').waitFor();
    assert.equal(await p.locator('.np-card').count(), 2);
    assert.ok(await p.locator('.shelf-grid .completed-100').evaluate(el =>
      el.getBoundingClientRect().right <= el.parentElement.getBoundingClientRect().right));
    await fits();
    await p.locator('.shelf-grid a[href="?game=' + game.id + '"]').click();
    await p.locator('.game-choice select[aria-label="Status"]').waitFor();
    assert.equal(await p.locator('.game-choice select[aria-label="Status"] option:not([value=""])').count(), 8);
    await change('100% Completed', 'owned', 'completed-100');
    await fits();
    await p.locator('.game-quick').screenshot({ path: 'qa/out/progress/detail-' + width + '.png' });
    await change('Wishlist', 'wishlist', null);
    assert.equal(await p.locator('.game-choice select[aria-label="Status"]').count(), 0);
    await change('Add to collection', 'owned', null);
    await change('Replaying', 'owned', 'replaying');
    await p.reload();
    await p.locator('.game-quick .replaying').waitFor();
    await button('Edit').click();
    await p.locator('.game-form .backlog').click();
    await p.locator('.game-form .progress-options').screenshot({ path: 'qa/out/progress/edit-' + width + '.png' });
    await fits();
    await change('Save changes', 'owned', 'backlog');
    await p.goto(origin + '/?status=backlog');
    await p.locator('.shelf-grid .backlog').first().waitFor();
    assert.equal(await p.locator('.shelf-grid .card').count(), 2);
    await button('Quick actions for Summit').click();
    await p.getByRole('menuitem', { name: 'Move to wishlist' }).click();
    await button('Undo').waitFor();
    assert.equal(repo.get(game.id).status, 'wishlist');
    await change('Undo', 'owned', 'backlog');
    await p.goto(origin + '/stats');
    await p.locator('.status-ring strong').waitFor({ state: 'attached' });
    assert.equal(await p.locator('.status-ring strong').textContent(), '9');
    await p.locator('.status-breakdown').screenshot({ path: 'qa/out/progress/stats-' + width + '.png' });
    await fits();
    assert.deepEqual(errors, []);
    await p.close();
    console.log(width, 'OK');
  }
} finally {
  await browser?.close();
  await app.close();
  db.close();
}
