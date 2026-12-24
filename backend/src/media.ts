import fs from 'node:fs';
import path from 'node:path';
import type { FastifyInstance } from 'fastify';
import { stillActive } from './context.js';
import type { DB } from './db.js';
import { HttpError } from './errors.js';

// Server writes and the media index must commit together, including replacements.
function indexMedia(db: DB) {
  const sources = [
    [
      'games',
      'game_id',
      {
        cover: 'NEW.cover_url',
        backdrop: 'NEW.backdrop_url',
        front: "json_extract(NEW.photos,'$.front')",
        back: "json_extract(NEW.photos,'$.back')",
        contents: "json_extract(NEW.photos,'$.contents')",
      },
    ],
    ['consoles', 'console_id', { logo: 'NEW.image_url', photo: 'NEW.photo_url' }],
    ['virtual_games', 'appId', { cover: "json_extract(NEW.metadata,'$.cover')" }],
  ] as const;
  for (const [table, key, columns] of sources) {
    const virtual = key === 'appId';
    for (const event of ['INSERT', 'UPDATE']) {
      const insert = Object.entries(columns)
        .map(
          ([slot, expr]) =>
            `INSERT INTO media_refs(filename,collection_id,slot,${key}${virtual ? ',provider' : ''})
         SELECT substr(${expr},9),NEW.collection_id,'${slot}',${virtual ? 'NEW.appId,NEW.provider' : 'NEW.id'}
         WHERE ${expr} GLOB '/covers/*';`,
        )
        .join('\n');
      db.exec(`CREATE TEMP TRIGGER IF NOT EXISTS index_${table}_${event} AFTER ${event} ON main.${table}
        BEGIN
          DELETE FROM media_refs WHERE collection_id=NEW.collection_id AND
            ${virtual ? 'appId=NEW.appId AND provider=NEW.provider' : key + '=NEW.id'};
          ${insert}
        END`);
    }
  }
}

const mediaFields = new Set([
  'cover',
  'coverUrl',
  'backdropUrl',
  'imageUrl',
  'photoUrl',
  'front',
  'back',
  'contents',
]);
function urls(value: unknown, context: string, key = ''): unknown {
  if (typeof value === 'string' && mediaFields.has(key) && value.startsWith('/covers/'))
    return '/media/' + context + '/' + value.slice(8);
  if (Array.isArray(value)) return value.map((v) => urls(v, context));
  if (value && typeof value === 'object')
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, urls(v, context, k)]));
  return value;
}

export function registerMedia(app: FastifyInstance, db: DB, dir: string) {
  indexMedia(db);
  app.addHook('preSerialization', async (req, reply, payload) => {
    if (
      !req.atlas ||
      reply.statusCode >= 400 ||
      !/^\/api\/(games|consoles|virtual|steam)\b/.test(req.routeOptions.url ?? '')
    )
      return payload;
    return urls(payload, req.atlas.contextId);
  });
  const owned = db.prepare('SELECT 1 FROM media_refs WHERE filename=? AND collection_id=?');
  const types: Record<string, string> = {
    '.png': 'image/png',
    '.webp': 'image/webp',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
  };
  app.get<{ Params: { context: string; name: string } }>('/media/:context/:name', async (req, reply) => {
    const { name } = req.params;
    const type = types[path.extname(name).toLowerCase()];
    const missing = new HttpError(404, 'Not found');
    if (!type || !/^[a-zA-Z0-9_-][a-zA-Z0-9_.-]*$/.test(name) || !owned.get(name, stillActive().collectionId))
      throw missing;
    const file = path.join(dir, name);
    let fd: number;
    try {
      if (!fs.lstatSync(file).isFile()) throw missing;
      fd = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
    } catch {
      throw missing;
    }
    return reply
      .type(type)
      .header('Cross-Origin-Resource-Policy', 'same-origin')
      .send(fs.createReadStream(file, { fd, autoClose: true }));
  });
}
