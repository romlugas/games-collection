// QA preload: fake RAWG and fake ocr answered in-process. No call leaves the machine.
const real = globalThis.fetch;
const names = [
  'The Legend of Zelda: Tears of the Kingdom - Collector\'s Edition With A Very Long Subtitle That Goes On And On',
  'Supercalifragilisticexpialidociousextraordinarilyunbreakabletitlewithoutanyspaceatall',
  'WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW', 'Zelda II', 'Elden Ring', 'Portal 2', 'Hades', 'Celeste', 'Hollow Knight', 'Super Mario Odyssey'];
const platforms = ['Nintendo Switch', 'PlayStation 5', 'PlayStation 4', 'Xbox Series S/X', 'PC', 'Wii U'].map((name) => ({ platform: { name } }));
const games = names.map((name, i) => ({ id: 100 + i, name, released: '2017-03-03', background_image: null, platforms, genres: [{ name: 'Action' }] }));
const json = (b) => new Response(JSON.stringify(b), { status: 200, headers: { 'content-type': 'application/json' } });
globalThis.fetch = async (input, init) => {
  const url = new URL(typeof input === 'string' ? input : (input.url ?? String(input)));
  if (url.hostname === 'fake-ocr.invalid') {
    if (url.pathname === '/health') return json({ ok: true });
    return json({ candidates: names.map((text, i) => ({ text, confidence: i === 4 ? 0.3 : 0.9, platformHint: i % 3 ? 'Switch' : undefined })) });
  }
  if (url.hostname === 'api.rawg.io') {
    const q = url.searchParams.get('search') ?? '';
    if (/\/games\/\d+/.test(url.pathname)) return json({ ...games[0], description: 'fake' });
    if (q.startsWith('nomatch') || q === 'Zelda II') return json({ results: [] });
    const first = games.filter((g) => g.name === q);
    return json({ results: [...first, ...games.filter((g) => g.name !== q)] });
  }
  if (url.hostname === '127.0.0.1' || url.hostname === 'localhost') return real(input, init);
  throw new Error('QA: outbound call blocked: ' + url.hostname);
};
