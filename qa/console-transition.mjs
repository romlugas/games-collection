// From the repo root, after building the frontend: node qa/console-transition.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { startPreview } from './validation-server.mjs';

const browser = await chromium.launch({ channel: 'chrome' });
const { server, origin, password } = await startPreview();
try {
  for (const width of [1440, 408, 820]) {
    const hasTouch = width !== 1440;
    const errors = [];
    const page = await browser.newPage({ viewport: { width, height: 900 }, hasTouch, colorScheme: width === 820 ? 'light' : 'dark' });
    page.setDefaultTimeout(5000);
    page.on('pageerror', e => errors.push(e.message));
    await page.route('**/*', r => new URL(r.request().url()).origin === origin ? r.continue() : r.abort());
    await page.goto(origin + '/consoles');
    await page.fill('#login-pw', password);
    await page.press('#login-pw', 'Enter');
    await page.waitForSelector('.mm-banner');
    await page.evaluate(() => document.fonts.ready);
    const cards = page.locator('#main .ccard .card-link');
    const back = page.locator('#main .detail-back');
    const layers = '.game-transition, .console-flying-art, main[data-unfold]';
    const inspect = async (direction, capture = '', logo = false) => {
      await page.waitForSelector('main[data-unfold=' + direction + ']');
      const duration = direction === 'open' ? 450 : 333;
      const info = await page.evaluate(({ duration, direction }) => {
        const animations = document.getAnimations().filter(a => a.id === 'gc-console');
        const panel = animations.find(a => a.effect.target.matches('.cdetail'));
        const art = document.querySelector('.console-flying-art');
        const hero = document.querySelector('.console-hero .hardware-art, .console-hero .cplate');
        for (const a of animations) {
          a.pause();
          a.currentTime = duration * (direction === 'open' ? .32 : .68);
        }
        const ids = [...document.querySelectorAll('svg defs [id]')].map(e => e.id);
        return {
          duration: animations[0].effect.getTiming().duration,
          clipsPanel: panel.effect.getKeyframes().some(frame => 'clipPath' in frame),
          fadesPanel: panel.effect.getKeyframes().some(frame => 'opacity' in frame),
          logo: art.matches('.cplate'),
          visible: getComputedStyle(art).opacity === '1' && getComputedStyle(hero).opacity === '0',
          inert: document.querySelector('.game-transition').inert,
          gradients: ids.length === new Set(ids).size && [...art.querySelectorAll('[fill^="url(#"]')]
            .every(e => document.getElementById(e.getAttribute('fill').slice(5, -1))),
          overflow: document.documentElement.scrollWidth - innerWidth,
        };
      }, { duration, direction });
      assert.deepEqual(info, {
        duration, clipsPanel: hasTouch, fadesPanel: hasTouch, logo, visible: true, inert: true, gradients: true, overflow: 0,
      });
      if (capture) await page.screenshot({ path: 'qa/out/console-' + capture + '-' + width + '.png' });
      await page.evaluate(() => document.getAnimations().filter(a => a.id === 'gc-console').forEach(a => a.play()));
      await page.waitForSelector(layers, { state: 'detached' });
      assert.equal(await page.locator('.unfold-hidden').count(), 0);
    };

    await cards.nth(1).click();
    await inspect('open', 'open');
    await page.waitForSelector('#cd-title:focus');
    await back.click();
    await inspect('back', 'back');
    assert.ok(await cards.nth(1).evaluate(n => n === document.activeElement));
    await page.getByLabel('Sort consoles by').selectOption({ index: 1 });
    await cards.last().evaluate(n => n.scrollIntoView({ block: 'center' }));
    const y = await page.evaluate(() => scrollY);
    await cards.last().press('Enter');
    await inspect('open');
    await page.goBack();
    await inspect('back');
    assert.ok(Math.abs((await page.evaluate(() => scrollY)) - y) < 3);
    assert.ok(await cards.last().evaluate(n => n === document.activeElement));
    await page.goForward();
    await inspect('open');
    await back.click();
    await inspect('back');

    await page.goto(origin + '/wishlist#consoles');
    const wish = page.locator('#main .w-card.is-console .card-link').first();
    await wish.click();
    await inspect('open', 'wish');
    await back.click();
    await inspect('back');
    assert.ok(await wish.evaluate(n => n === document.activeElement));
    // Custom platforms exercise the IGDB fallback without an external service.
    await page.route(url => url.pathname === '/api/consoles', async route => {
      const response = await route.fetch();
      const json = await response.json();
      for (const item of json.items) Object.assign(item, { platform: 'Custom', model: null, photoModel: null, imageUrl: '/apple-touch-icon.png' });
      await route.fulfill({ response, json });
    });
    await page.goto(origin + '/consoles');
    await page.waitForSelector('.mm-banner');
    await page.waitForSelector('.ccard .cplate-fit > :not(.measuring)');
    await cards.first().click();
    await inspect('open', 'logo', true);
    await back.click();
    await inspect('back', '', true);
    await cards.first().click();
    await page.waitForSelector('main[data-unfold=open]');
    await page.setViewportSize({ width, height: 840 });
    await page.waitForSelector(layers, { state: 'detached' });
    await back.click();
    await inspect('back', '', true);
    for (const mode of ['reduced', 'off']) {
      await page.evaluate(mode => document.documentElement.dataset.motion = mode, mode);
      await cards.first().click();
      await back.waitFor();
      assert.equal(await page.locator(layers).count(), 0);
      assert.equal(await page.locator('main').evaluate(el => el.getAnimations().length), mode === 'off' ? 0 : 1);
      await back.click();
      await cards.first().waitFor();
    }
    assert.deepEqual(errors, []);
    console.log(width, 'passed');
    await page.close();
  }
} finally {
  await browser.close();
  server.closeAllConnections();
  server.close();
}
