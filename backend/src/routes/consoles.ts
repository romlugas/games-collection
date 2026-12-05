import type { FastifyInstance } from 'fastify';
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

  app.get<{ Params: { id: number } }>('/api/consoles/:id', { schema: { params: idParams } }, async (req) => {
    const c = repo.get(req.params.id);
    if (!c) throw new HttpError(404, 'Console not found');
    return c;
  });

  app.post<{ Body: Body & Pick<ConsoleFields, 'platform' | 'status'> }>(
    '/api/consoles',
    {
      schema: {
        body: {
          type: 'object',
          required: ['platform', 'status'],
          additionalProperties: false,
          properties: editableProps,
        },
      },
    },
    async (req, reply) => {
      assertDate(req.body);
      const body = clean(req.body) as Body & Pick<ConsoleFields, 'platform' | 'status'>;
      return reply.status(201).send(repo.create(body));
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
      const c = repo.update(req.params.id, clean(req.body ?? {}));
      if (!c) throw new HttpError(404, 'Console not found');
      return c;
    },
  );

  app.delete<{ Params: { id: number } }>('/api/consoles/:id', { schema: { params: idParams } }, async (req, reply) => {
    const c = repo.get(req.params.id);
    if (!c) throw new HttpError(404, 'Console not found');
    repo.delete(c.id);
    await covers.remove(c.imageUrl).catch((err: Error) => {
      req.log.warn({ consoleId: c.id, msg: err.message }, 'logo removal failed');
    });
    return reply.status(204).send();
  });
}
