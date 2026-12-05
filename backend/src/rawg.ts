/**
 * Minimal RAWG (https://rawg.io/apidocs) client. Server-side only: the API key
 * is appended to outbound requests and must never be logged or returned.
 */

export interface MetadataSearchResult {
  rawgId: number;
  title: string;
  releaseDate: string | null;
  coverUrl: string | null;
  platforms: string[];
}

export interface MetadataDetails {
  rawgId: number;
  title: string;
  releaseDate: string | null;
  genres: string[];
  description: string | null;
  imageUrl: string | null;
}

export interface MetadataProvider {
  search(query: string): Promise<MetadataSearchResult[]>;
  /** Returns undefined when RAWG has no game with this id. */
  getGame(rawgId: number): Promise<MetadataDetails | undefined>;
}

export class MetadataError extends Error {
  constructor(
    message: string,
    readonly statusCode = 502,
  ) {
    super(message);
    this.name = 'MetadataError';
  }
}

type FetchFn = typeof fetch;

interface RawgGame {
  id: number;
  name: string;
  released?: string | null;
  background_image?: string | null;
  platforms?: { platform?: { name?: string } }[] | null;
  genres?: { name?: string }[] | null;
  description_raw?: string | null;
}

/** RAWG serves resized variants: /media/games/... -> /media/resize/<w>/-/games/... */
export function rawgResized(url: string | null | undefined, width: number): string | null {
  if (!url) return null;
  return url.replace(/^(https:\/\/media\.rawg\.io\/media\/)(?!resize\/|crop\/)/, `$1resize/${width}/-/`);
}

export class RawgClient implements MetadataProvider {
  constructor(
    private readonly apiKey: string,
    private readonly fetchFn: FetchFn = fetch,
    private readonly baseUrl = 'https://api.rawg.io/api',
    private readonly timeoutMs = 10_000,
  ) {}

  private async request(path: string, params: Record<string, string> = {}): Promise<Response> {
    const url = new URL(this.baseUrl + path);
    for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
    url.searchParams.set('key', this.apiKey);
    try {
      return await this.fetchFn(url, {
        headers: { Accept: 'application/json', 'User-Agent': 'games-collection/1.0' },
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch {
      // Deliberately drop the underlying error: it may embed the request URL (and key).
      throw new MetadataError('Metadata provider unreachable');
    }
  }

  /** False when RAWG refuses the key. Throws MetadataError when it cannot be checked. */
  async verifyKey(): Promise<boolean> {
    const res = await this.request('/games', { page_size: '1' });
    if (res.status === 401 || res.status === 403) return false;
    if (!res.ok) throw new MetadataError(`Metadata provider error (HTTP ${res.status})`);
    return true;
  }

  async search(query: string): Promise<MetadataSearchResult[]> {
    const res = await this.request('/games', { search: query, page_size: '20' });
    if (!res.ok) throw new MetadataError(`Metadata provider error (HTTP ${res.status})`);
    const body = (await res.json()) as { results?: RawgGame[] };
    return (body.results ?? []).map((g) => ({
      rawgId: g.id,
      title: g.name,
      releaseDate: g.released ?? null,
      coverUrl: rawgResized(g.background_image, 420),
      platforms: (g.platforms ?? [])
        .map((p) => p.platform?.name)
        .filter((n): n is string => typeof n === 'string'),
    }));
  }

  async getGame(rawgId: number): Promise<MetadataDetails | undefined> {
    const res = await this.request(`/games/${encodeURIComponent(String(rawgId))}`);
    if (res.status === 404) return undefined;
    if (!res.ok) throw new MetadataError(`Metadata provider error (HTTP ${res.status})`);
    const g = (await res.json()) as RawgGame;
    return {
      rawgId: g.id,
      title: g.name,
      releaseDate: g.released ?? null,
      genres: (g.genres ?? []).map((x) => x.name).filter((n): n is string => typeof n === 'string'),
      description: g.description_raw?.trim() || null,
      imageUrl: g.background_image ?? null,
    };
  }
}
