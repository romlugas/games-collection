import { getModel as modelOf, modelsByPlatform, publicModel, suggestModel } from '../backend/src/consoleModels.ts';
import { landscape } from './mock-art.mjs';
// Dependency-free mock of the v1 API contract (ARCHITECTURE.md) for frontend development.
// Usage: node mock-server.mjs [--no-metadata] [--no-import] [--no-igdb] [--empty] [--no-consoles] [--password=secret]
//   --no-igdb: start without IGDB credentials. PUT: a Client ID starting with 0000 is rejected (400), 9999 answers 502.
//   --empty: start with no games (first run). --password: fixture account demo (login, 401, 429 after 5 wrong tries).   → http://localhost:8080 (also serves ./dist)
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const PORT = Number(process.env.MOCK_PORT ?? 8080);
const METADATA = !process.argv.includes('--no-metadata');
// ADR-18 RAWG key: --no-metadata starts without one. A saved key wins over the "environment" one.
// PUT: a key starting with "bad" is rejected (400), "down" answers 502.
let savedKey = null;
const rawgStatus = () => {
  const key = savedKey ?? (METADATA ? 'mockenvironmentkey0cd34' : null);
  return { configured: !!key, source: savedKey ? 'saved' : key ? 'env' : 'none', hint: key ? key.slice(-4) : null };
};
// ADR-15 photo import. --no-import: status says disabled. MOCK_IMPORT_ERROR=413|415|429|503|504 forces that error. MOCK_IMPORT_ROWS=0 returns no rows.
const IMPORT = !process.argv.includes('--no-import');
const EMPTY = process.argv.includes('--empty');
const PASSWORD = process.argv.find((a) => a.startsWith('--password='))?.slice('--password='.length) || null;
const sessions = new Set();
let wrongTries = 0;
let lockedUntil = 0;
const sessionOf = (req) => /(?:^|;\s*)mock_session=([^;]+)/.exec(req.headers.cookie ?? '')?.[1];
// ADR-19 IGDB images. Candidates and images are placeholders drawn here, not IGDB artwork.
const IGDB_ENV = !process.argv.includes('--no-igdb');
let savedIgdb = null;
const igdbStatus = () => {
  const id = savedIgdb ?? (IGDB_ENV ? 'mockenvironmentclientidm3kd' : null);
  return { configured: !!id, source: savedIgdb ? 'saved' : id ? 'env' : 'none', hint: id ? id.slice(-4) : null };
};
const DIST = join(fileURLToPath(new URL('.', import.meta.url)), 'dist');
const STATUSES = ['owned', 'wishlist'];
const PROGRESS = ['unplayed', 'backlog', 'playing', 'on-hold', 'completed', 'completed-100', 'dropped', 'replaying'];
const SORTS = ['title', 'platform', 'status', 'progress', 'rating', 'releaseDate', 'createdAt', 'updatedAt'];

const CATALOG = [
  { rawgId: 3498, title: 'Grand Theft Auto V', releaseDate: '2013-09-17', platforms: ['PC', 'PS5', 'Xbox Series S/X', 'PS4'], genres: ['Action', 'Adventure'] },
  { rawgId: 22511, title: 'The Legend of Zelda: Breath of the Wild', releaseDate: '2017-03-03', platforms: ['Switch', 'Wii U'], genres: ['Action', 'Adventure', 'RPG'] },
  { rawgId: 3328, title: 'The Witcher 3: Wild Hunt', releaseDate: '2015-05-18', platforms: ['PC', 'PS4', 'PS5', 'Switch'], genres: ['Action', 'RPG'] },
  { rawgId: 58175, title: 'God of War', releaseDate: '2018-04-20', platforms: ['PS4', 'PC'], genres: ['Action'] },
  { rawgId: 4200, title: 'Portal 2', releaseDate: '2011-04-18', platforms: ['PC', 'PS3', 'Xbox 360'], genres: ['Puzzle', 'Shooter'] },
  { rawgId: 326243, title: 'Elden Ring', releaseDate: '2022-02-25', platforms: ['PC', 'PS5', 'Xbox Series S/X'], genres: ['Action', 'RPG'] },
  { rawgId: 422, title: 'Terraria', releaseDate: '2011-05-16', platforms: ['PC', 'Switch', 'iOS'], genres: ['Action', 'Indie', 'Platformer'] },
];

// Match the preview to the saved cover without contacting external services.
const scenes = ['lake', 'keep', 'orbit', 'dunes'];
const svgCover = title => landscape(['orbit', 'lake', 'keep', 'dunes', 'lake', 'orbit', 'keep'][CATALOG.findIndex(c => c.title === title)] ?? 'dunes');
const igdbArtwork = imageId => landscape(scenes[Number(imageId.at(-1)) % scenes.length] ?? 'lake');

const now = () => new Date().toISOString();
let nextId = 1;
const games = new Map();
const covers = new Map(); // filename -> { type, data: Buffer|string }
const MAX_UPLOAD = 5 * 1024 * 1024;

function addFromCatalog(entry, extra) {
  const id = nextId++;
  const art = extra.igdbImageId ? igdbArtwork(extra.igdbImageId) : svgCover(entry.title);
  covers.set(`${id}.svg`, { type: 'image/svg+xml', data: art });
  const g = {
    id, title: entry.title, platform: extra.platform, status: extra.status, progress: extra.progress ?? null,
    rating: extra.rating ?? null, notes: extra.notes ?? null, coverUrl: `/covers/${id}.svg`, coverSource: extra.igdbImageId ? 'igdb' : 'rawg',
    rawgId: entry.rawgId, releaseDate: entry.releaseDate, genres: entry.genres,
    description: `<p>${entry.title} is a game.</p><p>This is a <b>mock</b> description from RAWG &amp; friends.</p>`,
    createdAt: now(), updatedAt: now(),
  };
  games.set(id, g);
  return g;
}

if (!EMPTY) addFromCatalog(CATALOG[1], { platform: 'Switch', status: 'owned', progress: 'completed', rating: 10, notes: 'All shrines done' });
if (!EMPTY) addFromCatalog(CATALOG[2], { platform: 'PC', status: 'owned', progress: 'playing', rating: 9 });
if (!EMPTY) addFromCatalog(CATALOG[5], { platform: 'PS5', status: 'owned', rating: 7 });
for (const [title, platform, status, rating, progress = null] of EMPTY ? [] : [
  ['Hollow Knight', 'Switch', 'wishlist', null],
  ['Super Mario Odyssey', 'Switch', 'owned', 8, 'completed-100'],
  ['A Very Long Game Title That Should Wrap Nicely In The Grid Cards', 'PC', 'owned', 3],
]) {
  const id = nextId++;
  games.set(id, { id, title, platform, status, progress, rating, notes: null, coverUrl: null, coverSource: null, rawgId: null, releaseDate: null, genres: [], description: null, createdAt: now(), updatedAt: now() });
}


// Sample artwork stays in the mock server. Keep the long title without art for fallback checks.
if (!EMPTY) {
  for (const [title, platform, releaseDate, notes] of [
    ['Winter Summit', 'PS5', '2025-11-18', 'Look for the boxed edition.'],
    ['Solar Passage', 'Switch 2', '2030-04-04', null],
  ]) {
    const id = nextId++;
    games.set(id, { id, title, platform, status: 'wishlist', progress: null, rating: null, notes, coverUrl: null, coverSource: null, rawgId: null, releaseDate, genres: [], description: null, createdAt: now(), updatedAt: now() });
  }
  for (const [id, scene] of [[1,'lake'], [2,'keep'], [3,'orbit'], [5,'dunes'], [7,'lake'], [8,'orbit']]) {
    const game = games.get(id);
    covers.set(id+'.svg', { type:'image/svg+xml', data:landscape(scene) });
    game.coverUrl = '/covers/'+id+'.svg';
    if (game.rawgId) game.backdropUrl = game.coverUrl;
    if (!game.coverSource) game.coverSource = 'upload';
  }
}

// ---- ADR-16 consoles: same validation rules as backend/src/routes/consoles.ts (money in integer cents) ----
const CONDITIONS = ['new', 'like-new', 'good', 'worn', 'faulty'];
const consoles = new Map();
let nextConsoleId = 1;
const withCount = (c) => ({
  ...c,
  modelLabel: modelOf(c.model)?.label ?? null,
  photoModel: c.model ?? (c.edition ? suggestModel(c)?.model ?? null : null),
  gameCount: [...games.values()].filter((g) => g.platform === c.platform && g.status === 'owned').length,
});
function addConsole(c) {
  const id = nextConsoleId++;
  const t = now();
  consoles.set(id, { id, imageUrl: null, imageSource: null, photoUrl: null, edition: null, model: null, condition: null, purchaseDate: null, purchasePrice: null, estimatedValue: null, serialNumber: null, notes: null, accessories: [], createdAt: t, updatedAt: t, ...c });
}
if (!process.argv.includes('--no-consoles')) {
  // ADR-20 sample: three PS3 units, two GBC, two GBA SP (one needs a pick), a Switch OLED and a wished GBA SP.
  addConsole({ platform: 'PS3', edition: 'Fat 60GB', status: 'owned', condition: 'worn', purchaseDate: '2019-05-11', purchasePrice: 8000, estimatedValue: 9000, accessories: [{ name: 'Controller', quantity: 1 }] });
  addConsole({ platform: 'PS3', edition: 'Slim 120GB', status: 'owned', condition: 'good', purchaseDate: '2021-02-20', purchasePrice: 11000, estimatedValue: 13000, serialNumber: 'CF123456789' });
  addConsole({ platform: 'PS3', edition: '500GB', model: 'ps3-super-slim', status: 'owned', condition: 'like-new', estimatedValue: 17000 });
  addConsole({ platform: 'Game Boy Color', edition: 'Atomic Purple', status: 'owned', condition: 'good', estimatedValue: 8500 });
  addConsole({ platform: 'Game Boy Color', edition: 'Pokémon edition', model: 'gbc-original', status: 'owned', condition: 'worn', estimatedValue: 12000 });
  addConsole({ platform: 'Game Boy Advance', edition: 'SP Platinum', status: 'owned', condition: 'good', estimatedValue: 9000 });
  addConsole({ platform: 'Game Boy Advance', edition: 'AGS-101 NES Classic', status: 'owned', condition: 'like-new', estimatedValue: 14000 });
  addConsole({ platform: 'Game Boy Advance', edition: 'AGS-101', model: 'gba-sp-ags-101', status: 'wishlist', estimatedValue: 15000 });
  addConsole({ platform: 'PS5', edition: 'Slim · Disc edition', status: 'owned', condition: 'good', purchaseDate: '2024-03-15', purchasePrice: 44900, estimatedValue: 38000, serialNumber: 'S01-F4321 9874B', notes: 'Vertical stand in the box.', accessories: [{ name: 'Controller (DualSense)', quantity: 2 }, { name: 'HDMI cable', quantity: 1 }, { name: 'Original box', quantity: 1 }] });
  addConsole({ platform: 'Switch', edition: 'OLED · White', status: 'owned', condition: 'like-new', purchaseDate: '2022-10-02', purchasePrice: 34900, estimatedValue: 26000, serialNumber: 'XTW7 0012 3456 7', accessories: [{ name: 'Joy-Con pair', quantity: 2 }, { name: 'Dock', quantity: 1 }] });
  addConsole({ platform: 'Game Boy Advance', edition: 'SP', status: 'owned', condition: 'worn', purchasePrice: null, estimatedValue: 9000 });
  addConsole({ platform: 'Switch 2', edition: null, status: 'wishlist', estimatedValue: 46900, notes: 'When the bundle is in stock.' });
}
const isRealDay = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v) && new Date(v).toISOString().startsWith(v);
function validateConsole(b, partial) {
  if (!b || typeof b !== 'object' || Array.isArray(b)) return 'Invalid JSON body';
  const allowed = ['platform', 'edition', 'model', 'copyImageFrom', 'status', 'condition', 'purchaseDate', 'purchasePrice', 'estimatedValue', 'serialNumber', 'notes', 'accessories'];
  for (const k of Object.keys(b)) if (!allowed.includes(k)) return `body must NOT have additional properties (${k})`;
  if (!partial && (typeof b.platform !== 'string' || !b.platform.trim())) return 'body must have required property platform';
  if ('platform' in b && (typeof b.platform !== 'string' || !b.platform.trim() || b.platform.length > 60)) return 'body/platform is invalid';
  if (!partial && !['owned', 'wishlist'].includes(b.status)) return 'body must have required property status';
  if ('status' in b && !['owned', 'wishlist'].includes(b.status)) return 'body/status is invalid';
  if (b.model != null) {
    const m = modelOf(b.model);
    if (!m) return 'body/model is not a known console model';
    if (b.platform && m.platform !== b.platform) return `body/model does not belong to platform ${b.platform}`;
  }
  if (b.condition != null && !CONDITIONS.includes(b.condition)) return 'body/condition is invalid';
  for (const k of ['purchasePrice', 'estimatedValue']) if (b[k] != null && (!Number.isInteger(b[k]) || b[k] < 0 || b[k] > 100000000)) return `body/${k} must be integer euro cents`;
  if (b.purchaseDate != null && (typeof b.purchaseDate !== 'string' || !isRealDay(b.purchaseDate))) return 'body/purchaseDate must be a real calendar date (YYYY-MM-DD)';
  if (b.serialNumber != null && (typeof b.serialNumber !== 'string' || b.serialNumber.length > 60)) return 'body/serialNumber is too long';
  if (b.notes != null && (typeof b.notes !== 'string' || b.notes.length > 2000)) return 'body/notes is too long';
  if ('accessories' in b) {
    if (!Array.isArray(b.accessories) || b.accessories.length > 30) return 'body/accessories must have at most 30 items';
    for (const a of b.accessories) if (!a || typeof a.name !== 'string' || !a.name.trim() || a.name.length > 60 || !Number.isInteger(a.quantity) || a.quantity < 1 || a.quantity > 99) return 'body/accessories item is invalid';
  }
  return null;
}
async function handleConsoles(req, res, url, path) {
  const id = Number(path.split('/')[3]);
  if (path === '/api/consoles' && req.method === 'GET') {
    let items = [...consoles.values()];
    const status = url.searchParams.get('status');
    const platform = url.searchParams.get('platform');
    if (status) items = items.filter((c) => c.status === status);
    if (platform) items = items.filter((c) => c.platform === platform);
    items.sort((a, b) => a.platform.localeCompare(b.platform) || (a.edition ?? '').localeCompare(b.edition ?? '') || a.id - b.id);
    return send(res, 200, { items: items.map(withCount), total: items.length });
  }
  if (path === '/api/console-models' && req.method === 'GET') {
    const platforms = modelsByPlatform().map(({ platform, models }) => ({ platform, models: models.map(publicModel) }));
    return send(res, 200, { platforms });
  }
  if (path === '/api/consoles/model-suggestions' && req.method === 'GET') {
    return send(res, 200, [...consoles.values()].filter((c) => c.model == null).flatMap((c) => suggestModel(c) ?? []));
  }
  if (path === '/api/consoles' && req.method === 'POST') {
    const b = await readJson(req);
    const bad = validateConsole(b, false);
    if (bad) return err(res, 400, bad);
    const nid = nextConsoleId++;
    const t = now();
    const { copyImageFrom, ...fields } = b;
    const source = copyImageFrom ? consoles.get(copyImageFrom) : null;
    if (copyImageFrom && !source) return err(res, 404, 'Console to copy the image from not found');
    const c = { id: nid, imageUrl: null, imageSource: null, photoUrl: null, edition: null, model: null, condition: null, purchaseDate: null, purchasePrice: null, estimatedValue: null, serialNumber: null, notes: null, accessories: [], ...fields, platform: b.platform.trim(), createdAt: t, updatedAt: t };
    if (source?.imageUrl) Object.assign(c, { imageUrl: source.imageUrl, imageSource: source.imageSource });
    consoles.set(nid, c);
    return send(res, 201, withCount(c));
  }
  const c = Number.isInteger(id) ? consoles.get(id) : undefined;
  if (!c) return err(res, 404, 'Console not found');
  if (path === `/api/consoles/${id}/photo`) {
    let url = null;
    if (req.method === 'POST') {
      const up = await readUpload(req);
      if (up.error) return err(res, up.status, up.error);
      const kind = sniff(up.data);
      if (!kind) return err(res, 415, 'Image must be a JPG, PNG or WebP image');
      const name = `photo-${id}-${Date.now()}.${kind.ext}`;
      covers.set(name, { type: kind.type, data: up.data });
      url = '/covers/' + name;
    } else if (req.method !== 'DELETE') return err(res, 405, 'Method not allowed');
    if (c.photoUrl) covers.delete(c.photoUrl.slice('/covers/'.length));
    Object.assign(c, { photoUrl: url, updatedAt: now() });
    return send(res, 200, withCount(c));
  }
  if (req.method === 'GET') return send(res, 200, withCount(c));
  if (req.method === 'DELETE') {
    if (c.photoUrl) covers.delete(c.photoUrl.slice('/covers/'.length));
    consoles.delete(id);
    return send(res, 204);
  }
  if (req.method === 'PATCH') {
    const b = await readJson(req);
    const bad = validateConsole(b, true);
    if (bad) return err(res, 400, bad);
    const platform = b.platform ?? c.platform;
    const model = 'model' in b ? b.model : c.model;
    if (model && modelOf(model)?.platform !== platform) return err(res, 400, `body/model does not belong to platform ${platform}`);
    Object.assign(c, b, { updatedAt: now() });
    return send(res, 200, withCount(c));
  }
  return err(res, 405, 'Method not allowed');
}

const send = (res, status, body) => {
  if (body === undefined) { res.writeHead(status); return res.end(); }
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
};
const err = (res, status, error) => send(res, status, { error });

async function readJson(req) {
  let data = '';
  for await (const c of req) data += c;
  try { return data ? JSON.parse(data) : {}; } catch { return null; }
}

function validate(b, partial) {
  if (!b || typeof b !== 'object') return 'Invalid JSON body';
  if (!partial || 'title' in b) if (typeof b.title !== 'string' || !b.title.trim()) return 'title is required';
  if (!partial || 'platform' in b) if (typeof b.platform !== 'string' || !b.platform.trim()) return 'platform is required';
  if (!partial || 'status' in b) if (!STATUSES.includes(b.status)) return 'status is invalid';
  if (b.progress != null && (!PROGRESS.includes(b.progress) || b.status === 'wishlist')) return 'progress is invalid';
  if (b.releaseDate != null && b.releaseDate !== '' && (typeof b.releaseDate !== 'string' || !isRealDate(b.releaseDate))) return 'releaseDate must be YYYY-MM-DD';
  if ('genres' in b && !Array.isArray(b.genres)) return 'genres must be an array';
  if (b.rating != null && (!Number.isInteger(b.rating) || b.rating < 1 || b.rating > 10)) return 'rating must be 1-10';
  return null;
}

function normDate(v) {
  if (v == null || v === '') return null;
  return v;
}
function normGenres(v) {
  const seen = new Set(), out = [];
  for (const x of Array.isArray(v) ? v : []) {
    const t = String(x).trim();
    if (t && !seen.has(t.toLowerCase())) { seen.add(t.toLowerCase()); out.push(t); }
  }
  return out;
}
const isRealDate = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().startsWith(v);

// Detect type from magic bytes (never trust filename / MIME), as the real backend does.
function sniff(buf) {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return { type: 'image/jpeg', ext: 'jpg' };
  if (buf.length >= 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { type: 'image/png', ext: 'png' };
  if (buf.length >= 12 && buf.subarray(0, 4).toString() === 'RIFF' && buf.subarray(8, 12).toString() === 'WEBP') return { type: 'image/webp', ext: 'webp' };
  return null;
}

// Minimal multipart reader: returns the bytes of the part named "file", or null.
async function readUpload(req) {
  const m = /boundary=(?:"([^"]+)"|([^;]+))/.exec(req.headers['content-type'] ?? '');
  if (!m) return { status: 400, error: 'Expected multipart/form-data' };
  const chunks = [];
  let size = 0;
  for await (const c of req) {
    size += c.length;
    if (size > MAX_UPLOAD + 64 * 1024) return { status: 413, error: 'File too large (max 5 MiB)' };
    chunks.push(c);
  }
  const body = Buffer.concat(chunks);
  const delim = Buffer.from(`--${m[1] ?? m[2]}`);
  let pos = body.indexOf(delim);
  while (pos !== -1) {
    const start = pos + delim.length;
    const next = body.indexOf(delim, start);
    if (next === -1) break;
    const part = body.subarray(start + 2, next - 2); // strip CRLF around the part
    const headEnd = part.indexOf('\r\n\r\n');
    if (headEnd !== -1 && /name="file"/.test(part.subarray(0, headEnd).toString('latin1'))) {
      const data = part.subarray(headEnd + 4);
      if (data.length > MAX_UPLOAD) return { status: 413, error: 'File too large (max 5 MiB)' };
      return { data };
    }
    pos = next;
  }
  return { status: 400, error: 'No file uploaded' };
}

function dropCover(g) {
  if (g.coverUrl) covers.delete(g.coverUrl.slice('/covers/'.length));
  g.coverUrl = null;
  g.coverSource = null;
}

// Logos like IGDB's: a 720 px square with wide transparent margins, in dark, white or coloured ink.
const logoSvg = (imageId) => {
  const ink = imageId.includes('white') ? '#ffffff' : imageId.includes('red') ? '#e4002b' : '#111216';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="720" height="720" viewBox="0 0 720 720"><path fill="${ink}" d="M140 440 250 280h76L216 440zm111 0 110-160h76L327 440zm110 0 55-80 55 80zm110-160 110 160h-76l-72-105z"/></svg>`;
};
const dataSvg = (svg) => `data:image/svg+xml,${encodeURIComponent(svg)}`;
const hueOf = (s) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);
const coverResults = (q) =>
  ['', ' II', ' Remastered', ' Deluxe Edition', ' Origins', ' Collection'].map((suffix, i) => ({
    igdbId: 100 + i, title: `${q}${suffix}`, year: 2015 + i, platforms: ['PS4', 'PS5', 'Switch', 'PC'].slice(0, 1 + (i % 4)),
    imageId: `${i === 5 ? 'broken' : 'co'}${hueOf(q)}x${i}`, previewUrl: dataSvg(igdbArtwork(String(i))),
  }));
const logoResults = (name, model = null) => {
  const wanted = modelOf(model)?.igdbVersion ?? null;
  const out = [[null, 'dark'], ['Slim', 'white'], ['Pro', 'red'], ...(wanted ? [[wanted, 'dark']] : [])].map(([version, ink], i) => {
    const imageId = `pl${ink}${hueOf(name)}x${i}`;
    return { igdbPlatformId: 48, name, version, imageId, previewUrl: dataSvg(logoSvg(imageId)), matchesModel: !!wanted && version === wanted };
  });
  return out.sort((a, b) => Number(b.matchesModel) - Number(a.matchesModel));
};
const noIgdbPlatform = (p) => ['Emulation', 'Hack'].includes(p);

async function handleIgdb(req, res, url, path) {
  if (path === '/api/settings/igdb') {
    if (req.method === 'PUT') {
      const b = await readJson(req);
      const id = String(b?.clientId ?? '').trim();
      const secret = String(b?.clientSecret ?? '').trim();
      if (![id, secret].every((v) => /^[A-Za-z0-9]{20,64}$/.test(v))) return err(res, 400, 'Invalid credentials');
      await delay(1200);
      if (id.startsWith('0000')) return err(res, 400, 'Twitch rejected these credentials');
      if (id.startsWith('9999')) return err(res, 502, 'Cannot reach Twitch');
      savedIgdb = id;
    } else if (req.method === 'DELETE') savedIgdb = null;
    return send(res, 200, igdbStatus());
  }
  const image = path.match(/^\/api\/consoles\/(\d+)\/image$/);
  if (image && req.method === 'DELETE') {
    const c = consoles.get(Number(image[1]));
    if (!c) return err(res, 404, 'Console not found');
    c.imageUrl = null;
    c.imageSource = null;
    return send(res, 200, withCount(c));
  }
  if (!igdbStatus().configured) return err(res, 503, 'IGDB is not configured');
  if (path === '/api/igdb/games') {
    const q = (url.searchParams.get('q') ?? '').trim();
    await delay(500);
    if (/^down/i.test(q)) return err(res, 502, 'IGDB is not responding');
    if (/^busy/i.test(q)) return err(res, 429, 'Too many requests');
    return send(res, 200, { results: /^zzz/i.test(q) ? [] : coverResults(q) });
  }
  if (path === '/api/igdb/platform-logos') {
    const q = url.searchParams.get('q') ?? '';
    const platform = url.searchParams.get('platform') ?? '';
    await delay(400);
    return send(res, 200, { results: /^zzz/i.test(q) || (!q && platform === 'Switch 2') ? [] : logoResults(q || platform, url.searchParams.get('model')) });
  }
  const m = path.match(/^\/api\/(games|consoles)\/(\d+)\/(igdb-suggestion|igdb-cover|igdb-logo)$/);
  if (!m) return err(res, 404, 'Not found');
  const isGame = m[1] === 'games';
  const item = (isGame ? games : consoles).get(Number(m[2]));
  if (!item) return err(res, 404, isGame ? 'Game not found' : 'Console not found');
  if (m[3] === 'igdb-suggestion') {
    await delay(600);
    if (!isGame) {
      if (item.platform === 'Switch 2') return send(res, 200, { candidates: [], confident: false });
      return send(res, 200, { candidates: logoResults(item.platform, item.model), confident: item.platform !== 'Game Boy Advance' });
    }
    if (item.title.startsWith('A Very Long')) return err(res, 504, 'IGDB timed out');
    if (noIgdbPlatform(item.platform)) return send(res, 200, { candidates: [], confident: false });
    return send(res, 200, { candidates: coverResults(item.title).slice(0, 3), confident: !/Mario/.test(item.title) });
  }
  const b = await readJson(req);
  if (!/^[a-z0-9]{1,64}$/.test(b?.imageId ?? '')) return err(res, 400, 'Bad imageId');
  const has = isGame ? item.coverUrl : item.imageUrl;
  if (b.onlyIfEmpty && has) return err(res, 409, 'An image is already set');
  await delay(700);
  if (b.imageId.startsWith('broken')) return err(res, 502, 'Image download failed');
  const name = `${isGame ? '' : 'console-'}${item.id}-${Date.now()}.svg`;
  covers.set(name, { type: 'image/svg+xml', data: isGame ? igdbArtwork(b.imageId) : logoSvg(b.imageId) });
  if (isGame) Object.assign(item, { coverUrl: `/covers/${name}`, coverSource: 'igdb' });
  else Object.assign(item, { imageUrl: `/covers/${name}`, imageSource: 'igdb' });
  item.updatedAt = now();
  return send(res, 200, isGame ? item : withCount(item));
}

const delay = (ms) => new Promise((r) => setTimeout(r, ms));

const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const path = url.pathname;
  const m = path.match(/^\/api\/games\/(\d+)(\/refresh-metadata|\/cover|\/photos\/(front|back|contents))?$/);
  // Simulate API latency without making the worker wait on every static asset.
  if (path.startsWith('/api/') || path.startsWith('/covers/')) await delay(150);

  const identity = {protocol:20,authenticated:true,contextId:sessionOf(req)||'demo',collectionId:'demo',
    csrfToken:'mock-only',validation:false,user:{id:'demo',name:'Demo',role:'admin'}};
  if (path === '/api/session') return send(res, 200, !PASSWORD || sessions.has(sessionOf(req)) ? identity : {protocol:20,authenticated:false});
  // ADR-14. MOCK_UPDATE=1 simulates a newer release; MOCK_VERSION_FAIL=1 makes the endpoint fail.
  if (path === '/api/version' && !(PASSWORD && !sessions.has(sessionOf(req)))) {
    if (process.env.MOCK_VERSION_FAIL) return send(res, 500, { error: 'Internal error' });
    const upd = !!process.env.MOCK_UPDATE;
    return send(res, 200, {
      version: '0.3.0',
      updateCheck: upd,
      latest: upd ? '0.3.1' : null,
      url: upd ? 'https://github.com/romlugas/games-collection/releases/tag/v0.3.1' : null,
      updateAvailable: upd,
    });
  }
  if (path === '/api/login' && req.method === 'POST' && PASSWORD) {
    if (Date.now() < lockedUntil) {
      res.writeHead(429, { 'Content-Type': 'application/json', 'Retry-After': String(Math.ceil((lockedUntil - Date.now()) / 1000)) });
      return res.end(JSON.stringify({ error: 'Too many attempts' }));
    }
    const b = await readJson(req);
    if (b?.login!=='demo' || b?.password !== PASSWORD) {
      if (++wrongTries >= 5) { wrongTries = 0; lockedUntil = Date.now() + 30_000; }
      return err(res, 401, 'Wrong password');
    }
    wrongTries = 0;
    const id = Math.random().toString(36).slice(2);
    sessions.add(id);
    res.setHeader('Set-Cookie',`mock_session=${id}; Path=/; HttpOnly; SameSite=Strict`);
    return send(res,200,{...identity,contextId:id});
  }
  if (path === '/api/admin/users' && (!PASSWORD || sessions.has(sessionOf(req)))) return send(res,200,{users:[identity.user],invitations:[]});
  if (path === '/api/logout' && req.method === 'POST') {
    sessions.delete(sessionOf(req));
    res.writeHead(204, { 'Set-Cookie': 'mock_session=; Path=/; Max-Age=0' });
    return res.end();
  }
  if (PASSWORD && (path.startsWith('/api/') && path !== '/api/health' || path.startsWith('/covers/')) && !sessions.has(sessionOf(req))) {
    return err(res, 401, 'Unauthorized');
  }

  if (path === '/api/health') return send(res, 200, { ok: true, metadataEnabled: rawgStatus().configured, igdbEnabled: igdbStatus().configured });
  // The offline download reads these even when Steam has never been configured.
  if (req.method === 'GET' && path === '/api/virtual/stats') {
    const from = Number(url.searchParams.get('from'));
    const to = Number(url.searchParams.get('to'));
    return send(res, 200, {
      stores: [], totals: { owned: 0, minutes: null, known: 0, completed: 0, unplayed: 0 },
      covers: [], byStatus: [], byPlaytime: [], mostPlayed: [], byGenre: [], byRating: [], bestRated: null,
      activity: { from, to, firstReading: null, intervals: [], ranking: [], library: { since: null, points: [] } },
    });
  }
  if (req.method === 'GET' && (path === '/api/virtual/library' || path === '/api/steam/settings')) {
    const settings = { configured: false, steamId: '', free: 0, hours: 0, lastSuccess: null };
    return send(res, 200, path === '/api/steam/settings' ? settings :
      { ...settings, games: [], exclusions: [], history: [], igdb: false });
  }
  if (path === '/api/settings/igdb' || path.startsWith('/api/igdb/') || /\/(igdb-suggestion|igdb-cover|igdb-logo|image)$/.test(path)) return handleIgdb(req, res, url, path);
  if (path === '/api/settings/rawg') {
    if (req.method === 'PUT') {
      const key = String((await readJson(req))?.key ?? '').trim();
      if (!/^[A-Za-z0-9]{16,64}$/.test(key)) return err(res, 400, 'That does not look like a RAWG API key');
      await new Promise((r) => setTimeout(r, 1500));
      if (key.startsWith('bad')) return err(res, 400, 'RAWG rejected this key');
      if (key.startsWith('down')) return err(res, 502, 'Cannot reach RAWG');
      savedKey = key;
    } else if (req.method === 'DELETE') savedKey = null;
    return send(res, 200, rawgStatus());
  }
  if (path === '/api/platforms') return send(res, 200, [...new Set([...games.values()].map((g) => g.platform))].sort());

  if (path === '/api/import/status') return send(res, 200, { enabled: IMPORT });
  if (path === '/api/import/photo' && req.method === 'POST') {
    if (!IMPORT) return err(res, 503, 'Photo import is off');
    for await (const _ of req) { /* discard the photo: the real server keeps it in memory only */ }
    const forced = Number(process.env.MOCK_IMPORT_ERROR);
    await new Promise((r) => setTimeout(r, forced ? 300 : 2500));
    if (forced === 429) { res.setHeader('Retry-After', '10'); return err(res, 429, 'Another analysis is running'); }
    if (forced) return err(res, forced, 'Mock import error');
    if (process.env.MOCK_IMPORT_ROWS === '0') return send(res, 200, { candidates: [] });
    const hints = ['PS4', 'PlayStation 4', null, 'Switch', 'PS4'];
    const candidates = CATALOG.slice(0, 5).map((c, i) => ({
      id: i + 1,
      detectedText: c.title.toUpperCase(),
      confidence: 0.9 - i * 0.1,
      platformHint: hints[i] ?? null,
      preselected: i !== 3,
      matches: [c, ...CATALOG.filter((x) => x !== c && x.title[0] === c.title[0])].slice(0, 3).map((x, k) => ({
        rawgId: x.rawgId, title: x.title, releaseDate: x.releaseDate, platforms: x.platforms,
        coverUrl: k === 1 ? null : `data:image/svg+xml,${encodeURIComponent(svgCover(x.title))}`,
      })),
    }));
    candidates.push({ id: 6, detectedText: 'FLPLAYERS', confidence: 0.3, platformHint: null, preselected: false, matches: [] });
    return send(res, 200, { candidates });
  }

  if (path === '/api/metadata/search') {
    if (!rawgStatus().configured) return err(res, 503, 'Metadata lookup disabled');
    const q = (url.searchParams.get('q') ?? '').toLowerCase();
    const results = CATALOG.filter((c) => c.title.toLowerCase().includes(q)).map((c, i) => ({
      rawgId: c.rawgId, title: c.title, releaseDate: c.releaseDate, platforms: c.platforms,
      coverUrl: i % 3 === 2 ? null : `data:image/svg+xml,${encodeURIComponent(svgCover(c.title))}`,
    }));
    return send(res, 200, { results });
  }

  // ADR-17: preview of one RAWG game, then link a game to it.
  const rg = path.match(/^\/api\/metadata\/games\/(\d+)$/);
  if (rg) {
    if (!rawgStatus().configured) return err(res, 503, 'Metadata lookup disabled');
    const c = CATALOG.find((x) => x.rawgId === Number(rg[1]));
    if (!c) return err(res, 404, `RAWG game ${rg[1]} not found`);
    return send(res, 200, { rawgId: c.rawgId, title: c.title, releaseDate: c.releaseDate, genres: c.genres ?? ['Action'], description: c.description ?? `${c.title} from the mock RAWG catalogue.`, coverUrl: `data:image/svg+xml,${encodeURIComponent(svgCover(c.title))}` });
  }
  const lk = path.match(/^\/api\/games\/(\d+)\/rawg-link$/);
  if (lk && req.method === 'POST') {
    if (!rawgStatus().configured) return err(res, 503, 'Metadata lookup disabled');
    const g = games.get(Number(lk[1]));
    const b = await readJson(req);
    const c = CATALOG.find((x) => x.rawgId === b?.rawgId);
    if (!g) return err(res, 404, 'Game not found');
    if (!c) return err(res, 404, `RAWG game ${b?.rawgId} not found`);
    g.rawgId = c.rawgId;
    if (b.keepTitle !== true) g.title = c.title;
    g.releaseDate = c.releaseDate;
    g.genres = c.genres ?? ['Action'];
    g.description = c.description ?? `${c.title} from the mock RAWG catalogue.`;
    if (g.coverSource !== 'upload' && g.coverSource !== 'igdb') {
      g.coverUrl = `data:image/svg+xml,${encodeURIComponent(svgCover(c.title))}`;
      g.coverSource = 'rawg';
    }
    g.updatedAt = new Date().toISOString();
    return send(res, 200, g);
  }

  // ADR-16 consoles (--no-consoles: start with none, to see the empty states).
  if (path === '/api/consoles' || path === '/api/console-models' || path.startsWith('/api/consoles/')) return handleConsoles(req, res, url, path);

  if (path === '/api/games' && req.method === 'GET') {
    const p = url.searchParams;
    const q = (p.get('q') ?? '').toLowerCase();
    const progress = (p.get('progress') ?? '').split(',').filter(Boolean);
    const statuses = (p.get('status') ?? '').split(',').filter(Boolean);
    const genres = (p.get('genre') ?? '').toLowerCase().split(',').map((x) => x.trim()).filter(Boolean);
    const minRating = p.get('minRating') ? Number(p.get('minRating')) : null;
    const sort = SORTS.includes(p.get('sort')) ? p.get('sort') : 'title';
    const dir = p.get('order') === 'desc' ? -1 : 1;
    const items = [...games.values()]
      .filter((g) => !q || g.title.toLowerCase().includes(q) || (g.notes ?? '').toLowerCase().includes(q))
      .filter((g) => !p.get('platform') || g.platform === p.get('platform'))
      .filter((g) => !progress.length || (g.status === 'owned' && progress.includes(g.progress ?? 'unset')))
      .filter((g) => !statuses.length || statuses.includes(g.status))
      .filter((g) => !genres.length || g.genres.some((x) => genres.includes(x.toLowerCase())))
      .filter((g) => minRating == null || (g.rating ?? 0) >= minRating)
      .sort((a, b) => {
        const x = a[sort], y = b[sort];
        if (x == null && y == null) return 0;
        if (x == null) return 1;
        if (y == null) return -1;
        return (typeof x === 'number' ? x - y : String(x).localeCompare(String(y))) * dir;
      });
    return send(res, 200, { items, total: items.length });
  }

  if (path === '/api/games' && req.method === 'POST') {
    const b = await readJson(req);
    const e = validate(b, false);
    if (e) return err(res, 400, e);
    if (b.igdbImageId !== undefined) {
      if (!b.rawgId || !/^[a-z0-9]{1,64}$/.test(b.igdbImageId)) return err(res, 400, 'Bad IGDB cover');
      if (!igdbStatus().configured) return err(res, 503, 'IGDB is not configured');
      if (b.igdbImageId.startsWith('broken')) return err(res, 502, 'Image download failed');
    }
    if (b.rawgId != null) {
      const entry = CATALOG.find((c) => c.rawgId === b.rawgId);
      if (!entry) return err(res, 400, 'Unknown rawgId');
      const g = addFromCatalog({ ...entry, title: b.title }, b);
      return send(res, 201, g);
    }
    const id = nextId++;
    const g = { id, title: b.title.trim(), platform: b.platform.trim(), status: b.status, progress: b.progress ?? null, rating: b.rating ?? null, notes: b.notes ?? null, coverUrl: null, coverSource: null, rawgId: null, releaseDate: normDate(b.releaseDate), genres: normGenres(b.genres), description: null, createdAt: now(), updatedAt: now() };
    games.set(id, g);
    return send(res, 201, g);
  }

  if (m) {
    const g = games.get(Number(m[1]));
    if (!g) return err(res, 404, 'Game not found');
    if (m[3] && ['POST', 'DELETE'].includes(req.method)) {
      const slot = m[3];
      g.photos ??= {};
      const old = g.photos[slot];
      if (req.method === 'POST') {
        const up = await readUpload(req);
        if (up.error) return err(res, up.status, up.error);
        const kind = sniff(up.data);
        if (!kind) return err(res, 415, 'Choose a JPG, PNG or WebP image');
        const name = `copy-${g.id}-${slot}-${Date.now()}.${kind.ext}`;
        covers.set(name, { type: kind.type, data: up.data });
        g.photos[slot] = '/covers/' + name;
      } else delete g.photos[slot];
      if (old) covers.delete(old.slice(8));
      g.updatedAt = now();
      return send(res, 200, g);
    }
    if (m[2] === '/cover') {
      if (req.method === 'POST') {
        const up = await readUpload(req);
        if (up.error) return err(res, up.status, up.error);
        const kind = sniff(up.data);
        if (!kind) return err(res, 415, 'Cover must be a JPG, PNG or WebP image');
        const old = g.coverUrl;
        const name = `${g.id}-${Date.now()}.${kind.ext}`;
        covers.set(name, { type: kind.type, data: up.data });
        if (old) covers.delete(old.slice('/covers/'.length));
        g.coverUrl = `/covers/${name}`;
        g.coverSource = 'upload';
        g.updatedAt = now();
        return send(res, 200, g);
      }
      if (req.method === 'DELETE') {
        dropCover(g);
        g.updatedAt = now();
        return send(res, 200, g);
      }
    }
    if (m[2] && req.method === 'POST') {
      if (!rawgStatus().configured) return err(res, 503, 'Metadata lookup disabled');
      if (g.rawgId == null) return err(res, 400, 'Game has no rawgId');
      g.description = `${g.description ?? ''}<p>Refreshed at ${now()}.</p>`;
      if (g.coverSource !== 'upload' && !g.coverUrl) { g.coverUrl = `/covers/${g.id}.svg`; g.coverSource = 'rawg'; covers.set(`${g.id}.svg`, { type: 'image/svg+xml', data: svgCover(g.title) }); }
      g.updatedAt = now();
      return send(res, 200, g);
    }
    if (req.method === 'GET') return send(res, 200, g);
    if (req.method === 'PATCH') {
      const b = await readJson(req);
      const e = validate({ status: g.status, ...b }, true);
      if (e) return err(res, 400, e);
      for (const k of ['title', 'platform', 'status', 'progress', 'rating', 'notes', 'copyDetails', 'playthrough', 'favorite']) if (k in b) g[k] = b[k];
      if (g.status === 'wishlist') g.progress = null;
      if ('releaseDate' in b) g.releaseDate = normDate(b.releaseDate);
      if ('genres' in b) g.genres = normGenres(b.genres);
      g.updatedAt = now();
      return send(res, 200, g);
    }
    if (req.method === 'DELETE') {
      dropCover(g);
      for (const url of Object.values(g.photos ?? {})) covers.delete(url.slice(8));
      games.delete(g.id);
      return send(res, 204);
    }
  }

  if (path.startsWith('/api/')) return err(res, 404, 'Not found');

  if (path.startsWith('/covers/')) {
    const c = covers.get(path.slice(8));
    if (!c) return err(res, 404, 'Not found');
    res.writeHead(200, { 'Content-Type': c.type });
    return res.end(c.data);
  }

  // Static SPA from ./dist with index.html fallback.
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
  const file = normalize(join(DIST, path === '/' ? 'index.html' : path));
  try {
    if (!file.startsWith(DIST)) throw new Error();
    const data = await readFile(file);
    res.writeHead(200, { 'Content-Type': types[extname(file)] ?? 'application/octet-stream' });
    res.end(data);
  } catch {
    try {
      const index = await readFile(join(DIST, 'index.html'));
      res.writeHead(200, { 'Content-Type': 'text/html' });
      res.end(index);
    } catch {
      err(res, 404, 'Run npm run build first');
    }
  }
});

server.listen(PORT, process.env.MOCK_HOST, () => console.log(`Mock API on http://${process.env.MOCK_HOST || 'localhost'}:${PORT} (metadata ${METADATA ? 'enabled' : 'disabled'})`));
