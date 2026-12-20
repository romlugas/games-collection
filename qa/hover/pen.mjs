import assert from 'node:assert/strict';

// Exercise the real pointer event path in Chromium without sending a click.
export async function checkPenHover(page, card) {
  const pen = await page.context().newCDPSession(page);
  const box = await card.boundingBox();
  const move = (x, y) => pen.send('Input.dispatchMouseEvent', {
    type: 'mouseMoved', pointerType: 'pen', x, y, buttons: 0, force: 0,
  });
  const url = page.url();
  for (const fraction of [.2, .8]) {
    await move(box.x + box.width * fraction, box.y + box.height * (1 - fraction));
    await page.waitForFunction(f => {
      const el = document.querySelector('[data-lit]');
      if (!el) return false;
      const at = axis => parseFloat(el.style.getPropertyValue('--halo-' + axis));
      return Math.abs(at('x') - f * 100) < 2 && Math.abs(at('y') - (1 - f) * 100) < 2;
    }, fraction);
    assert.equal(await card.locator('[data-lit]').count(), 1);
  }
  await move(1, 1);
  await page.locator('[data-lit]').waitFor({state: 'detached'});
  assert.equal(page.url(), url);
  await pen.detach();
  console.log('Pen hover, tracking and exit passed without contact');
}
