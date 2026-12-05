import { createRequire } from 'node:module';
const { chromium } = createRequire('/pw/package.json')('playwright');
const b = await chromium.launch();
for (const [label, base] of process.env.BASES.split(',').map((s) => s.split('='))) {
  const g = await (await fetch(base + '/api/games', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ title: 'QA Genre', platform: 'Switch', status: 'owned', genres: ['Action', 'Extraordinarily Long Genre Name That Describes A Roguelike Deckbuilding Metroidvania With Farming'] }) })).json();
  for (const w of [390, 1280]) {
    const c = await b.newContext({ viewport: { width: w, height: 844 }, isMobile: w < 500, hasTouch: w < 500 }); const p = await c.newPage();
    await p.goto(`${base}/?game=${g.id}`); await p.waitForTimeout(900);
    const chips = p.locator('ul[aria-label=Genres] li'); await chips.last().scrollIntoViewIfNeeded(); await p.waitForTimeout(300);
    console.log(label, w, JSON.stringify(await chips.evaluateAll((es) => es.map((e) => { const r = e.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.right), Math.round(r.height)]; }))), 'page', await p.evaluate(() => [document.documentElement.scrollWidth, innerWidth]));
    await p.screenshot({ path: `/out/detail-genre-${label}-${w}.png` }); await c.close();
  }
}
await b.close();
