import { createHmac, timingSafeEqual } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import cookie from '@fastify/cookie';
import { HttpError } from './errors.js';
import { rateLimitConfig } from './security.js';

export const SESSION_COOKIE = 'session';
const SESSION_MAX_AGE_SECONDS = 30 * 24 * 60 * 60;
const SESSION_VALUE = 'authenticated';
const LOGIN_ATTEMPTS_PER_MINUTE = 5;

/** Paths that stay reachable without a session (ADR-5). Everything else under /api and /covers is gated. */
const PUBLIC_API_PATHS = new Set(['/api/health', '/api/session', '/api/login', '/api/logout']);

function hmac(key: string, data: string): Buffer {
  return createHmac('sha256', key).update(data).digest();
}

/** Constant-time compare; hashing first makes the lengths equal so they do not leak. */
function passwordMatches(candidate: string, expected: string): boolean {
  return timingSafeEqual(hmac('password-compare', candidate), hmac('password-compare', expected));
}

/**
 * Built-in single-password login (ADR-5). A no-op when `password` is empty/undefined.
 * Must be registered before the routes it protects.
 */
export async function registerAuth(app: FastifyInstance, password: string | undefined): Promise<void> {
  const enabled = !!password;

  if (!enabled) {
    app.get('/api/session', async () => ({ authRequired: false, authenticated: false }));
    return;
  }

  // Signing key derived from the password: changing it invalidates every existing cookie.
  const secret = hmac(password, 'games-collection session cookie v1').toString('hex');
  await app.register(cookie, { secret });

  const isAuthenticated = (raw: string | undefined): boolean => {
    if (!raw) return false;
    const res = app.unsignCookie(raw);
    return res.valid && res.value === SESSION_VALUE;
  };

  const isGatedPath = (p: string): boolean => p === '/api' || p.startsWith('/api/') || p.startsWith('/covers/');

  // The router percent-decodes the path before matching (`/%61pi/games` reaches `/api/games`), so the
  // raw URL cannot be trusted: gate on the decoded path and on the matched route, whichever is stricter.
  app.addHook('onRequest', async (req) => {
    let decoded: string;
    try {
      decoded = decodeURIComponent(req.url.split('?')[0]);
    } catch {
      throw new HttpError(400, 'Bad request');
    }
    const route = req.routeOptions?.url ?? '';
    if (!isGatedPath(decoded) && !isGatedPath(route)) return;
    if (PUBLIC_API_PATHS.has(decoded) && (!route || PUBLIC_API_PATHS.has(route))) return;
    if (!isAuthenticated(req.cookies[SESSION_COOKIE])) throw new HttpError(401, 'Unauthorized');
  });

  app.get('/api/session', async (req) => ({
    authRequired: true,
    authenticated: isAuthenticated(req.cookies[SESSION_COOKIE]),
  }));

  app.post<{ Body: { password: string } }>(
    '/api/login',
    {
      config: { rateLimit: rateLimitConfig(LOGIN_ATTEMPTS_PER_MINUTE) },
      schema: {
        body: {
          type: 'object',
          required: ['password'],
          properties: { password: { type: 'string', maxLength: 1024 } },
        },
      },
    },
    async (req, reply) => {
      if (!passwordMatches(req.body.password, password)) throw new HttpError(401, 'Invalid password');
      reply
        .setCookie(SESSION_COOKIE, SESSION_VALUE, {
          signed: true,
          httpOnly: true,
          sameSite: 'strict',
          path: '/',
          maxAge: SESSION_MAX_AGE_SECONDS,
          secure: req.protocol === 'https',
        })
        .status(204)
        .send();
    },
  );

  app.post('/api/logout', async (req, reply) => {
    reply
      .clearCookie(SESSION_COOKIE, { path: '/', httpOnly: true, sameSite: 'strict', secure: req.protocol === 'https' })
      .status(204)
      .send();
  });
}
