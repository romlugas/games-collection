import * as L from './lib.mjs';
const { ok, page, wait, titles, trig, lb, opts, opt, live, hs, search, focusDesc, A, BR } = L;
const f = p => focusDesc(p);
const focused = (loc) => loc.evaluate(e => e === document.activeElement);
// ---- keyboard
let p = await page();
const tabKey = BR === 'webkit' ? 'Alt+Tab' : 'Tab', back = 'Shift+' + tabKey;
for (const n of [/^Status/, /^Platform/, /^Genre/]) {
  await trig(p, n).focus(); await p.keyboard.press('Enter'); await wait(p, 300);
  const name = n.source.slice(1);
  ok(`${name}: Enter opens, focus in list`, await focused(lb(p, name)), await f(p));
  const act = () => lb(p, name).evaluate(e => document.getElementById(e.getAttribute('aria-activedescendant'))?.textContent);
  const all = await opts(p, name);
  await p.keyboard.press('ArrowDown'); ok(`${name}: ArrowDown`, await act() === all[1], await act());
  await p.keyboard.press('ArrowUp'); await p.keyboard.press('ArrowUp'); ok(`${name}: ArrowUp wraps`, await act() === all.at(-1), await act());
  const vis = await lb(p, name).evaluate(e => { const o = document.getElementById(e.getAttribute('aria-activedescendant')).getBoundingClientRect(), r = e.getBoundingClientRect(); return o.top >= r.top - 1 && o.bottom <= r.bottom + 1; });
  ok(`${name}: active option scrolled into view`, vis);
  await p.keyboard.press('Home'); ok(`${name}: Home`, await act() === all[0]); await p.keyboard.press('End'); ok(`${name}: End`, await act() === all.at(-1));
  await p.keyboard.press('Escape'); await wait(p, 300);
  ok(`${name}: Esc closes, focus on trigger`, !(await lb(p, name).isVisible()) && await focused(trig(p, n)), await f(p));
  await p.keyboard.press('ArrowDown'); await wait(p, 300); ok(`${name}: ArrowDown on trigger opens`, await lb(p, name).isVisible());
  await p.keyboard.press(tabKey); await wait(p, 300);
  const nxt = await f(p);
  ok(`${name}: Tab closes and moves forward`, !(await lb(p, name).isVisible()) && !(await focused(trig(p, n))) && !/BODY/.test(nxt), nxt);
  console.log('   Tab from', name, '->', nxt);
  await trig(p, n).focus(); await p.keyboard.press('Enter'); await wait(p, 300);
  await p.keyboard.press(back); await wait(p, 300);
  const prv = await f(p);
  ok(`${name}: Shift+Tab closes and moves back`, !(await lb(p, name).isVisible()) && !(await focused(trig(p, n))), prv);
  console.log('   Shift+Tab from', name, '->', prv);
}
await trig(p, /^Status/).focus(); await p.keyboard.press('Enter'); await wait(p, 300); await p.keyboard.press(' '); await wait(p);
ok('Space selects, menu stays', (await titles(p)).length === 4 && await focused(lb(p, 'Status')), await f(p));
await p.screenshot({ path: `shots/${BR}-1280-keyboard-status.png` });
await p.keyboard.press('Escape');
await trig(p, /Sort by/).focus(); await p.keyboard.press('Enter'); await wait(p, 300);
ok('sort: focus in list', await focused(lb(p, 'Sort by')), await f(p));
await p.keyboard.press(tabKey); ok('sort: Tab reaches Asc', /Asc/.test(await f(p)), await f(p));
await p.keyboard.press(tabKey); ok('sort: Tab reaches Desc', /Desc/.test(await f(p)), await f(p));
await p.keyboard.press('Enter'); await wait(p); ok('sort: Enter on Desc applies', /order=desc/.test(search(p)), search(p));
await p.keyboard.press(tabKey); await wait(p, 300); ok('sort: Tab past Desc closes the menu', !(await lb(p, 'Sort by').isVisible()), await f(p));
console.log('   Tab past Desc ->', await f(p));
await trig(p, /Sort by/).focus(); await p.keyboard.press('Enter'); await wait(p, 300); await p.keyboard.press(tabKey); await p.keyboard.press('Escape'); await wait(p, 300);
ok('sort: Esc from Asc returns focus', await focused(trig(p, /Sort by/)), await f(p));
// click trigger twice, switch menus by mouse
await trig(p, /^Genre/).click(); await wait(p, 300); await trig(p, /^Genre/).click(); await wait(p, 300); ok('mouse: trigger toggles', !(await lb(p, 'Genre').isVisible()));
await trig(p, /^Genre/).click(); await wait(p, 300); await trig(p, /^Status/).click(); await wait(p, 300); ok('mouse: switching menus', await p.getByRole('listbox').count() === 1 && await lb(p, 'Status').isVisible());
await p.context().close();
// ---- layout
const many = '/?status=owned,playing,completed&platform=Game+Boy+Advance&genre=Adventure,Massively+Multiplayer,Strategy,Sports';
for (const theme of ['light', 'dark']) for (const w of [390, 761, 860, 861, 1100, 1101, 1240, 1280]) {
  const phone = w <= 760;
  for (const [label, url] of [['idle', '/'], ['filtered', many]]) {
    const x = await page({ w, h: 844, theme, url, touch: phone });
    ok(`${theme} ${w} ${label}: no hscroll`, await hs(x) <= 0, await hs(x));
    const rows = await x.locator('.fbar > *').evaluateAll(es => es.filter(e => e.offsetParent && e.offsetWidth > 1).map(e => { const r = e.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.right), Math.round(r.top + r.height / 2)]; }));
    ok(`${theme} ${w} ${label}: bar is one row inside the screen`, Math.max(...rows.map(r => r[2])) - Math.min(...rows.map(r => r[2])) < 8 && rows.every(r => r[0] >= 0 && r[1] <= w), JSON.stringify(rows));
    if (w === 390 || w === 1280 || (w === 761 && theme === 'light')) await x.screenshot({ path: `shots/${BR}-${w}-${theme}-${label}.png` });
    if (!phone) for (const n of [/^Status/, /^Platform/, /^Genre/, /Sort by/]) {
      await trig(x, n).click(); await wait(x, 300);
      const el = n.source.includes('Sort') ? x.locator('.sort-pop .menu') : lb(x, n.source.slice(1));
      const r = await el.boundingBox();
      ok(`${theme} ${w} ${label}: ${n.source.replace('^', '')} menu inside screen, no hscroll`, r && r.x >= 0 && r.x + r.width <= w && await hs(x) <= 0, JSON.stringify(r) + ' hs=' + await hs(x));
      if (w === 1280 && label === 'filtered') await x.screenshot({ path: `shots/${BR}-1280-${theme}-menu-${n.source.replace(/[^A-Za-z]/g, '')}.png` });
      await x.keyboard.press('Escape'); await wait(x, 250);
    }
    await x.context().close();
  }
  if (w === 390 || w === 1280) { const x = await page({ w, theme, url: '/?view=list' }); await x.getByRole('button', { name: 'List' }).click(); await wait(x); ok(`${theme} ${w} list view: no hscroll`, await hs(x) <= 0, await hs(x)); await x.context().close(); }
}
// ---- phone sheet
for (const theme of ['light', 'dark']) {
  const x = await page({ w: 390, h: 844, theme, touch: true });
  const fb = x.locator('.fbar button', { hasText: 'Filters' });
  ok(`phone ${theme}: menus hidden, Filters button`, await x.locator('.fbar .fb-trig').first().isHidden() && (await fb.innerText()).trim() === 'Filters', await fb.innerText());
  await fb.tap(); await wait(x);
  const s = x.getByRole('dialog', { name: 'Filters and sort' });
  ok(`phone ${theme}: sheet opens`, await s.isVisible());
  ok(`phone ${theme}: no rating control`, !/minimum rating/i.test(await s.innerText()) && await s.getByRole('group', { name: /rating/i }).count() === 0 && await s.getByRole('slider').count() === 0);
  await s.screenshot({ path: `shots/${BR}-390-${theme}-sheet.png` });
  const c = (g, n) => s.getByRole('group', { name: g, exact: true }).getByRole('button', { name: new RegExp('^' + n) });
  await c('Status', 'Owned').tap(); await c('Status', 'Completed').tap(); await c('Platform', 'Switch').tap(); await c('Genre', 'Action').tap(); await c('Genre', 'RPG').tap(); await wait(x, 900);
  const show = s.getByRole('button', { name: /^Show / });
  ok(`phone ${theme}: show count`, (await show.innerText()).trim() === 'Show 2 games', await show.innerText());
  ok(`phone ${theme}: sheet no hscroll`, await hs(x) <= 0 && await s.evaluate(e => e.scrollWidth <= e.clientWidth), await hs(x));
  await show.tap(); await wait(x);
  ok(`phone ${theme}: results`, JSON.stringify((await titles(x)).sort()) === '["Alpha Racer","Beta Quest"]', JSON.stringify(await titles(x)));
  ok(`phone ${theme}: badge 5`, (await fb.innerText()).trim() === 'Filters · 5', await fb.innerText());
  await x.screenshot({ path: `shots/${BR}-390-${theme}-after-sheet.png` });
  await x.locator('.topbar input:visible').first().fill('beta').catch(() => {}); await wait(x, 900);
  ok(`phone ${theme}: search not counted in badge`, (await fb.innerText()).trim() === 'Filters · 5', await fb.innerText());
  await x.getByRole('button', { name: 'Clear all' }).tap(); await wait(x);
  ok(`phone ${theme}: clear all`, (await fb.innerText()).trim() === 'Filters' && (await titles(x)).length === 7);
  await fb.focus(); await x.keyboard.press('Enter'); await wait(x); await x.keyboard.press('Escape'); await wait(x);
  ok(`phone ${theme}: sheet Esc returns focus`, await s.count() === 0 && await focused(fb), await f(x));
  await x.context().close();
}
let x = await page({ w: 390, url: '/?minRating=8' });
ok('phone old link: cleaned, badge empty', search(x) === '' && (await x.locator('.fbar button', { hasText: 'Filters' }).innerText()).trim() === 'Filters' && (await titles(x)).length === 7, search(x)); await x.context().close();
// ---- motion
for (const m of ['full', 'reduced', 'off']) for (const sel of ['^Status', 'Sort by']) {
  const x = await page({ motion: m });
  const t = trig(x, new RegExp(sel)); const el = sel === 'Sort by' ? '.sort-pop .menu' : '.fbar .fb-pop:first-of-type .fb-menu, .fbar .fb-menu';
  const probe = () => x.evaluate(el => { const e = document.querySelector(el); const a = e.getAnimations(); return { hidden: e.hidden, closing: e.classList.contains('is-closing'), anim: a.map(v => ({ n: v.animationName, d: v.effect.getTiming().duration, k: v.effect.getKeyframes().map(k => k.transform).filter(Boolean) })) }; }, el);
  await t.evaluate(b => b.click()); const o = await probe(); await wait(x, 400);
  await x.evaluate(el => document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })), el); const c = await probe(); await wait(x, 500); const e = await probe();
  console.log(`   motion ${m} ${sel}: open ${JSON.stringify(o)}\n      close ${JSON.stringify(c)}`);
  if (m === 'off') ok(`motion off ${sel}: instant`, !o.anim.some(a => a.d > 1) && c.hidden, JSON.stringify([o, c]));
  else ok(`motion ${m} ${sel}: fades in and out`, o.anim.some(a => a.n === 'm-pop-in' && a.d > 1) && c.closing && c.anim.some(a => a.n === 'm-fade-out') && e.hidden, JSON.stringify([o, c, e]));
  await x.context().close();
}
// UI setting switch, live
x = await page();
await x.getByRole('button', { name: /^Display/ }).first().click(); await wait(x); await x.locator('label[for=dp-motion-off]').click(); await wait(x); await x.keyboard.press('Escape'); await wait(x);
await trig(x, /^Status/).click(); await wait(x, 100); await x.keyboard.press('Escape');
ok('Display > Off applies to menus at once', await x.locator('.fbar .fb-menu').first().evaluate(e => e.hidden)); await x.context().close();
// OS reduced motion, empty result, slow network and server down
x = await page();
await x.route('**/api/games?**', r => r.abort()); await trig(x, /^Status/).click(); await opt(x, 'Status', 'Owned').click(); await wait(x, 1200);
ok('server down while filtering: banner with retry', await x.getByRole('button', { name: /retry|try again/i }).count() > 0);
await x.unroute('**/api/games?**'); await x.keyboard.press('Escape'); await x.getByRole('button', { name: /retry|try again/i }).first().click(); await wait(x, 1000);
ok('retry recovers with filter kept', (await titles(x)).length === 4 && /status=owned/.test(search(x)), JSON.stringify(await titles(x)));
await x.route('**/api/games?**', async r => { await new Promise(s => setTimeout(s, 1500)); await r.continue(); });
await trig(x, /^Status/).click(); await opt(x, 'Status', 'Playing').click(); await opt(x, 'Status', 'Completed').click(); await wait(x, 4000);
ok('slow network: last selection wins', (await titles(x)).length === 7 && await lb(x, 'Status').isVisible(), JSON.stringify(await titles(x)));
await x.context().close();
await L.done();
