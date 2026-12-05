import type { FastifyInstance } from 'fastify';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import { HttpError } from './errors.js';

/** JSON body limit (ADR-6). Uploads have their own, larger limit on the cover route. */
export const JSON_BODY_LIMIT = 256 * 1024;

/** The CSP from ADR-6. Third-party origins are for images only: RAWG and IGDB (ADR-19) previews. */
export const CSP_DIRECTIVES = {
  defaultSrc: ["'self'"],
  imgSrc: ["'self'", 'data:', 'blob:', 'https://media.rawg.io', 'https://images.igdb.com'],
  styleSrc: ["'self'", "'unsafe-inline'"],
  scriptSrc: ["'self'"],
  connectSrc: ["'self'"],
  frameAncestors: ["'none'"],
  baseUri: ["'self'"],
  formAction: ["'self'"],
};

/** Per-route limit settings, applied with `{ config: { rateLimit: limit(...) } }`. */
export function rateLimitConfig(max: number, timeWindow = '1 minute') {
  return { max, timeWindow };
}

export async function registerSecurity(app: FastifyInstance): Promise<void> {
  await app.register(helmet, {
    // useDefaults off so the policy is exactly the one in ADR-6.
    contentSecurityPolicy: { useDefaults: false, directives: CSP_DIRECTIVES },
    // HSTS stays off: the app is often served over plain HTTP on a LAN. The reverse proxy can add it.
    strictTransportSecurity: false,
  });

  // In memory, opt-in per route (global: false). Keyed by request.ip, which only follows
  // X-Forwarded-For when TRUST_PROXY=true (config.ts).
  await app.register(rateLimit, {
    global: false,
    errorResponseBuilder: () => new HttpError(429, 'Too many requests, try again later'),
  });
}
