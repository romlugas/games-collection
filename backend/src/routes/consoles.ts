import type { FastifyInstance } from 'fastify';
import { getModel, modelsByPlatform, publicModel, suggestModel } from '../consoleModels.js';
import {
  CONDITIONS,
  CONSOLE_STATUSES,
  type ConsoleFields,
  type ConsoleRepository,
  type ConsoleStatus,
} from '../consoles.js';
import type { CoverStore } from '../covers.js';
import { HttpError } from '../errors.js';
import { isRealDate } from './games.js';

interface Deps {
  repo: ConsoleRepository;
  covers: CoverStore;
}

const text = (max: number) => ({ type: 'string', minLength: 1, maxLength: max, pattern: '\\S' }) as const;
const nullableText = (max: number) =>
  ({ type: ['string', 'null'], minLength: 1, maxLength: max, pattern: '\\S' }) as const;
const cents = { type: ['integer', 'null'], minimum: 0, maximum: 100_000_000 } as const;

const editableProps = {
  platform: text(60),
  edition: nullableText(60),
  model: { type: ['string', 'null'], minLength: 1, maxLength: 60 },
  status: { type: 'string', enum: CONSOLE_STATUSES },
  condition: { type: ['string', 'null'], enum: [...CONDITIONS, null] },
  purchaseDate: { type: ['string', 'null'], pattern: '^\\d{4}-\\d{2}-\\d{2}$' },
  purchasePrice: cents,
  estimatedValue: cents,
  serialNumber: nullableText(60),
  notes: { type: ['string', 'null'], maxLength: 2000 },
  accessories: {
    type: 'array',
    maxItems: 30,
    items: {
      type: 'object',
      required: ['name', 'quantity'],
      additionalProperties: false,
      properties: {
        name: text(60),
        quantity: { type: 'integer', minimum: 1, maximum: 99 },
      },
    },
  },
} as const;

const idParams = {
  type: 'object',
  required: ['id'],
  properties: { id: { type: 'integer', minimum: 1 } },
} as const;

type Body = Partial<ConsoleFields>;

/** Trims text fields; a blank-after-trim value cannot get here (schema pattern \S). */
function clean(body: Body): Body {
  const out: Body = { ...body };
  for (const key of ['platform', 'edition', 'serialNumber'] as const) {
    const v = out[key];
    if (typeof v === 'string') (out as Record<string, unknown>)[key] = v.trim();
  }
  if (out.accessories) out.accessories = out.accessories.map((a) => ({ name: a.name.trim(), quantity: a.quantity }));
  return out;
}

function assertDate(body: Body | undefined): void {
  const v = body?.purchaseDate;
  if (typeof v === 'string' && !isRealDate(v)) {
    throw new HttpError(400, 'body/purchaseDate must be a real calendar date (YYYY-MM-DD)');
  }
}

/** ADR-20: `model` is null or a catalogue key of the console's platform. */
function assertModel(platform: string, model: string | null | undefined): void {
  if (model === null || model === undefined) return;
  const found = getModel(model);
  if (!found) throw new HttpError(400, 'body/model is not a known console model');
  if (found.platform !== platform) throw new HttpError(400, `body/model does not belong to platform ${platform}`);
}

export function registerConsoleRoutes(app: FastifyInstance, { repo, covers }: Deps): void {
  app.get<{ Querystring: { status?: ConsoleStatus; platform?: string } }>(
    '/api/consoles',
    {
      schema: {
        querystring: {
          type: 'object',
          properties: {
            status: { type: 'string', enum: CONSOLE_STATUSES },
            platform: { type: 'string', maxLength: 100 },
          },
        },
      },
    },
    async (req) => repo.list({ status: req.query.status, platform: req.query.platform || undefined }),
  );

  // Static, so it is cached for an hour like other reference data.
  app.get('/api/console-models', async (_req, reply) => {
    reply.header('Cache-Control', 'max-age=3600');
    return { platforms: modelsByPlatform().map((g) => ({ platform: g.platform, models: g.models.map(publicModel) })) };
  });

  // ADR-20 section 6: one suggestion per console without a model that the catalogue can say something about.
  app.get('/api/consoles/model-suggestions', async (_req, reply) => {
    reply.header('Cache-Control', 'no-store');
    return repo.list().items.flatMap((c) => (c.model === null ? (suggestModel(c) ?? []) : []));
  });

  app.get<{ Params: { id: number } }>('/api/consoles/:id', { schema: { params: idParams } }, async (req) => {
    const c = repo.get(req.params.id);
    if (!c) throw new HttpError(404, 'Console not found');
    return c;
  });

  app.post<{ Body: Body & Pick<ConsoleFields, 'platform' | 'status'> & { copyImageFrom?: number } }>(
    '/api/consoles',
    {
      schema: {
        body: {
          type: 'object',
          required: ['platform', 'status'],
          additionalProperties: false,
          properties: { ...editableProps, copyImageFrom: { type: 'integer', minimum: 1 } },
        },
      },
    },
    async (req, reply) => {
      assertDate(req.body);
      const { copyImageFrom, ...rest } = req.body;
      const body = clean(rest) as Body & Pick<ConsoleFields, 'platform' | 'status'>;
      assertModel(body.platform, body.model);
      const source = copyImageFrom === undefined ? undefined : repo.get(copyImageFrom);
      if (copyImageFrom !== undefined && !source) throw new HttpError(404, 'Console to copy the image from not found');
      let created = repo.create(body);
      // Best effort: a missing source file must not lose the new console.
      const copy = await covers.copy(source?.imageUrl, `console-${created.id}`).catch(() => undefined);
      if (copy) created = repo.setImage(created.id, copy) ?? created;
      return reply.status(201).send(created);
    },
  );

  app.patch<{ Params: { id: number }; Body: Body }>(
    '/api/consoles/:id',
    {
      schema: {
        params: idParams,
        body: { type: 'object', additionalProperties: false, properties: editableProps },
      },
    },
    async (req) => {
      assertDate(req.body);
      const body = clean(req.body ?? {});
      const current = repo.get(req.params.id);
      if (!current) throw new HttpError(404, 'Console not found');
      // The stored model must stay valid when only the platform changes.
      if (body.platform !== undefined || body.model !== undefined) {
        assertModel(body.platform ?? current.platform, body.model === undefined ? current.model : body.model);
      }
      const c = repo.update(req.params.id, body);
      if (!c) throw new HttpError(404, 'Console not found');
      return c;
    },
  );

  app.delete<{ Params: { id: number } }>('/api/consoles/:id', { schema: { params: idParams } }, async (req, reply) => {
    const c = repo.get(req.params.id);
    if (!c) throw new HttpError(404, 'Console not found');
    repo.delete(c.id);
    await covers.remove(c.photoUrl).catch((err: Error) => {
      req.log.warn({ consoleId: c.id, msg: err.message }, 'photo removal failed');
    });
    await covers.remove(c.imageUrl).catch((err: Error) => {
      req.log.warn({ consoleId: c.id, msg: err.message }, 'logo removal failed');
    });
    return reply.status(204).send();
  });
}
