// Keyboard only: filter menus, sort popover, phone sheet, Add a game dialog (from ROM-106 close.mjs, kb.mjs, ROM-115 extra.mjs, ux.mjs).
import { equals, expect, isFocused, listbox, openAdd, options, page, query, section, seedLibrary, titles, trigger, APP, PNG } from '../lib.mjs';

export default async function keyboard() {
  await seedLibrary(APP);
  for (const name of ['Status', 'Platform', 'Genre']) await section(`menu ${name}`, async () => {
    const p = await page();
    const t = trigger(p, new RegExp(`^${name}`));
    const list = listbox(p, name);
    const active = () => list.evaluate((e) => document.getElementById(e.getAttribute('aria-activedescendant'))?.textContent.trim());
    const closed = async () => !(await list.isVisible());
    await t.focus(); await p.keyboard.press('Enter');
    await expect(`${name}: Enter opens and focuses the list`, () => isFocused(list));
    const all = await options(p, name);
    await p.keyboard.press('ArrowDown'); await equals(`${name}: ArrowDown`, active, all[1]);
    await p.keyboard.press('ArrowUp'); await p.keyboard.press('ArrowUp'); await equals(`${name}: ArrowUp wraps`, active, all.at(-1));
    await p.keyboard.press('Home'); await equals(`${name}: Home`, active, all[0]);
    await p.keyboard.press('End'); await equals(`${name}: End`, active, all.at(-1));
    await p.keyboard.press('Escape');
    await expect(`${name}: Esc closes and returns focus`, async () => (await closed()) && isFocused(t));
    await p.keyboard.press('ArrowDown'); await expect(`${name}: ArrowDown on the button opens`, () => list.isVisible());
    await p.keyboard.press('Tab');
    await expect(`${name}: Tab closes and moves on`, async () => (await closed()) && !(await isFocused(t)) && p.evaluate(() => document.activeElement !== document.body));
    await t.focus(); await p.keyboard.press('Enter'); await list.waitFor(); await p.keyboard.press('Shift+Tab');
    await expect(`${name}: Shift+Tab closes and moves back`, async () => (await closed()) && !(await isFocused(t)));
  });
  await section('select and sort', async () => {
    const p = await page();
    await trigger(p, /^Status/).focus(); await p.keyboard.press('Enter'); await listbox(p, 'Status').waitFor();
    await p.keyboard.press('End'); // Not set includes the four owned games without recorded progress.
    await p.keyboard.press(' ');
    await expect('Space selects Not set and the menu stays open', async () =>
      query(p) === '?status=unset' && (await titles(p)).length === 4 && isFocused(listbox(p, 'Status')));
    await p.keyboard.press('Escape');
    const sort = trigger(p, /Sort by/);
    await sort.focus(); await p.keyboard.press('Enter'); await listbox(p, 'Sort by').waitFor();
    await p.keyboard.press('Tab'); await p.keyboard.press('Tab'); await p.keyboard.press('Enter');
    await expect('sort: Desc is reachable and applies', () => query(p), (q) => q.includes('order=desc'));
    await p.keyboard.press('Escape');
    await expect('sort: Esc from the direction buttons returns focus', async () => !(await listbox(p, 'Sort by').isVisible()) && isFocused(sort));
  });
  await section('phone filter sheet', async () => {
    const p = await page({ w: 390, h: 844 });
    const button = p.locator('.fbar button', { hasText: 'Filters' });
    const sheet = p.getByRole('dialog', { name: 'Filters and sort' });
    await button.focus(); await p.keyboard.press('Enter'); await sheet.waitFor();
    let inside = true;
    for (const key of ['Tab', 'Shift+Tab']) for (let i = 0; i < 40; i++) { await p.keyboard.press(key); inside &&= await p.evaluate(() => !!document.activeElement.closest('[role=dialog]')); }
    await expect('phone sheet traps Tab and Shift+Tab', () => inside);
    await p.keyboard.press('Escape');
    await expect('phone sheet: Esc closes and returns focus', async () => (await sheet.count()) === 0 && isFocused(button));
  });
  await section('add dialog', async () => {
    const p = await page();
    const d = await openAdd(p);
    const tab = (name) => d.getByRole('tab', { name });
    const selected = () => d.getByRole('tab', { selected: true }).first().textContent();
    await tab(/From photo/).focus(); await p.keyboard.press('ArrowRight');
    await expect('dialog tabs: ArrowRight selects the next tab', selected, (s) => s.includes('Search RAWG'));
    await tab('Search RAWG').focus(); await p.keyboard.press('End'); await expect('dialog tabs: End', selected, (s) => s.includes('Manual entry'));
    await p.keyboard.press('Home'); await expect('dialog tabs: Home', selected, (s) => s.includes('From photo'));
    await p.keyboard.press('Escape');
    await equals('Esc closes an untouched dialog', () => p.getByRole('dialog').count(), 0);
    await openAdd(p);
    await tab('Search RAWG').click(); await d.getByLabel('Search game database').fill('mario');
    await tab('Manual entry').click(); await d.getByLabel(/^title/i).first().fill('Typed by hand');
    await tab('Search RAWG').click(); await equals('search text is kept across tabs', () => d.getByLabel('Search game database').inputValue(), 'mario');
    await tab('Manual entry').click(); await equals('the manual title is kept across tabs', () => d.getByLabel(/^title/i).first().inputValue(), 'Typed by hand');
    await p.keyboard.press('Escape');
    const discard = p.getByRole('alertdialog', { name: 'Discard changes?' });
    await expect('Esc on the edited manual form asks before discarding', () => discard.isVisible());
    await expect('the safe choice has focus', () => isFocused(discard.getByRole('button', { name: 'Keep editing' })));
    await p.keyboard.press('Escape');
    await equals('Esc keeps the manual draft', () => d.getByLabel(/^title/i).first().inputValue(), 'Typed by hand');
    await p.keyboard.press('Escape');
    await discard.getByRole('button', { name: 'Discard changes' }).press('Enter');
    await expect('confirming discard closes the manual form', async () => (await p.getByRole('dialog').count()) === 0 && (await discard.count()) === 0);
    await openAdd(p);
    await tab(/From photo/).click();
    await d.locator('input[type=file]').first().setInputFiles({ name: 'shelf.png', mimeType: 'image/png', buffer: PNG });
    await d.getByRole('button', { name: 'Analyse photo' }).click();
    await d.getByText('Check the suggestions').waitFor();
    const boxes = d.locator('.pi-rows input[type=checkbox]');
    if ((await d.locator('.pi-rows input[type=checkbox]:checked').count()) === 0) await boxes.first().check();
    await p.keyboard.press('Escape');
    const confirm = p.getByRole('alertdialog');
    await expect('Esc with ticked photo suggestions asks before discarding', () => confirm.isVisible());
    await p.keyboard.press('Escape');
    await expect('Esc on that question keeps the suggestions', async () => (await confirm.count()) === 0 && d.getByText('Check the suggestions').isVisible());
    await p.keyboard.press('Escape');
    await confirm.getByRole('button', { name: /discard/i }).click();
    await equals('discard closes the dialog', () => p.getByRole('dialog').count(), 0);
  });
}
