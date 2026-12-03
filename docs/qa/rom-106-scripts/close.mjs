import { chromium } from 'playwright';
const A = 'http://localhost:18101';
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
const p = await ctx.newPage(); await p.goto(A + '/'); await p.waitForTimeout(600);
const open = async () => { await p.getByRole('button', { name: /^Add game$/ }).first().click(); await p.waitForTimeout(500); };
const log = (...a) => console.log(...a);
// 1 close during analysis via ×, then reanalyse at once
await open();
await p.locator('input[type=file]').first().setInputFiles('/w/shelf.png');
await p.getByRole('button', { name: /Analyse photo/ }).click(); await p.waitForTimeout(800);
await p.getByRole('button', { name: 'Close' }).click(); await p.waitForTimeout(600);
log('close during analysis: dialog gone', await p.getByRole('dialog').count() === 0, 'alertdialog', await p.getByRole('alertdialog').count());
await open(); await p.locator('input[type=file]').first().setInputFiles('/w/shelf.png');
await p.getByRole('button', { name: /Analyse photo/ }).click(); await p.waitForTimeout(800);
log('re-analyse right after abort not 429:', await p.getByText(/another photo is being analysed|busy/i).count() === 0);
// Esc during analysis
await p.keyboard.press('Escape'); await p.waitForTimeout(600);
log('Esc during analysis closes, no question:', await p.getByRole('dialog').count() === 0 && await p.getByRole('alertdialog').count() === 0);
// done paths: backdrop, Done button, ×
async function toDone() {
  await open(); await p.locator('input[type=file]').first().setInputFiles('/w/shelf.png');
  await p.getByRole('button', { name: /Analyse photo/ }).click(); await p.waitForSelector('.pi-rows', { timeout: 15000 });
  await p.locator('.pi-rows input:not([type=checkbox])').nth(0).fill('Fake T ' + Math.random().toString(36).slice(2, 6));
  await p.locator('.pi-rows input[type=checkbox]').nth(0).check(); await p.locator('.pi-rows > li').nth(0).locator('select').first().selectOption({ index: 1 });
  await p.getByRole('button', { name: /^Add \d+/ }).first().click(); await p.waitForSelector('text=Done');
}
for (const how of ['backdrop', 'Done button', '×', 'Esc']) {
  await toDone(); await p.waitForTimeout(400);
  if (how === 'backdrop') await p.mouse.click(10, 450);
  else if (how === 'Done button') await p.getByRole('button', { name: 'Close', exact: true }).last().click();
  else if (how === '×') await p.getByRole('button', { name: 'Close', exact: true }).first().click();
  else await p.keyboard.press('Escape');
  await p.waitForTimeout(900);
  log(how, '→ closed', await p.getByRole('dialog').count() === 0, 'toast', JSON.stringify(await p.locator('.toast').allTextContents()), 'total', (await (await p.request.get(A + '/api/games')).json()).total);
  await p.waitForTimeout(3500);
}
// keyboard: arrows on tablist
await open(); await p.getByRole('tab', { name: /From photo/ }).focus(); await p.keyboard.press('ArrowRight');
log('ArrowRight → search selected', await p.getByRole('tab', { name: 'Search RAWG' }).getAttribute('aria-selected'), 'focus', await p.evaluate(() => document.activeElement.id));
await p.keyboard.press('End'); log('End → manual', await p.evaluate(() => document.activeElement.id));
await p.keyboard.press('Home'); log('Home → photo', await p.evaluate(() => document.activeElement.id));
// Search tab: query kept across tab switches, picked game
await p.getByRole('tab', { name: 'Search RAWG' }).click(); await p.getByLabel('Search game database').fill('mario'); await p.getByRole('tab', { name: 'Manual entry' }).click(); await p.getByRole('tab', { name: 'Search RAWG' }).click();
log('search query kept', await p.getByLabel('Search game database').inputValue());
await p.getByRole('tab', { name: 'Manual entry' }).click(); await p.getByLabel(/^Title/).first().fill('Typed by hand'); await p.getByRole('tab', { name: /From photo/ }).click(); await p.getByRole('tab', { name: 'Manual entry' }).click();
log('manual form title after switching away and back:', JSON.stringify(await p.getByLabel(/^Title/).first().inputValue()));
await b.close();
