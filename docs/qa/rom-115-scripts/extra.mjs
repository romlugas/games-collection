import * as L from './lib.mjs';
const { ok, page, wait, titles, trig, lb, opts, opt, hs, search, focusDesc, A, BR, live } = L;
const B = 'http://localhost:18116';
// ---- login instance
const api = async (path, init = {}) => fetch(B + path, init);
ok('auth: games without cookie 401', (await api('/api/games')).status === 401);
ok('auth: /api/health public', (await api('/api/health')).status === 200);
let p = await page({ base: B, url: '/?minRating=8&platform=Switch' });
ok('auth: login shown, no games', await p.locator('input[type=password]').count() === 1 && (await titles(p)).length === 0);
await p.locator('input[type=password]').fill('fake-wrong'); await p.keyboard.press('Enter'); await wait(p, 800);
ok('auth: wrong password message', await p.getByText(/wrong|incorrect/i).count() > 0);
await p.locator('input[type=password]').fill('fake-qa-password'); await p.keyboard.press('Enter'); await wait(p, 1500);
ok('auth: collection loads after login', (await p.getByRole('heading', { name: 'Collection' }).count()) === 1, p.url());
ok('auth: old link cleaned after login, platform kept', search(p) === '?platform=Switch', search(p));
const ck = (await p.context().cookies()).find(c => c.httpOnly); ok('auth: HttpOnly cookie', !!ck);
const add = await p.request.post(B + '/api/games', { data: { title: 'Fake Auth Game', platform: 'Switch', status: 'owned' } }); ok('auth: add with cookie', add.status() === 201, add.status());
await p.reload(); await wait(p, 1000); ok('auth: filtered list after reload', (await titles(p)).includes('Fake Auth Game'));
const codes = []; for (let i = 0; i < 7; i++) codes.push((await api('/api/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"password":"fake-wrong"}' })).status);
ok('auth: 401 then 429', codes.includes(401) && codes.at(-1) === 429, codes.join());
await p.context().close();
// ---- empty collection
const E = 'http://localhost:18118';
p = await page({ base: E });
ok('empty: friendly state', await p.getByText('Your shelf is empty').count() === 1);
if (await p.locator('.fbar').count()) {
  await trig(p, /^Genre/).click(); await wait(p, 300); ok('empty: genre menu says No genres yet', await p.getByText('No genres yet').isVisible()); await p.keyboard.press('Escape'); await wait(p, 300);
  await trig(p, /^Platform/).click(); await wait(p, 300); ok('empty: platform menu only All 0', JSON.stringify(await opts(p, 'Platform')) === '["All platforms0"]', JSON.stringify(await opts(p, 'Platform'))); await p.keyboard.press('Escape');
}
await p.screenshot({ path: `shots/${BR}-1280-empty.png` }); await p.context().close();
p = await page({ base: E, w: 390 }); ok('empty phone: no hscroll', await hs(p) <= 0); await p.context().close();
// ---- history, sheet trap, touch
p = await page({ url: '/?status=completed&genre=RPG' });
const before = await titles(p);
await p.locator('aside.sidebar').getByRole('link', { name: /Statistics/ }).click(); await wait(p, 600); await p.goBack(); await wait(p, 900);
ok('back restores filters', search(p) === '?status=completed&genre=RPG' && JSON.stringify(await titles(p)) === JSON.stringify(before), search(p));
await p.goForward(); await wait(p, 600); ok('forward', p.url().endsWith('/stats'), p.url());
await p.goto(A + '/?platform=Saturn&genre=Nothing'); await wait(p, 900);
await trig(p, /^Platform/).click(); await wait(p, 300); ok('unknown platform listed at 0', (await opts(p, 'Platform'))[1] === 'Saturn0'); await p.keyboard.press('Escape');
await p.getByRole('button', { name: 'Clear all' }).click(); await wait(p, 900); ok('unknown values cleared', (await titles(p)).length === 7 && search(p) === '', search(p));
await p.context().close();
p = await page({ w: 390 });
await p.locator('.fbar button', { hasText: 'Filters' }).focus(); await p.keyboard.press('Enter'); await wait(p);
const inSheet = () => p.evaluate(() => !!document.activeElement.closest('.sheet'));
const tk = BR === 'webkit' ? 'Alt+Tab' : 'Tab'; let all = true;
for (let i = 0; i < 40; i++) { await p.keyboard.press(tk); all &&= await inSheet(); }
for (let i = 0; i < 40; i++) { await p.keyboard.press('Shift+' + tk); all &&= await inSheet(); }
ok('sheet traps Tab and Shift+Tab', all, await focusDesc(p)); await p.context().close();
for (const w of [1024, 1280]) {
  p = await page({ w, h: 768, touch: true });
  await trig(p, /^Status/).tap(); await wait(p, 300);
  const h = await lb(p, 'Status').getByRole('option').first().evaluate(e => e.offsetHeight);
  const coarse = await p.evaluate(() => matchMedia('(pointer: coarse)').matches);
  console.log('   touch', w, 'coarse', coarse, 'option height', h);
  if (coarse) ok(`touch ${w}: options >= 44px`, h >= 44, h);
  await opt(p, 'Status', 'Owned').tap(); await wait(p); ok(`touch ${w}: tap selects`, (await titles(p)).length === 4);
  await p.touchscreen.tap(w - 40, 700); await wait(p, 400); ok(`touch ${w}: tap outside closes`, !(await lb(p, 'Status').isVisible()));
  await p.context().close();
}
await L.done();
