import type { FastifyInstance } from 'fastify';
import { HttpError } from '../errors.js';
import type { CoverStore } from '../covers.js';
import {
  isPickedCover,
  SORT_FIELDS,
  STATUSES,
  PROGRESS,
  type ProgressFilter,
  type Game,
  type GameFields,
  type GameRepository,
  type SortField,
  type Status,
} from '../games.js';
import { rawgResized, type MetadataProvider } from '../rawg.js';
import { IMAGE_ID_PATTERN, IMAGE_SIZES, imageUrl, type IgdbClient } from '../igdb.js';
import { PICKS_PER_MINUTE } from './igdb.js';
import { rateLimitConfig } from '../security.js';

interface Deps {
  repo: GameRepository;
  covers: CoverStore;
  /** Read on every use: the key can change while the server runs. */
  metadata: () => MetadataProvider | undefined;
  igdb: () => IgdbClient | undefined;
}

const nonBlank = { type: 'string', minLength: 1, maxLength: 500, pattern: '\\S' } as const;
const nullableText = { type: ['string', 'null'], maxLength: 20000 } as const;
const rating = { type: ['integer', 'null'], minimum: 1, maximum: 10 } as const;
const rawgId = { type: ['integer', 'null'], minimum: 1 } as const;
const releaseDate = {
  type: ['string', 'null'],
  pattern: '^\\d{4}-\\d{2}-\\d{2}$',
} as const;

/** True for a real calendar date in YYYY-MM-DD form (rejects 2026-02-31). */
export function isRealDate(value: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(y, mo - 1, d));
  date.setUTCFullYear(y);
  return date.getUTCFullYear() === y && date.getUTCMonth() === mo - 1 && date.getUTCDate() === d;
}

function assertReleaseDate(body: Body | undefined): void {
  const value = body?.releaseDate;
  if (typeof value === 'string' && !isRealDate(value)) {
    throw new HttpError(400, 'body/releaseDate must be a real calendar date (YYYY-MM-DD)');
  }
}

const genres = { type: 'array', items: { type: 'string', maxLength: 200 }, maxItems: 50 } as const;

const shortText = { ...nonBlank, maxLength: 120 };
const amount = { type: 'integer', minimum: 0, maximum: 100_000_000 };
const date = { type: 'string', pattern: releaseDate.pattern };
const editableProps = {
  favorite: { type: 'boolean' },
  copyDetails: {
    type: 'object', additionalProperties: false,
    properties: {
      format: { type: 'string', enum: ['Physical', 'Digital'] },
      condition: { type: 'string', enum: ['New (sealed)', 'Like new', 'Good', 'Worn', 'Faulty'] },
      edition: shortText, completeness: shortText, region: shortText, acquired: date,
      paid: amount, value: amount, source: shortText, location: shortText,
      priority: { type: 'string', enum: ['High', 'Medium', 'Low'] }, target: amount,
      shop: { type: 'string', maxLength: 1000, pattern: '^https?://[^\\s]+$' },
    },
  },
  playthrough: {
    type: 'object', additionalProperties: false,
    properties: {
      minutes: { type: 'integer', minimum: 0, maximum: 60_000_000 },
      percent: { type: 'integer', minimum: 0, maximum: 100 },
      completions: { type: 'integer', minimum: 0, maximum: 99999 },
      started: date, finished: date, lastPlayed: date,
    },
  },
  title: nonBlank,
  platform: { ...nonBlank, maxLength: 100 },
  status: { type: 'string', enum: STATUSES },
  progress: { type: ['string', 'null'], enum: [...PROGRESS, null] },
  rating,
  notes: nullableText,
  rawgId,
  releaseDate,
  genres,
  description: nullableText,
};

const idParams = {
  type: 'object',
  required: ['id'],
  properties: { id: { type: 'integer', minimum: 1 } },
} as const;

type Body = Partial<Omit<GameFields, 'coverUrl' | 'coverSource' | 'photos' | 'backdropUrl'>>;
type CreateBody = Body & Pick<GameFields, 'title' | 'platform' | 'status'> & { igdbImageId?: string };

const EDITABLE = Object.keys(editableProps) as (keyof Body)[];

/** Keeps only client-writable fields (id, coverUrl and timestamps are server-managed). */
function clean(body: Body, currentStatus?: Status): Body {
  const out: Body = {};
  for (const key of EDITABLE) {
    if (body[key] !== undefined) (out as Record<string, unknown>)[key] = body[key];
  }
  if (typeof out.title === 'string') out.title = out.title.trim();
  if (typeof out.platform === 'string') out.platform = out.platform.trim();
  const { started, finished, lastPlayed } = out.playthrough ?? {};
  for (const value of [started, finished, lastPlayed, out.copyDetails?.acquired]) {
    if (value !== undefined && !isRealDate(value)) throw new HttpError(400, 'Enter a valid calendar date.');
  }
  if (started && finished && finished < started) throw new HttpError(400, 'Finish date must be on or after the start date.');
  if (started && lastPlayed && lastPlayed < started) throw new HttpError(400, 'Last session must be on or after the start date.');
  if ((out.status ?? currentStatus) === 'wishlist' && out.progress != null) {
    throw new HttpError(400, 'body/progress is only available for owned games');
  }
  if (out.status === 'wishlist') out.progress = null;
  return out;
}

export function registerGameRoutes(app: FastifyInstance, { repo, covers, metadata, igdb }: Deps): void {
  /** Fills release date/genres/description and caches the cover. Throws MetadataError/HttpError. */
  async function applyMetadata(
    game: Game,
    id: number,
    opts: { setTitle?: boolean } = {},
  ): Promise<Game> {
    const provider = metadata();
    if (!provider) throw new HttpError(503, 'Metadata lookup disabled');
    const details = await provider.getGame(id);
    if (!details) throw new HttpError(404, `RAWG game ${id} not found`);

    let downloaded: string | undefined;
    // A picked cover is never replaced by RAWG (ADR-3, ADR-19).
    if (!isPickedCover(game.coverSource) && details.imageUrl) {
      try {
        downloaded = await covers.download(game.id, details.imageUrl);
      } catch (err) {
        app.log.warn({ gameId: game.id, msg: (err as Error).message }, 'cover download failed');
      }
    }
    const discard = async (url: string | null | undefined): Promise<void> => {
      await covers.remove(url).catch((err: Error) => {
        app.log.warn({ gameId: game.id, msg: err.message }, 'cover removal failed');
      });
    };

    // Read again: an upload, a pick or a deletion may have landed while RAWG was answering.
    const current = repo.get(game.id);
    if (!current) {
      await discard(downloaded);
      throw new HttpError(404, 'Game not found');
    }
    let cover: Pick<GameFields, 'coverUrl' | 'coverSource'> | undefined;
    if (!isPickedCover(current.coverSource)) {
      if (downloaded) cover = { coverUrl: downloaded, coverSource: 'rawg' };
      // Relink to another RAWG game without a new cover: the old cover shows the wrong game.
      else if (current.rawgId !== null && current.rawgId !== details.rawgId && current.coverUrl) {
        cover = { coverUrl: null, coverSource: null };
      }
    }
    const updated = repo.update(game.id, {
      rawgId: details.rawgId,
      backdropUrl: details.imageUrl?.startsWith('https://media.rawg.io/media/') ? rawgResized(details.imageUrl, 1280) : null,
      ...(opts.setTitle && details.title.trim() ? { title: details.title.trim() } : {}),
      releaseDate: details.releaseDate,
      genres: details.genres,
      description: details.description,
      ...cover,
    })!;
    if (cover && current.coverUrl !== cover.coverUrl) await discard(current.coverUrl);
    if (downloaded && cover?.coverUrl !== downloaded) await discard(downloaded);
    return updated;
  }

  app.get<{
    Querystring: {
      q?: string;
      platform?: string;
      status?: string;
      progress?: string;
      genre?: string;
      minRating?: number;
      sort?: SortField;
      order?: 'asc' | 'desc';
    };
  }>(
    '/api/games',
    {
      schema: {
        querystring: {
          type: 'object',
          properties: {
            q: { type: 'string', maxLength: 500 },
            platform: { type: 'string', maxLength: 100 },
            status: { type: 'string', maxLength: 200 },
            progress: { type: 'string', maxLength: 200 },
            genre: { type: 'string', maxLength: 1000 },
            minRating: { type: 'integer', minimum: 1, maximum: 10 },
            sort: { type: 'string', enum: SORT_FIELDS },
            order: { type: 'string', enum: ['asc', 'desc'] },
          },
        },
      },
    },
    async (req) => {
      const { q, platform, status, genre, minRating, sort, order } = req.query;
      let statuses: Status[] | undefined;
      if (status) {
        const parts = status
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
        const invalid = parts.filter((s) => !(STATUSES as readonly string[]).includes(s));
        if (invalid.length) {
          throw new HttpError(400, `querystring/status must be one of: ${STATUSES.join(', ')}`);
        }
        statuses = parts as Status[];
      }
      const progress = req.query.progress?.split(',').map(s => s.trim()).filter(Boolean);
      const allowed: readonly string[] = [...PROGRESS, 'unset'];
      if (progress?.some(s => !allowed.includes(s))) {
        throw new HttpError(400, `querystring/progress must be one of: ${allowed.join(', ')}`);
      }
      const genres = genre
        ?.split(',')
        .map((g) => g.trim())
        .filter(Boolean);
      return repo.list({
        q: q?.trim() || undefined,
        platform: platform || undefined,
        statuses,
        progress: progress as ProgressFilter[] | undefined,
        genres,
        minRating,
        sort,
        order,
      });
    },
  );

  app.get<{ Params: { id: number } }>('/api/games/:id', { schema: { params: idParams } }, async (req) => {
    const game = repo.get(req.params.id);
    if (!game) throw new HttpError(404, 'Game not found');
    return game;
  });

  app.post<{ Body: CreateBody }>(
    '/api/games',
    {
      config: {
        rateLimit: {
          ...rateLimitConfig(PICKS_PER_MINUTE),
          hook: 'preHandler',
          allowList: (req) => (req.body as CreateBody).igdbImageId === undefined,
        },
      },
      schema: {
        body: {
          type: 'object',
          required: ['title', 'platform', 'status'],
          additionalProperties: false,
          properties: { ...editableProps, igdbImageId: { type: 'string', pattern: IMAGE_ID_PATTERN } },
        },
      },
    },
    async (req, reply) => {
      assertReleaseDate(req.body);
      const body = clean(req.body) as CreateBody;
      const { igdbImageId } = req.body;
      let game: Game;
      if (igdbImageId !== undefined) {
        if (body.rawgId == null) throw new HttpError(400, 'body/igdbImageId requires a rawgId');
        if (!igdb()) throw new HttpError(503, 'IGDB is not configured');
        // Download first so a failed pick can be retried without creating a second game.
        const coverUrl = await covers.downloadImage('igdb', imageUrl('cover', 'stored', igdbImageId), IMAGE_SIZES.cover.ext);
        try {
          game = repo.create({ ...body, coverUrl, coverSource: 'igdb' });
        } catch (err) {
          await covers.remove(coverUrl).catch((e: Error) => req.log.warn({ msg: e.message }, 'cover removal failed'));
          throw err;
        }
      } else {
        game = repo.create(body);
      }
      if (body.rawgId != null && metadata()) {
        try {
          game = await applyMetadata(game, body.rawgId);
        } catch (err) {
          // Keep the manually entered game; metadata can be refreshed later.
          req.log.warn({ gameId: game.id, msg: (err as Error).message }, 'metadata fill failed');
        }
      }
      return reply.status(201).send(game);
    },
  );

  app.patch<{ Params: { id: number }; Body: Body }>(
    '/api/games/:id',
    {
      schema: {
        params: idParams,
        body: { type: 'object', additionalProperties: false, properties: editableProps },
      },
    },
    async (req) => {
      assertReleaseDate(req.body);
      const current = repo.get(req.params.id);
      if (!current) throw new HttpError(404, 'Game not found');
      const patch = clean(req.body ?? {}, current.status);
      if (patch.rawgId !== undefined && patch.rawgId !== current.rawgId) {
        return repo.update(current.id, { ...patch, backdropUrl: null });
      }
      return repo.update(current.id, patch);
    },
  );

  app.delete<{ Params: { id: number } }>(
    '/api/games/:id',
    { schema: { params: idParams } },
    async (req, reply) => {
      const game = repo.get(req.params.id);
      if (!game) throw new HttpError(404, 'Game not found');
      repo.delete(game.id);
      for (const url of [game.coverUrl, ...Object.values(game.photos)]) {
        await covers.remove(url).catch((err: Error) => {
          req.log.warn({ gameId: game.id, msg: err.message }, 'image removal failed');
        });
      }
      return reply.status(204).send();
    },
  );

  app.post<{ Params: { id: number } }>(
    '/api/games/:id/refresh-metadata',
    { schema: { params: idParams } },
    async (req) => {
      if (!metadata()) throw new HttpError(503, 'Metadata lookup disabled');
      const game = repo.get(req.params.id);
      if (!game) throw new HttpError(404, 'Game not found');
      if (game.rawgId == null) throw new HttpError(400, 'Game is not linked to RAWG (rawgId is empty)');
      return applyMetadata(game, game.rawgId);
    },
  );

  app.post<{ Params: { id: number }; Body: { rawgId: number; keepTitle?: boolean } }>(
    '/api/games/:id/rawg-link',
    {
      config: { rateLimit: rateLimitConfig(30) },
      schema: {
        params: idParams,
        body: {
          type: 'object',
          required: ['rawgId'],
          additionalProperties: false,
          properties: {
            rawgId: { type: 'integer', minimum: 1 },
            keepTitle: { type: 'boolean' },
          },
        },
      },
    },
    async (req) => {
      if (!metadata()) throw new HttpError(503, 'Metadata lookup disabled');
      const game = repo.get(req.params.id);
      if (!game) throw new HttpError(404, 'Game not found');
      // The RAWG fetch happens before any write, so a failure leaves the row untouched.
      return applyMetadata(game, req.body.rawgId, { setTitle: req.body.keepTitle !== true });
    },
  );

  app.get('/api/platforms', async () => repo.platforms());
}
