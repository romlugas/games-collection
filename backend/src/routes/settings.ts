import type { FastifyInstance } from 'fastify';
import { HttpError } from '../errors.js';
import type { RawgSettings } from '../rawgSettings.js';
import { rateLimitConfig } from '../security.js';

/** RAWG keys are 32 hexadecimal characters today; stay a little lenient. */
const KEY_PATTERN = /^[A-Za-z0-9]{16,64}$/;

export function registerSettingsRoutes(app: FastifyInstance, { rawg }: { rawg: RawgSettings }): void {
  // The key is write-only (ADR-18): these routes answer with its status, never with the key.
  app.get('/api/settings/rawg', async (_req, reply) => {
    reply.header('Cache-Control', 'no-store');
    return rawg.status();
  });

  app.put<{ Body: { key: string } }>(
    '/api/settings/rawg',
    {
      config: { rateLimit: rateLimitConfig(10) },
      schema: {
        body: {
          type: 'object',
          required: ['key'],
          properties: { key: { type: 'string', maxLength: 256 } },
        },
      },
    },
    async (req, reply) => {
      reply.header('Cache-Control', 'no-store');
      const key = req.body.key.trim();
      // The message must not repeat what was typed.
      if (!KEY_PATTERN.test(key)) throw new HttpError(400, 'That does not look like a RAWG API key');
      if (!(await rawg.save(key))) throw new HttpError(400, 'RAWG rejected this key');
      return rawg.status();
    },
  );

  app.delete('/api/settings/rawg', async (_req, reply) => {
    reply.header('Cache-Control', 'no-store');
    rawg.remove();
    return rawg.status();
  });
}
