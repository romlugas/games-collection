import type { FastifyInstance } from 'fastify';
import { HttpError } from '../errors.js';
import type { MetadataProvider } from '../rawg.js';
import { rateLimitConfig } from '../security.js';

export function registerMetadataRoutes(
  app: FastifyInstance,
  { metadata }: { metadata?: MetadataProvider },
): void {
  // Everything under /api/metadata/ is disabled without a key, including unknown paths.
  app.addHook('onRequest', async (req) => {
    if (!metadata && req.url.startsWith('/api/metadata')) {
      throw new HttpError(503, 'Metadata lookup disabled');
    }
  });

  app.get<{ Querystring: { q: string } }>(
    '/api/metadata/search',
    {
      config: { rateLimit: rateLimitConfig(30) },
      schema: {
        querystring: {
          type: 'object',
          required: ['q'],
          properties: { q: { type: 'string', minLength: 1, maxLength: 200 } },
        },
      },
    },
    async (req) => {
      const q = req.query.q.trim();
      if (!q) throw new HttpError(400, 'querystring/q must not be empty');
      return { results: await metadata!.search(q) };
    },
  );
}
