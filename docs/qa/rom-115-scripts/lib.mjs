import { chromium, webkit } from 'playwright';
export const BR = process.env.BR || 'chromium';
export const A = 'http://localhost:18115';
export const R = [];
export const ok = (n, c, d = '') => { R.push(!!c); console.log(c ? 'PASS' : 'FAIL', n, c ? '' : '-> ' + d); };
export const b = await ({ chromium, webkit })[BR].launch();
export const errors = [];
export async function page({ w = 1280, h = 900, theme = 'light', motion, base = A, touch = false, url = '/' } = {}) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, colorScheme: theme, hasTouch: touch, ...(touch && BR === 'webkit' ? { isMobile: true } : {}) });
  await ctx.addInitScript(([t, m]) => { if (location.protocol !== 'http:' || sessionStorage.getItem('qa')) return; sessionStorage.setItem('qa', '1'); localStorage.setItem('gc-theme', t); if (m) localStorage.setItem('gc.motion', m); }, [theme, motion]);
  const p = await ctx.newPage();
  p.on('pageerror', e => errors.push(String(e)));
  p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  p.reqs = []; p.on('request', r => p.reqs.push(r.url()));
  await p.goto(base + url); await p.waitForTimeout(900); return p;
}
export const wait = (p, ms = 500) => p.waitForTimeout(ms);
export const titles = async p => (await p.locator('.shelf-grid .card-title, table.games .title-cell a').allTextContents()).map(s => s.trim());
export const trig = (p, n) => p.locator('.fbar').getByRole('button', { name: n });
export const lb = (p, n) => p.getByRole('listbox', { name: n });
export const opts = async (p, n) => (await lb(p, n).getByRole('option').allTextContents()).map(s => s.trim());
export const opt = (p, n, o) => lb(p, n).getByRole('option', { name: new RegExp('^' + o) });
export const live = async p => (await p.locator('.page-head [aria-live="polite"]').first().innerText()).replace(/\s+/g, ' ').trim();
export const hs = p => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
export const search = p => decodeURIComponent(new URL(p.url()).search);
export const focusDesc = p => p.evaluate(() => { const e = document.activeElement; return `${e.tagName} ${e.getAttribute('role') || ''} ${(e.getAttribute('aria-label') || e.textContent || '').trim().slice(0, 50)}`; });
export const done = async () => { await b.close(); console.log(`\n${BR}: ${R.filter(Boolean).length}/${R.length} passed; page errors: ${JSON.stringify([...new Set(errors)])}`); };
