import fs from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import path from 'node:path';
import { HttpError } from './errors.js';
import { rawgResized } from './rawg.js';

const EXT_BY_TYPE: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
  'image/avif': '.avif',
};

const MAX_BYTES = 15 * 1024 * 1024;
const DOWNLOAD_TIMEOUT_MS = 20_000;

export const COVERS_PREFIX = '/covers/';

type FetchFn = typeof fetch;

/** Downloads cover images into `<dataDir>/covers` and maps them to `/covers/<file>` URLs. */
export class CoverStore {
  readonly dir: string;

  constructor(
    dataDir: string,
    private readonly fetchFn: FetchFn = fetch,
  ) {
    this.dir = path.join(dataDir, 'covers');
  }

  async init(): Promise<void> {
    await fs.mkdir(this.dir, { recursive: true });
  }

  private async fetchImage(url: string): Promise<{ data: Buffer; ext: string } | undefined> {
    const res = await this.fetchFn(url, { signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS) });
    if (!res.ok) return undefined;
    const type = (res.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase();
    const ext = EXT_BY_TYPE[type] ?? (path.extname(new URL(url).pathname).toLowerCase() || '.jpg');
    if (!Object.values(EXT_BY_TYPE).includes(ext)) return undefined;
    const data = Buffer.from(await res.arrayBuffer());
    if (data.length === 0 || data.length > MAX_BYTES) return undefined;
    return { data, ext };
  }

  /**
   * Downloads the image for a game and returns its public URL (`/covers/<file>`).
   * Prefers a 640px-wide variant to keep the NAS cache small, falling back to the original.
   */
  async download(gameId: number, imageUrl: string): Promise<string> {
    const candidates = [rawgResized(imageUrl, 640), imageUrl].filter(
      (u, i, all): u is string => !!u && all.indexOf(u) === i,
    );
    for (const url of candidates) {
      let img: { data: Buffer; ext: string } | undefined;
      try {
        img = await this.fetchImage(url);
      } catch {
        img = undefined;
      }
      if (!img) continue;
      await this.init();
      const file = `${gameId}-${Date.now()}-${randomBytes(8).toString('hex')}${img.ext}`;
      const tmp = path.join(this.dir, `.${file}.tmp`);
      await fs.writeFile(tmp, img.data);
      await fs.rename(tmp, path.join(this.dir, file));
      return COVERS_PREFIX + file;
    }
    throw new Error('Cover download failed');
  }

  /**
   * Downloads an image from a server-built URL (IGDB, ADR-19) and returns its public URL. The content
   * must really be of type `ext`. Throws a 502 / 504 HttpError and stores nothing when it fails.
   */
  async downloadImage(prefix: string, url: string, ext: '.jpg' | '.png'): Promise<string> {
    let data: Buffer;
    try {
      const res = await this.fetchFn(url, { signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS) });
      if (!res.ok) {
        await res.body?.cancel();
        throw new HttpError(502, `Image download failed (HTTP ${res.status})`);
      }
      data = Buffer.from(await res.arrayBuffer());
    } catch (err) {
      if (err instanceof HttpError) throw err;
      if ((err as Error).name === 'TimeoutError') throw new HttpError(504, 'Image download timed out');
      throw new HttpError(502, 'Image download failed');
    }
    if (data.length > MAX_BYTES || detectImageExt(data) !== ext) {
      throw new HttpError(502, 'Image download failed: not a usable image');
    }
    return this.store(prefix, data, ext);
  }

  /**
   * Stores an uploaded image under a new random file name (never derived from user input)
   * and returns its public URL. The extension comes from the detected image type.
   */
  async saveUpload(owner: number | `photo-${number}`, data: Buffer, ext: string): Promise<string> {
    return this.store(String(owner), data, ext);
  }

  /**
   * Copies a stored image to a new file name (ADR-20) so two owners never share one file.
   * Returns the new public URL, or undefined when the source is not a local file or is gone.
   */
  async copy(sourceUrl: string | null | undefined, prefix: string): Promise<string | undefined> {
    if (!sourceUrl || !sourceUrl.startsWith(COVERS_PREFIX)) return undefined;
    const file = path.basename(sourceUrl.slice(COVERS_PREFIX.length));
    if (!file || file.startsWith('.')) return undefined;
    let data: Buffer;
    try {
      data = await fs.readFile(path.join(this.dir, file));
    } catch {
      return undefined;
    }
    return this.store(prefix, data, path.extname(file).toLowerCase() || '.png');
  }

  /** Atomic write under a new file name; `prefix` and `ext` are server-chosen. */
  private async store(prefix: string, data: Buffer, ext: string): Promise<string> {
    await this.init();
    const file = `${prefix}-${Date.now()}-${randomBytes(6).toString('hex')}${ext}`;
    const tmp = path.join(this.dir, `.${file}.tmp`);
    await fs.writeFile(tmp, data);
    await fs.rename(tmp, path.join(this.dir, file));
    return COVERS_PREFIX + file;
  }

  /** Deletes a cached cover given its public URL. Ignores non-local URLs and missing files. */
  async remove(coverUrl: string | null | undefined): Promise<void> {
    if (!coverUrl || !coverUrl.startsWith(COVERS_PREFIX)) return;
    const file = path.basename(coverUrl.slice(COVERS_PREFIX.length));
    if (!file || file.startsWith('.')) return;
    await fs.rm(path.join(this.dir, file), { force: true });
  }
}

/** Detects JPG/PNG/WebP from the leading bytes. Returns the file extension, or undefined. */
export function detectImageExt(data: Buffer): '.jpg' | '.png' | '.webp' | undefined {
  if (data.length >= 3 && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) return '.jpg';
  if (data.length >= 8 && data.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return '.png';
  }
  if (data.length >= 12 && data.toString('latin1', 0, 4) === 'RIFF' && data.toString('latin1', 8, 12) === 'WEBP') {
    return '.webp';
  }
  return undefined;
}
