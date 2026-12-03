import { chromium } from 'playwright';
const A = 'http://localhost:18101';
const b = await chromium.launch();
for (const m of ['full', 'reduced', 'off']) {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  await ctx.addInitScript(v => localStorage.setItem('gc.motion', v), m);
  const p = await ctx.newPage(); await p.goto(A + '/'); await p.waitForTimeout(600);
  await p.getByRole('button', { name: /^Add game$/ }).first().click(); await p.waitForTimeout(600);
  console.log(m, 'focus on open:', await p.evaluate(() => document.activeElement?.id + '|' + document.activeElement?.textContent));
  const probe = async (label, clickName) => {
    await p.evaluate(() => { window.__anims = []; const host = document.querySelector('.tab-host'); new MutationObserver(() => {}).observe(host, { childList: true, subtree: true }); });
    await p.getByRole('tab', { name: clickName }).click();
    const r = await p.evaluate(() => { const els = [...document.querySelectorAll('.tab-host > .tp')].filter(e => !e.hidden); const e = els[0]; const cs = getComputedStyle(e); const an = e.getAnimations().map(a => ({ name: a.animationName, dur: a.effect.getTiming().duration, tf: (a.effect.getKeyframes()[0].transform) })); return { cs: cs.animationName + ' ' + cs.animationDuration, an }; });
    console.log(m, label, JSON.stringify(r));
  };
  await probe('photo→search(fwd)', 'Search RAWG');
  await probe('search→manual(fwd)', 'Manual entry');
  await probe('manual→photo(back)', /From photo/);
  await ctx.close();
}
await b.close();
