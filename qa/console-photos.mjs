// From the repo root, after building the frontend, run node qa/console-photos.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { startPreview } from './validation-server.mjs';

const browser = await chromium.launch({ channel: 'chrome' });
const { server, origin, password } = await startPreview();
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, colorScheme: 'dark' });
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  await page.goto(origin + '/consoles');
  await page.fill('#login-pw', password);
  await page.press('#login-pw', 'Enter');
  const first = page.locator('.ccard .console-photo-img').first();
  await first.waitFor();
  await page.evaluate(() => document.fonts.ready);
  const decode = img => img.decode();
  await first.evaluate(decode);
  assert.equal(await page.locator('.ccard .cond, .ccard .card-meta:empty').count(), 0);
  const frame = await page.locator('.ccard .console-photo').first().boundingBox();
  const before = await first.boundingBox();
  assert.ok(Math.abs(before.height / frame.height - .86) < .01);
  await page.locator('.ccard .card-link').first().hover();
  await page.waitForTimeout(350);
  const after = await first.boundingBox();
  assert.equal(after.width, before.width);
  assert.equal(after.height, before.height);
  await page.screenshot({ path: 'qa/out/console-grid.png', fullPage: true });

  await page.goto(origin + '/consoles?console=3');
  const hero = page.locator('.console-hero .console-photo-img');
  await hero.waitFor();
  await hero.evaluate(decode);
  assert.equal(await page.locator('.facts .cond').count(), 1);
  assert.equal(await hero.getAttribute('src'), '/consoles/ps3-super-slim.webp');
  await page.screenshot({ path: 'qa/out/console-detail.png', fullPage: true });
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.locator('#cf-model').click();
  await page.getByRole('option', { name: /^Slim/ }).click();
  const preview = page.locator('.edit-heading .console-photo-img');
  assert.equal(await preview.getAttribute('src'), '/consoles/ps3-slim.webp');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await page.locator('.console-hero img[src="/consoles/ps3-slim.webp"]').waitFor();
  await page.locator('input[aria-label="Console photo"]').setInputFiles('frontend/public/consoles/ps1-psone.webp');
  await page.locator('.console-hero img[src^="/covers/photo-"]').waitFor();
  await hero.evaluate(decode);
  await page.getByRole('button', { name: 'Remove photo' }).click();
  await page.locator('.console-hero img[src="/consoles/ps3-slim.webp"]').waitFor();
  const credits = await page.getByText('Photo credits').getAttribute('href');
  await page.goto(origin + credits);
  const { platforms } = await (await page.request.get(origin + '/api/console-models')).json();
  const keys = platforms.flatMap(group => group.models.map(model => model.key));
  const loaded = await page.locator('article').evaluateAll(async cards => Promise.all(cards.map(async card => {
    const img = card.querySelector('img');
    img.loading = 'eager';
    await img.decode();
    if (Math.max(img.naturalWidth, img.naturalHeight) > 1200 || img.getAttribute('src') !== card.id + '.webp') throw Error(card.id);
    if (!card.querySelector('a[href^="https://"]')) throw Error('Missing credit for ' + card.id);
    return card.id;
  })));
  assert.deepEqual(loaded.sort(), keys.sort());
  assert.deepEqual(errors, []);
  console.log(loaded.length, 'images decoded. Model selection, hover, upload and removal passed.');
} finally {
  await browser.close();
  server.close();
}
