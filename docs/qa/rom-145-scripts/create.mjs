import { writeFileSync } from 'node:fs';
import { APP, OFF, OUT, api, equals, expect, finish, go, isFocused, overflow, page, query, record, results, reset, section, seedLibrary, setSuite, sleep } from './lib.mjs';
const log = console.log; const lines = []; console.log = (...a) => lines.push(a.join(' '));
const fab = (p) => p.locator('.fab');
const items = (p) => p.locator('.fab-item');
const gone = async (p) => (await p.locator('.fab-menu').count()) === 0;
const expanded = (p) => fab(p).getAttribute('aria-expanded');
const focusName = (p) => p.evaluate(() => { const e = document.activeElement; return e.getAttribute('aria-label') || e.textContent.trim().slice(0, 40) || e.tagName; });
const back = async (p) => (await gone(p)) && (await isFocused(fab(p)));
const dlg = (p, name) => p.getByRole('dialog', { name });
// add buttons outside the + menu
const strayAdd = (p) => p.evaluate(() => [...document.querySelectorAll('button, a')].filter((e) => !e.closest('.fab-wrap') && e.offsetParent && /^\s*add( a)?( game| console|$| to)/i.test(e.getAttribute('aria-label') || e.textContent)).map((e) => `${e.className}:${(e.getAttribute('aria-label') || e.textContent).trim()}`));
const geo = (p) => p.evaluate(() => {
  const r = (s) => [...document.querySelectorAll(s)].filter((e) => e.getClientRects().length).map((e) => e.getBoundingClientRect());
  const nav = r('.bottom-nav, .tabbar, nav').filter((b) => b.top > innerHeight / 2 && b.width >= innerWidth - 2);
  const f = r('.fab')[0]; const it = r('.fab-item');
  return { vw: innerWidth, vh: innerHeight, fab: [f.left, f.top, f.right, f.bottom, f.width, f.height].map(Math.round), navTop: nav.length ? Math.round(Math.min(...nav.map((b) => b.top))) : null,
    items: it.map((b) => [b.left, b.top, b.right, b.bottom].map(Math.round)) };
});
const anims = (p) => p.evaluate(() => new Promise((done) => { document.querySelector('.fab').click(); queueMicrotask(() => {
  const read = (s) => [...document.querySelectorAll(s)].flatMap((el) => el.getAnimations().map((a) => ({ n: a.animationName || a.transitionProperty, ms: a.effect.getTiming().duration, k: a.effect.getKeyframes().map((k) => k.transform).filter(Boolean) })));
  const first = [...document.querySelectorAll('.fab-item')];
  const moves = first.map((el) => { const a = el.getAnimations()[0]; if (!a) return null; a.pause(); a.currentTime = a.effect.getTiming().delay; const t = getComputedStyle(el).transform; a.play(); return t; });
  done({ items: read('.fab-item'), icon: read('.fab .icon'), scrim: read('.fab-scrim'), moves, iconT: getComputedStyle(document.querySelector('.fab .icon')).transform });
}); }));
const closeAnims = (p) => p.evaluate(() => new Promise((done) => { document.querySelector('.fab').click(); queueMicrotask(() => {
  const m = document.querySelector('.fab-menu'); done({ present: !!m, anims: m ? m.getAnimations().map((a) => [a.animationName, a.effect.getTiming().duration]) : [] });
}); }));
const moving = (t) => t && t !== 'none' && t !== 'matrix(1, 0, 0, 1, 0, 0)';

setSuite('create');
for (const [base, label] of [[APP, 'rawg on'], [OFF, 'rawg off']]) await section(label, async () => {
  await reset(base);
  const p = await page({ base });
  const addGame = async (url, title) => {
    await go(p, base + url); await fab(p).click(); await items(p).nth(0).click();
    const d = dlg(p, 'Add a game'); await d.waitFor();
    await d.getByRole('tab', { name: 'Manual entry' }).click();
    await d.getByLabel(/^title/i).first().fill(title);
    const plat = d.getByLabel(/^platform/i).first(); await plat.selectOption({ label: 'Steam' });
    await d.locator('button[type=submit]:visible').last().click();
    await expect(`${label}: ${title} saved, dialog closed`, async () => (await d.count()) === 0);
    await expect(`${label}: ${title} focus not lost after save`, () => focusName(p), (v) => v !== 'BODY', 2000);
  };
  const addConsole = async (url, platform) => {
    await go(p, base + url); await fab(p).click(); await items(p).nth(1).click();
    const d = p.getByRole('dialog', { name: /^add a console/i }); await d.waitFor();
    await d.getByLabel(/^platform/i).first().selectOption({ label: platform });
    await d.locator('button[type=submit]:visible').last().click();
    await expect(`${label}: console ${platform} saved`, async () => (await d.count()) === 0);
    await expect(`${label}: console ${platform} focus not lost after save`, () => focusName(p), (v) => v !== 'BODY', 2000);
  };
  const status = (path, key) => async () => ((await api(base, path)).data.items ?? (await api(base, path)).data).find((x) => (x.title ?? x.platform) === key)?.status;
  await addGame('/', 'Fake From Collection'); await equals(`${label}: from Collection -> owned`, status('/api/games', 'Fake From Collection'), 'owned');
  await addGame('/wishlist', 'Fake From Wishlist'); await equals(`${label}: from Wishlist -> wishlist`, status('/api/games', 'Fake From Wishlist'), 'wishlist');
  await addGame('/consoles', 'Fake From Consoles'); await equals(`${label}: game from Consoles -> owned`, status('/api/games', 'Fake From Consoles'), 'owned');
  await addConsole('/', 'PS4'); await equals(`${label}: console from Collection -> owned`, status('/api/consoles', 'PS4'), 'owned');
  await addConsole('/wishlist', 'PS5'); await equals(`${label}: console from Wishlist -> wishlist`, status('/api/consoles', 'PS5'), 'wishlist');
  await go(p, base + '/wishlist?tab=consoles'); await fab(p).click();
  await equals(`${label}: wishlist consoles tab keeps wishlist labels`, async () => (await items(p).allTextContents()).length === 2 && (await fab(p).getAttribute('aria-label')), 'Add to wishlist');
});

await finish();
writeFileSync(`${OUT}/create.log`, lines.join('\n') + '\n');
const bad = results.filter((r) => !r.passed);
log(`${results.length - bad.length}/${results.length} passed`);
const seen = new Map(); for (const f of bad) { const k = f.name.replace(/(390|1280) (light|dark) (full|reduced|off)/, 'X'); if (!seen.has(k)) seen.set(k, { f, n: 0 }); seen.get(k).n++; }
for (const { f, n } of [...seen.values()].slice(0, 30)) log(`[${f.suite}] ${f.name} (x${n}) -> ${f.detail}`);
process.exit(bad.length ? 1 : 0);
