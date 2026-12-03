import { chromium } from 'playwright';
const b = await chromium.launch();
for (const theme of ['light','dark']) for (const w of [320, 390]) {
  const ctx = await b.newContext({ viewport: { width: w, height: 844 }, colorScheme: theme });
  await ctx.addInitScript(t => localStorage.setItem('gc-theme', t), theme);
  const p = await ctx.newPage(); await p.goto('http://localhost:18101/'); await p.waitForTimeout(600);
  await p.locator('.fab').click(); await p.waitForTimeout(500);
  const r = await p.getByRole('tab').evaluateAll(l => l.map(e => ({t: e.textContent.trim(), w: Math.round(e.getBoundingClientRect().width), clip: e.scrollWidth > e.clientWidth + 1})));
  console.log(theme, w, JSON.stringify(r), 'hscroll', await p.evaluate(() => document.documentElement.scrollWidth > innerWidth));
  await p.screenshot({ path: `/w/shots/t-${theme}-${w}.png` });
  await ctx.close();
}
await b.close();
