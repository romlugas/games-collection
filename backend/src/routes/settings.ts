import type { FastifyInstance } from 'fastify';
import { HttpError } from '../errors.js';
import type { IgdbSettings } from '../igdbSettings.js';
import type { RawgSettings } from '../rawgSettings.js';
import { rateLimitConfig } from '../security.js';

/** RAWG keys are 32 hexadecimal characters today; stay a little lenient. */
const KEY_PATTERN = /^[A-Za-z0-9]{16,64}$/;
/** Twitch Client IDs and secrets are 30 letters and digits today (ADR-19). */
const IGDB_PATTERN = /^[A-Za-z0-9]{20,64}$/;

export function registerSettingsRoutes(
  app: FastifyInstance,
  { rawg, igdb }: { rawg: RawgSettings; igdb: IgdbSettings },
): void {
  registerIgdbSettings(app, igdb);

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

/** Same rules as the RAWG key: the credentials are write-only (ADR-19). */
function registerIgdbSettings(app: FastifyInstance, igdb: IgdbSettings): void {
  // A hook, so refusals raised before the handler (validation, rate limit) carry the header too.
  app.addHook('onRequest', async (req, reply) => {
    if (req.routeOptions.url === '/api/settings/igdb') reply.header('Cache-Control', 'no-store');
  });

  app.get('/api/settings/igdb', async () => igdb.status());

  app.put<{ Body: { clientId: string; clientSecret: string } }>(
    '/api/settings/igdb',
    {
      config: { rateLimit: rateLimitConfig(10) },
      schema: {
        body: {
          type: 'object',
          required: ['clientId', 'clientSecret'],
          additionalProperties: false,
          properties: {
            clientId: { type: 'string', maxLength: 256 },
            clientSecret: { type: 'string', maxLength: 256 },
          },
        },
      },
    },
    async (req) => {
      const clientId = req.body.clientId.trim();
      const clientSecret = req.body.clientSecret.trim();
      // The message must not repeat what was typed.
      if (!IGDB_PATTERN.test(clientId) || !IGDB_PATTERN.test(clientSecret)) {
        throw new HttpError(400, 'That does not look like a Twitch Client ID and Client Secret');
      }
      if (!(await igdb.save({ clientId, clientSecret }))) throw new HttpError(400, 'Twitch rejected these credentials');
      return igdb.status();
    },
  );

  app.delete('/api/settings/igdb', async () => {
    igdb.remove();
    return igdb.status();
  });
}
