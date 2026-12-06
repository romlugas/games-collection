// Filters, search and sort in the address; wishlist, Now playing, consoles, statistics (from ROM-115 flows.mjs, ux.mjs).
import { APP, COLLECTION, equals, expect, go, listbox, option, options, overflow, page, query, section, seedLibrary, sortedTitles, titles, trigger } from '../lib.mjs';

export default async function filters() {
  await seedLibrary(APP);
  await section('filters', async () => {
    const p = await page();
    const list = () => sortedTitles(p);
    const pick = async (menu, value) => { if (!(await listbox(p, menu).isVisible())) await trigger(p, new RegExp(`^${menu}`)).click(); await option(p, menu, value).click(); };
    const clear = () => p.getByRole('button', { name: 'Clear all' }).click();
    await equals('the collection lists 7 games in title order, no wishlist', () => titles(p), COLLECTION);
    await pick('Status', 'Playing'); await pick('Status', 'Completed');
    await equals('status filter takes several values', list, ['Beta Quest', 'Epsilon Saga', 'Gamma Puzzle']);
    await equals('status is in the address', () => query(p), '?status=playing,completed');
    await p.mouse.click(1000, 600);
    await expect('a click outside closes the menu', async () => !(await listbox(p, 'Status').isVisible()));
    await go(p, `${APP}/?status=playing,completed`);
    const chips = async () => (await p.getByRole('group', { name: 'Active filters' }).getByRole('button').allTextContents()).map((s) => s.trim());
    await equals('filter chips survive a reload', chips, ['Playing', 'Completed', 'Clear all']);
    await p.getByRole('button', { name: 'Remove filter Status: Playing' }).click();
    await equals('removing a chip updates the list', list, ['Beta Quest', 'Epsilon Saga']);
    await clear();
    await equals('clear all restores the list', list, COLLECTION);
    await equals('clear all empties the address', () => query(p), '');
    await trigger(p, /^Platform/).click();
    await expect('platform options keep a legacy value and ignore the wishlist', () => options(p, 'Platform'), (o) => o.length === 6 && o[0] === 'All platforms7' && o.includes('Amiga 5001') && o.includes('Switch2'));
    await option(p, 'Platform', 'PlayStation 5').click();
    await equals('platform filter', list, ['Delta Strike', 'Gamma Puzzle']);
    await clear();
    await pick('Genre', 'RPG');
    await equals('genre filter ignores case', list, ['Beta Quest', 'Epsilon Saga']);
    await pick('Genre', 'Puzzle'); await p.keyboard.press('Escape');
    await pick('Status', 'Completed'); await p.keyboard.press('Escape');
    await pick('Platform', 'PC');
    await equals('status, platform and genre combine', list, ['Epsilon Saga']);
    await equals('combined filters are in the address', () => query(p), '?platform=PC&status=completed&genre=RPG,Puzzle');
    const search = p.locator('.topbar input').first();
    await search.fill('zzz');
    await expect('an empty result has its own message', () => p.getByText(/No games match/).count(), (n) => n > 0);
    await p.getByRole('button', { name: /^Clear (filters|all)$/ }).first().click();
    await equals('clearing from the empty result', list, COLLECTION);
    await search.fill('eta');
    await expect('search is in the address', () => query(p), (q) => q.includes('q=eta'));
    await clear();
    await equals('clear all empties the search box', () => search.inputValue(), '');
  });
  await section('sort and view', async () => {
    const p = await page();
    const sort = async (name) => { if (!(await listbox(p, 'Sort by').isVisible())) await trigger(p, /Sort by/).click(); await listbox(p, 'Sort by').getByRole('option', { name, exact: true }).click(); };
    await sort('Rating');
    await expect('sort by rating, best first', () => titles(p), (t) => t.slice(0, 3).join() === 'Epsilon Saga,Alpha Racer,Beta Quest');
    await equals('sort is in the address', () => query(p), '?sort=rating&order=desc');
    await sort('Release date');
    await expect('sort by release date, newest first', () => titles(p), (t) => t.slice(0, 3).join() === 'Gamma Puzzle,Beta Quest,Alpha Racer');
    for (const name of ['Recently added', 'Platform', 'Status', 'Last updated', 'Title']) { await sort(name); await expect(`sort "${name}" keeps all games`, async () => (await titles(p)).length, (n) => n === 7); }
    await p.keyboard.press('Escape');
    await p.getByRole('button', { name: 'List', exact: true }).click();
    await equals('list view', () => p.locator('table.games').count(), 1);
    await expect('list view fits 1280 px', () => overflow(p), (v) => v <= 0);
    await p.reload({ waitUntil: 'networkidle' });
    await equals('list view survives a reload', () => p.locator('table.games').count(), 1);
    await p.getByRole('button', { name: 'Grid', exact: true }).click();
    await equals('grid view', () => p.locator('.shelf-grid').count(), 1);
  });
  await section('history and old links', async () => {
    const p = await page({ url: '/?status=completed&genre=RPG' });
    await p.getByRole('link', { name: /Statistics/ }).filter({ visible: true }).first().click();
    await expect('the statistics page renders', async () => p.url().endsWith('/stats') && (await p.locator('main h1').count()) > 0);
    await p.goBack();
    await equals('back restores the filters', () => query(p), '?status=completed&genre=RPG');
    await equals('back restores the results', () => sortedTitles(p), ['Beta Quest', 'Epsilon Saga']);
    await go(p, `${APP}/?minRating=8&platform=Switch`);
    await equals('old minRating link: results', () => sortedTitles(p), ['Alpha Racer', 'Beta Quest']);
    await equals('old minRating link: address cleaned', () => query(p), '?platform=Switch');
    await go(p, `${APP}/?platform=Saturn`);
    await trigger(p, /^Platform/).click();
    await expect('an unknown platform in the address is listed at 0', () => options(p, 'Platform'), (o) => o.includes('Saturn0'));
  });
  await section('other pages', async () => {
    const p = await page();
    await expect('the Now playing row is shown', () => p.getByText(/Now playing/i).count(), (n) => n > 0);
    await go(p, `${APP}/wishlist`);
    await expect('the wishlist lists both wanted games', async () => (await p.getByText('Wish One').count()) > 0 && (await p.getByText('Wish Two').count()) > 0);
    await go(p, `${APP}/consoles`);
    await p.getByRole('link', { name: /games? on .* in your collection/ }).first().click(); // the group header (ADR-20)
    await equals('a console group "games" link filters the collection', () => sortedTitles(p), ['Alpha Racer', 'Beta Quest']);
  });
}
