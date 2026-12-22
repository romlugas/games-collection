import { request } from './api';
import type { Progress } from './types';

export type Metadata = { igdbId: number; title: string; year: number | null; genres: string[]; cover: string | null };
type Game = { appId: number; title: string; minutes: number | null };
export type VirtualGame = Game & {
  progress: Progress | null;
  notes: string;
  rating: number | null;
  imported: number;
  synced: number;
  metadata: Metadata | null;
  platform: string;
  provider: string;
};
export type Entry = Game & { owned: boolean; excluded: boolean; matches: Metadata[] };
export type Preview = {
  games: Entry[];
  token: string;
  invalid: number;
  duplicates: number;
  warning: boolean;
  sync: boolean;
};
export type Settings = {
  steamId: string;
  configured: boolean;
  hours: number;
  free: number;
  lastSuccess: number | null;
};
export type Report = { added: number; updated: number; skipped: number; errors: number; message: string };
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
