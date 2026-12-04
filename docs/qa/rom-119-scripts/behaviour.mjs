// Keyboard, add-through-the-dialog, server-error and slow-server behaviour of "Add a game" (ROM-119).
// BASE=<photo on, rawg on> [BEFORE=<develop build>] OUT=<dir> node behaviour.mjs
import { createRequire } from 'node:module';
const { chromium } = createRequire(process.env.PW_FROM ?? import.meta.url)('playwright');
const OUT = process.env.OUT ?? 'shots'; const b = await chromium.launch();
const open = async (base, w, h, theme = 'light') => {
  const c = await b.newContext({ viewport: { width: w, height: h }, colorScheme: theme, hasTouch: w < 500, isMobile: w < 500 });
  await c.addInitScript((t) => localStorage.setItem('gc-theme', t), theme);
  const p = await c.newPage(); const errors = []; p.on('pageerror', (e) => errors.push(e.message));
  await p.goto(base + '/'); await p.waitForTimeout(500);
  const trigger = p.getByRole('button', { name: /add (a |your first )?game|^add$/i }).filter({ visible: true }).first();
  await trigger.click(); const d = p.getByRole('dialog', { name: 'Add a game' }); await d.waitFor(); await p.waitForTimeout(450);
  return { c, p, d, errors };
};
const focus = (p) => p.evaluate(() => {
  const e = document.activeElement; const d = document.querySelector('[role=dialog]'); if (!d) return { out: true };
  const r = e.getBoundingClientRect(); const tabs = d.querySelector('[role=tablist]').getBoundingClientRect(); const body = d.querySelector('.modal-body').getBoundingClientRect();
  const isTab = e.getAttribute('role') === 'tab'; const inBody = d.querySelector('.tab-host').contains(e);
  return { in: d.contains(e), name: (e.getAttribute('aria-label') || e.labels?.[0]?.textContent || e.textContent || e.tagName).trim().slice(0, 30),
    hidden: !isTab && inBody && (r.bottom <= tabs.bottom + 1 || r.top >= body.bottom - 1), partly: !isTab && inBody && (r.top < tabs.bottom - 4 || r.bottom > body.bottom + 4) };
});
const walk = async (base, w, h, tabName, label) => {
  const { c, p, d } = await open(base, w, h); await d.getByRole('tab', { name: tabName }).click(); await p.waitForTimeout(400);
  if (tabName === 'Search RAWG') { await d.getByLabel('Search game database').fill('zelda'); await d.locator('.meta-result').nth(9).waitFor(); }
  await d.getByRole('tab', { name: tabName }).focus();
  const res = { n: 0, escaped: 0, hidden: [], partly: [] };
  for (const key of ['Tab', 'Shift+Tab']) for (let i = 0; i < 30; i++) {
    await p.keyboard.press(key); await p.waitForTimeout(40); const f = await focus(p); res.n++;
    if (!f.in) res.escaped++; if (f.hidden) res.hidden.push(`${key}:${f.name}`); else if (f.partly) res.partly.push(`${key}:${f.name}`);
  }
  console.log(label, `${w}x${h}`, tabName, JSON.stringify({ ...res, hidden: [...new Set(res.hidden)], partly: [...new Set(res.partly)] })); await c.close();
};
const targets = [['after', process.env.BASE], ...(process.env.BEFORE ? [['before', process.env.BEFORE]] : [])];
for (const [label, base] of targets) for (const [w, h] of [[1280, 600], [375, 667]]) for (const t of ['Search RAWG', 'Manual entry']) await walk(base, w, h, t, label);
// arrows / Home / End on the tab list, Esc closes, focus returns
{ const { c, p, d, errors } = await open(process.env.BASE, 1280, 800);
  const sel = () => d.getByRole('tab', { selected: true }).innerText();
  const seq = [await sel()]; for (const k of ['ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowLeft', 'Home', 'End']) { await p.keyboard.press(k); await p.waitForTimeout(250); seq.push(await sel()); }
  await p.keyboard.press('Escape'); await p.waitForTimeout(500);
  console.log('arrows', seq.join(' > '), '| open after Esc:', await p.getByRole('dialog').count(), '| focus:', await p.evaluate(() => document.activeElement.textContent.trim().slice(0, 30)), errors); await c.close(); }
// add one game from each of Manual and Search through the real backend
for (const [w, h] of [[1280, 800], [375, 667]]) {
  for (const from of ['manual', 'search']) {
    const { c, p, d, errors } = await open(process.env.BASE, w, h);
    const title = `QA ${from} ${w}`;
    if (from === 'manual') { await d.getByRole('tab', { name: 'Manual entry' }).click(); await d.getByLabel(/^Title/).fill(title); }
    else { await d.getByRole('tab', { name: 'Search RAWG' }).click(); await d.getByLabel('Search game database').fill('hades'); await d.locator('.meta-result').nth(5).click(); await d.getByLabel(/^Title/).fill(title); }
    await d.getByLabel(/^Platform/).selectOption({ index: 1 });
    await d.getByRole('button', { name: 'Add to collection' }).click(); await d.waitFor({ state: 'detached' });
    const list = await (await fetch(process.env.BASE + '/api/games')).json();
    console.log('add', from, w, list.items.some((g) => g.title === title) ? 'saved' : 'MISSING', errors); await c.close();
  }
}
// slow server, then server unreachable, on Search RAWG
for (const [w, h] of [[1280, 800], [375, 667]]) {
  const { c, p, d } = await open(process.env.BASE, w, h); await d.getByRole('tab', { name: 'Search RAWG' }).click();
  const width = () => d.evaluate((e) => e.offsetWidth);
  await p.route('**/api/metadata/search**', async (r) => { await new Promise((x) => setTimeout(x, 2500)); await r.abort(); });
  await d.getByLabel('Search game database').fill('zelda'); await d.getByText('Searching…').waitFor(); const slow = await width(); await p.screenshot({ path: `${OUT}/slow-${w}.png` });
  await d.getByText(/Couldn’t reach RAWG/).waitFor(); await p.waitForTimeout(300); await p.screenshot({ path: `${OUT}/down-${w}.png` });
  console.log('slow/down', w, 'width', slow, await width()); await c.close();
}
// results list and tab labels, before and after, for the eye
for (const [label, base] of targets) for (const [w, h, th] of [[1280, 800, 'light'], [1280, 800, 'dark'], [375, 667, 'light']]) {
  const { c, p, d } = await open(base, w, h, th); await p.screenshot({ path: `${OUT}/${label}-${w}-${th}-photo.png` });
  await d.getByRole('tab', { name: 'Search RAWG' }).click(); await d.getByLabel('Search game database').fill('zelda'); await d.locator('.meta-result').nth(9).waitFor(); await p.waitForTimeout(500);
  await p.screenshot({ path: `${OUT}/${label}-${w}-${th}-results.png` });
  console.log(label, w, th, await d.evaluate((e) => { const row = e.querySelector('.meta-result'); const x = e.querySelector('[role=tablist]'); return { dialog: e.offsetWidth, row: row.offsetWidth, photoTabBodyOverflow: null, rowHeights: [...e.querySelectorAll('.meta-result')].slice(0, 3).map((r) => r.offsetHeight), tabsOverflow: x.scrollWidth - x.clientWidth }; }));
  await d.getByRole('tab', { name: /From photo/ }).click(); await p.waitForTimeout(400);
  console.log(label, w, 'photo body sideways', await d.evaluate((e) => { const b = e.querySelector('.modal-body'); return b.scrollWidth - b.clientWidth; }));
  await d.getByRole('tab', { name: 'Manual entry' }).click(); await p.waitForTimeout(400); await p.screenshot({ path: `${OUT}/${label}-${w}-${th}-manual.png` });
  await c.close();
}
await b.close();
