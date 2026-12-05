// ROM-135 / ROM-130: photo check list with Verdana. BASES="head=url,old=url" node verdana.mjs
import { createRequire } from 'node:module';
const { chromium } = createRequire('/pw/package.json')('playwright');
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhWwjWQAAAABJRU5ErkJggg==', 'base64');
const b = await chromium.launch(); let n = 1;
const FONT = { var: ':root{--font:Verdana !important}', all: ':root{--font:Verdana !important} *,*::before,*::after{font-family:Verdana !important}', default: '' };
for (const [label, base] of process.env.BASES.split(',').map((s) => s.split('='))) for (const [mode, css] of Object.entries(FONT)) for (const w of [320, 360, 375, 390]) {
  const c = await b.newContext({ viewport: { width: w, height: 700 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce', extraHTTPHeaders: { 'x-forwarded-for': `10.4.${n >> 8}.${n++ % 256}` } });
  const p = await c.newPage(); const errors = []; p.on('pageerror', (e) => errors.push(e.message));
  await p.goto(base + '/'); if (css) await p.addStyleTag({ content: css }); await p.waitForTimeout(500);
  await p.getByRole('button', { name: /add (a |your first )?game|^add$/i }).filter({ visible: true }).first().click();
  const d = p.getByRole('dialog', { name: 'Add a game' }); await d.waitFor(); await p.waitForTimeout(400);
  await d.locator('input[type=file]').first().setInputFiles({ name: 'shelf.png', mimeType: 'image/png', buffer: PNG });
  await d.getByRole('button', { name: 'Analyse photo' }).click(); await d.getByText('Check the suggestions').waitFor(); await p.waitForTimeout(700);
  const cdp = await c.newCDPSession(p); await cdp.send('DOM.enable'); await cdp.send('CSS.enable');
  const { root } = await cdp.send('DOM.getDocument'); const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector: '.pi-sub' });
  const fonts = (await cdp.send('CSS.getPlatformFontsForNode', { nodeId })).fonts.map((f) => f.familyName).join('+');
  const sx = () => d.evaluate((x) => { const m = x.querySelector('.modal-body'); const edge = m.getBoundingClientRect().left + m.clientWidth;
    return { body: m.scrollWidth - m.clientWidth, dialog: x.scrollWidth - x.clientWidth, page: document.documentElement.scrollWidth - innerWidth,
      past: [...m.querySelectorAll('.tp:not([hidden]) *')].filter((e) => !e.closest('.sr-only') && e.getBoundingClientRect().width > 2 && e.getBoundingClientRect().right > edge + 0.5).slice(0, 4).map((e) => `${e.tagName}.${e.className}`) }; });
  const states = {}; states.initial = await sx();
  await d.getByRole('button', { name: 'Select all' }).click(); await d.getByLabel('Platform for all rows').selectOption('Xbox Series S/X').catch(async () => d.getByLabel('Platform for all rows').selectOption({ index: 3 }));
  await d.getByRole('button', { name: 'Apply to all' }).click(); await p.waitForTimeout(300); states.allSelected = await sx();
  const sel = d.locator('.pi-tcell select').first(); const v = await sel.evaluate((s) => s.options[s.options.length - 1].value); await sel.selectOption(v);
  await d.locator('.pi-tcell input[type=text]').first().fill('Supercalifragilisticexpialidocious_'.repeat(5)); await p.waitForTimeout(300); states.typed = await sx();
  // Focus rings: Tab through the dialog, compare each ring with the visible box of every clipping ancestor (horizontal and vertical).
  await d.getByRole('tab', { name: /From photo/ }).focus();
  const clipped = new Map(); let rings = 0, minSide = 999, noRing = new Set();
  for (const key of ['Tab', 'Shift+Tab']) for (let i = 0; i < 75; i++) {
    await p.keyboard.press(key); await p.waitForTimeout(40);
    const r = await p.evaluate(() => {
      let e = document.activeElement; const m = document.querySelector('[role=dialog] .modal-body'); if (!m || !m.querySelector('.tp:not([hidden])')?.contains(e)) return null;
      let s = getComputedStyle(e); const name = (e.getAttribute('aria-label') || e.labels?.[0]?.textContent || e.textContent).trim().replace(/\s+/g, ' ').slice(0, 30);
      if (s.outlineStyle === 'none') return { name, none: true };
      const ext = parseFloat(s.outlineWidth) + parseFloat(s.outlineOffset); const q = e.getBoundingClientRect(); let side = 999, over = 0;
      for (let a = e.parentElement; a; a = a.parentElement) { const as = getComputedStyle(a); if (as.overflowX === 'visible') continue; const ar = a.getBoundingClientRect(); const l = ar.left + a.clientLeft, rt = l + a.clientWidth;
        side = Math.min(side, q.left - ext - l, rt - (q.right + ext)); }
      return { name, side: Math.round(side * 10) / 10, sl: m.scrollLeft };
    });
    if (!r) continue; if (r.none) { noRing.add(r.name); continue; } rings++; minSide = Math.min(minSide, r.side); if (r.side < -0.5 || r.sl) clipped.set(r.name, r);
  }
  states.afterWalk = await sx();
  console.log(label, mode, w, `font=${fonts}`, JSON.stringify({ states, rings, minRingMarginPx: minSide, clipped: [...clipped.values()].slice(0, 5), noOutline: [...noRing], errors }));
  await p.screenshot({ path: `/out/verdana-${label}-${mode}-${w}.png` });
  await c.close();
}
await b.close();
