import { selectNowPlaying } from './nowPlaying';
import { consoleName, owned, wished } from './consoleModel';
import { COLLECTION_STATUSES, type Console, type Game, type CollectionStatus } from './types';

export interface Count {
  label: string;
  count: number;
}

export interface Stats {
  collection: number;
  wishlist: number;
  all: number;
  byStatus: { status: CollectionStatus; count: number }[];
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
  const coll = games.filter((g) => g.status === 'owned');
  const count = (s: CollectionStatus) => coll.filter((g) => (g.progress ?? 'unset') === s).length;
  const rated = coll.filter((g) => g.rating != null);
  const completed = count('completed') + count('completed-100') + count('replaying');
  return {
    collection: coll.length,
    wishlist: games.length - coll.length,
    all: games.length,
    byStatus: COLLECTION_STATUSES.map((status) => ({ status, count: count(status) })),
    completed,
    completedPct: coll.length ? Math.round((completed / coll.length) * 100) : 0,
    playing: selectNowPlaying(games),
    backlog: count('backlog'),
    rated: rated.length,
    avgRating: rated.length ? rated.reduce((s, g) => s + (g.rating ?? 0), 0) / rated.length : null,
    platforms: tally(coll.map((g) => g.platform)),
    genres: tally(coll.flatMap((g) => [...new Set(g.genres ?? [])]), 8),
    ratings: ratingDistribution(coll),
    perMonth: gamesPerMonth(coll, now),
  };
}

const percentage = new Intl.NumberFormat('en', { style: 'percent', maximumFractionDigits: 1 });

export function formatVirtualShare(ratio: number): string {
  if (ratio > 0 && ratio < 0.001) return '<0.1%';
  if (ratio < 1 && ratio > 0.999) return '>99.9%';
  return percentage.format(ratio);
}

export function pct(part: number, total: number): number {
  return total ? Math.round((part / total) * 100) : 0;
}

export interface ConsoleStats {
  owned: number;
  wished: number;
  paid: number;
  paidCount: number;
  value: number;
  valueCount: number;
  /** Estimated value minus price paid, over consoles that have both. */
  diff: number | null;
  diffPct: number | null;
  /** Collection games whose platform matches an owned console, and the rest. */
  gamesWith: number;
  gamesWithout: number;
  collection: number;
  /** Platforms of the games without a console, most games first. */
  without: Count[];
  /** Distinct platforms among the owned units ("8 consoles · 4 platforms"). */
  platforms: number;
  /** One row per platform with its units: a platform's games are counted once, not once per unit (ADR-20). */
  perPlatform: (Count & { units: number })[];
  valuePerConsole: { label: string; paid: number | null; value: number | null }[];
}

/** ADR-16: computed client-side from the consoles list and the games list. Null when there are no consoles at all. */
export function computeConsoleStats(consoles: Console[], games: Game[]): ConsoleStats | null {
  if (consoles.length === 0) return null;
  const mine = owned(consoles);
  const platforms = new Set(mine.map((c) => c.platform));
  const coll = games.filter((g) => g.status === 'owned');
  const withConsole = coll.filter((g) => platforms.has(g.platform));
  let paid = 0, paidCount = 0, value = 0, valueCount = 0, pairPaid = 0, pairValue = 0, pairs = 0;
  for (const c of mine) {
    if (c.purchasePrice != null) { paid += c.purchasePrice; paidCount++; }
    if (c.estimatedValue != null) { value += c.estimatedValue; valueCount++; }
    if (c.purchasePrice != null && c.estimatedValue != null) { pairPaid += c.purchasePrice; pairValue += c.estimatedValue; pairs++; }
  }
  const diff = pairs ? pairValue - pairPaid : null;
  return {
    owned: mine.length,
    wished: wished(consoles).length,
    paid, paidCount, value, valueCount,
    diff,
    diffPct: diff != null && pairPaid > 0 ? Math.round((diff / pairPaid) * 100) : null,
    gamesWith: withConsole.length,
    gamesWithout: coll.length - withConsole.length,
    collection: coll.length,
    without: tally(coll.filter((g) => !platforms.has(g.platform)).map((g) => g.platform)),
    platforms: platforms.size,
    perPlatform: [...platforms]
      .map((label) => {
        const units = mine.filter((c) => c.platform === label);
        return { label, count: units[0].gameCount, units: units.length };
      })
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label)),
    valuePerConsole: mine
      .filter((c) => c.purchasePrice != null || c.estimatedValue != null)
      .map((c) => ({ label: consoleName(c), paid: c.purchasePrice, value: c.estimatedValue }))
      .sort((a, b) => (b.value ?? b.paid ?? 0) - (a.value ?? a.paid ?? 0) || a.label.localeCompare(b.label)),
  };
}
