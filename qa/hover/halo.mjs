// From the repo root, after building the frontend: node qa/hover/halo.mjs
import { chromium, devices } from 'playwright';
import { startPreview } from '../validation-server.mjs';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { checkPenHover } from './pen.mjs';

await mkdir('qa/out', { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });
const { server, origin, password } = await startPreview();
try {
  for (const scheme of ['dark', 'light', 'touch']) {
    const p = await browser.newPage(scheme === 'touch' ? devices['iPad Pro 11'] :
      { colorScheme: scheme, viewport: { width: 1440, height: 980 } });
    p.setDefaultTimeout(5000);
    await p.route('**/*', r => new URL(r.request().url()).origin === origin ? r.continue() : r.abort());
    await p.goto(origin);
    await p.fill('#login-pw', password);
    await p.press('#login-pw','Enter');
    const card = p.locator('.card').filter({ hasText: 'Elden Ring' });
    await card.waitFor();
    await p.evaluate(() => document.fonts.ready);
    await checkPenHover(p, card);
    async function checkConsole(selector) {
      const tile = p.locator(selector).first();
      if (selector.includes('.ccard')) await p.locator('.mm-banner').waitFor();
      await tile.waitFor();
      await p.evaluate(() => document.fonts.ready);
      await tile.evaluate(el => el.scrollIntoView({block:'center', behavior:'instant'}));
      await tile.scrollIntoViewIfNeeded();
      await checkPenHover(p, tile);
      await move(tile, .12, .17);
      await move(tile, .85, .8);
      assert.equal(await tile.locator('.ctile, .cplate').evaluate(el => getComputedStyle(el).transform), 'none');
      return tile;
    }
    if (scheme === 'touch') {
      await card.locator('.card-link').tap();
      await p.locator('#gd-title').waitFor();
      assert.equal(await p.locator('[data-lit]').count(), 0);
      await p.goto(origin+'/consoles');
      const tile = await checkConsole('.ccard');
      await tile.locator('.card-link').tap();
      await p.locator('#cd-title').waitFor();
      assert.equal(await p.locator('[data-lit]').count(), 0);
      continue;
    }

    async function move(item, fx, fy = fx) {
      const box = await item.boundingBox();
      await p.mouse.move(box.x + box.width * fx, box.y + box.height * fy);
      await item.evaluate(async (el, [fx,fy]) => {
        const layer = el.querySelector('.card-link, .thumb');
        for (let i=0; i<60; i++) {
          await new Promise(requestAnimationFrame);
          const pos = axis => parseFloat(layer.style.getPropertyValue('--halo-' + axis));
          const rim = getComputedStyle(layer, '::after');
          if (Math.abs(pos('x') - fx * 100) < 2 && Math.abs(pos('y') - fy * 100) < 2
            && rim.opacity === '1' && rim.maskRepeat === 'no-repeat') return;
        }
        throw Error('Halo did not reach ' + [fx,fy]);
      }, [fx,fy]);
      assert.equal(await p.locator('[data-lit]').count(), 1);
      assert.deepEqual(await item.boundingBox(), box);
    }
    async function checkDetail(item, isConsole = false) {
      await move(item, .5);
      await item.locator('.card-link').click();
      await p.locator('main[data-unfold="open"]').waitFor();
      assert.equal(await p.locator('[data-lit]').count(), 0, 'halo on the outgoing collection');
      await p.locator('main[data-unfold]').waitFor({ state: 'detached' });
      if (isConsole) {
        await p.locator('.cgames-row .card').first().hover();
        await p.evaluate(() => new Promise(requestAnimationFrame));
        assert.equal(await p.locator('[data-lit]').count(), 0, 'halo inside console detail');
      }
      await p.locator('main .detail-back').click();
      await item.waitFor();
      await p.locator('main[data-unfold]').waitFor({ state: 'detached' });
      await move(item, .3);
    }
    for (const [fx,fy] of [[.1,.1],[.9,.9],[.1,.9],[.9,.1],[.5,.5]]) {
      await move(card, fx, fy);
      await p.screenshot({path:'qa/out/halo-'+scheme+'-'+fx+'-'+fy+'.png',clip:{x:400,y:425,width:430,height:540}});
    }
    await checkDetail(card);
    await p.mouse.move(1,1);
    await p.locator('[data-lit]').waitFor({state:'detached'});
    await move(p.locator('.np-card').first(), .7);
    await move(p.locator('.shelf-grid .card:has(.missing)').first(), .5);
    await card.locator('button').click();
    await p.getByRole('menu').waitFor();
    await p.keyboard.press('Escape');
    await p.getByRole('button',{name:'List',exact:true}).click();
    await move(p.locator('table.games tbody tr').first(), .4);
    await p.goto(origin+'/wishlist');
    const wish = p.locator('.w-card[data-game]').first();
    await wish.waitFor();
    await move(wish, .2);
    async function checkMotionModes(item) {
      for (const mode of ['reduced','off']) {
        await p.evaluate(mode => document.documentElement.dataset.motion = mode, mode);
        await item.hover();
        const mask = await item.locator('.card-link').evaluate(el => getComputedStyle(el,'::after').maskImage);
        assert.equal(mask,'none');
      }
      await p.evaluate(() => delete document.documentElement.dataset.motion);
    }
    await checkMotionModes(wish);
    await p.goto(origin+'/consoles');
    await p.getByLabel('Sort consoles by').selectOption('platform');
    const grouped = await checkConsole('.cgroup .ccard');
    await grouped.locator('.quick button').click();
    await p.getByRole('menu').waitFor();
    await p.keyboard.press('Escape');
    await p.getByLabel('Sort consoles by').selectOption('games');
    const consoleCard = await checkConsole('section.cgrid .ccard');
    const box = await consoleCard.boundingBox();
    await p.screenshot({path:'qa/out/halo-console-'+scheme+'.png',clip:{
      x:box.x-20,y:box.y-20,width:box.width+40,height:box.height+40,
    }});
    await checkDetail(p.locator('main .ccard').filter({ hasText: 'PS5' }), true);
    await p.goto(origin+'/wishlist#consoles');
    const consoleWish = await checkConsole('.w-card.is-console');
    await checkMotionModes(consoleWish);
    console.log(scheme, 'passed');
  }
} finally {
  await browser.close();
  server.closeAllConnections();
  server.close();
}
