// Empty collection, server down, retry, slow network (from ROM-115 extra.mjs and ux.mjs, ROM-135 explore.mjs).
import { APP, COLLECTION, equals, expect, go, listbox, option, overflow, page, query, reset, section, seedLibrary, sleep, sortedTitles, titles, trigger } from '../lib.mjs';

export default async function resilience() {
  await section('empty', async () => {
    await reset(APP);
    for (const w of [390, 1280]) {
      const p = await page({ w });
      await equals(`empty collection message at ${w} px`, () => p.getByText('Your shelf is empty').count(), 1);
      for (const url of ['/wishlist', '/consoles', '/stats']) {
        await go(p, APP + url);
        await expect(`empty ${url} renders and fits ${w} px`, async () => (await p.locator('main h1').count()) > 0 && (await overflow(p)) <= 0);
      }
      await p.context().close();
    }
  });
  await section('server down', async () => {
    await seedLibrary(APP);
    const p = await page();
    await p.route('**/api/games?**', (r) => r.abort());
    await trigger(p, /^Status/).click(); await option(p, 'Status', 'Not set').click();
    const retry = p.getByRole('button', { name: /retry|try again/i }).first();
    await expect('server down: a retry button appears', () => retry.isVisible());
    await p.unroute('**/api/games?**'); await p.keyboard.press('Escape'); await retry.click();
    await expect('retry recovers', async () => (await titles(p)).length === 4);
    await equals('retry keeps the filter', () => query(p), '?status=unset');
  });
  await section('slow network', async () => {
    await seedLibrary(APP);
    const p = await page();
    let delay = 1500;
    // Earlier requests answer later: a late answer must not replace the last selection.
    await p.route('**/api/games?**', async (r) => { const ms = delay; delay = Math.max(100, delay - 700); await sleep(ms); await r.continue(); });
    await trigger(p, /^Status/).click();
    for (const s of ['Not set', 'Playing', 'Completed']) await option(p, 'Status', s).click();
    await sleep(2500); // every delayed answer has arrived
    await equals('slow network: the last selection wins', () => sortedTitles(p), COLLECTION);
    await expect('slow network: the menu stays open', () => listbox(p, 'Status').isVisible());
    await p.unrouteAll({ behavior: 'ignoreErrors' });
  });
}
