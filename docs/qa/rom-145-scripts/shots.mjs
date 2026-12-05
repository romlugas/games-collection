import { APP, OUT, finish, page, section, seedLibrary, setSuite, sleep, go, reset } from './lib.mjs';
setSuite('shots');
await section('shots', async () => {
  await seedLibrary(APP);
  for (const [w, h] of [[390, 844], [1280, 800]]) for (const theme of ['light', 'dark']) {
    const p = await page({ w, h, theme });
    await p.screenshot({ path: `${OUT}/closed-${w}-${theme}.png` });
    await p.locator('.fab').click(); await sleep(300);
    await p.screenshot({ path: `${OUT}/open-${w}-${theme}.png` });
    await go(p, APP + '/settings'); await p.screenshot({ path: `${OUT}/page-settings-${w}-${theme}.png` });
    if (w === 390) { await go(p, APP + '/'); await p.locator('.topbar').getByRole('button', { name: /more/i }).click(); await sleep(200); await p.screenshot({ path: `${OUT}/more-${theme}.png` }); }
    await p.context().close();
  }
});
await finish();
