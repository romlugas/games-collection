import { APP, OUT, add, api, page, record, reset, section } from '../lib.mjs';
export default async function p2() {
  await reset(APP);
  await api(APP, '/api/settings/igdb', { method: 'PUT', body: { clientId: 'fakeqaclientid0000good1234', clientSecret: 'fakeqaclientsecretNeverShown99' } });
  const c = (await api(APP, '/api/consoles', { method: 'POST', body: { platform: 'Switch', status: 'owned' } })).data;
  const g = (await api(APP, '/api/games', { method: 'POST', body: { title: 'Sure Relink', platform: 'Switch', status: 'owned', rawgId: 103 } })).data;
  await section('measure', async () => {
    for (const w of [320, 390, 1280]) {
      const p = await page({ url: `/consoles?console=${c.id}`, w, h: 844 });
      await p.getByRole('button', { name: 'Choose logo (IGDB)' }).click();
      const b = await p.getByRole('button', { name: 'Search IGDB platforms' }).boundingBox();
      record(`logo picker ${w}: search button at least 44x44 px`, b.width >= 44 && b.height >= 44, `${Math.round(b.width)}x${Math.round(b.height)}`);
      await go2(p, `${APP}/?game=${g.id}`);
      await p.locator('.detail-actions').getByRole('button', { name: /choose cover/i }).click();
      const s = await p.getByRole('button', { name: 'Search IGDB', exact: true }).boundingBox();
      record(`cover picker ${w}: search button at least 44x44 px`, s.width >= 44 && s.height >= 44, `${Math.round(s.width)}x${Math.round(s.height)}`);
    }
    for (const theme of ['light', 'dark']) for (const w of [390, 1280]) {
      const p = await page({ url: '/settings', w, h: 844, theme });
      await p.locator('section[aria-labelledby=set-igdb]').screenshot({ path: `${OUT}/card-${w}-${theme}.png` });
    }
    const p = await page({ url: `/?game=${g.id}`, w: 390, h: 844, theme: 'dark' });
    await p.getByRole('button', { name: 'Fix RAWG link' }).click();
    const d = p.getByRole('dialog', { name: 'Fix RAWG link', exact: true });
    await d.getByLabel('Search RAWG').fill('z'); await d.getByLabel('Search RAWG').press('Enter');
    await d.getByRole('button', { name: /^Elden Ring/ }).first().click();
    const dlg = p.getByRole('dialog', { name: /replace the game data/ });
    await dlg.getByRole('table').waitFor();
    const m = await dlg.evaluate((e) => { const f = e.querySelector('.pi-foot, .ig-foot, .rs-foot, [class*=foot]'); return { cls: f.className, footBottom: Math.round(f.getBoundingClientRect().bottom), dialogBottom: Math.round(e.getBoundingClientRect().bottom) }; });
    record('relink 390: footer reaches the bottom of the sheet', m.dialogBottom - m.footBottom <= 2, m);
  });
  await api(APP, '/api/settings/igdb', { method: 'DELETE' });
  await reset(APP);
}
async function go2(p, url) { await p.goto(url, { waitUntil: 'networkidle' }); }
