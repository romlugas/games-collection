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

setSuite('matrix');
await seedLibrary(APP);
for (const w of [390, 1280]) for (const theme of ['light', 'dark']) for (const motion of ['full', 'reduced', 'off']) {
  const tag = `${w} ${theme} ${motion}`;
  await section(tag, async () => {
    const p = await page({ w, h: w < 500 ? 844 : 900, theme, motion });
    for (const url of ['/', '/consoles', '/wishlist', '/stats', '/settings']) {
      await go(p, APP + url);
      const wl = url === '/wishlist';
      await equals(`${tag} ${url}: exactly one + button`, () => fab(p).count(), 1);
      await equals(`${tag} ${url}: no other add button`, () => strayAdd(p), []);
      await equals(`${tag} ${url}: + label`, () => fab(p).getAttribute('aria-label'), wl ? 'Add to wishlist' : 'Add');
      await fab(p).click();
      await expect(`${tag} ${url}: focus on first choice`, () => isFocused(items(p).first()));
      await equals(`${tag} ${url}: choices`, async () => (await items(p).allTextContents()).map((s) => s.trim()), wl ? ['Add game to wishlist', 'Add console to wishlist'] : ['Add game', 'Add console']);
      await equals(`${tag} ${url}: aria-expanded true`, () => expanded(p), 'true');
      await p.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => {}))));
      const g = await geo(p);
      record(`${tag} ${url}: menu inside viewport, above the button`, g.items.length === 2 && g.items.every((b) => b[0] >= 0 && b[1] >= 0 && b[2] <= g.vw && b[3] <= g.fab[1]), g);
      record(`${tag} ${url}: + bottom right${w < 500 ? ', above bottom nav' : ''}`, g.vw - g.fab[2] <= 30 && (w < 500 ? g.navTop != null && g.fab[3] <= g.navTop : g.vh - g.fab[3] <= 30), g);
      await equals(`${tag} ${url}: no sideways scroll (open)`, async () => (await overflow(p)) <= 0, true);
      await p.keyboard.press('Escape');
      await expect(`${tag} ${url}: Esc closes, focus on +`, () => back(p));
      await fab(p).click(); await items(p).first().waitFor();
      const before = p.url();
      await p.mouse.click(30, 300);
      await expect(`${tag} ${url}: outside click closes, focus on +`, () => back(p));
      await equals(`${tag} ${url}: outside click does not click through`, () => p.url(), before);
      await fab(p).click(); await items(p).first().waitFor(); await fab(p).click();
      await expect(`${tag} ${url}: second click on + closes`, () => back(p));
      // content clear of the button at the end of the page
      await p.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
      await equals(`${tag} ${url}: + covers no control at page end`, () => p.evaluate(() => { const f = document.querySelector('.fab').getBoundingClientRect(); return [...document.querySelectorAll('main :is(a,button,input,select,textarea,[tabindex="0"])')].filter((e) => { const b = e.getBoundingClientRect(); return b.width > 1 && b.left < f.right && b.right > f.left && b.top < f.bottom && b.bottom > f.top; }).map((e) => (e.getAttribute('aria-label') || e.textContent).trim().slice(0, 30)); }), []);
      await equals(`${tag} ${url}: no sideways scroll (closed)`, async () => (await overflow(p)) <= 0, true);
      for (const [i, kind] of [[0, 'game'], [1, 'console']]) {
        const name = kind === 'game' ? 'Add a game' : wl ? 'Add a console to the wishlist' : 'Add a console';
        await fab(p).click(); await items(p).nth(i).click();
        await expect(`${tag} ${url}: Add ${kind} opens "${name}"`, () => dlg(p, name).isVisible());
        await equals(`${tag} ${url}: menu gone behind ${kind} dialog`, () => gone(p), true);
        if (url === '/' ) await equals(`${tag} ${url}: ${kind} dialog fits`, async () => (await overflow(p)) <= 0, true);
        await sleep(motion === 'off' ? 50 : 350);
        await p.keyboard.press('Escape');
        await expect(`${tag} ${url}: Esc on ${kind} dialog returns focus to +`, async () => (await dlg(p, name).count()) === 0 && (await isFocused(fab(p))));
        if (await dlg(p, name).count()) await go(p, APP + url);
      }
    }
    await go(p, APP + '/');
    const a = await anims(p);
    const slides = a.moves.some(moving);
    if (motion === 'off') record(`${tag}: opens with no animation`, ![...a.items, ...a.icon, ...a.scrim].some((x) => x.ms > 1), a);
    else {
      record(`${tag}: choices and scrim fade in`, a.items.some((x) => x.n === 'm-fab-in' && x.ms > 1) && a.scrim.some((x) => x.ms > 1), a);
      record(`${tag}: choices ${motion === 'full' ? 'rise' : 'do not move'}`, slides === (motion === 'full'), a.moves);
      record(`${tag}: icon rotation ${motion === 'full' ? 'animates' : 'does not animate'}`, a.icon.some((x) => x.ms > 1) === (motion === 'full'), a.icon);
    }
    await p.evaluate(() => Promise.all(document.getAnimations().map((x) => x.finished.catch(() => {}))));
    await equals(`${tag}: open icon rotated to x`, () => p.evaluate(() => /^matrix\(0\.707/.test(getComputedStyle(document.querySelector('.fab .icon')).transform)), true);
    const c = await closeAnims(p);
    if (motion === 'off') await expect(`${tag}: closes at once`, () => gone(p));
    else record(`${tag}: menu fades out, quicker than in`, c.present && c.anims.some(([n, ms]) => n === 'm-fade-out' && ms > 1 && ms < 200), c);
    await expect(`${tag}: menu ends up removed`, () => gone(p));
  });
}

setSuite('keyboard');
for (const w of [390, 1280]) await section(`kb ${w}`, async () => {
  const p = await page({ w, h: 844 });
  let n = 0; while (n++ < 150 && !(await isFocused(fab(p)))) await p.keyboard.press('Tab');
  record(`${w}: + reachable with Tab`, await isFocused(fab(p)), await focusName(p));
  const ring = () => p.evaluate(() => { const s = getComputedStyle(document.activeElement); return s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) >= 1; });
  await equals(`${w}: + shows a focus ring`, ring, true);
  for (const key of ['Enter', ' ']) {
    await p.keyboard.press(key);
    await expect(`${w} ${JSON.stringify(key)}: opens, focus on Add game`, () => isFocused(items(p).nth(0)));
    await equals(`${w}: choice shows a focus ring`, ring, true);
    await p.keyboard.press('Escape');
    await expect(`${w}: Esc returns to +`, () => back(p));
  }
  await p.keyboard.press('Enter'); await items(p).first().waitFor(); await p.keyboard.press('Tab');
  await expect(`${w}: Tab goes to Add console`, () => isFocused(items(p).nth(1)));
  await p.keyboard.press('Tab');
  await expect(`${w}: Tab past the last choice closes`, () => gone(p));
  await fab(p).focus(); await p.keyboard.press('Enter'); await items(p).first().waitFor(); await p.keyboard.press('Shift+Tab');
  await expect(`${w}: Shift+Tab goes back to +`, () => isFocused(fab(p)));
  await p.keyboard.press('Escape');
  await expect(`${w}: Esc on + with menu open closes`, () => back(p));
  await p.keyboard.press('Enter'); await items(p).first().waitFor(); await p.keyboard.press('Shift+Tab'); await p.keyboard.press('Shift+Tab');
  await expect(`${w}: Shift+Tab out of the menu closes it`, () => gone(p));
  await fab(p).focus(); await p.keyboard.press('Enter'); await items(p).first().waitFor(); await p.keyboard.press('Tab'); await p.keyboard.press('Enter');
  await expect(`${w}: Enter on Add console opens its dialog`, () => dlg(p, 'Add a console').isVisible());
  await p.keyboard.press('Escape');
  await expect(`${w}: Esc closes dialog, focus back on +`, async () => (await dlg(p, 'Add a console').count()) === 0 && (await isFocused(fab(p))));
  await go(p, APP + '/consoles'); await go(p, APP + '/'); await fab(p).click(); await items(p).first().waitFor();
  await p.goBack(); 
  await expect(`${w}: browser Back with the menu open: new page has it closed`, async () => (await gone(p)) && (await expanded(p)) === 'false');
});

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
  await addConsole('/', 'PlayStation 4'); await equals(`${label}: console from Collection -> owned`, status('/api/consoles', 'PlayStation 4'), 'owned');
  await addConsole('/wishlist', 'PlayStation 5'); await equals(`${label}: console from Wishlist -> wishlist`, status('/api/consoles', 'PlayStation 5'), 'wishlist');
  await go(p, base + '/wishlist?tab=consoles'); await fab(p).click();
  await equals(`${label}: wishlist consoles tab keeps wishlist labels`, async () => (await items(p).allTextContents()).length === 2 && (await fab(p).getAttribute('aria-label')), 'Add to wishlist');
});

setSuite('empty');
await section('empty buttons', async () => {
  for (const [base, label] of [[APP, 'rawg+photo'], [OFF, 'rawg off']]) for (const w of [390, 1280]) {
    await reset(base);
    const p = await page({ base, w, h: 844 });
    for (const url of ['/', '/consoles', '/wishlist', '/wishlist?tab=consoles', '/stats', '/settings']) {
      await go(p, base + url);
      const names = await p.locator('main .empty .actions :is(button,a)').allTextContents();
      lines.push(`INFO ${label} ${w} empty ${url}: ${JSON.stringify(names)} fab=${await fab(p).count()}`);
      if (!['/stats', '/settings'].includes(url)) record(`${label} ${w} ${url}: empty state still has a button`, names.length > 0, names);
      await equals(`${label} ${w} ${url}: empty fits`, async () => (await overflow(p)) <= 0, true);
      const n = names.length;
      for (let i = 0; i < n && url !== '/stats'; i++) {
        await go(p, base + url);
        const b = p.locator('main .empty .actions :is(button,a)').nth(i); const t = (await b.textContent()).trim();
        await b.click();
        await expect(`${label} ${w} ${url}: "${t}" opens a dialog`, async () => (await p.getByRole('dialog').count()) === 1);
        await sleep(300); await p.keyboard.press('Escape');
        await expect(`${label} ${w} ${url}: "${t}" Esc, focus back`, async () => (await p.getByRole('dialog').count()) === 0 && (await focusName(p)) !== 'BODY');
      }
      if (w === 390 && url === '/' ) await p.screenshot({ path: `${OUT}/empty-${label.replace(/\W/g, '')}.png` });
    }
    await p.context().close();
  }
});
await finish();
writeFileSync(`${OUT}/menu.log`, lines.join('\n') + '\n');
const bad = results.filter((r) => !r.passed);
log(`${results.length - bad.length}/${results.length} passed`);
const seen = new Map(); for (const f of bad) { const k = f.name.replace(/(390|1280) (light|dark) (full|reduced|off)/, 'X'); if (!seen.has(k)) seen.set(k, { f, n: 0 }); seen.get(k).n++; }
for (const { f, n } of [...seen.values()].slice(0, 30)) log(`[${f.suite}] ${f.name} (x${n}) -> ${f.detail}`);
process.exit(bad.length ? 1 : 0);
