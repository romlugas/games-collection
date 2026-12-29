// Run with node qa/develop-touch-icon.mjs after updating the Atlas mark.
import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const assets = new URL('../frontend/public/', import.meta.url);
const mark = await readFile(new URL('shradsoft-icon.svg', assets), 'base64');
const browser = await chromium.launch({ channel: 'chrome' });
try {
  const template = `
    <!doctype html>
    <style>
      body { margin: 0; background: #060913; }
      img { display: block; width: 152px; height: 138px; object-fit: cover; margin: auto; }
      div {
        background: #ffb454; color: #060913; text-align: center;
        font: 900 30px/42px Arial, sans-serif; letter-spacing: 3px; padding-left: 3px;
      }
    </style>
    <img src="data:image/svg+xml;base64,${mark}">
    <div>DEV</div>
  `;
  for (const size of [180, 192, 512]) {
    const file = size === 180 ? 'shradsoft-touch-icon-dev.png' : `atlas-dev-${size}.png`;
    const page = await browser.newPage({
      viewport: { width: 180, height: 180 }, deviceScaleFactor: size / 180,
    });
    await page.setContent(template);
    await page.screenshot({ path: fileURLToPath(new URL(file, assets)) });
    await page.close();
  }
} finally {
  await browser.close();
}
