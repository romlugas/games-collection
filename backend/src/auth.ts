import { createHash, randomBytes, randomUUID } from 'node:crypto';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import cookie from '@fastify/cookie';
import { actors, type Actor } from './context.js';
import type { DB } from './db.js';
import { HttpError } from './errors.js';
import { rateLimitConfig } from './security.js';
import { scopeFor, type SessionV20 } from './routePolicy.js';
import { hashPassword, verifyPassword } from './password.js';

export const randomToken = () => randomBytes(32).toString('base64url');
export const digestToken = (token: string) => createHash('sha256').update(token).digest();
export const csrfFor = (token: string) => digestToken('atlas csrf ' + token).toString('base64url');
export const normalLogin = (value: unknown) =>
  typeof value === 'string' ? value.normalize('NFKC').trim().toLowerCase() : '';
const DAY = 86400_000;
const LIFETIME = 30 * DAY;

declare module 'fastify' {
  interface FastifyRequest {
    atlas: Actor | null;
  }
}

interface Identity {
  userId: string;
  name: string;
  collectionId: string;
  contextId: string;
  role: Actor['role'];
  lastSeen: number;
}
export function purgeSessions(db: DB) {
  db.prepare('DELETE FROM sessions WHERE expires_at<=? OR last_seen_at<=? OR revoked_at IS NOT NULL').run(
    Date.now(),
    Date.now() - DAY,
  );
  db.prepare(
    'DELETE FROM account_tokens WHERE expires_at<=? OR consumed_at IS NOT NULL OR revoked_at IS NOT NULL',
  ).run(Date.now());
}
export function publicOrigin(req: FastifyRequest) {
  return new URL(req.protocol + '://' + req.host).origin;
}

export async function registerAuth(app: FastifyInstance, db: DB, validation: boolean): Promise<void> {
  // Browsers share cookies across ports. A preview must leave other installations alone.
  const preview = Boolean(process.env.ATLAS_DEVELOP_SHA);
  const sessionCookie = preview ? 'atlas_dev_session' : 'atlas_session';
  await app.register(cookie);
  app.decorateRequest('atlas', null);
  const lookup = db.prepare(`SELECT u.id userId,u.display_name name,u.role,c.id collectionId,
    s.context_id contextId,s.last_seen_at lastSeen FROM sessions s JOIN users u ON u.id=s.user_id
    JOIN collections c ON c.owner_user_id=u.id WHERE s.token_hash=? AND s.revoked_at IS NULL
    AND s.expires_at>? AND s.last_seen_at>? AND u.status='active'`);
  const identify = (hash: Buffer) => lookup.get(hash, Date.now(), Date.now() - DAY) as Identity | undefined;
  const revoke = (raw?: string) => {
    if (raw) db.prepare('DELETE FROM sessions WHERE token_hash=?').run(digestToken(raw));
  };
  const cookieOptions = (req: FastifyRequest) => ({
    path: '/',
    httpOnly: true,
    sameSite: 'strict' as const,
    secure: req.protocol === 'https',
  });
  const session = (raw: string, row: Identity): SessionV20 => ({
    protocol: 20,
    authenticated: true,
    contextId: row.contextId,
    csrfToken: csrfFor(raw),
    collectionId: row.collectionId,
    user: { id: row.userId, name: row.name, role: row.role },
    validation,
  });
  const attempts = new Map<string, { count: number; until: number }>();
  const sweep = setInterval(() => {
    for (const [k, v] of attempts) if (v.until <= Date.now()) attempts.delete(k);
    if (!validation) purgeSessions(db);
  }, 300000);
  sweep.unref();
  app.addHook('onClose', async () => {
    clearInterval(sweep);
  });

  app.addHook('onRequest', async (req, reply) => {
    const path = req.routeOptions?.url;
    const method = req.method;
    const write = method !== 'GET' && method !== 'HEAD';
    if (!path || path === '/*') {
      let url;
      try {
        url = decodeURIComponent(req.url.split('?')[0]);
      } catch {
        throw new HttpError(400, 'Bad request');
      }
      if (/^\/(api|covers|media)(\/|$)/.test(url)) throw new HttpError(404, 'Not found');
      return;
    }
    const scope = scopeFor(method, path);
    if (scope === 'shell') return;
    reply.header('Cache-Control', 'private, no-store');
    if (path === '/api/health' || path === '/api/steam/link/return') return;
    if (!preview && req.cookies.session) reply.clearCookie('session', cookieOptions(req));
    const file = path === '/media/:context/:name';
    const raw = req.cookies[sessionCookie];
    const hash = raw ? digestToken(raw) : undefined;
    const row = hash && identify(hash);
    if (scope !== 'public' && !row && path !== '/api/logout') throw new HttpError(401, 'Sign in required.');
    if (!file && req.headers['x-atlas-protocol'] !== '20')
      throw new HttpError(426, 'Reload Atlas to update.');
    if (write && (req.headers.origin !== publicOrigin(req) || req.headers['sec-fetch-site'] === 'cross-site'))
      throw new HttpError(403, 'Invalid origin.');
    if (
      validation &&
      (path.startsWith('/api/steam/link/') ||
        (write && path !== '/api/login' && path !== '/api/logout') ||
        (!write &&
          (scope === 'member' || scope === 'admin') &&
          !['/api/version', '/api/console-models'].includes(path)))
    )
      throw new HttpError(403, 'Validation mode is read-only.');
    if (scope === 'public' || !row || !raw || !hash) return;
    if (!file && req.headers['x-atlas-context'] !== row.contextId) {
      reply.header('X-Atlas-Session', 'changed');
      throw new HttpError(409, 'Session changed.');
    }
    if (file && (req.params as { context?: string }).context !== row.contextId)
      throw new HttpError(404, 'Not found');
    if (write && req.headers['x-atlas-csrf'] !== csrfFor(raw))
      throw new HttpError(403, 'Invalid request token.');
    if (scope === 'admin' && row.role !== 'admin') throw new HttpError(403, 'Administrator access required.');
    if (Date.now() - row.lastSeen >= 60000)
      db.prepare('UPDATE sessions SET last_seen_at=? WHERE token_hash=?').run(Date.now(), hash);
    req.atlas = Object.freeze({ ...row, valid: () => identify(hash)?.contextId === row.contextId });
  });
  app.addHook('preHandler', (req, _reply, done) => {
    if (!req.atlas) return done();
    if (!req.atlas.valid()) return done(new HttpError(401, 'Session expired.'));
    actors.run(req.atlas, done);
  });

  app.get('/api/session', async (req) => {
    const raw = req.cookies[sessionCookie];
    const row = raw && identify(digestToken(raw));
    return raw && row ? session(raw, row) : { protocol: 20, authenticated: false };
  });
  let dummy: Promise<string> | undefined;
  app.post<{ Body: { login: string; password: string } }>(
    '/api/login',
    {
      config: { rateLimit: rateLimitConfig(20) },
      schema: {
        body: {
          type: 'object',
          required: ['login', 'password'],
          properties: {
            login: { type: 'string', minLength: 1, maxLength: 128 },
            password: { type: 'string', minLength: 1, maxLength: 1024 },
          },
        },
      },
    },
    async (req, reply) => {
      const key = normalLogin(req.body.login);
      const attempt = attempts.get(key);
      const counter =
        attempt && attempt.until > Date.now() ? attempt : { count: 0, until: Date.now() + 60000 };
      attempts.set(key, counter);
      if (++counter.count > 5) {
        reply.header('Retry-After', Math.ceil((counter.until - Date.now()) / 1000));
        throw new HttpError(429, 'Too many attempts.');
      }
      const user = db.prepare('SELECT id,password_hash FROM users WHERE login=?').get(key) as
        | { id: string; password_hash: string }
        | undefined;
      const encoded =
        user?.password_hash ??
        (await (dummy ??= hashPassword(randomToken()).catch((e) => {
          dummy = undefined;
          throw e;
        })));
      const ok = await verifyPassword(encoded, req.body.password);
      if (
        !user ||
        !ok ||
        !db
          .prepare("SELECT 1 FROM users WHERE id=? AND password_hash=? AND status='active'")
          .get(user.id, encoded)
      )
        throw new HttpError(401, 'Invalid login or password.');
      attempts.delete(key);
      const raw = randomToken();
      const hash = digestToken(raw);
      const now = Date.now();
      db.transaction(() => {
        revoke(req.cookies[sessionCookie]);
        db.prepare(
          `INSERT INTO sessions(token_hash,user_id,context_id,created_at,last_seen_at,expires_at)
        VALUES(?,?,?,?,?,?)`,
        ).run(hash, user.id, randomUUID(), now, now, now + LIFETIME);
      })();
      reply.setCookie(sessionCookie, raw, { ...cookieOptions(req), maxAge: LIFETIME / 1000 });
      return session(raw, identify(hash)!);
    },
  );
  app.post('/api/logout', async (req, reply) => {
    revoke(req.cookies[sessionCookie]);
    return reply.clearCookie(sessionCookie, cookieOptions(req)).status(204).send();
  });
}
