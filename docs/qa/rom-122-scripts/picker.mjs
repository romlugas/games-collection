// "Choose a photo" / "Take a photo" / "Choose another" still open the file picker with display:none inputs (ROM-122).
// BASE=<photo on> PW_FROM=<package.json next to playwright> node picker.mjs
import { createRequire } from 'node:module';
const { chromium } = createRequire(process.env.PW_FROM ?? import.meta.url)('playwright');
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhWwjWQAAAABJRU5ErkJggg==', 'base64');
const b = await chromium.launch(); let n = 1; let pass = 0; let total = 0;
for (const [w, h, mobile] of [[1280, 800, false], [375, 667, true], [320, 568, true]]) for (const how of mobile ? ['tap', 'Enter', 'Space'] : ['click', 'Enter', 'Space']) {
  const buttons = mobile ? ['Take a photo', 'Choose from library'] : ['Choose a photo'];
  for (const name of buttons) {
    const c = await b.newContext({ viewport: { width: w, height: h }, hasTouch: mobile, isMobile: mobile, extraHTTPHeaders: { 'x-forwarded-for': `10.4.0.${n++}` } });
    const p = await c.newPage(); const errors = []; p.on('pageerror', (e) => errors.push(e.message));
    await p.goto(process.env.BASE + '/'); await p.waitForTimeout(400);
    await p.getByRole('button', { name: /add (a |your first )?game|^add$/i }).filter({ visible: true }).first().click();
    const d = p.getByRole('dialog', { name: 'Add a game' }); await d.waitFor(); await p.waitForTimeout(400);
    const open = async (button) => {
      const wait = p.waitForEvent('filechooser', { timeout: 4000 });
      if (how === 'click') await button.click(); else if (how === 'tap') await button.tap(); else { await button.focus(); await p.keyboard.press(how); }
      return wait;
    };
    const log = [];
    try {
      const fc = await open(d.getByRole('button', { name }));
      const attr = await fc.element().evaluate((e) => `capture=${e.getAttribute('capture')} accept=${e.accept}`);
      await fc.setFiles({ name: 'shelf.png', mimeType: 'image/png', buffer: PNG }); await d.locator('.pi-file').waitFor(); log.push(`picker opened (${attr})`, 'file chosen');
      const again = await open(d.getByRole('button', { name: 'Choose another' }));
      await again.setFiles({ name: 'second.png', mimeType: 'image/png', buffer: PNG }); await d.getByText('second.png').waitFor(); log.push('Choose another ok');
      await d.getByRole('button', { name: 'Analyse photo' }).click(); await d.getByText('Check the suggestions').waitFor(); log.push('analysed');
    } catch (e) { log.push('FAIL ' + e.message.split('\n')[0]); }
    total++; if (log.includes('analysed') && !errors.length) pass++;
    console.log(`${w}x${h}`, how, name, '|', log.join(', '), errors.length ? errors : '');
    await c.close();
  }
}
// drag and drop on the drop zone (desktop)
{ const c = await b.newContext({ viewport: { width: 1280, height: 800 } }); const p = await c.newPage(); await p.goto(process.env.BASE + '/'); await p.waitForTimeout(400);
  await p.getByRole('button', { name: /add (a |your first )?game|^add$/i }).filter({ visible: true }).first().click();
  const d = p.getByRole('dialog', { name: 'Add a game' }); await d.waitFor();
  const dt = await p.evaluateHandle((b64) => { const t = new DataTransfer(); t.items.add(new File([Uint8Array.from(atob(b64), (x) => x.charCodeAt(0))], 'dropped.png', { type: 'image/png' })); return t; }, PNG.toString('base64'));
  await d.locator('.pi-pick').dispatchEvent('drop', { dataTransfer: dt }); total++; await d.getByText('dropped.png').waitFor({ timeout: 4000 }).then(() => { pass++; console.log('drop ok'); }, () => console.log('drop FAIL'));
  await c.close(); }
await b.close(); console.log(`${pass}/${total} picker paths passed`);
