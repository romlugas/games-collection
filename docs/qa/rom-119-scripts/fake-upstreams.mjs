// Preload for the QA server: answers RAWG and the ocr service in-process. No call leaves the machine.
const real = globalThis.fetch;
const names = ['Zelda: Breath of the Wild', 'The Legend of Zelda: Tears of the Kingdom - Collector\'s Edition With A Very Long Subtitle That Wraps', 'Zelda II', 'Elden Ring', 'Portal 2', 'Hades', 'Celeste', 'Hollow Knight', 'Super Mario Odyssey', 'God of War'];
const platforms = ['Nintendo Switch', 'PlayStation 5', 'PlayStation 4', 'Xbox Series S/X', 'PC', 'Wii U'].map((name) => ({ platform: { name } }));
const games = names.map((name, i) => ({ id: 100 + i, name, released: '2017-03-03', background_image: null, platforms, genres: [{ name: 'Action' }] }));
const json = (b) => new Response(JSON.stringify(b), { status: 200, headers: { 'content-type': 'application/json' } });
globalThis.fetch = async (input, init) => {
  const url = new URL(typeof input === 'string' ? input : (input.url ?? String(input)));
  if (url.hostname === 'fake-ocr.invalid') {
    if (url.pathname === '/health') return json({ ok: true });
    return json({ candidates: names.map((text) => ({ text, confidence: 0.9, platformHint: 'Switch' })) });
  }
  if (url.hostname === 'api.rawg.io') {
    if (/\/games\/\d+/.test(url.pathname)) return json({ ...games[0], description: 'fake' });
    return json({ results: url.searchParams.get('search')?.startsWith('nomatch') ? [] : games });
  }
  if (url.hostname === '127.0.0.1' || url.hostname === 'localhost') return real(input, init);
  throw new Error('QA: outbound call blocked: ' + url.hostname);
};
