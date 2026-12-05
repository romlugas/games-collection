// ROM-124: .btn-primary contrast and before/after comparison (PR #85). Servers started with ../rom-119-scripts/fake-upstreams.mjs preloaded.
// HEAD=<url> BASE=<url> HEAD_LOGIN=<url> BASE_LOGIN=<url> OUT=<dir> PW_FROM=<package.json next to playwright> node primary.mjs
// Both servers: same fake upstreams, RAWG and photo import on, empty throw-away data.
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
const { chromium } = createRequire(process.env.PW_FROM ?? import.meta.url)('playwright');
const OUT = process.env.OUT ?? 'shots'; mkdirSync(OUT, { recursive: true });
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhWwjWQAAAABJRU5ErkJggg==', 'base64');
// name, stored theme (null = "System"), OS scheme
const THEMES = [['light', 'light', 'light'], ['dark', 'dark', 'dark'], ['sys-light', null, 'light'], ['sys-dark', null, 'dark'], ['light-on-darkOS', 'light', 'dark'], ['dark-on-lightOS', 'dark', 'light']];
const SIZES = [[1280, 800], [390, 844]];
const b = await chromium.launch();
const problems = []; let ip = 1;

const measure = (p) => p.evaluate(() => {
  const L = (c) => c.match(/[\d.]+/g).slice(0, 3).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
  const scope = document.querySelector('[role=dialog],[role=alertdialog]') ?? document;
  return [...scope.querySelectorAll('.btn-primary')].filter((e) => e.checkVisibility({ visibilityProperty: true }) && e.offsetWidth > 0).map((e) => {
    const s = getComputedStyle(e); const r = e.getBoundingClientRect();
    const [x, y] = [L(s.color), L(s.backgroundColor)].sort((m, n) => n - m);
    const icon = e.querySelector('svg');
    return { text: e.innerText.trim(), legacy: !!e.closest('.legacy'), color: s.color, bg: s.backgroundColor, opacity: s.opacity,
      inactive: e.disabled || e.getAttribute('aria-disabled') === 'true', ratio: +((x + 0.05) / (y + 0.05)).toFixed(2),
      icon: icon ? getComputedStyle(icon).color : null, font: `${s.fontSize} ${s.fontWeight}`,
      rect: [r.left, r.top, r.width, r.height].map(Math.round) };
  });
});

// Bounding boxes of the pixels that differ between two screenshots, counted inside / outside the button rects.
const differ = async (p, a, c, rects) => p.evaluate(async ([a, c, rects]) => {
  const load = async (d) => { const i = new Image(); i.src = 'data:image/png;base64,' + d; await i.decode(); const k = new OffscreenCanvas(i.width, i.height).getContext('2d'); k.drawImage(i, 0, 0); return k.getImageData(0, 0, i.width, i.height); };
  const [x, y] = [await load(a), await load(c)];
  if (x.width !== y.width || x.height !== y.height) return { size: `${x.width}x${x.height} vs ${y.width}x${y.height}` };
  let inside = 0; let outside = 0; let box = null;
  for (let j = 0; j < x.height; j++) for (let i = 0; i < x.width; i++) {
    const o = (j * x.width + i) * 4;
    if (Math.abs(x.data[o] - y.data[o]) + Math.abs(x.data[o + 1] - y.data[o + 1]) + Math.abs(x.data[o + 2] - y.data[o + 2]) <= 2) continue;
    if (rects.some(([l, t, w, h]) => i >= l - 1 && i <= l + w + 1 && j >= t - 1 && j <= t + h + 1)) inside++;
    else { outside++; box = box ? [Math.min(box[0], i), Math.min(box[1], j), Math.max(box[2], i), Math.max(box[3], j)] : [i, j, i, j]; }
  }
  return { inside, outside, box };
}, [a, c, rects]);

const rows = [];
async function run(side, base, loginBase, [theme, stored, os], [w, h], seeded) {
  const out = [];
  const open = async (url) => {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, colorScheme: os, hasTouch: w <= 390, isMobile: w <= 390, reducedMotion: 'reduce', extraHTTPHeaders: { 'x-forwarded-for': `10.1.${ip >> 8}.${ip++ % 256}` } });
    await ctx.addInitScript((t) => { if (t) localStorage.setItem('gc-theme', t); localStorage.setItem('gc.motion', 'off'); }, stored);
    const p = await ctx.newPage(); const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    await p.goto(url); await p.waitForTimeout(700);
    return { ctx, p, errors };
  };
  const snap = async (p, name, hover = true) => {
    await p.mouse.move(0, 0); await p.evaluate(() => document.activeElement?.blur()); await p.waitForTimeout(350);
    const buttons = await measure(p);
    const png = await p.screenshot({ animations: 'disabled', caret: 'hide' });
    writeFileSync(`${OUT}/${side}-${theme}-${w}-${seeded}-${name}.png`, png);
    if (hover) for (const bt of buttons.filter((x) => !x.inactive)) {
      const [l, t, bw, bh] = bt.rect; if (t < 0 || t + bh > h) continue;
      await p.mouse.move(l + bw / 2, t + bh / 2); await p.waitForTimeout(300);
      const m = (await measure(p)).find((x) => x.text === bt.text && x.rect[1] === t && x.rect[0] === l);
      if (m) bt.hover = { color: m.color, bg: m.bg, ratio: m.ratio };
      await p.mouse.move(0, 0); await p.waitForTimeout(300);
    }
    out.push({ name, buttons, png: png.toString('base64') });
  };
  const attempt = async (what, fn) => { try { await fn(); } catch (e) { problems.push(`${side} ${theme} ${w} ${seeded} ${what}: ${e.message.split('\n')[0]}`); } };

  let { ctx, p, errors } = await open(base + '/');
  await snap(p, 'home');
  for (const path of ['/wishlist', '/consoles', '/stats']) { await p.goto(base + path); await p.waitForTimeout(700); await snap(p, 'page' + path.replace('/', '-')); }
  await p.goto(base + '/'); await p.waitForTimeout(700);
  const openAdd = async () => { await p.getByRole('button', { name: /add (a |your first )?game|^add$/i }).filter({ visible: true }).first().click(); const d = p.getByRole('dialog', { name: 'Add a game' }); await d.waitFor(); await p.waitForTimeout(450); return d; };
  await attempt('add dialog', async () => {
    const d = await openAdd();
    const tab = async (n) => { await d.getByRole('tab', { name: n }).click(); await p.waitForTimeout(450); };
    await tab(/From photo/); await snap(p, 'dlg-photo-upload');
    await tab('Manual entry'); await snap(p, 'dlg-manual');
    await tab('Search RAWG'); const q = d.getByLabel('Search game database');
    await q.fill('nomatch'); await d.getByText(/No match on RAWG/).waitFor(); await snap(p, 'dlg-search-nomatch');
    await q.fill('zelda'); await d.locator('.meta-result').nth(9).waitFor(); await d.locator('.meta-result').nth(1).click(); await p.waitForTimeout(300); await snap(p, 'dlg-search-picked');
    await tab(/From photo/);
    await d.locator('input[type=file]').first().setInputFiles({ name: 'shelf.png', mimeType: 'image/png', buffer: PNG }); await p.waitForTimeout(400); await snap(p, 'dlg-photo-chosen');
    await d.getByRole('button', { name: 'Analyse photo' }).click(); await d.getByText('Check the suggestions').waitFor(); await p.waitForTimeout(500); await snap(p, 'dlg-photo-check');
  });
  await p.goto(base + '/'); await p.waitForTimeout(700);
  if (seeded === 'seeded') {
    await attempt('detail', async () => {
      const { items } = await (await p.request.get(base + '/api/games')).json(); const g = items.find((x) => x.title === 'QA Owned');
      await p.goto(`${base}/?game=${g.id}`); await p.waitForTimeout(500);
      if (!(await p.getByRole('heading', { name: 'QA Owned' }).count())) { await p.goto(base + '/'); await p.waitForTimeout(500); await p.getByText('QA Owned').first().click(); await p.waitForTimeout(700); }
      await snap(p, 'detail');
      const notes = p.getByRole('textbox', { name: /notes/i }).first();
      if (await notes.count()) { await notes.fill('qa'); await notes.scrollIntoViewIfNeeded(); await snap(p, 'detail-notes'); }
    });
    await attempt('edit dialog', async () => {
      await p.getByRole('button', { name: /^edit/i }).filter({ visible: true }).first().click(); await p.getByRole('dialog').waitFor(); await p.waitForTimeout(450); await snap(p, 'dlg-edit');
      const title = p.getByRole('dialog').getByLabel(/^title/i).first(); await title.fill('QA Owned!'); await snap(p, 'dlg-edit-dirty');
    });
  }
  await attempt('console dialog', async () => {
    await p.goto(base + '/consoles'); await p.waitForTimeout(600);
    await p.getByRole('button', { name: /add (a |your first )?console|^add$/i }).filter({ visible: true }).first().click(); await p.getByRole('dialog').waitFor(); await p.waitForTimeout(450); await snap(p, 'dlg-console');
  });
  if (w <= 390 && seeded === 'seeded') await attempt('filter sheet', async () => {
    await p.goto(base + '/'); await p.waitForTimeout(600);
    await p.getByRole('button', { name: /^filters/i }).filter({ visible: true }).first().click(); await p.getByRole('dialog').waitFor(); await p.waitForTimeout(450); await snap(p, 'sheet-filters');
  });
  if (errors.length) problems.push(`${side} ${theme} ${w} page errors: ${errors.join(' | ')}`);
  await ctx.close();
  ({ ctx, p, errors } = await open(loginBase + '/'));
  await snap(p, 'login'); await ctx.close();
  return out;
}

async function pass(seeded) {
  for (const t of THEMES) for (const s of SIZES) {
    const head = await run('head', process.env.HEAD, process.env.HEAD_LOGIN, t, s, seeded);
    const base = await run('base', process.env.BASE, process.env.BASE_LOGIN, t, s, seeded);
    const ctx = await b.newContext(); const p = await ctx.newPage();
    for (const x of head) {
      const y = base.find((z) => z.name === x.name);
      if (!y) { problems.push(`${t[0]} ${s[0]} ${seeded} ${x.name}: no base shot`); continue; }
      const diff = await differ(p, x.png, y.png, x.buttons.map((v) => v.rect));
      rows.push({ seeded, theme: t[0], w: s[0], state: x.name, diff, head: x.buttons, base: y.buttons });
    }
    await ctx.close();
    console.log('done', seeded, t[0], s[0]);
  }
}

await pass('empty');
for (const base of [process.env.HEAD, process.env.BASE]) {
  for (const [title, status] of [['QA Owned', 'owned'], ['QA Playing', 'playing'], ['QA Wish', 'wishlist'], ['QA Done', 'completed']]) {
    const r = await fetch(base + '/api/games', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ title, platform: 'Nintendo Switch', status }) });
    if (!r.ok) throw new Error(`seed ${r.status} ${await r.text()}`);
  }
}
await pass('seeded');

// Last step, once per side because it writes data: really add the photo suggestions and measure the end screen.
for (const [side, base] of [['head', process.env.HEAD]]) for (const t of THEMES.slice(0, 2)) {
  const ctx = await b.newContext({ colorScheme: t[2] }); await ctx.addInitScript((v) => localStorage.setItem('gc-theme', v), t[1]);
  const p = await ctx.newPage(); await p.goto(base + '/'); await p.waitForTimeout(700);
  try {
    await p.getByRole('button', { name: /add (a |your first )?game|^add$/i }).filter({ visible: true }).first().click(); const d = p.getByRole('dialog');
    await d.getByRole('tab', { name: /From photo/ }).click();
    await d.locator('input[type=file]').first().setInputFiles({ name: 'shelf.png', mimeType: 'image/png', buffer: PNG });
    await d.getByRole('button', { name: 'Analyse photo' }).click(); await d.getByText('Check the suggestions').waitFor(); await p.waitForTimeout(500);
    const add = d.getByRole('button', { name: /^Add \d+ games?$/ }); const label = await add.innerText();
    const before = (await (await p.request.get(base + '/api/games')).json()).total;
    if ((await add.getAttribute('aria-disabled')) !== 'true') {
      await add.click(); await d.locator('.btn-primary', { hasText: /view/i }).waitFor({ timeout: 20000 }); await p.mouse.move(0, 0); await p.waitForTimeout(500);
      const after = (await (await p.request.get(base + '/api/games')).json()).total;
      console.log('photo add', side, t[0], label.trim(), `games ${before} -> ${after}`, JSON.stringify(await measure(p)));
      await p.screenshot({ path: `${OUT}/${side}-${t[0]}-photo-done.png` });
    } else console.log('photo add', side, t[0], label.trim(), 'inactive (all already in the collection)');
  } catch (e) { problems.push(`${side} ${t[0]} photo add: ${e.message.split('\n')[0]}`); }
  await ctx.close();
}
await b.close();
writeFileSync(`${OUT}/rows.json`, JSON.stringify(rows));

// Summary
const agg = new Map(); const low = [];
for (const r of rows) for (const side of ['head', 'base']) for (const v of r[side]) {
  for (const [mode, m] of [['rest', v], ['hover', v.hover]]) {
    if (!m || (mode === 'rest' && v.inactive)) continue;
    const k = `${side} ${r.theme} ${v.legacy ? 'legacy' : 'outside'} ${mode} ${m.color} on ${m.bg} = ${m.ratio}`;
    if (!agg.has(k)) agg.set(k, new Set()); agg.get(k).add(v.text.replace(/\n/g, ' '));
    if (side === 'head' && m.ratio < 4.5) low.push(`${r.theme} ${r.w} ${r.state} ${v.text} ${mode} ${m.ratio}`);
  }
}
for (const [k, v] of [...agg].sort()) console.log(k, '|', [...v].join('; '));
console.log('\n== head ratios below 4.5 (active buttons):', low.length); low.forEach((x) => console.log(x));
console.log('\n== states compared:', rows.length);
console.log('== states with pixels changed OUTSIDE .btn-primary rects or size change:');
for (const r of rows) if (r.diff.size || r.diff.outside) console.log(r.seeded, r.theme, r.w, r.state, JSON.stringify(r.diff));
console.log('== states with pixels changed inside .btn-primary rects, by theme:');
const ch = {}; for (const r of rows) if (r.diff.inside) (ch[r.theme] ??= new Set()).add(`${r.state}@${r.w}`);
for (const [k, v] of Object.entries(ch)) console.log(k, v.size, [...v].join(' '));
console.log('== non-colour differences between base and head buttons (geometry, font, bg, text):');
for (const r of rows) {
  const strip = (a) => JSON.stringify(a.map((v) => [v.text, v.legacy, v.bg, v.opacity, v.inactive, v.font, v.rect]));
  if (strip(r.head) !== strip(r.base)) console.log(r.seeded, r.theme, r.w, r.state, strip(r.head), strip(r.base));
  r.head.forEach((v, i) => { if (!v.legacy && r.base[i] && v.color !== r.base[i].color) console.log('OUTSIDE colour changed', r.theme, r.state, v.text, r.base[i].color, '->', v.color); });
}
console.log('\n== states without any primary button:', [...new Set(rows.filter((r) => !r.head.length).map((r) => `${r.seeded}:${r.state}@${r.w}`))].join(' '));
console.log('== problems:', problems.length); problems.forEach((x) => console.log(x));
