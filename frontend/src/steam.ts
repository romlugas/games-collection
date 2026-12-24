import { playtimeBucket } from './playtime';
import { request } from './api';
import type { Game as ShelfGame, GameInput, Progress, Filters, IgdbGameResult } from './types';

export type Metadata = {
  releaseDate?: string | null;
  igdbId: number;
  title: string;
  year: number | null;
  genres: string[];
  cover: string | null;
};
type Game = { appId: number; title: string; minutes: number | null };
export type VirtualGame = Game & {
  favorite?: number;
  progress: Progress | null;
  notes: string;
  rating: number | null;
  imported: number;
  synced: number;
  metadata: Metadata | null;
  platform: string;
  provider: string;
};
export type Entry = Game & { recommended: number; owned: boolean; excluded: boolean; matches: Metadata[] };
export type Preview = {
  games: Entry[];
  token: string;
  invalid: number;
  duplicates: number;
  warning: boolean;
  sync: boolean;
};
export type Settings = {
  linkEnabled?: boolean;
  steamId: string;
  configured: boolean;
  hours: number;
  free: number;
  lastSuccess: number | null;
};
export type Report = { added: number; updated: number; skipped: number; errors: number; message: string };
export type ImportReport = Report & { failed: { appId: number; title: string }[]; retryToken?: string };
export type Library = Settings & {
  games: VirtualGame[];
  igdb: boolean;
  exclusions: Game[];
  history: (Report & { id: number; triggerType: string; at: number })[];
};
export const steam = <T>(path: string, data?: unknown, method = data ? 'POST' : 'GET') =>
  request<T>('/api/steam/' + path, { method, body: JSON.stringify(data) });

export const duration = (m: number | null) =>
  m == null
    ? 'Unknown'
    : [m >= 60 && Math.floor(m / 60).toLocaleString() + ' h', (m % 60 !== 0 || !m) && (m % 60) + ' min']
        .filter(Boolean)
        .join(' ');
export const report = (r: Report) =>
  `${r.added} added · ${r.updated} updated · ${r.skipped} skipped · ${r.errors} errors ${r.message}`;

export function summary(games: VirtualGame[]) {
  return games.reduce(
    (s, g) => ({
      minutes: s.minutes + (g.minutes ?? 0),
      unplayed: s.unplayed + Number(g.minutes === 0),
      unknown: s.unknown + Number(g.minutes == null),
    }),
    { minutes: 0, unplayed: 0, unknown: 0 },
  );
}

// Only the presentation model is shared. Never use an AppID as a physical repository ID.
export type DisplayGame = ShelfGame & { store?: string; minutes?: number | null };
type VirtualShelfGame = ShelfGame & { store: string; minutes: number | null };
export function shelfKey(game: DisplayGame) {
  return game.store && game.store !== 'Steam' ? game.store + ':' + game.id : game.id;
}

// Keep the same per-license keys as the virtual statistics endpoint.
function virtualGenres(values: string[] | undefined) {
  const tags = new Map<string, string>();
  if (!Array.isArray(values)) return [];
  for (const value of values) {
    if (typeof value !== 'string') continue;
    const name = value.trim().normalize('NFC');
    const key = name.toLowerCase();
    if (name && !tags.has(key)) tags.set(key, name);
  }
  return [...tags.values()];
}

export function shelfGame(copy: VirtualGame): VirtualShelfGame {
  const { metadata } = copy;
  const cover = metadata?.cover?.replace('/t_cover_big/', '/t_cover_big_2x/') ?? null;
  return {
    id: copy.appId,
    store: copy.provider,
    minutes: copy.minutes,
    title: copy.title,
    platform: copy.platform,
    status: 'owned',
    progress: copy.progress,
    rating: copy.rating,
    notes: copy.notes || null,
    favorite: !!copy.favorite,
    genres: virtualGenres(metadata?.genres),
    releaseDate: metadata?.releaseDate ?? metadata?.year?.toString() ?? null,
    coverUrl: cover,
    coverSource: cover ? 'igdb' : null,
    description: null,
    rawgId: null,
    createdAt: new Date(copy.imported).toISOString(),
    updatedAt: new Date(copy.synced).toISOString(),
  };
}

export async function saveSteamGame(game: ShelfGame, patch: Partial<GameInput>) {
  const { progress, rating, notes, favorite } = { ...game, ...patch };
  await steam('games/' + game.id, { progress, rating, notes: notes ?? '', favorite: !!favorite }, 'PATCH');
  return { ...game, progress, rating, notes, favorite };
}

export async function steamCovers(id: number, query: string): Promise<{ results: IgdbGameResult[] }> {
  const rows = await steam<Metadata[]>('games/' + id + '/matches', { query });
  return {
    results: rows.flatMap((r) =>
      r.cover ? [{ ...r, platforms: ['PC'], imageId: String(r.igdbId), previewUrl: r.cover }] : [],
    ),
  };
}

export function visibleSteamGames(games: VirtualShelfGame[], filters: Filters) {
  const { platform, genre, status, sort, order } = filters;
  const q = filters.q.trim().toLowerCase();
  const result = games.filter(
    (g) =>
      (!q || g.title.toLowerCase().includes(q)) &&
      (!filters.store || filters.store === g.store) &&
      (!platform || g.platform === platform) &&
      (!filters.rating || filters.rating === g.rating) &&
      (!filters.playtime || playtimeBucket(g.minutes) === filters.playtime) &&
      (!status.length || status.includes(g.progress ?? 'unset')) &&
      (!filters.untagged || !g.genres.length) &&
      (!genre.length || genre.some((name) => g.genres.some((v) => v.trim().toLowerCase() === name.toLowerCase()))),
  );
  const value = (g: VirtualShelfGame) => (sort === 'status' ? g.progress : g[sort]);
  return result.sort((a, b) => {
    const x = value(a),
      y = value(b);
    if ((x == null) !== (y == null)) return x == null ? 1 : -1;
    const cmp = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y));
    return (order === 'asc' ? cmp : -cmp) || a.title.localeCompare(b.title);
  });
}
