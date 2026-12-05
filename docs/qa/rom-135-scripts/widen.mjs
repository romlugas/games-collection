// ROM-135: which free-text values widen the phone Collection / Wishlist page? BASES="head=url,v080=url"
import { createRequire } from 'node:module';
const { chromium } = createRequire('/pw/package.json')('playwright');
const b = await chromium.launch(); let n = 1;
const V = {
  'listed platform': { platform: 'Switch' },
  'legacy "Amiga 500"': { platform: 'Amiga 500' },
  'legacy 42 chars with spaces': { platform: 'Sega Mega Drive / Genesis (Japan import)' },
  'legacy 30 chars no space': { platform: 'SegaMegaDriveGenesisJapanModel' },
  'legacy 60 chars no space': { platform: 'SomeVeryObscureHomebrewConsoleWithoutAnySpacesInItsName2000' },
  'long title with spaces': { platform: 'Switch', title: 'The Legend of Zelda Tears of the Kingdom Collectors Edition With A Long Subtitle' },
  'long title no space': { platform: 'Switch', title: 'Supercalifragilisticexpialidociousextraordinarilyunbreakabletitle' },
  'long genre no space': { platform: 'Switch', genres: ['ExtraordinarilyLongGenreNameThatDescribesARoguelikeDeckbuilding'] },
};
for (const [label, base] of process.env.BASES.split(',').map((s) => s.split('='))) for (const [name, v] of Object.entries(V)) {
  const out = {};
  for (const status of ['owned', 'playing', 'wishlist']) {
    const { items } = await (await fetch(base + '/api/games')).json(); for (const g of items) await fetch(`${base}/api/games/${g.id}`, { method: 'DELETE' });
    const r = await fetch(base + '/api/games', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ title: 'QA', status, ...v }) }); const g = await r.json();
    for (const w of [390, 320]) {
      const c = await b.newContext({ viewport: { width: w, height: 844 }, isMobile: true, hasTouch: true, extraHTTPHeaders: { 'x-forwarded-for': `10.6.${n >> 8}.${n++ % 256}` } }); const p = await c.newPage();
      for (const [page, url] of [[status === 'wishlist' ? 'wishlist' : 'collection', status === 'wishlist' ? '/wishlist' : '/'], ['detail', (status === 'wishlist' ? '/wishlist' : '/') + `?game=${g.id}`], ['stats', '/stats']]) {
        await p.goto(base + url); await p.waitForTimeout(700); const sw = await p.evaluate(() => document.documentElement.scrollWidth);
        if (sw > w) { out[`${status} ${page} ${w}`] = sw; if (name.includes('60') && w === 390) await p.screenshot({ path: `/out/widen-${label}-${status}-${page}.png` }); }
      }
      await c.close();
    }
  }
  console.log(label, name, '|', JSON.stringify(out));
}
await b.close();
