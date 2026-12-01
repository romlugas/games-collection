import { COLLECTION_STATUSES, type Console, type Game } from './types';
import { isPcPlatform } from './platformList';

/** Title of a console: the platform, then the edition when there is one. */
export function consoleName(c: Pick<Console, 'platform' | 'edition'>): string {
  return c.edition ? `${c.platform} ${c.edition}` : c.platform;
}

// Hue of the generated tile, one per family (ADR-16 / design README): PlayStation blue, Nintendo red,
// Super Nintendo / GameCube violet, Wii blue-green, Game Boy green. First matching prefix wins.
const FAMILY_HUE: [string, number][] = [
  ['PS', 222], ['Switch', 352], ['Nintendo', 352], ['SNES', 262], ['NES', 262], ['Game Boy', 160], ['GameCube', 262], ['Wii', 200],
];

export function consoleHue(platform: string): number {
  return FAMILY_HUE.find(([prefix]) => platform.startsWith(prefix))?.[1] ?? 210;
}

export const CONSOLE_SORTS = [
  { value: 'platform', label: 'Platform (A–Z)' },
  { value: 'createdAt', label: 'Recently added' },
  { value: 'games', label: 'Most games' },
  { value: 'value', label: 'Estimated value (high to low)' },
  { value: 'bought', label: 'Purchase date (newest)' },
] as const;
export type ConsoleSort = (typeof CONSOLE_SORTS)[number]['value'];

const byName = (a: Console, b: Console) => consoleName(a).localeCompare(consoleName(b)) || a.id - b.id;

/** Descending on a nullable key; consoles without the value go last. */
function desc(key: (c: Console) => string | number | null) {
  return (a: Console, b: Console) => {
    const x = key(a);
    const y = key(b);
    if (x == null && y == null) return byName(a, b);
    if (x == null) return 1;
    if (y == null) return -1;
    return x < y ? 1 : x > y ? -1 : byName(a, b);
  };
}

export function sortConsoles(items: Console[], sort: ConsoleSort): Console[] {
  const out = [...items];
  switch (sort) {
    case 'createdAt':
      return out.sort(desc((c) => c.createdAt));
    case 'games':
      return out.sort(desc((c) => c.gameCount));
    case 'value':
      return out.sort(desc((c) => c.estimatedValue));
    case 'bought':
      return out.sort(desc((c) => c.purchaseDate));
    default:
      return out.sort(byName);
  }
}

export const owned = (all: Console[]) => all.filter((c) => c.status === 'owned');
export const wished = (all: Console[]) => all.filter((c) => c.status === 'wishlist');

export interface ConsoleTotals {
  count: number;
  paid: number;
  paidCount: number;
  value: number;
  valueCount: number;
  /** Estimated value minus price paid, over the consoles that have both (so the sign is honest). Null when none do. */
  diff: number | null;
  games: number;
}

export function consoleTotals(owned: Console[]): ConsoleTotals {
  let paid = 0, paidCount = 0, value = 0, valueCount = 0, pairPaid = 0, pairValue = 0, pairs = 0;
  for (const c of owned) {
    if (c.purchasePrice != null) { paid += c.purchasePrice; paidCount++; }
    if (c.estimatedValue != null) { value += c.estimatedValue; valueCount++; }
    if (c.purchasePrice != null && c.estimatedValue != null) { pairPaid += c.purchasePrice; pairValue += c.estimatedValue; pairs++; }
  }
  return {
    count: owned.length,
    paid, paidCount, value, valueCount,
    diff: pairs ? pairValue - pairPaid : null,
    games: owned.reduce((s, c) => s + c.gameCount, 0),
  };
}

/** Percent change of the estimate against the price paid, rounded; null when nothing was paid. */
export function diffPercent(diff: number | null, paid: number): number | null {
  return diff == null || paid <= 0 ? null : Math.round((diff / paid) * 100);
}

/** Game sheet block: owned consoles with exactly the same platform. Always empty for the PC group. */
export function playsOn(all: Console[], platform: string): Console[] {
  if (isPcPlatform(platform)) return [];
  return all.filter((c) => c.status === 'owned' && c.platform === platform);
}

/** Collection games (owned, playing, completed) on a platform, most recently updated first. */
export function gamesOnPlatform(games: Game[], platform: string): Game[] {
  return games
    .filter((g) => g.platform === platform && (COLLECTION_STATUSES as readonly string[]).includes(g.status))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || b.id - a.id);
}

/** Counts shown in the navigation: owned consoles, and wished games plus wished consoles. */
export function navCounts(games: Game[], consoles: Console[]) {
  return {
    consoles: owned(consoles).length,
    wishlist: games.filter((g) => g.status === 'wishlist').length + wished(consoles).length,
  };
}

/** Search box on the Consoles page and the wishlist tab: platform and edition only, never the serial number or notes. */
export function filterConsoles(items: Console[], q: string): Console[] {
  const needle = q.trim().toLowerCase();
  if (!needle) return items;
  return items.filter((c) => consoleName(c).toLowerCase().includes(needle));
}
