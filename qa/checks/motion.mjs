// Motion setting full / reduced / off, on the filter menus and the dialog tabs (from ROM-106 motion.mjs, ROM-115 extra.mjs).
import { APP, expect, listbox, openAdd, page, record, section, seedLibrary, trigger } from '../lib.mjs';

// Reads the animations in the same task as the action that starts them, so no timing is involved.
const menu = (loc, action) => loc.evaluate((el, kind) => {
  if (kind === 'open') el.click(); else document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  return new Promise((done) => queueMicrotask(() => {
    const e = document.querySelector('.fbar .fb-menu');
    done({ hidden: e.hidden, closing: e.classList.contains('is-closing'), anims: e.getAnimations().map((a) => ({ name: a.animationName, ms: a.effect.getTiming().duration })) });
  }));
}, action);
const settle = (p) => p.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => {}))));

export default async function motion() {
  await seedLibrary(APP);
  for (const mode of ['full', 'reduced', 'off']) await section(mode, async () => {
    const p = await page({ motion: mode });
    const t = trigger(p, /^Status/);
    const opened = await menu(t, 'open');
    await listbox(p, 'Status').waitFor();
    await settle(p);
    const closing = await menu(t, 'close');
    if (mode === 'off') record('motion off: the menu opens and closes at once', !opened.anims.some((a) => a.ms > 1) && closing.hidden, { opened, closing });
    else record(`motion ${mode}: the menu fades in and out`, opened.anims.some((a) => a.name === 'm-pop-in' && a.ms > 1) && closing.closing && closing.anims.some((a) => a.name === 'm-fade-out'), { opened, closing });
    await expect(`motion ${mode}: the menu ends up hidden`, async () => !(await listbox(p, 'Status').isVisible()));
    const d = await openAdd(p);
    await settle(p);
    const slide = await d.getByRole('tab', { name: 'Manual entry' }).evaluate((el) => { el.click(); return new Promise((done) => queueMicrotask(() => {
      const panel = [...document.querySelectorAll('.tab-host > .tp')].find((e) => !e.hidden);
      // Pause on the first frame and read the computed transform: Reduced keeps the keyframe but scales the distance to 0.
      done(panel.getAnimations().map((a) => { a.pause(); a.currentTime = 0; const t = getComputedStyle(panel).transform; a.finish(); return { ms: a.effect.getTiming().duration, moves: t !== 'none' && t !== 'matrix(1, 0, 0, 1, 0, 0)' }; }));
    })); });
    const moves = slide.some((a) => a.ms > 1 && a.moves);
    record(`motion ${mode}: dialog tabs ${mode === 'full' ? 'slide' : 'do not move'}`, moves === (mode === 'full'), slide);
  });
}
