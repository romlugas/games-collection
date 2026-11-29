import { COLLECTION_STATUSES, STATUSES, type Game, type Status } from './types';

export interface Count {
  label: string;
  count: number;
}

export interface Stats {
  collection: number;
  wishlist: number;
  all: number;
  byStatus: { status: Status; count: number }[];
  completed: number;
  completedPct: number;
  playing: Game[];
  backlog: number;
  rated: number;
  avgRating: number | null;
  platforms: Count[];
  genres: Count[];
  ratings: Count[];
  perMonth: Count[];
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function monthShort(i: number): string {
  return MONTHS[i] ?? '';
}

function tally(values: string[], limit?: number): Count[] {
  const m = new Map<string, number>();
  for (const v of values) m.set(v, (m.get(v) ?? 0) + 1);
  const rows = [...m].map(([label, count]) => ({ label, count }));
  rows.sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
  return limit ? rows.slice(0, limit) : rows;
}

/** Rolling window of the last `n` calendar months ending with the month of `now` (local time). */
export function gamesPerMonth(games: Game[], now = new Date(), n = 12): Count[] {
  const slots: { key: string; label: string; count: number }[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    slots.push({ key: `${d.getFullYear()}-${d.getMonth()}`, label: `${MONTHS[d.getMonth()]} ${d.getFullYear()}`, count: 0 });
  }
  for (const g of games) {
    const d = new Date(g.createdAt);
    if (Number.isNaN(d.getTime())) continue;
    const slot = slots.find((s) => s.key === `${d.getFullYear()}-${d.getMonth()}`);
    if (slot) slot.count++;
  }
  return slots.map(({ label, count }) => ({ label, count }));
}

/** Ratings 1–10, with 1–3 merged into "≤3" as in the mockup. */
export function ratingDistribution(games: Game[]): Count[] {
  const buckets = ['≤3', '4', '5', '6', '7', '8', '9', '10'].map((label) => ({ label, count: 0 }));
  for (const g of games) {
    if (g.rating == null) continue;
    const r = Math.round(g.rating);
    if (r < 1 || r > 10) continue;
    buckets[Math.max(0, r - 3)].count++;
  }
  return buckets;
}

/** ADR-2: everything is computed client-side from the full game list. Platform, genre, rating and month cover the collection only (ADR-11). */
export function computeStats(games: Game[], now = new Date()): Stats {
  const coll = games.filter((g) => (COLLECTION_STATUSES as readonly string[]).includes(g.status));
  const count = (s: Status) => games.filter((g) => g.status === s).length;
  const rated = coll.filter((g) => g.rating != null);
  const completed = count('completed');
  return {
    collection: coll.length,
    wishlist: count('wishlist'),
    all: games.length,
    byStatus: STATUSES.map((status) => ({ status, count: count(status) })),
    completed,
    completedPct: coll.length ? Math.round((completed / coll.length) * 100) : 0,
    playing: games.filter((g) => g.status === 'playing').sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    backlog: count('owned'),
    rated: rated.length,
    avgRating: rated.length ? rated.reduce((s, g) => s + (g.rating ?? 0), 0) / rated.length : null,
    platforms: tally(coll.map((g) => g.platform)),
    genres: tally(coll.flatMap((g) => [...new Set(g.genres ?? [])]), 8),
    ratings: ratingDistribution(coll),
    perMonth: gamesPerMonth(coll, now),
  };
}

export function pct(part: number, total: number): number {
  return total ? Math.round((part / total) * 100) : 0;
}
