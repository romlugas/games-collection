/** Client for the `ocr` service (ADR-15, ocr/README.md). Image bytes go out, text candidates come back. */
import { HttpError } from './errors.js';
import type { OcrCandidate } from './importMatch.js';

export const OCR_TIMEOUT_MS = 60_000;
export const OCR_HEALTH_TTL_MS = 60_000;
/** A failed probe is retried soon: `ocr` often starts after `app`, and the photo option must not stay hidden for a minute. */
export const OCR_UNHEALTHY_TTL_MS = 5_000;
const HEALTH_TIMEOUT_MS = 3_000;

export interface OcrOptions {
  url: string;
  fetchFn?: typeof fetch;
  timeoutMs?: number;
  healthTtlMs?: number;
  unhealthyTtlMs?: number;
}

export class OcrClient {
  private readonly base: string;
  private readonly fetchFn: typeof fetch;
  private readonly timeoutMs: number;
  private readonly healthTtlMs: number;
  private readonly unhealthyTtlMs: number;
  private healthy: boolean | undefined;
  private checkedAt = 0;
  private inflight: Promise<boolean> | undefined;

  constructor(opts: OcrOptions) {
    this.base = opts.url.replace(/\/+$/, '');
    this.fetchFn = opts.fetchFn ?? fetch;
    this.timeoutMs = opts.timeoutMs ?? OCR_TIMEOUT_MS;
    this.healthTtlMs = opts.healthTtlMs ?? OCR_HEALTH_TTL_MS;
    this.unhealthyTtlMs = Math.min(opts.unhealthyTtlMs ?? OCR_UNHEALTHY_TTL_MS, this.healthTtlMs);
  }

  /** True when `/health` answers. Cached for `healthTtlMs` when up, only `unhealthyTtlMs` when down; concurrent callers share one probe. */
  isHealthy(): Promise<boolean> {
    const ttl = this.healthy ? this.healthTtlMs : this.unhealthyTtlMs;
    if (this.healthy !== undefined && Date.now() - this.checkedAt < ttl) {
      return Promise.resolve(this.healthy);
    }
    this.inflight ??= this.probe().finally(() => {
      this.inflight = undefined;
    });
    return this.inflight;
  }

  private async probe(): Promise<boolean> {
    let ok = false;
    try {
      const res = await this.fetchFn(`${this.base}/health`, { signal: AbortSignal.timeout(HEALTH_TIMEOUT_MS) });
      await res.body?.cancel().catch(() => undefined);
      ok = res.ok;
    } catch {
      ok = false;
    }
    this.healthy = ok;
    this.checkedAt = Date.now();
    return ok;
  }

  /**
   * Sends the photo and returns title candidates. Errors are HttpErrors: 504 on the 60 s timeout, 503 when
   * `ocr` is unreachable or failing. `signal` is the client's: when it aborts, the OCR call is aborted too.
   */
  async analyze(image: Buffer, signal: AbortSignal): Promise<OcrCandidate[]> {
    const timeout = AbortSignal.timeout(this.timeoutMs);
    let res: Response;
    try {
      res = await this.fetchFn(`${this.base}/analyze`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/octet-stream' },
        body: image as unknown as ArrayBufferView<ArrayBuffer>, // a Buffer is a valid fetch body; no copy
        signal: AbortSignal.any([timeout, signal]),
      });
      if (!res.ok) {
        await res.body?.cancel().catch(() => undefined);
        throw statusError(res.status, res.headers.get('retry-after'));
      }
      return parseCandidates(await res.json());
    } catch (err) {
      if (err instanceof HttpError) throw err;
      if (signal.aborted) throw new HttpError(499, 'Request cancelled');
      if (timeout.aborted) throw new HttpError(504, 'Photo analysis timed out');
      this.healthy = false;
      this.checkedAt = Date.now();
      throw new HttpError(503, 'Photo analysis unavailable');
    }
  }
}

function statusError(status: number, retryAfter: string | null): HttpError {
  if (status === 429) return new RetryableError(429, 'Photo analysis is busy, try again shortly', retryAfter ?? '10');
  if (status === 413) return new HttpError(413, 'Photo is too large to analyse');
  if (status === 415 || status === 400) return new HttpError(415, 'Photo must be a readable JPG, PNG or WebP image');
  return new HttpError(503, 'Photo analysis failed');
}

export class RetryableError extends HttpError {
  constructor(status: number, message: string, readonly retryAfter: string) {
    super(status, message);
  }
}

function parseCandidates(body: unknown): OcrCandidate[] {
  const list = (body as { candidates?: unknown })?.candidates;
  if (!Array.isArray(list)) throw new HttpError(503, 'Photo analysis failed');
  const out: OcrCandidate[] = [];
  for (const c of list) {
    const text = typeof c?.text === 'string' ? c.text.trim() : '';
    if (!text) continue;
    const conf = typeof c.confidence === 'number' && Number.isFinite(c.confidence) ? c.confidence : 0;
    out.push({
      text,
      ...(typeof c.originalText === 'string' && c.originalText.trim()
        ? { originalText: c.originalText.trim() } : {}),
      ...(c.visualMatch === true ? { visualMatch: true } : {}),
      confidence: Math.min(1, Math.max(0, conf)),
      platformHint: typeof c.platformHint === 'string' && c.platformHint ? c.platformHint : null,
    });
  }
  return out;
}
