import type { FastifyInstance } from 'fastify';
import { publicOrigin, randomToken } from './auth.js';
import { stillActive } from './context.js';
import { HttpError } from './errors.js';
import { rateLimitConfig } from './security.js';

const endpoint = 'https://steamcommunity.com/openid/login';
const ns = 'http://specs.openid.net/auth/2.0';
const select = ns + '/identifier_select';
const ttl = 5 * 60_000;
type Ticket = { context: string; collection: string; expires: number; returnTo: string; id?: string };

export function registerLink(app: FastifyInstance, options: { origin?: string; fetchFn?: typeof fetch }) {
  const origin = options.origin?.replace(/\/$/, '');
  const enabled = !!origin && origin.startsWith('https://') && new URL(origin).origin === origin;
  const pending = new Map<string, Ticket>();
  const verified = new Map<string, Ticket>();
  const proofs = new Map<string, Ticket>();
  const seen = new Map<string, number>();
  function sweep() {
    for (const map of [pending, verified, proofs])
      for (const [k, v] of map) if (v.expires <= Date.now()) map.delete(k);
    for (const [k, v] of seen) if (v <= Date.now()) seen.delete(k);
  }
  const limits = { config: { rateLimit: rateLimitConfig(10) } };
  const failed = () => new HttpError(400, 'Steam verification expired or failed. Try linking again.');
  app.post('/api/steam/link/start', limits, async (req) => {
    const a = stillActive();
    if (!enabled || origin !== publicOrigin(req))
      throw new HttpError(409, 'Open Atlas at its configured HTTPS address.');
    sweep();
    const state = randomToken();
    const returnTo = origin + '/api/steam/link/return?state=' + state;
    pending.set(state, {
      context: a.contextId,
      collection: a.collectionId,
      expires: Date.now() + ttl,
      returnTo,
    });
    const params = new URLSearchParams({
      'openid.ns': ns,
      'openid.mode': 'checkid_setup',
      'openid.return_to': returnTo,
      'openid.realm': origin + '/',
      'openid.identity': select,
      'openid.claimed_id': select,
    });
    return { url: endpoint + '?' + params };
  });
  app.get('/api/steam/link/return', limits, async (req, reply) => {
    reply.header('Referrer-Policy', 'no-referrer');
    sweep();
    const q = new URLSearchParams(req.url.slice(req.url.indexOf('?') + 1));
    const state = q.get('state') ?? '';
    const ticket = pending.get(state);
    if (!ticket || req.method !== 'GET' || publicOrigin(req) !== origin) throw failed();
    pending.delete(state);
    q.delete('state');
    for (const key of q.keys()) if (!key.startsWith('openid.') || q.getAll(key).length !== 1) throw failed();
    const field = (k: string) => q.get('openid.' + k) ?? '';
    const id = /^https:\/\/steamcommunity\.com\/openid\/id\/(7656119\d{10})$/.exec(field('claimed_id'))?.[1];
    const signed = field('signed').split(',');
    const nonce = field('response_nonce');
    const time = Date.parse(nonce.slice(0, 20));
    if (
      !id ||
      field('ns') !== ns ||
      field('mode') !== 'id_res' ||
      field('op_endpoint') !== endpoint ||
      field('return_to') !== ticket.returnTo ||
      field('identity') !== field('claimed_id') ||
      !field('sig') ||
      !['op_endpoint', 'claimed_id', 'identity', 'return_to', 'response_nonce', 'assoc_handle'].every(
        (k) => signed.includes(k) && field(k),
      ) ||
      !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ.+$/.test(nonce) ||
      !Number.isFinite(time) ||
      Math.abs(Date.now() - time) > ttl ||
      seen.has(nonce)
    )
      throw failed();
    seen.set(nonce, Date.now() + ttl * 2);
    q.set('openid.mode', 'check_authentication');
    try {
      const result = await (options.fetchFn ?? fetch)(endpoint, {
        method: 'POST',
        body: q,
        redirect: 'error',
        signal: AbortSignal.timeout(8000),
      });
      if (!result.ok || !/^is_valid:true\r?$/m.test(await result.text()) || ticket.expires <= Date.now())
        throw failed();
    } catch {
      throw failed();
    }
    const token = randomToken();
    verified.set(token, { ...ticket, id });
    return reply.redirect('/settings#steam=' + token, 303);
  });
  app.post<{ Body: { token: string } }>('/api/steam/link/confirm', limits, async (req) => {
    sweep();
    const a = stillActive();
    const ticket = verified.get(req.body?.token);
    if (!ticket || ticket.collection !== a.collectionId || ticket.context !== a.contextId) throw failed();
    verified.delete(req.body.token);
    proofs.set(a.contextId, ticket);
    return { steamId: ticket.id };
  });
  return {
    enabled,
    authorize(id: string) {
      sweep();
      const a = stillActive();
      const proof = proofs.get(a.contextId);
      if (!proof || proof.collection !== a.collectionId || proof.id !== id)
        throw new HttpError(403, 'Verify ownership with Steam before linking this account.');
      return () => proofs.delete(a.contextId);
    },
  };
}
