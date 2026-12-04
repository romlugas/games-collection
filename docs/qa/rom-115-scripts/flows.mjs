import * as L from './lib.mjs';
const { ok, page, wait, titles, trig, lb, opts, opt, live, hs, search, focusDesc, A, BR } = L;
const same = (n, got, exp) => ok(n, JSON.stringify(got) === JSON.stringify(exp), JSON.stringify(got));
const sorted = a => [...a].sort();
const ALL = ['Alpha Racer','Beta Quest','Delta Strike','Epsilon Saga','Eta Mix','Gamma Puzzle','Zeta Farm'];
let p = await page();
const T = async () => sorted(await titles(p));
same('load: 7 collection games, no wishlist, title order', await titles(p), ALL);
console.log('live:', await live(p));
ok('sidebar has no filter controls', await p.locator('aside.sidebar input[type=checkbox], aside.sidebar select, aside.sidebar [role=listbox]').count() === 0);
ok('no "Minimum rating" text anywhere', await p.getByText(/minimum rating/i).count() === 0);
// status
await trig(p, /^Status/).click(); await wait(p);
same('status options and counts', await opts(p, 'Status'), ['Owned4','Playing1','Completed2']);
await opt(p,'Status','Playing').click(); await wait(p);
same('status Playing', await T(), ['Gamma Puzzle']);
ok('status menu stays open', await lb(p,'Status').isVisible());
console.log('live:', await live(p));
await opt(p,'Status','Completed').click(); await wait(p);
same('status Playing+Completed', await T(), ['Beta Quest','Epsilon Saga','Gamma Puzzle']);
ok('url status', search(p) === '?status=playing,completed', search(p));
ok('live count shows 3', /\b3\b/.test(await live(p)), await live(p));
ok('trigger spoken label lists both', (await trig(p,/^Status/).innerText()).length > 0 && (await trig(p,/^Status/).textContent()).includes('2 selected: Playing, Completed'), await trig(p,/^Status/).textContent());
await p.mouse.click(1000, 600); await wait(p);
ok('outside click closes menu', !(await lb(p,'Status').isVisible()));
if (await p.getByRole('dialog').count()) { await p.keyboard.press('Escape'); await wait(p); }
await p.goto(A + '/?status=playing,completed'); await wait(p, 900);
const chips = () => p.getByRole('group', { name: 'Active filters' }).getByRole('button').allTextContents();
same('chips after reload', (await chips()).map(s=>s.trim()), ['Playing','Completed','Clear all']);
await p.getByRole('button', { name: 'Remove filter Status: Playing' }).click(); await wait(p);
same('chip removal', await T(), ['Beta Quest','Epsilon Saga']);
ok('focus moves to main after chip removal', await p.evaluate(() => document.activeElement.id === 'main'), await focusDesc(p));
await p.getByRole('button', { name: 'Clear all' }).click(); await wait(p);
same('clear all', await T(), ALL); ok('url empty after clear', search(p) === '', search(p));
// platform
await trig(p,/^Platform/).click(); await wait(p);
const po = await opts(p,'Platform'); console.log('platform options', po);
ok('platform options: All 7, legacy value kept, wishlist not counted', po[0]==='All platforms7' && po.includes('PlayStation 52') && po.includes('Switch2') && po.includes('PC1') && po.includes('Amiga 5001') && po.length===6, JSON.stringify(po));
await opt(p,'Platform','PlayStation 5').click(); await wait(p);
same('platform PS5', await T(), ['Delta Strike','Gamma Puzzle']);
ok('platform menu closes, focus on trigger', !(await lb(p,'Platform').isVisible()) && await trig(p,/^Platform/).evaluate(e=>e===document.activeElement), await focusDesc(p));
await trig(p,/^Platform/).click(); await wait(p); await opt(p,'Platform','Amiga 500').click(); await wait(p);
same('platform single: replaced by Amiga 500', await T(), ['Zeta Farm']);
await trig(p,/^Platform/).click(); await wait(p); await opt(p,'Platform','Super Nintendo').click(); await wait(p);
same('long platform', await T(), ['Eta Mix']); ok('long platform: no page scroll', await hs(p) <= 0, await hs(p));
await p.screenshot({ path: `shots/${BR}-1280-long-platform.png` });
await trig(p,/^Platform/).click(); await wait(p); await opt(p,'Platform','All platforms').click(); await wait(p);
same('All platforms clears', await T(), ALL);
// genre
await trig(p,/^Genre/).click(); await wait(p);
const go = await opts(p,'Genre'); console.log('genre options', go);
ok('genre: merged case, no wishlist-only', go[0]==='Action3' && go.includes('RPG2') && !go.some(x=>/Horror/.test(x)) && go.length===13, JSON.stringify(go));
ok('genre menu scrolls', await lb(p,'Genre').evaluate(e=>e.scrollHeight>e.clientHeight));
await p.screenshot({ path: `shots/${BR}-1280-genre-open.png` });
await opt(p,'Genre','RPG').click(); await wait(p);
same('genre RPG (case-insensitive)', await T(), ['Beta Quest','Epsilon Saga']);
await opt(p,'Genre','Puzzle').click(); await wait(p);
same('genre RPG or Puzzle', await T(), ['Beta Quest','Epsilon Saga','Gamma Puzzle']);
ok('genre menu stays open', await lb(p,'Genre').isVisible());
await p.keyboard.press('Escape'); await wait(p);
await trig(p,/^Genre/).click(); await wait(p);
ok('selected first after reopen', (await opts(p,'Genre')).slice(0,2).sort().join() === 'Puzzle1,RPG2', JSON.stringify(await opts(p,'Genre')));
await p.keyboard.press('Escape');
// combined
await trig(p,/^Status/).click(); await wait(p); await opt(p,'Status','Completed').click(); await wait(p);
await trig(p,/^Platform/).click(); await wait(p);
ok('only one menu open', await p.getByRole('listbox').count() === 1);
await opt(p,'Platform','PC').click(); await wait(p);
same('combined status+platform+genre', await T(), ['Epsilon Saga']);
ok('combined url', search(p)==='?platform=PC&status=completed&genre=RPG,Puzzle', search(p));
console.log('live:', await live(p));
await p.locator('.topbar input').first().fill('zzz'); await wait(p, 900);
ok('no result state', await p.getByText(/No games match/).count() > 0);
console.log('live (0):', await live(p));
await p.getByRole('button', { name: /^Clear (filters|all)$/ }).first().click(); await wait(p, 900);
same('clear from empty state', await T(), ALL);
await p.locator('.topbar input').first().fill('eta'); await wait(p, 900);
console.log('search eta ->', await titles(p), await live(p));
await p.getByRole('button', { name: 'Clear all' }).click(); await wait(p, 900);
ok('clear all empties search box', await p.locator('.topbar input').first().inputValue() === '');
// sort
const pickSort = async n => { await trig(p,/Sort by/).click(); await wait(p); await lb(p,'Sort by').getByRole('option',{name:n,exact:true}).click(); await wait(p); };
await pickSort('Rating');
let t = await titles(p); same('sort rating desc', t.slice(0,6), ['Epsilon Saga','Alpha Racer','Beta Quest','Eta Mix','Gamma Puzzle','Zeta Farm']);
ok('sort url', search(p)==='?sort=rating&order=desc', search(p));
await trig(p,/Sort by/).click(); await wait(p); await p.locator('.sort-pop').getByRole('button',{name:'Asc'}).click(); await wait(p);
t = await titles(p); same('sort rating asc', t.filter(x=>x!=='Delta Strike'), ['Zeta Farm','Gamma Puzzle','Eta Mix','Beta Quest','Alpha Racer','Epsilon Saga']);
ok('sort menu stays open after Asc', await lb(p,'Sort by').isVisible());
await p.keyboard.press('Escape'); await wait(p);
ok(`Esc after clicking Asc closes sort menu`, !(await lb(p,'Sort by').isVisible()), await focusDesc(p));
if (await lb(p,'Sort by').isVisible()) { await p.mouse.click(1000,700); await wait(p); }
await pickSort('Title'); same('sort title', await titles(p), ALL);
for (const s of ['Recently added','Release date','Platform','Status','Last updated']) { await pickSort(s); ok('sort '+s+' returns 7', (await titles(p)).length===7); }
await pickSort('Release date'); t = await titles(p); same('release date desc', t.slice(0,3), ['Gamma Puzzle','Beta Quest','Alpha Racer']);
await pickSort('Title');
// view
await p.getByRole('button',{name:'List',exact:true}).click(); await wait(p);
ok('list view table', await p.locator('table.games').count()===1); ok('list 1280 no hscroll', await hs(p)<=0, await hs(p));
await p.reload(); await wait(p,900); ok('list view persists', await p.locator('table.games').count()===1);
await p.locator('table.games th button', {hasText:'Rating'}).click(); await wait(p);
ok('table header sort syncs trigger', /Rating/.test(await trig(p,/Sort by/).textContent()), await trig(p,/Sort by/).textContent());
await p.getByRole('button',{name:'Grid',exact:true}).click(); await wait(p); ok('grid view', await p.locator('.shelf-grid').count()===1);
// old links
for (const [q, exp, url] of [['?minRating=8', ALL, ''], ['?minRating=abc', ALL, ''], ['?minRating=99', ALL, ''], ['?minRating=8&platform=Switch&sort=title&order=desc', ['Beta Quest','Alpha Racer'], '?platform=Switch&sort=title&order=desc']]) {
  const q0 = L.errors.length;
  const x = await page({ url: '/' + q });
  same(`old link ${q}: results`, await titles(x), exp);
  ok(`old link ${q}: address cleaned`, search(x) === url, search(x));
  ok(`old link ${q}: API calls carry no minRating`, !x.reqs.some(u => u.includes('/api/') && u.includes('minRating')), x.reqs.filter(u=>u.includes('/api/')).join(' '));
  ok(`old link ${q}: no error`, L.errors.length === q0 && await x.getByRole('alert').count() === 0, L.errors.slice(q0).join('|'));
  ok(`old link ${q}: no rating chip`, await x.getByRole('button', { name: /Remove filter Rating/ }).count() === 0);
  await x.context().close();
}
const gid = (await (await fetch(A + '/api/games?q=Alpha')).json()); const id = (gid.games || gid.items || gid)[0].id;
let x = await page({ url: `/?minRating=8&game=${id}` });
ok('old link with game: sheet opens, url cleaned', await x.getByRole('heading', { name: 'Alpha Racer' }).count() > 0 && search(x) === `?game=${id}`, search(x));
await x.goBack(); await wait(x); ok('back never restores minRating', !x.url().includes('minRating'), x.url()); await x.context().close();
x = await page({ url: '/stats' }); await x.goto(A + '/wishlist?minRating=8#consoles'); await wait(x, 900);
ok('wishlist old link keeps hash', new URL(x.url()).search === '' && new URL(x.url()).hash === '#consoles', x.url()); await x.context().close();
// wishlist / consoles / stats / now playing
await p.goto(A + '/wishlist'); await wait(p, 900);
ok('wishlist lists both', await p.getByText('Wish One').count() > 0 && await p.getByText('Wish Two').count() > 0);
ok('wishlist has no filter bar', await p.locator('.fbar').count() === 0);
await p.getByRole('tab', { name: /Consoles/ }).or(p.getByRole('button', { name: /^Consoles/ })).or(p.getByRole('link', { name: /^Consoles/ })).last().click(); await wait(p);
ok('wishlist consoles tab shows PS5', await p.locator('main').getByText(/PlayStation 5/).count() > 0);
await p.goto(A + '/consoles'); await wait(p, 900);
ok('consoles page shows Switch', await p.locator('main').getByText(/Switch/).count() > 0);
console.log('console links', await p.locator('main a').evaluateAll(a=>a.map(e=>e.textContent+' '+e.getAttribute('href'))));
await p.getByRole('link', { name: /show in Collection/ }).first().click(); await wait(p, 1500); console.log('after link', p.url(), await titles(p));
same('console "2 games" link filters collection', await T(), ['Alpha Racer','Beta Quest']);
await p.goto(A + '/stats'); await wait(p, 900); ok('stats renders', await p.locator('main h1').count() > 0);
await p.goto(A + '/'); await wait(p, 900);
ok('now playing row on unfiltered view', await p.getByText(/Now playing/i).count() > 0);
await p.context().close();
await L.done();
