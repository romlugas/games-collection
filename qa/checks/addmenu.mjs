// The + menu (ADR-17): its choices on every page, Add console and the wishlist choices (from ROM-145 menu.mjs, create.mjs).
import { APP, OFF, api, equals, expect, fab, fabItems, focusName, go, isFocused, overflow, page, record, reset, section, seedLibrary } from '../lib.mjs';

const PAGES = ['/', '/consoles', '/wishlist', '/wishlist#consoles', '/stats', '/settings'];
const dialog = (p, name) => p.getByRole('dialog', { name, exact: true });
const labels = async (p) => (await fabItems(p).allTextContents()).map((s) => s.trim());
const closed = async (p) => (await p.locator('.fab-menu').count()) === 0 && (await fab(p).getAttribute('aria-expanded')) === 'false';
const closedOnPlus = async (p) => (await closed(p)) && (await isFocused(fab(p)));
async function choose(p, index) {
  await fab(p).click();
  await fabItems(p).nth(index).click();
}
/** The choices stay on screen and above the + button. */
const inView = (p) => p.evaluate(async () => {
  await Promise.all(document.getAnimations().map((a) => a.finished.catch(() => {})));
  const plus = document.querySelector('.fab').getBoundingClientRect();
  const items = [...document.querySelectorAll('.fab-item')].map((e) => e.getBoundingClientRect());
  return items.length === 2 && items.every((b) => b.left >= 0 && b.top >= 0 && b.right <= innerWidth && b.bottom <= plus.top);
});

export default async function addmenu() {
  for (const w of [320, 390, 1280]) await section(`choices ${w}`, async () => {
    await seedLibrary(APP);
    const p = await page({ w, h: w < 500 ? 844 : 900 });
    for (const url of PAGES) {
      const wishlist = url.startsWith('/wishlist');
      await go(p, APP + url);
      if (url === '/wishlist#consoles') await equals(`${w} ${url}: the consoles tab is open`, () => p.getByRole('tab', { name: /consoles/i }).getAttribute('aria-selected'), 'true');
      await equals(`${w} ${url}: + label`, () => fab(p).getAttribute('aria-label'), wishlist ? 'Add to wishlist' : 'Add');
      await fab(p).click();
      await equals(`${w} ${url}: choices`, () => labels(p), wishlist ? ['Add game to wishlist', 'Add console to wishlist'] : ['Add game', 'Add console']);
      await equals(`${w} ${url}: choices on screen, above +`, () => inView(p), true);
      await expect(`${w} ${url}: no sideways scroll with the menu open`, () => overflow(p), (v) => v <= 0);
      await p.keyboard.press('Escape');
      await expect(`${w} ${url}: Esc closes, focus on +`, () => closedOnPlus(p));
      const name = wishlist ? 'Add a console to the wishlist' : 'Add a console';
      await choose(p, 1);
      await expect(`${w} ${url}: Add console opens "${name}"`, () => dialog(p, name).isVisible());
      await equals(`${w} ${url}: the console dialog fits`, () => overflow(p).then((v) => v <= 0), true);
      await equals(`${w} ${url}: status preselected`, () => dialog(p, name).getByRole('radio', { name: wishlist ? 'Wishlist' : 'Owned', exact: true }).isChecked(), true);
      await p.keyboard.press('Escape');
      await expect(`${w} ${url}: Esc on the console dialog, focus on +`, async () => (await dialog(p, name).count()) === 0 && (await isFocused(fab(p))));
    }
  });

  await section('outside and keyboard', async () => {
    await reset(APP);
    const p = await page();
    await fab(p).click();
    await p.mouse.click(30, 300);
    await expect('a click outside closes, focus on +', () => closedOnPlus(p));
    await fab(p).click();
    await fab(p).click();
    await expect('a second click on + closes', () => closedOnPlus(p));
    for (const key of ['Enter', 'Space']) {
      await p.keyboard.press(key);
      await expect(`${key} on + opens, focus on the first choice`, () => isFocused(fabItems(p).first()));
      await p.keyboard.press('Escape');
      await expect(`${key}: Esc returns to +`, () => closedOnPlus(p));
    }
    await p.keyboard.press('Enter');
    await p.keyboard.press('Tab');
    await expect('Tab goes to Add console', () => isFocused(fabItems(p).nth(1)));
    await p.keyboard.press('Tab');
    await expect('Tab past the last choice closes', () => closed(p));
    await fab(p).focus();
    await p.keyboard.press('Enter');
    await p.keyboard.press('Shift+Tab');
    await expect('Shift+Tab goes back to +', () => isFocused(fab(p)));
    await p.keyboard.press('Shift+Tab');
    await expect('Shift+Tab out of the menu closes it', () => closed(p));
    await fab(p).focus();
    await p.keyboard.press('Enter');
    await p.keyboard.press('Tab');
    await p.keyboard.press('Enter');
    await expect('Enter on Add console opens its dialog', () => dialog(p, 'Add a console').isVisible());
    await p.keyboard.press('Escape');
    await expect('Esc on that dialog, focus back on +', async () => (await dialog(p, 'Add a console').count()) === 0 && (await isFocused(fab(p))));
  });

  // Saving, with and without RAWG: the page the menu was opened on decides the status.
  for (const [base, label] of [[APP, 'rawg on'], [OFF, 'rawg off']]) await section(`create, ${label}`, async () => {
    await reset(base);
    const p = await page({ base });
    const list = async (path) => { const { data } = await api(base, path); return data.items ?? data; };
    const saved = (path, field, value) => async () => (await list(path)).find((x) => x[field] === value)?.status;
    const done = async (d, what) => {
      await expect(`${label}: ${what}: dialog closes`, async () => (await d.count()) === 0);
      await expect(`${label}: ${what}: focus is not lost`, () => focusName(p), (v) => v !== 'BODY');
    };
    for (const [url, platform, status] of [['/', 'PS4', 'owned'], ['/consoles', 'Wii U', 'owned'], ['/wishlist', 'PS5', 'wishlist']]) {
      await go(p, base + url);
      await choose(p, 1);
      const d = p.getByRole('dialog', { name: /^add a console/i });
      await d.getByLabel(/^platform/i).first().selectOption({ label: platform });
      await d.locator('button[type=submit]').click();
      await done(d, `console from ${url}`);
      await equals(`${label}: console from ${url} is saved as ${status}`, saved('/api/consoles', 'platform', platform), status);
    }
    for (const [url, title, status] of [['/consoles', 'Fake From Consoles', 'owned'], ['/wishlist', 'Fake From Wishlist', 'wishlist']]) {
      await go(p, base + url);
      await choose(p, 0);
      const d = dialog(p, 'Add a game');
      await d.getByRole('tab', { name: 'Manual entry' }).click();
      await d.getByLabel(/^title/i).first().fill(title);
      await d.getByLabel(/^platform/i).first().selectOption({ label: 'Steam' });
      await d.locator('button[type=submit]:visible').click();
      await done(d, `game from ${url}`);
      await equals(`${label}: game from ${url} is saved as ${status}`, saved('/api/games', 'title', title), status);
    }
    await go(p, `${base}/wishlist#consoles`);
    await expect(`${label}: the wished console is listed`, () => p.locator('main').getByText('PS5').filter({ visible: true }).count(), (n) => n > 0);
    record(`${label}: nothing else was created`, (await list('/api/consoles')).length === 3 && (await list('/api/games')).length === 2);
  });
}
