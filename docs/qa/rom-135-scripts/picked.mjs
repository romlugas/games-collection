// ROM-135: Search RAWG "picked" state, sideways scroll of the dialog body per title shape. BASES="head=url,v080=url"
import { createRequire } from 'node:module';
const { chromium } = createRequire('/pw/package.json')('playwright');
const b = await chromium.launch(); let n = 1;
for (const [label, base] of process.env.BASES.split(',').map((s) => s.split('='))) for (const w of [320, 390, 1280]) {
  const out = {};
  for (const [name, i] of [['80+ chars with spaces', 0], ['86 chars, one word', 1], ['40 x W', 2], ['normal', 3]]) {
    const c = await b.newContext({ viewport: { width: w, height: 800 }, isMobile: w < 500, hasTouch: w < 500, extraHTTPHeaders: { 'x-forwarded-for': `10.7.0.${n++}` } }); const p = await c.newPage();
    await p.goto(base + '/'); await p.waitForTimeout(500);
    await p.getByRole('button', { name: /add (a |your first )?game|^add$/i }).filter({ visible: true }).first().click(); const d = p.getByRole('dialog', { name: 'Add a game' }); await d.waitFor(); await p.waitForTimeout(400);
    await d.getByRole('tab', { name: 'Search RAWG' }).click(); await d.getByLabel('Search game database').fill('zelda'); await d.locator('.meta-result').nth(9).waitFor();
    const sx = () => d.evaluate((x) => { const m = x.querySelector('.modal-body'); return m.scrollWidth - m.clientWidth; });
    const results = await sx(); await d.locator('.meta-result').nth(i).click(); await p.waitForTimeout(500);
    out[name] = { results, picked: await sx() };
    if (i === 1 && w !== 320) await d.screenshot({ path: `/out/picked-${label}-${w}.png` });
    await c.close();
  }
  console.log(label, w, JSON.stringify(out));
}
await b.close();
