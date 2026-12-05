import type { FastifyInstance } from 'fastify';
import multipart from '@fastify/multipart';
import { detectImageExt, type CoverStore } from '../covers.js';
import { HttpError } from '../errors.js';
import type { GameRepository } from '../games.js';

export const MAX_COVER_BYTES = 5 * 1024 * 1024;

interface Deps {
  repo: GameRepository;
  covers: CoverStore;
}

const idParams = {
  type: 'object',
  required: ['id'],
  properties: { id: { type: 'integer', minimum: 1 } },
} as const;

export function registerCoverRoutes(app: FastifyInstance, { repo, covers }: Deps): void {
  // Encapsulated: multipart parsing exists for the upload route only (ADR-3).
  app.register(async (scope) => {
    await scope.register(multipart, {
      limits: { fileSize: MAX_COVER_BYTES, files: 1, fields: 0, parts: 2 },
    });

    scope.post<{ Params: { id: number } }>(
      '/api/games/:id/cover',
      // Fastify checks Content-Length against bodyLimit before multipart parsing: allow the 5 MiB file plus envelope.
      { bodyLimit: MAX_COVER_BYTES + 1024 * 1024, schema: { params: idParams } },
      async (req) => {
        const game = repo.get(req.params.id);
        if (!game) throw new HttpError(404, 'Game not found');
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
        if (!ext) throw new HttpError(415, 'Cover must be a JPG, PNG or WebP image');

        const newUrl = await covers.saveUpload(game.id, data, ext);
        let updated;
        let previous: string | null | undefined;
        try {
          // Read now: the cover may have changed while the upload was in flight.
          previous = repo.get(game.id)?.coverUrl;
          updated = repo.update(game.id, { coverUrl: newUrl, coverSource: 'upload' });
        } catch (err) {
          await covers.remove(newUrl).catch(() => undefined);
          throw err;
        }
        if (!updated) {
          // Game deleted while the upload was in flight.
          await covers.remove(newUrl).catch(() => undefined);
          throw new HttpError(404, 'Game not found');
        }
        // Old file goes only after the DB points at the new one.
        await covers.remove(previous).catch((err: Error) => {
          req.log.warn({ gameId: game.id, msg: err.message }, 'previous cover removal failed');
        });
        return updated;
      },
    );
  });

  app.delete<{ Params: { id: number } }>(
    '/api/games/:id/cover',
    { schema: { params: idParams } },
    async (req) => {
      const game = repo.get(req.params.id);
      if (!game) throw new HttpError(404, 'Game not found');
      const updated = repo.update(game.id, { coverUrl: null, coverSource: null })!;
      await covers.remove(game.coverUrl).catch((err: Error) => {
        req.log.warn({ gameId: game.id, msg: err.message }, 'cover removal failed');
      });
      return updated;
    },
  );
}

function tooLarge(): HttpError {
  return new HttpError(413, 'Cover is larger than 5 MiB');
}
