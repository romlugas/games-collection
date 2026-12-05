// ROM-135: contrast, forced colours, frame width and long chips. B=<fake RAWG + fake ocr, empty data> node checks.mjs
import { createRequire } from 'node:module';
const { chromium } = createRequire('/pw/package.json')('playwright');
const B = process.env.B; const b = await chromium.launch(); let n = 1; const fails = []; const errors = [];
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhWwjWQAAAABJRU5ErkJggg==', 'base64');
const LONGG = 'Extraordinarily Long Genre Name That Describes A Roguelike Deckbuilding Metroidvania With Farming';
const LONGP = 'SomeVeryObscureHomebrewConsoleWithoutAnySpacesInItsName2000';
const post = async (body) => { const r = await fetch(B + '/api/games', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); if (!r.ok) throw new Error('seed ' + r.status + await r.text()); return r.json(); };
const g = await post({ title: 'QA Owned', platform: 'Nintendo Switch', status: 'owned', genres: ['Action', LONGG] });
await post({ title: 'QA Genre', platform: 'Switch', status: 'playing', genres: [LONGG.replaceAll(' ', '')] });
const ctxFor = async (w, h, stored, os, extra = {}) => { const c = await b.newContext({ viewport: { width: w, height: h }, colorScheme: os, hasTouch: w < 500, isMobile: w < 500, reducedMotion: 'reduce', extraHTTPHeaders: { 'x-forwarded-for': `10.5.${n >> 8}.${n++ % 256}` }, ...extra });
  await c.addInitScript((t) => { if (t) localStorage.setItem('gc-theme', t); localStorage.setItem('gc.motion', 'off'); }, stored); c.setDefaultTimeout(8000); const p = await c.newPage(); p.on('pageerror', (e) => errors.push(e.message)); return { c, p }; };
const m = (e) => { const s = getComputedStyle(e); const L = (c) => c.match(/[\d.]+/g).slice(0, 3).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
  const [x, y] = [L(s.color), L(s.backgroundColor)].sort((p, q) => q - p);
  const probe = document.createElement('i'); probe.style.cssText = 'forced-color-adjust:none;color:HighlightText;background:Highlight'; document.body.append(probe); const ps = getComputedStyle(probe); const sys = [ps.color, ps.backgroundColor]; probe.remove();
  return { color: s.color, bg: s.backgroundColor, ratio: +((x + 0.05) / (y + 0.05)).toFixed(2), highlight: s.color === sys[0] && s.backgroundColor === sys[1], outline: `${s.outlineStyle} ${s.outlineWidth} ${s.outlineColor}`, sys }; };
const openAdd = async (p) => { await p.getByRole('button', { name: /add (a |your first )?game|^add$/i }).filter({ visible: true }).first().click(); const d = p.getByRole('dialog', { name: 'Add a game' }); await d.waitFor(); await p.waitForTimeout(450); return d; };
const THEMES = [['light', 'light', 'light'], ['dark', 'dark', 'dark'], ['sys-light', null, 'light'], ['sys-dark', null, 'dark'], ['light-on-darkOS', 'light', 'dark'], ['dark-on-lightOS', 'dark', 'light']];
let low = []; const summary = {};
async function button(p, label, loc, forced) {
  await loc.scrollIntoViewIfNeeded(); await p.mouse.move(0, 0); await p.evaluate(() => document.activeElement?.blur()); await p.waitForTimeout(250);
  const rest = await loc.evaluate(m); await loc.hover(); await p.waitForTimeout(250); const hover = await loc.evaluate(m); await p.mouse.move(0, 0); await p.waitForTimeout(200);
  await p.keyboard.press('Shift'); await loc.focus(); await p.keyboard.press('Shift+Tab'); await p.keyboard.press('Tab'); await p.waitForTimeout(200);
  const focus = await loc.evaluate((e) => document.activeElement === e) ? await loc.evaluate(m) : null;
  (summary[label] ??= []).push(`rest ${rest.ratio} hover ${hover.ratio}`);
  if (forced) { if (!rest.highlight || !hover.highlight) fails.push(`${label}: not Highlight ${JSON.stringify({ rest, hover })}`); if (!focus || focus.outline.startsWith('none') || parseFloat(focus.outline.split(' ')[1]) < 2 || !focus.outline.endsWith(focus.sys[1])) fails.push(`${label}: focus ring ${focus?.outline} vs ${focus?.sys}`); console.log('forced', label, 'rest', rest.color, 'on', rest.bg, '| hover', hover.color, 'on', hover.bg, '| focus', focus?.outline); await loc.screenshot({ path: `/out/forced-${label.replace(/\W+/g, '-')}.png` }); }
  else for (const [k, v] of [['rest', rest], ['hover', hover]]) if (v.ratio < 4.5) low.push(`${label} ${k} ${v.ratio} ${v.color} on ${v.bg}`);
}
for (const forced of ['none', 'active']) for (const [theme, stored, os] of THEMES) for (const [w, h] of [[1280, 800], [390, 844]]) {
  if (forced === 'active' && theme.includes('-on-')) continue;
  console.log('ctx', forced, theme, w); const { c, p } = await ctxFor(w, h, stored, os, { forcedColors: forced }); const t = `${theme} ${w}`; const F = forced === 'active';
  const step = async (what, fn) => { try { await fn(); } catch (e) { const x = `${t} ${forced} ${what}: ${e.message.split('\n').slice(0, 3).join(' | ')}`; fails.push(x); console.log('STEPFAIL', x); } };
  await step('manual', async () => { await p.goto(B + '/'); await p.waitForTimeout(500); const d = await openAdd(p); await d.getByRole('tab', { name: 'Manual entry' }).click(); await button(p, `${t} dlg manual add`, d.getByRole('button', { name: 'Add to collection' }), F); });
  await step('search', async () => { await p.goto(B + '/'); await p.waitForTimeout(500); const d = await openAdd(p); await d.getByRole('tab', { name: 'Search RAWG' }).click(); await d.getByLabel('Search game database').fill('zelda'); await d.locator('.meta-result').nth(1).click(); await button(p, `${t} dlg search add`, d.getByRole('button', { name: 'Add to collection' }), F); });
  await step('photo', async () => { await p.goto(B + '/'); await p.waitForTimeout(500); const d = await openAdd(p); await d.locator('input[type=file]').first().setInputFiles({ name: 's.png', mimeType: 'image/png', buffer: PNG }); await button(p, `${t} dlg analyse`, d.getByRole('button', { name: 'Analyse photo' }), F); await d.getByRole('button', { name: 'Analyse photo' }).click(); await d.getByText('Check the suggestions').waitFor(); await p.waitForTimeout(400); await button(p, `${t} dlg add N`, d.locator('.pi-foot .btn-primary'), F); });
  await step('edit+delete', async () => { await p.goto(`${B}/?game=${g.id}`); await p.waitForTimeout(700);
    await p.getByRole('button', { name: /^edit/i }).filter({ visible: true }).first().click(); let d = p.getByRole('dialog'); await d.waitFor(); await d.getByLabel(/^title/i).first().fill('QA Owned!'); await button(p, `${t} dlg save`, d.getByRole('button', { name: 'Save changes' }), F);
    await p.keyboard.press('Escape'); await p.waitForTimeout(300); const discard = p.getByRole('button', { name: /discard/i }); if (await discard.count()) await discard.click(); await p.waitForTimeout(300);
    await p.getByRole('button', { name: /^delete/i }).filter({ visible: true }).first().click(); await p.waitForTimeout(450); const conf = p.locator('[role=alertdialog],[role=dialog]').last().locator('.btn-danger');
    if (F) console.log('forced danger', t, JSON.stringify(await conf.evaluate(m))); else await button(p, `${t} danger delete`, conf, false);
    await p.screenshot({ path: `/out/delete-${theme}-${w}-${forced}.png` }); await p.keyboard.press('Escape'); await p.waitForTimeout(300); });
  await step('toast', async () => { await p.route('**/api/games/*', (r) => r.request().method() === 'PATCH' ? r.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"fake QA failure"}' }) : r.continue());
    await p.locator('[role=group] button[aria-pressed=false]').filter({ visible: true }).first().click(); const toast = p.locator('.toast-error').first(); await toast.waitFor({ timeout: 5000 }); await p.waitForTimeout(400);
    const v = await toast.evaluate(m); const inner = await toast.locator('button').evaluateAll((bs) => bs.map((e) => getComputedStyle(e).color));
    if (!F) { (summary[`${t} error toast`] ??= []).push(`${v.ratio}`); if (v.ratio < 4.5) low.push(`${t} toast ${v.ratio}`); if (inner.some((x) => x !== v.color)) fails.push(`${t} toast button colour ${inner} vs ${v.color}`); }
    await p.screenshot({ path: `/out/toast-${theme}-${w}-${forced}.png` }); });
  await c.close();
}
for (const [k, v] of Object.entries(summary)) console.log('ratio', k, v.join(' / '));
console.log('below 4.5:', JSON.stringify(low, null, 1));
// Frame: width / tab bar position per tab, no sideways scroll
for (const [w, h] of [[320, 700], [360, 740], [375, 667], [390, 844], [1280, 800]]) {
  const { c, p } = await ctxFor(w, h, 'light', 'light'); await p.goto(B + '/'); await p.waitForTimeout(500); const d = await openAdd(p); const row = {};
  const meas = () => d.evaluate((x) => { const bd = x.querySelector('.modal-body'); const r = x.getBoundingClientRect(); const t = x.querySelector('[role=tablist]'); return { w: Math.round(x.offsetWidth), tabTop: Math.round(t.getBoundingClientRect().top - r.top), sx: [bd.scrollWidth - bd.clientWidth, t.scrollWidth - t.clientWidth, x.scrollWidth - x.clientWidth, document.documentElement.scrollWidth - innerWidth] }; });
  row.photo = await meas();
  await d.getByRole('tab', { name: 'Search RAWG' }).click(); await p.waitForTimeout(300); row.search = await meas(); await d.getByLabel('Search game database').fill('zelda'); await d.locator('.meta-result').nth(9).waitFor(); row.results = await meas(); await d.locator('.meta-result').nth(1).click(); await p.waitForTimeout(300); row.picked = await meas();
  await d.getByRole('tab', { name: 'Manual entry' }).click(); await p.waitForTimeout(300); row.manual = await meas();
  await d.getByRole('tab', { name: /From photo/ }).click(); await d.locator('input[type=file]').first().setInputFiles({ name: 's.png', mimeType: 'image/png', buffer: PNG }); await d.getByRole('button', { name: 'Analyse photo' }).click(); await d.getByText('Check the suggestions').waitFor(); await p.waitForTimeout(400); row.check = await meas();
  await d.getByRole('tab', { name: 'Manual entry' }).click(); await p.waitForTimeout(300); row.manualWithBadge = await meas(); row.badge = await d.locator('.tab-badge').count();
  console.log('frame', w, JSON.stringify(row)); await p.screenshot({ path: `/out/frame-badge-${w}.png` });
  for (const [k, v] of Object.entries(row)) if (v.sx && v.sx.some((x) => x > 0)) fails.push(`frame ${w} ${k} sideways ${v.sx}`);
  if (w === 1280) for (const k of ['photo', 'search', 'results', 'picked', 'manual', 'manualWithBadge']) if (row[k].w !== 560 || row[k].tabTop !== row.photo.tabTop) fails.push(`frame ${k} ${JSON.stringify(row[k])}`);
  await c.close();
}
// Long chips (status=completed hides the cards, so only the chips and the sheet are measured for the platform)
await post({ title: 'QA Legacy', platform: LONGP, status: 'owned' });
for (const w of [320, 390]) for (const theme of ['light', 'dark']) {
  const { c, p } = await ctxFor(w, 844, theme, theme);
  for (const [what, q] of [['genre', 'genre=' + encodeURIComponent(LONGG)], ['genre-nospace', 'genre=' + encodeURIComponent(LONGG.replaceAll(' ', ''))], ['platform', 'status=completed&platform=' + LONGP], ['both', `status=completed&platform=${LONGP}&genre=${encodeURIComponent(LONGG.replaceAll(' ', ''))}`]]) {
    await p.goto(`${B}/?${q}`); await p.waitForTimeout(600);
    const chip = () => p.evaluate((sel) => [...document.querySelectorAll(sel)].filter((e) => e.offsetWidth).map((e) => { const r = e.getBoundingClientRect(); return { t: e.textContent.trim().slice(0, 18), l: Math.round(r.left), r: Math.round(r.right), h: Math.round(r.height), clip: e.scrollWidth - e.clientWidth }; }), '.active-filters .chip');
    const chips = await chip(); const page = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    await p.screenshot({ path: `/out/chips-${what}-${w}-${theme}.png` });
    await p.getByRole('button', { name: /^filters/i }).filter({ visible: true }).first().click(); const s = p.getByRole('dialog'); await s.waitFor(); await p.waitForTimeout(450);
    const sheet = await s.evaluate((x) => ({ sx: Math.max(...[x, ...x.querySelectorAll('*')].filter((e) => ['auto', 'scroll'].includes(getComputedStyle(e).overflowY) || e === x).map((e) => e.scrollWidth - e.clientWidth)), past: [...x.querySelectorAll('.chip')].filter((e) => e.offsetWidth && e.getBoundingClientRect().right > x.getBoundingClientRect().right + 0.5).length, tallest: Math.max(0, ...[...x.querySelectorAll('.chip')].map((e) => e.offsetHeight)) }));
    await p.screenshot({ path: `/out/sheet-${what}-${w}-${theme}.png` });
    const page2 = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    console.log('chip', w, theme, what, JSON.stringify({ chips, page, sheet, page2 }));
    if (!chips.length || page > 0 || page2 > 0 || sheet.sx > 0 || sheet.past || chips.some((x) => x.r > w || x.clip > 0)) fails.push(`chip ${w} ${theme} ${what}`);
    await p.keyboard.press('Escape');
  }
  await c.close();
}
await b.close();
console.log('page errors', JSON.stringify([...new Set(errors)])); console.log('FAILS', fails.length); fails.forEach((x) => console.log(x));
