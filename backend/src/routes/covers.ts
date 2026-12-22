import type { FastifyInstance } from 'fastify';
import multipart from '@fastify/multipart';
import { detectImageExt, type CoverStore } from '../covers.js';
import { HttpError } from '../errors.js';
import type { ConsoleRepository } from '../consoles.js';
import type { GameRepository } from '../games.js';

export const MAX_COVER_BYTES = 5 * 1024 * 1024;

interface Deps {
  repo: GameRepository;
  consoles: ConsoleRepository;
  covers: CoverStore;
}

const idParams = {
  type: 'object',
  required: ['id'],
  properties: { id: { type: 'integer', minimum: 1 } },
} as const;

export function registerCoverRoutes(app: FastifyInstance, { repo, consoles, covers }: Deps): void {
  registerUpload(app, covers, '/api/games/:id/cover', {
    label: 'Game',
    owner: id => id,
    get: id => repo.get(id),
    url: game => game.coverUrl,
    set: (id, url) => repo.update(id, { coverUrl: url, coverSource: url ? 'upload' : null }),
  });
  for (const slot of ['front', 'back', 'contents'] as const) {
    registerUpload(app, covers, `/api/games/:id/photos/${slot}`, {
      label: 'Game',
      owner: id => `photo-${id}`,
      get: id => repo.get(id),
      url: game => game.photos[slot] ?? null,
      set: (id, url) => {
        const game = repo.get(id);
        if (!game) return undefined;
        const photos = { ...game.photos };
        if (url) photos[slot] = url;
        else delete photos[slot];
        return repo.update(id, { photos });
      },
    });
  }
  registerUpload(app, covers, '/api/consoles/:id/photo', {
    label: 'Console',
    owner: id => `photo-${id}`,
    get: id => consoles.get(id),
    url: c => c.photoUrl,
    set: (id, url) => consoles.setPhoto(id, url),
  });
}

function registerUpload<T>(app: FastifyInstance, covers: CoverStore, path: string, media: {
  label: string;
  owner: (id: number) => number | `photo-${number}`;
  get: (id: number) => T | undefined;
  url: (item: T) => string | null;
  set: (id: number, url: string | null) => T | undefined;
}) {
  const missing = () => new HttpError(404, media.label + ' not found');
  // Keep multipart parsing local to upload routes.
  app.register(async (scope) => {
    await scope.register(multipart, {
      limits: { fileSize: MAX_COVER_BYTES, files: 1, fields: 0, parts: 2 },
    });
    scope.post<{ Params: { id: number } }>(
      path,
      { bodyLimit: MAX_COVER_BYTES + 1024 * 1024, schema: { params: idParams } },
      async (req) => {
        const { id } = req.params;
        if (!media.get(id)) throw missing();
        if (!req.isMultipart()) throw new HttpError(400, 'Expected multipart/form-data with a "file" field');

        let upload;
        try {
          upload = await req.file();
        } catch (err) {
          if ((err as { statusCode?: number }).statusCode === 413) throw tooLarge();
          throw new HttpError(400, 'Invalid multipart body');
        }
        if (!upload || upload.fieldname !== 'file') throw new HttpError(400, 'Missing "file" field');

        let data: Buffer;
        try {
          data = await upload.toBuffer();
        } catch (err) {
          if ((err as { statusCode?: number }).statusCode === 413) throw tooLarge();
          throw new HttpError(400, 'Invalid multipart body');
        }
        if (upload.file.truncated) throw tooLarge();
        if (data.length === 0) throw new HttpError(400, 'Missing "file" field');

        // Trust the content, not the file name or the client's MIME type.
        const ext = detectImageExt(data);
        if (!ext) throw new HttpError(415, 'Image must be a JPG, PNG or WebP image');

        const newUrl = await covers.saveUpload(media.owner(id), data, ext);
        let updated;
        let previous;
        try {
          // Re-read after the upload, then swap synchronously before deleting the old file.
          const current = media.get(id);
          if (!current) throw missing();
          previous = media.url(current);
          updated = media.set(id, newUrl);
          if (!updated) throw missing();
        } catch (err) {
          await covers.remove(newUrl).catch(() => undefined);
          throw err;
        }
        await covers.remove(previous).catch((err: Error) => {
          req.log.warn({ id, msg: err.message }, 'previous image removal failed');
        });
        return updated;
      },
    );
  });

  app.delete<{ Params: { id: number } }>(path, { schema: { params: idParams } }, async (req) => {
    const { id } = req.params;
    const item = media.get(id);
    if (!item) throw missing();
    const updated = media.set(id, null);
    if (!updated) throw missing();
    await covers.remove(media.url(item)).catch((err: Error) => {
      req.log.warn({ id, msg: err.message }, 'image removal failed');
    });
    return updated;
  });
}

function tooLarge(): HttpError {
  return new HttpError(413, 'Image is larger than 5 MiB');
}
