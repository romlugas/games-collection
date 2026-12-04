// Photo check list: Shift+Tab from the end; what covers the focused control? (ROM-122)
// BASE=<photo on, rawg on> PW_FROM=<package.json next to playwright> [OUT=dir] node notice.mjs
import { createRequire } from 'node:module';
const { chromium } = createRequire(process.env.PW_FROM ?? import.meta.url)('playwright');
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhWwjWQAAAABJRU5ErkJggg==', 'base64');
const b = await chromium.launch(); let n = 1;
for (const [w, h] of [[320, 568], [375, 667], [768, 600], [1280, 600]]) {
  const c = await b.newContext({ viewport: { width: w, height: h }, hasTouch: w < 500, isMobile: w < 500, extraHTTPHeaders: { 'x-forwarded-for': `10.2.0.${n++}` } });
  const p = await c.newPage(); await p.goto(process.env.BASE + '/'); await p.waitForTimeout(400);
  await p.getByRole('button', { name: /add (a |your first )?game|^add$/i }).filter({ visible: true }).first().click();
  const d = p.getByRole('dialog', { name: 'Add a game' }); await d.waitFor(); await p.waitForTimeout(400);
  await d.locator('input[type=file]').first().setInputFiles({ name: 'shelf.png', mimeType: 'image/png', buffer: PNG });
  await d.getByRole('button', { name: 'Analyse photo' }).click(); await d.getByText('Check the suggestions').waitFor(); await p.waitForTimeout(500);
  await d.getByRole('button', { name: /^Add \d/ }).focus();
  const stats = {}; let shot = false;
  for (let i = 0; i < 90; i++) {
    await p.keyboard.press('Shift+Tab'); await p.waitForTimeout(50);
    const r = await p.evaluate(() => {
      const e = document.activeElement; const dlg = document.querySelector('[role=dialog]');
      if (!dlg.querySelector('.tab-host').contains(e) || e.closest('.pi-foot')) return null;
      const q = e.getBoundingClientRect(); const pts = [];
      for (const fx of [0.1, 0.5, 0.9]) for (const fy of [0.15, 0.5, 0.85]) {
        const hit = document.elementFromPoint(q.left + q.width * fx, q.top + q.height * fy);
        pts.push(hit && (e === hit || e.contains(hit) || hit.contains(e) && hit.tagName === 'LABEL' || [...(e.labels ?? [])].some((l) => l.contains(hit))) ? 'self' : (hit?.closest('.pi-notice') ? 'notice' : hit?.closest('[role=tablist]') ? 'tabs' : hit?.closest('.pi-foot') ? 'footer' : 'other'));
      }
      const no = dlg.querySelector('.pi-notice')?.getBoundingClientRect(); const tabs = dlg.querySelector('[role=tablist]').getBoundingClientRect();
      return { name: (e.getAttribute('aria-label') || e.labels?.[0]?.textContent || e.textContent).trim().slice(0, 30), covered: pts.filter((x) => x !== 'self'), top: Math.round(q.top), notice: no && [Math.round(no.top), Math.round(no.bottom)], tabsBottom: Math.round(tabs.bottom) };
    });
    if (!r) continue;
    if (r.covered.length === 9) { const by = [...new Set(r.covered)].join('+'); stats[by] = (stats[by] ?? 0) + 1;
      if (!shot) { shot = true; console.log(w, 'first fully covered:', JSON.stringify(r)); await p.screenshot({ path: `${process.env.OUT ?? 'shots'}/notice-${w}x${h}.png` }); } }
  }
  console.log(`${w}x${h}`, 'fully covered controls by:', JSON.stringify(stats),
    await d.evaluate((x) => { const m = x.querySelector('.modal-body'); const edge = m.getBoundingClientRect().right; return { sideways: m.scrollWidth - m.clientWidth, wider: [...m.querySelectorAll('.tp:not([hidden]) *')].filter((e) => e.getBoundingClientRect().right > edge + 1 && e.getBoundingClientRect().width > 2).slice(0, 4).map((e) => `${e.tagName}.${e.className}`) }; }));
  await c.close();
}
await b.close();
