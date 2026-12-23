/**
 * Minimal IGDB (https://api-docs.igdb.com/) client, ADR-19. Server-side only: the Twitch client
 * secret and the access token must never be logged, returned or put in an error message.
 */
import { setTimeout as sleep } from 'node:timers/promises';
import { HttpError } from './errors.js';

const TOKEN_URL = 'https://id.twitch.tv/oauth2/token';
const API_URL = 'https://api.igdb.com/v4';
const IMAGE_URL = 'https://images.igdb.com/igdb/image/upload';

/** The only form of image reference accepted from a client or from IGDB. */
export const IMAGE_ID_PATTERN = '^[a-z0-9]{1,64}$';
const IMAGE_ID = new RegExp(IMAGE_ID_PATTERN);

/** Sizes of ADR-19. Logos use t_720p / t_logo_med: t_logo_med_2x flattens transparent logos. */
export const IMAGE_SIZES = {
  cover: { stored: 't_cover_big_2x', preview: 't_cover_big', ext: '.jpg' },
  logo: { stored: 't_720p', preview: 't_logo_med', ext: '.png' },
} as const;

export function imageUrl(kind: keyof typeof IMAGE_SIZES, variant: 'stored' | 'preview', imageId: string): string {
  if (!IMAGE_ID.test(imageId)) throw new HttpError(400, 'Invalid image id');
  const size = IMAGE_SIZES[kind];
  return `${IMAGE_URL}/${size[variant]}/${imageId}${size.ext}`;
}

const REQUEST_TIMEOUT_MS = 10_000;
const TOKEN_REFRESH_MARGIN_MS = 5 * 60 * 1000;
const RETRY_429_DELAY_MS = 1000;
const RETRY_AFTER_SECONDS = 2;
const SEARCH_LIMIT = 12;
const PLATFORM_SEARCH_LIMIT = 10;
const MAX_LOGOS = 50;

export class IgdbError extends HttpError {
  constructor(
    statusCode: number,
    message: string,
    /** Seconds, sent as `Retry-After`. */
    readonly retryAfter?: number,
  ) {
    super(statusCode, message);
    this.name = 'IgdbError';
  }
}

/** Twitch refused the Client ID / Client Secret pair. */
export class CredentialsRejected extends IgdbError {
  constructor() {
    super(502, 'Twitch rejected the IGDB credentials');
    this.name = 'CredentialsRejected';
  }
}

const busy = (): IgdbError => new IgdbError(429, 'IGDB is busy, try again shortly', RETRY_AFTER_SECONDS);

export interface QueueOptions {
  perSecond?: number;
  maxActive?: number;
  maxWaiting?: number;
  now?: () => number;
}

/** Gate for api.igdb.com: caps calls started per rolling second, calls in flight and calls waiting. */
export class IgdbQueue {
  private readonly perSecond: number;
  private readonly maxActive: number;
  private readonly maxWaiting: number;
  private readonly now: () => number;
  private readonly waiting: (() => void)[] = [];
  private starts: number[] = [];
  private active = 0;
  private timer: NodeJS.Timeout | undefined;

  constructor(opts: QueueOptions = {}) {
    this.perSecond = opts.perSecond ?? 4;
    this.maxActive = opts.maxActive ?? 4;
    this.maxWaiting = opts.maxWaiting ?? 100;
    this.now = opts.now ?? (() => performance.now());
  }

  run<T>(task: () => Promise<T>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const start = (): void => {
        this.active++;
        this.starts.push(this.now());
        void new Promise<T>((r) => r(task())).then(resolve, reject).finally(() => {
          this.active--;
          this.pump();
        });
      };
      this.waiting.push(start);
      this.pump();
      // Still last in line and over the limit: refuse it.
      if (this.waiting.length > this.maxWaiting && this.waiting.at(-1) === start) {
        this.waiting.pop();
        reject(busy());
      }
    });
  }

  private pump(): void {
    while (this.waiting.length > 0 && this.active < this.maxActive) {
      const now = this.now();
      this.starts = this.starts.filter((t) => now - t < 1000);
      if (this.starts.length >= this.perSecond) {
        this.timer ??= setTimeout(
          () => {
            this.timer = undefined;
            this.pump();
          },
          Math.max(1, Math.ceil(this.starts[0] + 1000 - now)),
        );
        return;
      }
      this.waiting.shift()!();
    }
  }
}

/** One queue for the whole process, whatever the credentials in force. */
export const sharedIgdbQueue = new IgdbQueue();

export interface IgdbClientOptions {
  fetchFn?: typeof fetch;
  queue?: IgdbQueue;
  now?: () => number;
  timeoutMs?: number;
  retryDelayMs?: number;
}

export interface SteamMetadata {
  releaseDate: string | null;
  igdbId: number;
  title: string;
  genres: string[];
  cover: string | null;
  year: number | null;
}

export interface IgdbGame {
  releaseDate?: string | null;
  igdbId: number;
  title: string;
  year: number | null;
  genres?: string[];
  /** Abbreviations, for display only. */
  platforms: string[];
  platformIds: number[];
  imageId: string;
}

export interface IgdbLogo {
  igdbPlatformId: number;
  name: string;
  /** Null for the platform's own logo. */
  version: string | null;
  imageId: string;
}

interface RawImage {
  image_id?: unknown;
}

interface RawGame {
  genres?: {name:string}[];
  id: number;
  name?: string;
  first_release_date?: number;
  platforms?: { id?: number; name?: string; abbreviation?: string }[];
  cover?: RawImage;
}

interface RawPlatform {
  id: number;
  name?: string;
  platform_logo?: RawImage;
  versions?: { name?: string; platform_logo?: RawImage }[];
}

const validImageId = (image: RawImage | undefined): string | undefined =>
  typeof image?.image_id === 'string' && IMAGE_ID.test(image.image_id) ? image.image_id : undefined;

/** Text placed between double quotes in a query: nothing that could end the string. */
function quotable(text: string): string {
  return text.replace(/["\\\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
}

function releaseDate(game: RawGame) {
  const d = new Date((game.first_release_date ?? NaN) * 1000);
  return Number.isFinite(d.getTime()) ? d.toISOString().slice(0, 10) : null;
}

function steamMetadata(game: RawGame): SteamMetadata {
  const image = validImageId(game.cover);
  const date = releaseDate(game);
  return {
    igdbId: game.id, title: game.name!, genres: game.genres?.map(g => g.name) ?? [],
    cover: image ? imageUrl('cover', 'preview', image) : null,
    releaseDate: date, year: date ? Number(date.slice(0, 4)) : null,
  };
}

function toGame(raw: RawGame): IgdbGame | undefined {
  const imageId = validImageId(raw.cover);
  if (!imageId || !raw.name) return undefined;
  const platforms = raw.platforms ?? [];
  const released = typeof raw.first_release_date === 'number' ? new Date(raw.first_release_date * 1000) : undefined;
  const year = released?.getUTCFullYear();
  return {
    igdbId: raw.id,
    title: raw.name,
    ...(raw.genres ? {genres:raw.genres.map(g=>g.name)} : {}),
    year: year !== undefined && Number.isFinite(year) ? year : null,
    platforms: platforms.map((p) => p.abbreviation || p.name).filter((n): n is string => !!n),
    platformIds: platforms.map((p) => p.id).filter((id): id is number => typeof id === 'number'),
    imageId,
  };
}

/** Each platform's own logo, then its version logos; the same image is listed once. */
function toLogos(platforms: RawPlatform[]): IgdbLogo[] {
  const seen = new Set<string>();
  const logos: IgdbLogo[] = [];
  const add = (p: RawPlatform, version: string | null, image: RawImage | undefined): void => {
    const imageId = validImageId(image);
    if (!imageId || seen.has(imageId)) return;
    seen.add(imageId);
    logos.push({ igdbPlatformId: p.id, name: p.name ?? '', version, imageId });
  };
  for (const p of platforms) {
    add(p, null, p.platform_logo);
    for (const v of p.versions ?? []) add(p, v.name ?? '', v.platform_logo);
  }
  return logos.slice(0, MAX_LOGOS);
}

const PLATFORM_FIELDS = 'fields name, platform_logo.image_id, versions.name, versions.platform_logo.image_id;';

export class IgdbClient {
  private readonly fetchFn: typeof fetch;
  private readonly queue: IgdbQueue;
  private readonly now: () => number;
  private readonly timeoutMs: number;
  private readonly retryDelayMs: number;
  private token: { value: string; expiresAt: number } | undefined;
  private pendingToken: Promise<string> | undefined;

  constructor(
    private readonly clientId: string,
    private readonly clientSecret: string,
    opts: IgdbClientOptions = {},
  ) {
    this.fetchFn = opts.fetchFn ?? fetch;
    this.queue = opts.queue ?? sharedIgdbQueue;
    this.now = opts.now ?? Date.now;
    this.timeoutMs = opts.timeoutMs ?? REQUEST_TIMEOUT_MS;
    this.retryDelayMs = opts.retryDelayMs ?? RETRY_429_DELAY_MS;
  }

  /** False when Twitch refuses the pair. Throws a 502 IgdbError when it cannot be checked. */
  async verify(): Promise<boolean> {
    try {
      await this.accessToken();
      return true;
    } catch (err) {
      if (err instanceof CredentialsRejected) return false;
      if (err instanceof IgdbError) throw new IgdbError(502, err.message);
      throw err;
    }
  }

  async searchGames(query: string, platformId?: number, includeGenres = false): Promise<IgdbGame[]> {
    const text = quotable(query);
    if (!text) return [];
    const where = platformId === undefined ? 'cover != null' : `cover != null & platforms = (${platformId})`;
    const rows = await this.query<RawGame>(
      'games',
      `search "${text}"; fields name, first_release_date, platforms.abbreviation, platforms.name, cover.image_id${includeGenres ? ", genres.name" : ""}; ` +
        `where ${where}; limit ${SEARCH_LIMIT};`,
    );
    return rows
      .map(raw => {
        const game = toGame(raw);
        if (game && includeGenres) game.releaseDate = releaseDate(raw);
        return game;
      })
      .filter((g): g is IgdbGame => !!g)
      .slice(0, SEARCH_LIMIT);
  }

  /** Resolve PC releases by Steam AppID in batches; never infer ownership from a title. */
  async steamMatches(ids: number[]) {
    const matches = new Map<number, SteamMetadata[]>();
    const uids = ids.filter(Number.isSafeInteger).map(id => '"' + id + '"').join(',');
    if (!uids) return matches;
    const rows = await this.query<{uid: string; game?: RawGame}>(
      'external_games',
      'fields uid,game.name,game.first_release_date,game.cover.image_id,game.genres.name; ' +
      `where external_game_source.name ~ "Steam" & uid = (${uids}); limit 500;`,
    );
    for (const {uid,game} of rows) {
      const appId = Number(uid);
      if (!game?.id || !game.name || !ids.includes(appId)) continue;
      const list = matches.get(appId) ?? [];
      if (list.some(g => g.igdbId === game.id)) continue;
      list.push(steamMetadata(game));
      matches.set(appId, list);
    }
    return matches;
  }

  /** Keep edition qualifiers intact. Title-only results always require confirmation. */
  async steamTitles(titles: string[]) {
    const names = [...new Set(titles.map(quotable).filter(t => t && t.length <= 180))];
    if (!names.length) return [];
    const rows = await this.query<RawGame>('games',
      'fields name,first_release_date,cover.image_id,genres.name; ' +
      `where platforms = (6) & name = (${names.map(n => '"' + n + '"').join(',')}); limit 500;`);
    return rows.filter(g => g.id && g.name).map(steamMetadata);
  }

  async platformLogos(platformId: number): Promise<IgdbLogo[]> {
    return toLogos(await this.query<RawPlatform>('platforms', `${PLATFORM_FIELDS} where id = ${platformId}; limit 1;`));
  }

  /** Case-insensitive "name contains"; a platform named exactly like the query comes first. */
  async searchPlatformLogos(name: string): Promise<IgdbLogo[]> {
    const text = quotable(name.replaceAll('*', ' '));
    if (!text) return [];
    const rows = await this.query<RawPlatform>(
      'platforms',
      `${PLATFORM_FIELDS} where name ~ *"${text}"*; limit ${PLATFORM_SEARCH_LIMIT};`,
    );
    const exact = (p: RawPlatform): number => (p.name?.toLowerCase() === text.toLowerCase() ? 0 : 1);
    return toLogos([...rows].sort((a, b) => exact(a) - exact(b)));
  }

  private async query<T>(endpoint: string, body: string): Promise<T[]> {
    let refreshed = false;
    let waited = false;
    for (;;) {
      const token = await this.accessToken();
      const { status, data } = await this.queue.run(() =>
        this.request('IGDB', `${API_URL}/${endpoint}`, {
          headers: {
            Accept: 'application/json',
            'Client-ID': this.clientId,
            Authorization: `Bearer ${token}`,
            'Content-Type': 'text/plain',
          },
          body,
        }),
      );
      if (status === 401 && !refreshed) {
        refreshed = true;
        // Another call may have replaced the token already.
        if (this.token?.value === token) this.token = undefined;
        continue;
      }
      if (status === 429) {
        if (waited) throw busy();
        waited = true;
        await sleep(this.retryDelayMs);
        continue;
      }
      if (status < 200 || status >= 300) throw new IgdbError(502, `IGDB error (HTTP ${status})`);
      if (!Array.isArray(data)) throw new IgdbError(502, 'IGDB sent an invalid answer');
      return data as T[];
    }
  }

  /** Cached in memory only; concurrent callers share one token request. */
  private accessToken(): Promise<string> {
    if (this.token && this.token.expiresAt - this.now() >= TOKEN_REFRESH_MARGIN_MS) {
      return Promise.resolve(this.token.value);
    }
    this.pendingToken ??= this.requestToken().finally(() => {
      this.pendingToken = undefined;
    });
    return this.pendingToken;
  }

  private async requestToken(): Promise<string> {
    const url = new URL(TOKEN_URL);
    url.searchParams.set('client_id', this.clientId);
    url.searchParams.set('client_secret', this.clientSecret);
    url.searchParams.set('grant_type', 'client_credentials');
    const requestedAt = this.now();
    const { status, data } = await this.request('Twitch', url, { headers: { Accept: 'application/json' } });
    if (status === 400 || status === 401 || status === 403) throw new CredentialsRejected();
    if (status < 200 || status >= 300) throw new IgdbError(502, `Twitch error (HTTP ${status})`);
    const answer = data as { access_token?: unknown; expires_in?: unknown } | undefined;
    if (typeof answer?.access_token !== 'string' || typeof answer.expires_in !== 'number') {
      throw new IgdbError(502, 'Twitch sent an invalid answer');
    }
    this.token = { value: answer.access_token, expiresAt: requestedAt + answer.expires_in * 1000 };
    return answer.access_token;
  }

  /** POST with the 10 s timeout. `data` is the parsed body of a successful answer. */
  private async request(
    who: 'IGDB' | 'Twitch',
    url: string | URL,
    init: RequestInit,
  ): Promise<{ status: number; data: unknown }> {
    try {
      const res = await this.fetchFn(url, { ...init, method: 'POST', signal: AbortSignal.timeout(this.timeoutMs) });
      if (!res.ok) {
        await res.body?.cancel();
        return { status: res.status, data: undefined };
      }
      return { status: res.status, data: await res.json() };
    } catch (err) {
      // Deliberately drop the underlying error: it may embed the request URL (and the secret).
      if ((err as Error).name === 'TimeoutError') throw new IgdbError(504, `${who} timed out`);
      if (err instanceof SyntaxError) throw new IgdbError(502, `${who} sent an invalid answer`);
      throw new IgdbError(502, `${who} is unreachable`);
    }
  }
}
