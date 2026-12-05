import type { FastifyInstance } from 'fastify';
import multipart from '@fastify/multipart';
import { detectImageExt } from '../covers.js';
import { HttpError } from '../errors.js';
import { matchCandidates } from '../importMatch.js';
import { RetryableError, type OcrClient } from '../ocr.js';
import type { MetadataProvider } from '../rawg.js';
import { rateLimitConfig } from '../security.js';

export const MAX_PHOTO_BYTES = 15 * 1024 * 1024;

interface Deps {
  ocr?: OcrClient;
  metadata: () => MetadataProvider | undefined;
  rawgBudgetMs?: number;
}

/**
 * ADR-15. The photo lives in memory for the length of one request: no file, no DB row, no log line
 * with bytes or text (only size, type, duration and row count).
 */
export function registerImportRoutes(app: FastifyInstance, { ocr, metadata, rawgBudgetMs }: Deps): void {
  // First probe at startup; the result is then refreshed at most once a minute.
  void ocr?.isHealthy();

  app.get('/api/import/status', async (_req, reply) => {
    reply.header('Cache-Control', 'no-store');
    return { enabled: ocr ? await ocr.isHealthy() : false };
  });

  // One analysis at a time for the whole app (the NAS CPU is weak, and each photo is a 15 MiB buffer).
  let busy = false;

  // Encapsulated: multipart parsing exists for this route only (ADR-3).
  app.register(async (scope) => {
    await scope.register(multipart, {
      limits: { fileSize: MAX_PHOTO_BYTES, files: 1, fields: 0, parts: 2 },
    });

    scope.post(
      '/api/import/photo',
      // Content-Length is checked against bodyLimit before parsing: the file plus multipart envelope.
      { bodyLimit: MAX_PHOTO_BYTES + 1024 * 1024, config: { rateLimit: rateLimitConfig(10, '10 minutes') } },
      async (req, reply) => {
        if (!ocr) throw new HttpError(503, 'Photo import disabled');
        // The multipart parser streams, so Fastify's bodyLimit does not apply: refuse early on Content-Length.
        if (Number(req.headers['content-length']) > MAX_PHOTO_BYTES + 1024 * 1024) throw tooLarge();
        if (busy) {
          reply.header('Retry-After', '10');
          throw new HttpError(429, 'Another photo is being analysed, try again shortly');
        }
        busy = true;
        const started = Date.now();
        const cancel = new AbortController();
        const onClose = (): void => {
          if (!reply.raw.writableFinished) cancel.abort();
        };
        reply.raw.on('close', onClose);
        let photo: Buffer | undefined;
        try {
          if (!req.isMultipart()) throw new HttpError(400, 'Expected multipart/form-data with a "file" field');
          try {
            const upload = await req.file();
            if (!upload || upload.fieldname !== 'file') throw new HttpError(400, 'Missing "file" field');
            photo = await upload.toBuffer();
            if (upload.file.truncated) throw tooLarge();
          } catch (err) {
            if (err instanceof HttpError) throw err;
            if ((err as { statusCode?: number }).statusCode === 413) throw tooLarge();
            throw new HttpError(400, 'Invalid multipart body');
          }
          if (photo.length === 0) throw new HttpError(400, 'Missing "file" field');
          const type = detectImageExt(photo);
          if (!type) throw new HttpError(415, 'Photo must be a JPG, PNG or WebP image');

          const found = await ocr.analyze(photo, cancel.signal);
          const size = photo.length;
          photo = undefined; // the bytes are no longer needed once OCR answered
          const candidates = await matchCandidates(found, metadata(), {
            budgetMs: rawgBudgetMs,
            signal: cancel.signal,
          });
          req.log.info(
            { size, type: type.slice(1), durationMs: Date.now() - started, candidates: candidates.length },
            'photo import analysed',
          );
          return { candidates };
        } catch (err) {
          if (err instanceof RetryableError) reply.header('Retry-After', err.retryAfter);
          throw err;
        } finally {
          photo = undefined;
          busy = false;
          reply.raw.off('close', onClose);
        }
      },
    );
  });
}

function tooLarge(): HttpError {
  return new HttpError(413, 'Photo is larger than 15 MiB');
}
