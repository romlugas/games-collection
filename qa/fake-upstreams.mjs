// Preloaded into the app under test (NODE_OPTIONS=--import=...): RAWG and the ocr service are
// answered in-process. Every other outbound call is refused, so no request leaves the machine.
const real = globalThis.fetch;
const names = [
  "The Legend of Zelda: Tears of the Kingdom - Collector's Edition With A Very Long Subtitle That Goes On And On",
  'Supercalifragilisticexpialidociousextraordinarilyunbreakabletitlewithoutanyspaceatall',
  'WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW', 'Zelda II', 'Elden Ring', 'Portal 2', 'Hades', 'Celeste', 'Hollow Knight', 'Super Mario Odyssey'];
const platforms = ['Nintendo Switch', 'PlayStation 5', 'PlayStation 4', 'Xbox Series S/X', 'PC', 'Wii U'].map((name) => ({ platform: { name } }));
const games = names.map((name, i) => ({ id: 100 + i, name, released: '2017-03-03', background_image: null, platforms, genres: [{ name: 'Action' }] }));
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
const json = (body) => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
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
    // Details always carry a cover, so a metadata refresh has something it could overwrite with.
    if (id) return json({ ...(games.find((g) => g.id === Number(id)) ?? games[0]), background_image: 'https://media.rawg.io/media/qa.png', description: 'fake' });
    return json({ results: url.searchParams.get('search')?.startsWith('nomatch') ? [] : games });
  }
  if (url.hostname === 'media.rawg.io') return new Response(PNG, { status: 200, headers: { 'content-type': 'image/png' } });
  if (url.hostname === '127.0.0.1' || url.hostname === 'localhost') return real(input, init);
  throw new Error('QA: outbound call blocked: ' + url.hostname);
};
