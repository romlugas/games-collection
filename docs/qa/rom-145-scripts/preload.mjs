// Fake upstreams of qa/, plus a RAWG that rejects / delays / drops chosen fake keys.
import '/qa/fake-upstreams.mjs';
const next = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const url = new URL(typeof input === 'string' ? input : (input.url ?? String(input)));
  if (url.hostname === 'api.rawg.io') {
    const k = url.searchParams.get('key') ?? '';
    if (k.includes('rejected')) return new Response('{"error":"The key parameter is not provided"}', { status: 401, headers: { 'content-type': 'application/json' } });
    if (k.includes('unreachable')) throw new Error('QA: RAWG unreachable');
    if (k.includes('slowkey')) await new Promise((r) => setTimeout(r, 2500));
  }
  return next(input, init);
};
