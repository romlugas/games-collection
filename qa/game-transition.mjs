// From the repo root, after building the frontend: node qa/game-transition.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { startPreview } from './validation-server.mjs';

const browser = await chromium.launch({ channel: 'chrome' });
const { server, origin, password } = await startPreview();
try {
  for (const width of [1440, 408, 820]) {
    const hasTouch = width !== 1440;
    const errors = [];
    const p = await browser.newPage({ viewport: { width, height: 900 }, hasTouch, colorScheme: width === 820 ? 'light' : 'dark' });
    p.setDefaultTimeout(5000);
    p.on('pageerror', e => errors.push(e.message));
    await p.route('**/*', r => new URL(r.request().url()).origin === origin ? r.continue() : r.abort());
    await p.goto(origin);
    await p.fill('#login-pw', password);
    await p.press('#login-pw', 'Enter');
    const link = p.locator('#main .card').filter({ hasText: 'Elden Ring' }).locator('.card-link');
    const back = p.locator('#main .detail-back');
    const changeCover = p.locator('#main .poster-change');
    await link.waitFor();
    await p.evaluate(() => document.fonts.ready);
    const inspect = async (direction, capture = false, banner = false) => {
      await p.waitForSelector('main[data-unfold=' + direction + ']');
      const duration = direction === 'open' ? 450 : 333;
      const info = await p.evaluate(ms => {
        const animations = document.getAnimations().filter(a => a.id === 'gc-game');
        const outgoingCover = document.querySelector('.game-transition .poster-change');
        for (const a of animations) { a.pause(); a.currentTime = 0; }
        const initialVisibility = outgoingCover && getComputedStyle(outgoingCover).visibility;
        for (const a of animations) a.currentTime = ms * .36;
        const shelf = animations.find(a => a.effect.target.matches('.library, .wishes'));
        const panel = animations.find(a => a.effect.target.matches('.game-page'));
        return {
          duration: animations[0].effect.getTiming().duration,
          movesShelf: shelf.effect.getKeyframes().some(frame => 'transform' in frame),
          fadesPanel: panel.effect.getKeyframes().some(frame => 'opacity' in frame),
          flying: !!document.querySelector('.game-flying-cover'),
          coverVisibility: outgoingCover && [initialVisibility, getComputedStyle(outgoingCover).visibility],
          inert: document.querySelector('.game-transition').inert,
          overflow: document.documentElement.scrollWidth - innerWidth,
        };
      }, duration);
      assert.deepEqual(info, {
        duration, movesShelf: hasTouch, fadesPanel: hasTouch || banner, flying: !banner, inert: true, overflow: 0,
        coverVisibility: direction === 'back' ? ['hidden', 'hidden'] : null,
      });
      if (direction === 'open') assert.equal(await changeCover.isVisible(), false);
      if (capture) await p.screenshot({path:'qa/out/' + (banner ? 'banner-' : 'unfold-') + width + '-' + direction + '.png'});
      if (banner) {
        const opacity = await p.evaluate(({ duration, direction }) => {
          const poster = document.querySelector('.game-poster .shelf-cover');
          const animations = document.getAnimations().filter(a => a.id === 'gc-game');
          return [.36, .8, .9, 1].map(progress => {
            for (const a of animations) a.currentTime = duration * (direction === 'open' ? progress : 1 - progress);
            return Number(getComputedStyle(poster).opacity);
          });
        }, { duration, direction });
        assert.deepEqual(opacity, [0, 0, .5, 1], 'Now Playing poster fades in only at the end');
        if (capture && direction === 'open') await p.screenshot({path:'qa/out/banner-' + width + '-end.png'});
        await p.evaluate(ms => {
          for (const a of document.getAnimations()) if (a.id === 'gc-game') a.currentTime = ms * .36;
        }, duration);
      }
      // The final animated crop must match the static hero when the temporary styles disappear.
      const backdrop = p.locator('main .game-landscape');
      const bounds = () => backdrop.evaluate(img => {
        const art = img.getBoundingClientRect(), hero = img.parentElement.getBoundingClientRect();
        return [art.left - hero.left, art.top - hero.top, art.width, art.height];
      });
      let lastFrame;
      if (direction === 'open' && capture && await backdrop.count()) {
        await p.evaluate(ms => {
          for (const a of document.getAnimations()) if (a.id === 'gc-game') a.currentTime = ms - 1;
        }, duration);
        lastFrame = await bounds();
        assert.equal(await changeCover.isVisible(), false, 'Cover action appeared before the last frame');
      }
      await p.evaluate(() => document.getAnimations().filter(a => a.id === 'gc-game').forEach(a => a.play()));
      await p.waitForSelector('.game-transition, .game-flying-cover, main[data-unfold]', { state: 'detached' });
      if (direction === 'open') assert.equal(await changeCover.isVisible(), true);
      if (lastFrame) {
        const final = await bounds();
        assert.ok(final.every((v, i) => Math.abs(v - lastFrame[i]) < 0.5),
          `Backdrop jumped at ${width}px: ${lastFrame} -> ${final}`);
      }
      assert.equal(await p.locator('.unfold-hidden').count(), 0);
      assert.equal(await p.locator('main .cover-in').evaluateAll(nodes =>
        nodes.some(n => n.getAnimations().some(a => a.animationName === 'm-cover-in'))), false, 'cover replayed');
    };
    await link.click();
    await inspect('open', true);
    assert.equal(await p.locator('#gd-title:focus').textContent(), 'Elden Ring');
    await back.click();
    await inspect('back', true);
    assert.ok(await link.evaluate(n => n === document.activeElement));
    await link.press('Enter');
    await back.waitFor();
    await p.goBack();
    await inspect('back');
    assert.ok(await link.evaluate(n => n === document.activeElement));
    await p.goForward();
    await inspect('open');
    await back.click();
    await link.waitFor();
    const playing = p.locator('#main .np-card .card-link').first();
    const href = await playing.getAttribute('href');
    await playing.click();
    await inspect('open', true, true);
    await p.goBack();
    await inspect('back', true, true);
    await p.goForward();
    await inspect('open', false, true);
    await back.click();
    await inspect('back', false, true);
    await p.waitForSelector('main .np-card .card-link:focus');
    // Same game selected in the grid should still use the shared poster.
    await p.locator('#main .shelf-grid a[href="' + href + '"]').click();
    await inspect('open');
    await back.click();
    await inspect('back');
    await p.locator('#main .card:has(.missing) .card-link').first().click();
    await inspect('open');
    await back.click();
    await inspect('back');
    await p.getByRole('button', { name: 'List', exact: true }).click();
    const row = p.locator('#main table.games a[href^="?game="]').last();
    await row.evaluate(el => el.scrollIntoView({ block: 'center' }));
    const y = await p.evaluate(() => scrollY);
    await row.click();
    await inspect('open');
    await back.click();
    await inspect('back');
    assert.ok(Math.abs((await p.evaluate(() => scrollY)) - y) < 3);
    assert.ok(await row.evaluate(n => n === document.activeElement));
    await p.goto(origin + '/wishlist');
    const wish = p.locator('#main .w-card a[href^="?game="]').first();
    await wish.click();
    await inspect('open');
    await back.click();
    await inspect('back');
    assert.ok(await wish.evaluate(n => n === document.activeElement));
    await p.goto(origin);
    await p.getByRole('button', { name: 'Grid', exact: true }).click();
    await link.click();
    await p.waitForSelector('main[data-unfold=open]');
    await p.setViewportSize({ width, height: 840 });
    await p.waitForSelector('.game-transition, .game-flying-cover', {state:'detached'});
    assert.equal(await changeCover.isVisible(), true);
    await back.click();
    await inspect('back');
    for (const mode of ['reduced', 'off']) {
      await p.evaluate(mode => document.documentElement.dataset.motion = mode, mode);
      for (const target of [link, playing]) {
        await target.click();
        await back.waitFor();
        assert.equal(await p.locator('.game-transition, .game-flying-cover').count(), 0);
        const animations = await p.locator('main').evaluate(el => {
          const fades = el.getAnimations();
          fades.forEach(a => a.pause());
          return fades.length;
        });
        assert.equal(animations, mode === 'off' ? 0 : 1);
        assert.equal(await changeCover.isVisible(), mode === 'off');
        if (mode === 'reduced') {
          await p.locator('main').evaluate(el => el.getAnimations().forEach(a => a.finish()));
          await changeCover.waitFor();
        }
        await back.click();
        await target.waitFor();
      }
    }
    assert.deepEqual(errors, []);
    console.log(width, 'passed');
    await p.close();
  }
} finally {
  await browser.close();
  server.closeAllConnections();
  server.close();
}
