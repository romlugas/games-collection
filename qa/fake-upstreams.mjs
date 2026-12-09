// Preloaded into the app under test (NODE_OPTIONS=--import=...): RAWG, Twitch, IGDB and the ocr
// service are answered in-process. Every other outbound call is refused, so no request leaves the machine.
import { crc32, deflateSync } from 'node:zlib';
const real = globalThis.fetch;
const names = [
  "The Legend of Zelda: Tears of the Kingdom - Collector's Edition With A Very Long Subtitle That Goes On And On",
  'Supercalifragilisticexpialidociousextraordinarilyunbreakabletitlewithoutanyspaceatall',
  'WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW', 'Zelda II', 'Elden Ring', 'Portal 2', 'Hades', 'Celeste', 'Hollow Knight', 'Super Mario Odyssey'];
const platforms = ['Nintendo Switch', 'PlayStation 5', 'PlayStation 4', 'Xbox Series S/X', 'PC', 'Wii U'].map((name) => ({ platform: { name } }));
const games = names.map((name, i) => ({ id: 100 + i, name, released: '2017-03-03', background_image: null, platforms, genres: [{ name: 'Action' }] }));
// Platform names as RAWG spells them (ADR-21), served only for a search that starts with `qaplat` (checks/platforms.mjs):
// one listed hit per result, except the last, which has two.
const rawgPlatforms = (...names) => names.map((name) => ({ platform: { name } }));
const platformGames = [
  ['QA Platform Genesis', ['Genesis']], ['QA Platform Saturn', ['SEGA Saturn']], ['QA Platform Series', ['Xbox Series S/X']],
  ['QA Platform Two Xbox', ['Xbox 360', 'Xbox Series S/X']],
].map(([name, list], i) => ({ id: 200 + i, name, released: '2001-01-01', background_image: null, platforms: rawgPlatforms(...list), genres: [{ name: 'Action' }] }));
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
const json = (body) => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });

// ---- fake IGDB images. Logos are square PNGs with wide transparent margins, as IGDB serves them.
function logoPng(ink) {
  const size = 200;
  const rows = Buffer.alloc(size * (size * 4 + 1)); // filter byte 0, then RGBA, transparent
  for (let y = 70; y < 130; y++) for (let x = 40; x < 160; x++) rows.set([ink, ink, ink, 255], y * (size * 4 + 1) + 1 + x * 4);
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    out.writeUInt32BE(crc32(body), body.length + 4);
    return out;
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(size, 0);
  head.writeUInt32BE(size, 4);
  head.set([8, 6, 0, 0, 0], 8); // 8 bits, RGBA
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))]);
}
const DARK_LOGO = logoPng(20);
const WHITE_LOGO = logoPng(250);
const JPEG = Buffer.from('/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=', 'base64');
const image = (data, type) => new Response(data, { status: 200, headers: { 'content-type': type } });
const status = (code) => new Response('{}', { status: code, headers: { 'content-type': 'application/json' } });

// ---- fake IGDB answers. The searched text decides the case (checks/igdb.mjs):
//   nomatch: nothing; igdbdown: always HTTP 500; flaky: the first search of that text fails;
//   twin: two equally good covers (uncertain); brokenimg: a sure match whose image cannot be downloaded;
//   elsewhere: nothing on the platform, one cover on another one. Anything else: one sure match and a distant one.
const seen = new Map();
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 40);
function igdbGames(query) {
  const text = /search "([^"]*)"/.exec(query)?.[1] ?? '';
  const wanted = /platforms = \((\d+)\)/.exec(query)?.[1];
  const key = text.toLowerCase();
  if (key.includes('igdbdown')) return status(500);
  if (key.includes('flaky')) {
    seen.set(key, (seen.get(key) ?? 0) + 1);
    if (seen.get(key) === 1) return status(500);
  }
  if (key.includes('nomatch') || (key.includes('elsewhere') && wanted)) return json([]);
  const platform = Number(wanted ?? 6);
  const game = (id, name, imageId) => ({ id, name, first_release_date: 1488499200, platforms: [{ id: platform, abbreviation: `P${platform}` }], cover: { image_id: imageId } });
  if (key.includes('brokenimg') || key.includes('elsewhere')) return json([game(1, text, key.includes('brokenimg') ? 'brokenimg' : `co${slug(text)}a`)]);
  if (key.includes('twin')) return json([game(1, text, `co${slug(text)}a`), game(2, text, `co${slug(text)}b`)]);
  return json([game(1, text, `co${slug(text)}a`), game(2, `${text} and the Forgotten Realm of the Seven Distant Kingdoms`, `co${slug(text)}z`)]);
}
function igdbPlatforms(query) {
  const id = /where id = (\d+)/.exec(query)?.[1];
  const name = /name ~ \*"([^"]*)"\*/.exec(query)?.[1];
  if (name?.toLowerCase().includes('nomatch')) return json([]);
  const n = Number(id ?? 900);
  return json([{ id: n, name: name ?? `Fake Platform ${n}`, platform_logo: { image_id: `logodark${n}` }, versions: [{ name: 'White Edition', platform_logo: { image_id: `logowhite${n}` } }] }]);
}

globalThis.fetch = async (input, init) => {
  const url = new URL(typeof input === 'string' ? input : (input.url ?? String(input)));
  if (url.hostname === 'fake-ocr.invalid') {
    if (url.pathname === '/health') return json({ ok: true });
    return json({ candidates: names.map((text, i) => ({ text, confidence: i === 4 ? 0.3 : 0.9, platformHint: 'Switch' })) });
  }
  if (url.hostname === 'api.rawg.io') {
    // Any key is accepted, except fake keys that contain one of these words (checks/settings.mjs).
    const key = url.searchParams.get('key') ?? '';
    if (key.includes('rejected')) return new Response('{}', { status: 401, headers: { 'content-type': 'application/json' } });
    if (key.includes('unreachable')) throw new Error('QA: RAWG unreachable');
    if (key.includes('slowkey')) await new Promise((r) => setTimeout(r, 2500));
    const id = /\/games\/(\d+)/.exec(url.pathname)?.[1];
    if (id && Number(id) >= 200 && Number(id) < 300) return json({ ...platformGames[Number(id) - 200], background_image: 'https://media.rawg.io/media/qa.png', description: 'fake' });
    if (!id && url.searchParams.get('search')?.toLowerCase().startsWith('qaplat')) return json({ results: platformGames });
    // Details always carry a cover, so a metadata refresh has something it could overwrite with.
    if (id) return json({ ...(games.find((g) => g.id === Number(id)) ?? games[0]), background_image: 'https://media.rawg.io/media/qa.png', description: 'fake' });
    return json({ results: url.searchParams.get('search')?.startsWith('nomatch') ? [] : games });
  }
  if (url.hostname === 'media.rawg.io') return new Response(PNG, { status: 200, headers: { 'content-type': 'image/png' } });
  // Fake Twitch credentials: any pair is accepted, except one that contains `rejected` (403) or
  // `unreachable` (network error).
  if (url.hostname === 'id.twitch.tv') {
    const pair = `${url.searchParams.get('client_id')}${url.searchParams.get('client_secret')}`;
    if (pair.includes('rejected')) return status(403);
    if (pair.includes('unreachable')) throw new Error('QA: Twitch unreachable');
    return json({ access_token: 'fake-qa-token', expires_in: 3600 });
  }
  if (url.hostname === 'api.igdb.com') {
    if (new Headers(init?.headers).get('authorization') !== 'Bearer fake-qa-token') return status(401);
    if (url.pathname === '/v4/games') return igdbGames(String(init.body));
    if (url.pathname === '/v4/platforms') return igdbPlatforms(String(init.body));
    return status(404);
  }
  if (url.hostname === 'images.igdb.com') {
    const [, size, id, ext] = /\/upload\/(t_\w+)\/([a-z0-9]+)\.(jpg|png)$/.exec(url.pathname) ?? [];
    if (!size || id === 'brokenimg') return status(404);
    if (ext === 'jpg') return image(JPEG, 'image/jpeg');
    return image(id.startsWith('logowhite') ? WHITE_LOGO : DARK_LOGO, 'image/png');
  }
  if (url.hostname === '127.0.0.1' || url.hostname === 'localhost') return real(input, init);
  throw new Error('QA: outbound call blocked: ' + url.hostname);
};
