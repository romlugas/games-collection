import type { FastifyInstance, FastifyRequest } from 'fastify';
import { getModel, matchesIgdbVersion, type ConsoleModel } from '../consoleModels.js';
import type { ConsoleRepository } from '../consoles.js';
import type { CoverStore } from '../covers.js';
import { HttpError } from '../errors.js';
import type { GameRepository } from '../games.js';
import { IMAGE_ID_PATTERN, IMAGE_SIZES, imageUrl, type IgdbClient, type IgdbGame, type IgdbLogo } from '../igdb.js';
import { findGames, findLogos, orderLogos, MAX_QUERY_LENGTH, suggestCover, suggestLogo } from '../igdbMatch.js';
import { rateLimitConfig } from '../security.js';

const LOOKUPS_PER_MINUTE = 240;
export const PICKS_PER_MINUTE = 120;

interface Deps {
  games: GameRepository;
  consoles: ConsoleRepository;
  covers: CoverStore;
  /** Read on every use: the credentials can change while the server runs. */
  igdb: () => IgdbClient | undefined;
}

const idParams = {
  type: 'object',
  required: ['id'],
  properties: { id: { type: 'integer', minimum: 1 } },
} as const;

const pickBody = {
  type: 'object',
  required: ['imageId'],
  additionalProperties: false,
  properties: {
    imageId: { type: 'string', pattern: IMAGE_ID_PATTERN },
    onlyIfEmpty: { type: 'boolean' },
  },
} as const;

const label = { type: 'string', maxLength: 100 } as const;

interface Pick {
  Params: { id: number };
  Body: { imageId: string; onlyIfEmpty?: boolean };
}

const gameResult = (g: IgdbGame) => ({
  igdbId: g.igdbId,
  title: g.title,
  year: g.year,
  platforms: g.platforms,
  imageId: g.imageId,
  previewUrl: imageUrl('cover', 'preview', g.imageId),
});

const logoResult = (l: IgdbLogo, model?: ConsoleModel) => ({
  igdbPlatformId: l.igdbPlatformId,
  name: l.name,
  version: l.version,
  imageId: l.imageId,
  previewUrl: imageUrl('logo', 'preview', l.imageId),
  matchesModel: matchesIgdbVersion(model, l.version),
});

export function registerIgdbRoutes(app: FastifyInstance, { games, consoles, covers, igdb }: Deps): void {
  const required = (): IgdbClient => {
    const client = igdb();
    if (!client) throw new HttpError(503, 'IGDB is not configured');
    return client;
  };

  // Everything under /api/igdb/ is disabled without credentials, including unknown paths.
  app.addHook('onRequest', async (req) => {
    if (req.url.startsWith('/api/igdb/')) required();
  });

  const removeFile = (req: FastifyRequest, url: string | null | undefined): Promise<void> =>
    covers.remove(url).catch((err: Error) => {
      req.log.warn({ msg: err.message }, 'image removal failed');
    });

  app.get<{ Querystring: { q: string; platform?: string } }>(
    '/api/igdb/games',
    {
      config: { rateLimit: rateLimitConfig(LOOKUPS_PER_MINUTE) },
      schema: {
        querystring: {
          type: 'object',
          required: ['q'],
          properties: { q: { type: 'string', minLength: 1, maxLength: MAX_QUERY_LENGTH }, platform: label },
        },
      },
    },
    async (req) => {
      const client = required();
      const q = req.query.q.trim();
      if (!q) throw new HttpError(400, 'querystring/q must not be empty');
      const found = await findGames(client, q, req.query.platform?.trim() || undefined);
      return { results: found.games.map(gameResult) };
    },
  );

  app.get<{ Querystring: { platform?: string; q?: string; model?: string } }>(
    '/api/igdb/platform-logos',
    {
      config: { rateLimit: rateLimitConfig(LOOKUPS_PER_MINUTE) },
      schema: {
        querystring: {
          type: 'object',
          properties: {
            platform: label,
            q: { type: 'string', maxLength: MAX_QUERY_LENGTH },
            model: { type: 'string', maxLength: 60 },
          },
        },
      },
    },
    async (req) => {
      const client = required();
      const platform = req.query.platform?.trim() || undefined;
      const q = req.query.q?.trim() || undefined;
      if (!platform && !q) throw new HttpError(400, 'querystring/platform or querystring/q is required');
      const modelKey = req.query.model?.trim() || undefined;
      const model = getModel(modelKey);
      if (modelKey && !model) throw new HttpError(400, 'querystring/model is not a known console model');
      if (model && platform && model.platform !== platform) {
        throw new HttpError(400, 'querystring/model does not belong to querystring/platform');
      }
      const logos = orderLogos(await findLogos(client, platform, q), model);
      return { results: logos.map((l) => logoResult(l, model)) };
    },
  );

  app.get<{ Params: { id: number } }>(
    '/api/games/:id/igdb-suggestion',
    { config: { rateLimit: rateLimitConfig(LOOKUPS_PER_MINUTE) }, schema: { params: idParams } },
    async (req) => {
      const client = required();
      const game = games.get(req.params.id);
      if (!game) throw new HttpError(404, 'Game not found');
      const s = await suggestCover(client, game);
      return { candidates: s.candidates.map(gameResult), confident: s.confident };
    },
  );

  app.get<{ Params: { id: number } }>(
    '/api/consoles/:id/igdb-suggestion',
    { config: { rateLimit: rateLimitConfig(LOOKUPS_PER_MINUTE) }, schema: { params: idParams } },
    async (req) => {
      const client = required();
      const item = consoles.get(req.params.id);
      if (!item) throw new HttpError(404, 'Console not found');
      const model = getModel(item.model);
      const s = await suggestLogo(client, item.platform, model);
      return { candidates: s.candidates.map((l) => logoResult(l, model)), confident: s.confident };
    },
  );

  /**
   * Downloads the picked image, then points the item at it. The item is read again after the download:
   * it may have been deleted, or have received an image, in the meantime.
   */
  async function pick<T>(
    req: FastifyRequest<Pick>,
    target: {
      kind: keyof typeof IMAGE_SIZES;
      notFound: string;
      filePrefix: string;
      read: () => { item: T; image: string | null } | undefined;
      write: (url: string) => T | undefined;
    },
  ): Promise<T> {
    required();
    const check = () => {
      const found = target.read();
      if (!found) throw new HttpError(404, target.notFound);
      if (req.body.onlyIfEmpty && found.image) throw new HttpError(409, 'An image is already set');
      return found;
    };
    check();
    const url = await covers.downloadImage(
      target.filePrefix,
      imageUrl(target.kind, 'stored', req.body.imageId),
      IMAGE_SIZES[target.kind].ext,
    );
    let previous: string | null;
    let updated: T;
    try {
      previous = check().image;
      const written = target.write(url);
      if (!written) throw new HttpError(404, target.notFound);
      updated = written;
    } catch (err) {
      await removeFile(req, url);
      throw err;
    }
    // The old file goes only after the DB points at the new one.
    await removeFile(req, previous);
    return updated;
  }

  app.post<Pick>(
    '/api/games/:id/igdb-cover',
    { config: { rateLimit: rateLimitConfig(PICKS_PER_MINUTE) }, schema: { params: idParams, body: pickBody } },
    async (req) => {
      const { id } = req.params;
      return pick(req, {
        kind: 'cover',
        notFound: 'Game not found',
        filePrefix: String(id),
        read: () => {
          const item = games.get(id);
          return item && { item, image: item.coverUrl };
        },
        write: (url) => games.update(id, { coverUrl: url, coverSource: 'igdb' }),
      });
    },
  );

  app.post<Pick>(
    '/api/consoles/:id/igdb-logo',
    { config: { rateLimit: rateLimitConfig(PICKS_PER_MINUTE) }, schema: { params: idParams, body: pickBody } },
    async (req) => {
      const { id } = req.params;
      return pick(req, {
        kind: 'logo',
        notFound: 'Console not found',
        filePrefix: `console-${id}`,
        read: () => {
          const item = consoles.get(id);
          return item && { item, image: item.imageUrl };
        },
        write: (url) => consoles.setImage(id, url),
      });
    },
  );

  // Removing a logo needs no credentials: it only touches local data.
  app.delete<{ Params: { id: number } }>('/api/consoles/:id/image', { schema: { params: idParams } }, async (req) => {
    const item = consoles.get(req.params.id);
    if (!item) throw new HttpError(404, 'Console not found');
    if (!item.imageUrl) return item;
    const updated = consoles.setImage(item.id, null)!;
    await removeFile(req, item.imageUrl);
    return updated;
  });
}
