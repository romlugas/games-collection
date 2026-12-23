// Shared helpers of the browser regression suite. See README.md.
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';

const need = (name) => { if (!process.env[name]) throw new Error(`${name} is not set (run scripts/qa.sh)`); return process.env[name]; };
export const APP = need('QA_APP'); // fake RAWG + fake ocr, no password
export const AUTH = need('QA_AUTH'); // APP_PASSWORD set
export const OFF = need('QA_OFF'); // no RAWG key, no ocr
export const PASSWORD = 'fake-qa-password';
export const OUT = process.env.QA_OUT || new URL('./out', import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });

export const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// A new client address per context or request keeps the per-IP rate limits out of the way (TRUST_PROXY=true).
let ip = 0;
export const nextIp = () => { ip += 1; return `10.1.${(ip >> 8) % 256}.${ip % 256}`; };

export async function api(base, path, { method = 'GET', body, form, headers = {} } = {}) {
  const res = await fetch(base + path, { method, headers: { 'x-forwarded-for': nextIp(), ...(body ? { 'content-type': 'application/json' } : {}), ...headers }, body: form ?? (body && JSON.stringify(body)) });
  const text = await res.text();
  let data = text;
  try { data = JSON.parse(text); } catch { /* not JSON */ }
  return { status: res.status, data };
}

export async function add(base, game) {
  const r = await api(base, '/api/games', { method: 'POST', body: game });
  if (r.status !== 201) throw new Error(`seed failed: ${r.status} ${JSON.stringify(r.data)}`);
  return r.data;
}

/** Empties an app. Every suite starts from its own data, so suites do not depend on each other. */
export async function reset(base) {
  for (const path of ['/api/games', '/api/consoles']) {
    const { data } = await api(base, path);
    for (const item of data.items ?? data) await api(base, `${path}/${item.id}`, { method: 'DELETE' });
  }
}

const LIBRARY = [
  ['Alpha Racer', 'Switch', 'owned', 9, ['Racing', 'Action'], '2017-03-03'],
  ['Beta Quest', 'Switch', 'owned', 8, ['RPG'], '2019-05-05', 'completed'],
  ['Gamma Puzzle', 'PlayStation 5', 'owned', 5, ['Puzzle'], '2021-01-01', 'playing'],
  ['Delta Strike', 'PlayStation 5', 'owned', null, ['Action', 'Shooter'], null],
  ['Epsilon Saga', 'PC', 'owned', 10, ['rpg', 'Action'], '2015-07-07', 'completed'],
  ['Zeta Farm', 'Amiga 500', 'owned', 3, ['Simulation'], '1990-02-02'],
  ['Eta Mix', 'Super Nintendo Entertainment System Classic Edition', 'owned', 7, ['Adventure', 'Platformer', 'Strategy', 'Sports', 'Fighting', 'Arcade', 'Point-and-click Adventure With A Very Long Genre Name'], '1995-09-09'],
  ['Wish One', 'PlayStation 5', 'wishlist', null, ['Horror'], '2030-01-01'],
  ['Wish Two', 'Switch', 'wishlist', null, ['Action'], '2020-01-01'],
];
export const COLLECTION = ['Alpha Racer', 'Beta Quest', 'Delta Strike', 'Epsilon Saga', 'Eta Mix', 'Gamma Puzzle', 'Zeta Farm'];
export async function seedLibrary(base) {
  await reset(base);
  for (const [title, platform, status, rating, genres, releaseDate, progress] of LIBRARY) await add(base, { title, platform, status, progress, rating, genres, releaseDate });
  for (const body of [{ platform: 'Switch', status: 'owned' }, { platform: 'PlayStation 5', status: 'wishlist' }]) await api(base, '/api/consoles', { method: 'POST', body });
}

// ---- results
export const results = [];
let suite = '';
export const setSuite = (name) => { suite = name; };
const short = (v) => { const s = String(typeof v === 'string' ? v : JSON.stringify(v)); return s.length > 160 ? `${s.slice(0, 157)}...` : s; };
export function record(name, passed, detail = '') {
  results.push({ suite, name, passed: !!passed, detail: passed ? '' : short(detail) });
  console.log(passed ? 'PASS' : 'FAIL', `[${suite}]`, name, passed ? '' : `-> ${short(detail)}`);
}
/** Passes once `pass(get())` holds; retries until the timeout, so no check depends on a fixed delay. */
export async function expect(name, get, pass = (v) => v === true, timeout = 5000) {
  const end = Date.now() + timeout;
  let value;
  for (;;) {
    try { value = await get(); if (await pass(value)) return record(name, true); } catch (e) { value = e.message.split('\n')[0]; }
    if (Date.now() > end) return record(name, false, `got ${short(value)}`);
    await sleep(100);
  }
}
export const equals = (name, get, expected) => expect(name, get, (v) => JSON.stringify(v) === JSON.stringify(expected));

// ---- browser
let browser;
const pageErrors = [];
const open = new Set();
export async function page({ base = APP, url = '/', w = 1280, h = 900, theme = 'light', motion = 'off' } = {}) {
  browser ??= await chromium.launch();
  const context = await browser.newContext({ viewport: { width: w, height: h }, colorScheme: theme, hasTouch: w < 500, isMobile: w < 500, extraHTTPHeaders: { 'x-forwarded-for': nextIp() } });
  context.setDefaultTimeout(8000);
  await context.addInitScript(([t, m]) => { if (sessionStorage.getItem('qa')) return; sessionStorage.setItem('qa', '1'); localStorage.setItem('gc-theme', t); localStorage.setItem('gc.motion', m); }, [theme, motion]);
  // Pick dialogs and the batch review show IGDB previews straight from images.igdb.com: answer them here.
  await context.route('https://images.igdb.com/**', (r) => r.fulfill({ contentType: 'image/png', body: PNG }));
  const p = await context.newPage();
  open.add(context);
  context.on('close', () => open.delete(context));
  p.on('pageerror', (e) => pageErrors.push(`${suite}: ${e.message}`));
  await go(p, base + url);
  return p;
}
export const go = (p, url) => p.goto(url, { waitUntil: 'networkidle' });
/** A named block with its own failure handling: one broken step does not hide the rest of the run. */
export async function section(name, fn) {
  try { await fn(); } catch (e) {
    const [first, ...rest] = e.message.split('\n');
    record(`${name}: stopped`, false, `${first} ${rest.find((l) => l.includes('waiting for'))?.trim() ?? ''}`);
    const last = [...open].at(-1)?.pages()[0];
    await last?.screenshot({ path: `${OUT}/fail-${suite}-${name.replace(/\W+/g, '-')}.png` }).catch(() => {});
  } finally {
    for (const c of [...open]) await c.close().catch(() => {});
  }
}
export async function finish() {
  setSuite('browser');
  record('no uncaught page error in any suite', pageErrors.length === 0, [...new Set(pageErrors)].join(' | '));
  await browser?.close();
}

// ---- locators of the app
export const titles = async (p) => (await p.locator('.shelf-grid .card-title, table.games .title-cell a').allTextContents()).map((s) => s.trim());
export const sortedTitles = async (p) => (await titles(p)).sort();
export const trigger = (p, name) => p.locator('.fbar').getByRole('button', { name });
export const listbox = (p, name) => p.getByRole('listbox', { name });
export const option = (p, name, value) => listbox(p, name).getByRole('option', { name: new RegExp(`^${value}`) });
export const options = async (p, name) => (await listbox(p, name).getByRole('option').allTextContents()).map((s) => s.trim());
export const query = (p) => decodeURIComponent(new URL(p.url()).search);
export const isFocused = (loc) => loc.evaluate((e) => e === document.activeElement);
export const overflow = (p) => p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
export const fab = (p) => p.locator('.fab');
export const fabItems = (p) => p.locator('.fab-item');
export const focusName = (p) => p.evaluate(() => { const e = document.activeElement; return e.id || e.getAttribute('aria-label') || e.textContent.trim().slice(0, 40) || e.tagName; });
export async function openAdd(p) {
  await fab(p).click();
  await p.getByRole('button', { name: /^add game/i }).click();
  const d = p.getByRole('dialog', { name: 'Add a game' });
  await d.waitFor();
  return d;
}
