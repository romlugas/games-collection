// Contrast of the dialog's primary button in both themes. BASE=<url> node contrast.mjs
import { createRequire } from 'node:module';
const { chromium } = createRequire(process.env.PW_FROM)('playwright'); const b = await chromium.launch();
for (const [l, base] of [['tested', process.env.BASE]]) for (const th of ['light', 'dark']) {
  const c = await b.newContext({ colorScheme: th }); const p = await c.newPage(); await p.goto(base); await p.waitForTimeout(400);
  await p.getByRole('button', { name: /add (a |your first )?game|^add$/i }).filter({ visible: true }).first().click(); const d = p.getByRole('dialog');
  await d.getByRole('tab', { name: 'Manual entry' }).click(); await p.waitForTimeout(600);
  console.log(l, th, await d.getByRole('button', { name: 'Add to collection' }).evaluate((e) => { const s = getComputedStyle(e); const L = (c) => c.match(/\d+/g).slice(0, 3).map((v) => (v /= 255) <= 0.03928 ? v / 12.92 : ((+v + 0.055) / 1.055) ** 2.4).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0); const [x, y] = [L(s.color), L(s.backgroundColor)].sort((a, b) => b - a); return `${s.color} on ${s.backgroundColor} = ${((x + 0.05) / (y + 0.05)).toFixed(2)}:1`; }));
  await c.close();
}
await b.close();
