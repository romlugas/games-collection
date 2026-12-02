import { chromium } from 'playwright';
import fs from 'node:fs';
const A = 'http://localhost:18101'; const OUT = '/w/shots';
const b = await chromium.launch();
const out = [];
for (const theme of ['light', 'dark']) for (const [w, h] of [[390, 844], [1280, 900]]) {
  const tag = `${theme}-${w}`;
  const ctx = await b.newContext({ viewport: { width: w, height: h }, colorScheme: theme });
  await ctx.addInitScript(t => localStorage.setItem('gc-theme', t), theme);
  const p = await ctx.newPage(); await p.goto(A + '/'); await p.waitForTimeout(600);
  const snap = async n => { await p.screenshot({ path: `${OUT}/m-${tag}-${n}.png` }); if (await p.evaluate(() => document.documentElement.scrollWidth > innerWidth)) { console.log('H-SCROLL', tag, n); } };
  if (w < 600) await p.locator('.fab').click(); else await p.getByRole('button', { name: /^Add game$/ }).first().click();
  await p.waitForTimeout(500);
  await snap('1-upload');
  await p.getByRole('tab', { name: 'Search RAWG' }).click(); await p.waitForTimeout(350); await snap('2-search');
  await p.getByRole('tab', { name: 'Manual entry' }).click(); await p.waitForTimeout(350); await snap('3-manual');
  await p.getByRole('tab', { name: /From photo/ }).click(); await p.waitForTimeout(350);
  await p.locator('input[type=file]').first().setInputFiles('/w/shelf.png');
  await snap('4-chosen');
  await p.getByRole('button', { name: /Analyse photo/ }).click(); await p.waitForTimeout(1200); await snap('5-analysing');
  await p.waitForSelector('.pi-rows', { timeout: 15000 }); await p.waitForTimeout(500); await snap('6-check-top');
  const bx = p.locator('.pi-rows input[type=checkbox]');
  for (let i = 0; i < 3; i++) { await p.locator('.pi-rows input:not([type=checkbox])').nth(i).fill('Fake Title ' + i); await bx.nth(i).check(); await p.locator('.pi-rows > li').nth(i).locator('select').first().selectOption({ index: 1 }); }
  // scroll whichever container scrolls
  const info = async () => p.evaluate(() => { const r = s => { const e = document.querySelector(s); if (!e) return null; const q = e.getBoundingClientRect(); return [Math.round(q.top), Math.round(q.bottom)]; }; const bd = document.querySelector('.modal-backdrop'), mb = document.querySelector('.modal-body'); return { vh: innerHeight, bd: [bd.scrollTop, bd.scrollHeight, bd.clientHeight], mb: [mb.scrollTop, mb.scrollHeight, mb.clientHeight], tabs: r('.tabs'), notice: r('.pi-notice'), foot: r('.pi-foot'), header: r('.modal-header') }; });
  await p.evaluate(() => { const mb = document.querySelector('.modal-body'); const bd = document.querySelector('.modal-backdrop'); (mb.scrollHeight > mb.clientHeight + 5 ? mb : bd).scrollTop = 800; });
  await p.waitForTimeout(300); const i1 = await info(); console.log(tag, 'mid', JSON.stringify(i1)); await snap('7-check-scrolled');
  await p.evaluate(() => { const mb = document.querySelector('.modal-body'); const bd = document.querySelector('.modal-backdrop'); (mb.scrollHeight > mb.clientHeight + 5 ? mb : bd).scrollTop = 99999; });
  await p.waitForTimeout(300); console.log(tag, 'end', JSON.stringify(await info())); await snap('8-check-end');
  await p.getByRole('button', { name: /^Add \d+/ }).first().click();
  await p.waitForSelector('text=Done', { timeout: 20000 }).catch(() => console.log(tag, 'no Done')); await p.waitForTimeout(500); await snap('9-done');
  console.log(tag, 'tabs while done disabled?', await p.getByRole('tab').evaluateAll(l => l.map(x => x.getAttribute('aria-disabled'))), 'close btn', await p.getByRole('button', { name: 'Close' }).count());
  await p.keyboard.press('Escape'); await p.waitForTimeout(700);
  console.log(tag, 'dialog closed', await p.getByRole('dialog').count() === 0, 'toast', await p.locator('.toast').allTextContents(), 'games listed', await (await p.request.get(A + '/api/games')).json().then(j => j.total));
  await snap('10-after-close');
  for (const id of (await (await p.request.get(A + '/api/games')).json()).items.map(g => g.id)) await p.request.delete(A + '/api/games/' + id);
  await ctx.close();
}
await b.close();
