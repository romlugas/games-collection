import type { FastifyInstance } from 'fastify';
import { HttpError } from '../errors.js';
import { rawgResized, type MetadataProvider } from '../rawg.js';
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

  app.get<{ Params: { rawgId: number } }>(
    '/api/metadata/games/:rawgId',
    {
      config: { rateLimit: rateLimitConfig(30) },
      schema: {
        params: {
          type: 'object',
          required: ['rawgId'],
          properties: { rawgId: { type: 'integer', minimum: 1 } },
        },
      },
    },
    async (req) => {
      const d = await metadata!.getGame(req.params.rawgId);
      if (!d) throw new HttpError(404, `RAWG game ${req.params.rawgId} not found`);
      return {
        rawgId: d.rawgId,
        title: d.title,
        releaseDate: d.releaseDate,
        genres: d.genres,
        description: d.description,
        coverUrl: rawgResized(d.imageUrl, 420),
      };
    },
  );
}
