import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** ADR-14: the repository is a constant, not a setting. */
export const RELEASES_API_URL = 'https://api.github.com/repos/romlugas/games-collection/releases/latest';
export const RELEASES_URL_PREFIX = 'https://github.com/romlugas/games-collection/releases/';
export const RELEASES_FALLBACK_URL = 'https://github.com/romlugas/games-collection/releases';
export const CACHE_MS = 24 * 60 * 60 * 1000;
export const TIMEOUT_MS = 5000;

export interface VersionInfo {
  version: string;
  updateCheck: boolean;
  latest: string | null;
  url: string | null;
  updateAvailable: boolean;
}

export interface WarnLogger {
  warn(obj: Record<string, unknown>, msg: string): void;
}

/** Reads `version` from backend/package.json (next to src/ or dist/). Appends `-dev` outside production. */
export function readAppVersion(env: NodeJS.ProcessEnv = process.env): string {
  const here = path.dirname(fileURLToPath(import.meta.url));
  let version = '0.0.0';
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(here, '..', 'package.json'), 'utf8')) as { version?: unknown };
    if (typeof pkg.version === 'string' && pkg.version) version = pkg.version;
  } catch {
    // keep the placeholder; the version is informational only
  }
  return env.NODE_ENV === 'production' ? version : `${version}-dev`;
}

/** Strict `vX.Y.Z` / `X.Y.Z` (digits only). Returns the normalised `X.Y.Z` or undefined. */
export function parseTag(tag: unknown): string | undefined {
  if (typeof tag !== 'string') return undefined;
  const m = /^v?(\d{1,9})\.(\d{1,9})\.(\d{1,9})$/.exec(tag.trim());
  return m ? `${Number(m[1])}.${Number(m[2])}.${Number(m[3])}` : undefined;
}

/** True when `latest` is strictly greater than `current` (any `-suffix` of `current` is ignored). */
export function isNewer(latest: string, current: string): boolean {
  const a = parseTag(latest);
  const b = parseTag(current.split('-')[0]);
  if (!a || !b) return false;
  const x = a.split('.').map(Number);
  const y = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) {
    if (x[i] !== y[i]) return x[i] > y[i];
  }
  return false;
}

interface Latest {
  latest: string;
  url: string;
}

export interface UpdateCheckerOptions {
  version: string;
  /** Undefined = check off: no network call is ever made. */
  token?: string;
  fetchFn?: typeof fetch;
  now?: () => number;
  log?: WarnLogger;
}

export class UpdateChecker {
  private cache?: { at: number; result: Latest | null };
  private inflight?: Promise<Latest | null>;
  private readonly fetchFn: typeof fetch;
  private readonly now: () => number;

  constructor(private readonly opts: UpdateCheckerOptions) {
    this.fetchFn = opts.fetchFn ?? ((...args) => fetch(...args));
    this.now = opts.now ?? Date.now;
  }

  get enabled(): boolean {
    return !!this.opts.token;
  }

  async info(): Promise<VersionInfo> {
    const version = this.opts.version;
    if (!this.enabled) return { version, updateCheck: false, latest: null, url: null, updateAvailable: false };
    const r = await this.get();
    return {
      version,
      updateCheck: true,
      latest: r?.latest ?? null,
      url: r?.url ?? null,
      updateAvailable: r ? isNewer(r.latest, version) : false,
    };
  }

  private get(): Promise<Latest | null> {
    if (this.cache && this.now() - this.cache.at < CACHE_MS) return Promise.resolve(this.cache.result);
    this.inflight ??= this.fetchLatest()
      .then((result) => {
        this.cache = { at: this.now(), result };
        return result;
      })
      .finally(() => {
        this.inflight = undefined;
      });
    return this.inflight;
  }

  private fail(kind: string, status?: number): null {
    // Status or kind only: never the token, never headers, never the error message.
    this.opts.log?.warn({ kind, ...(status !== undefined ? { status } : {}) }, 'update check failed');
    return null;
  }

  private async fetchLatest(): Promise<Latest | null> {
    let res: Response;
    try {
      res = await this.fetchFn(RELEASES_API_URL, {
        headers: {
          Authorization: `Bearer ${this.opts.token}`,
          Accept: 'application/vnd.github+json',
          'X-GitHub-Api-Version': '2022-11-28',
          'User-Agent': 'games-collection-update-check',
        },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (err) {
      const name = (err as { name?: string } | null)?.name;
      return this.fail(name === 'TimeoutError' || name === 'AbortError' ? 'timeout' : 'network');
    }
    if (!res.ok) {
      const kind =
        res.status === 401 ? 'unauthorized' : res.status === 403 || res.status === 429 ? 'rate-limited' : res.status === 404 ? 'not-found' : 'http';
      return this.fail(kind, res.status);
    }
    let body: unknown;
    try {
      body = await res.json();
    } catch {
      return this.fail('bad-json');
    }
    const rec = (body && typeof body === 'object' ? body : {}) as { tag_name?: unknown; html_url?: unknown };
    const latest = parseTag(rec.tag_name);
    if (!latest) return this.fail('invalid-tag');
    const url =
      typeof rec.html_url === 'string' && rec.html_url.startsWith(RELEASES_URL_PREFIX) ? rec.html_url : RELEASES_FALLBACK_URL;
    return { latest, url };
  }
}
