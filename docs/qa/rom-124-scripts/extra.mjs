// ROM-124: primary buttons that sit below the fold (scrolled into view), keyboard focus, forced colours.
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
const { chromium } = createRequire(process.env.PW_FROM)('playwright');
const OUT = process.env.OUT;
const THEMES = [['light', 'light', 'light'], ['dark', 'dark', 'dark'], ['sys-light', null, 'light'], ['sys-dark', null, 'dark']];
const b = await chromium.launch(); const problems = [];
const m = (e) => { const s = getComputedStyle(e); const L = (c) => c.match(/[\d.]+/g).slice(0, 3).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0); const [x, y] = [L(s.color), L(s.backgroundColor)].sort((p, q) => q - p); return { color: s.color, bg: s.backgroundColor, ratio: +((x + 0.05) / (y + 0.05)).toFixed(2), outline: `${s.outlineStyle} ${s.outlineWidth} ${s.outlineColor}`, opacity: s.opacity }; };
for (const [theme, stored, os] of THEMES) for (const [w, h] of [[1280, 800], [390, 844]]) for (const forced of ['none', 'active']) for (const [side, base] of [['head', process.env.HEAD], ['base', process.env.BASE]]) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, colorScheme: os, forcedColors: forced, hasTouch: w <= 390, isMobile: w <= 390, reducedMotion: 'reduce' });
  await ctx.addInitScript((t) => { if (t) localStorage.setItem('gc-theme', t); localStorage.setItem('gc.motion', 'off'); }, stored);
  const p = await ctx.newPage();
  const openAdd = async () => { await p.goto(base + '/'); await p.waitForTimeout(600); await p.getByRole('button', { name: /add (a |your first )?game|^add$/i }).filter({ visible: true }).first().click(); const d = p.getByRole('dialog'); await d.waitFor(); await p.waitForTimeout(450); return d; };
  const check = async (state, button) => {
    await button.scrollIntoViewIfNeeded(); await p.mouse.move(0, 0); await p.evaluate(() => document.activeElement?.blur()); await p.waitForTimeout(350);
    const rest = await button.evaluate(m); writeFileSync(`${OUT}/${side}-${theme}-${w}-${forced}-${state}.png`, await p.screenshot({ animations: 'disabled', caret: 'hide' }));
    await button.hover(); await p.waitForTimeout(300); const hover = await button.evaluate(m); await p.mouse.move(0, 0); await p.waitForTimeout(300);
    await p.keyboard.press('Shift'); await button.focus(); await p.keyboard.press('Shift+Tab'); await p.keyboard.press('Tab'); await p.waitForTimeout(300);
    const focus = await button.evaluate((e) => document.activeElement === e) ? await button.evaluate(m) : null;
    const box = await button.boundingBox();
    console.log(JSON.stringify({ side, theme, w, forced, state, rest, hover, focus, inViewport: box.y >= 0 && box.y + box.height <= h }));
  };
  const attempt = async (what, fn) => { try { await fn(); } catch (e) { problems.push(`${side} ${theme} ${w} ${forced} ${what}: ${e.message.split('\n')[0]}`); } };
  await attempt('manual', async () => { const d = await openAdd(); await d.getByRole('tab', { name: 'Manual entry' }).click(); await p.waitForTimeout(450); await check('manual', d.getByRole('button', { name: 'Add to collection' })); });
  await attempt('picked', async () => { const d = await openAdd(); await d.getByRole('tab', { name: 'Search RAWG' }).click(); await d.getByLabel('Search game database').fill('zelda'); await d.locator('.meta-result').nth(1).click(); await p.waitForTimeout(450); await check('picked', d.getByRole('button', { name: 'Add to collection' })); });
  await attempt('console', async () => { await p.goto(base + '/consoles'); await p.waitForTimeout(600); await p.getByRole('button', { name: /add (a |your first )?console|^add$/i }).filter({ visible: true }).first().click(); await p.getByRole('dialog').waitFor(); await p.waitForTimeout(450); await check('console', p.getByRole('dialog').locator('.btn-primary')); });
  await attempt('edit', async () => { const { items } = await (await p.request.get(base + '/api/games')).json(); const g = items.find((x) => x.title === 'QA Owned'); await p.goto(`${base}/?game=${g.id}`); await p.waitForTimeout(500); if (!(await p.getByRole('heading', { name: 'QA Owned' }).count())) { await p.getByText('QA Owned').first().click(); await p.waitForTimeout(700); } await p.getByRole('button', { name: /^edit/i }).filter({ visible: true }).first().click(); const d = p.getByRole('dialog'); await d.waitFor(); await p.waitForTimeout(450); await d.getByLabel(/^title/i).first().fill('QA Owned!'); await check('edit', d.getByRole('button', { name: 'Save changes' })); });
  await ctx.close();
}
await b.close(); console.log('problems', problems.length); problems.forEach((x) => console.log(x));
