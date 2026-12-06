import { COLLECTION_STATUSES, type Console, type ConsoleModel, type Game, type ModelPlatform } from './types';
import { isPcPlatform } from './platformList';

type Named = Pick<Console, 'platform' | 'edition'> & Partial<Pick<Console, 'modelLabel'>>;

/**
 * The model label without the platform it starts with: "Game Boy Advance SP (AGS-101)" on Game Boy Advance is
 * "SP (AGS-101)", and a label that is only the platform ("Game Boy Color") is empty (ADR-20).
 */
export function modelShort(c: Named): string {
  const label = c.modelLabel?.trim();
  if (!label) return '';
  const p = c.platform.toLowerCase();
  const l = label.toLowerCase();
  if (l === p) return '';
  return l.startsWith(`${p} `) ? label.slice(c.platform.length + 1).trim() : label;
}

/** Card subtitle: model, then edition / colour ("Slim · 120 GB"). Empty when the unit has neither. */
export function consoleSubtitle(c: Named): string {
  return [modelShort(c), c.edition].filter(Boolean).join(' · ');
}

/** Full name of one unit, in one place: platform · model · edition ("PS3 Slim · 120 GB", "Game Boy Color · Atomic Purple"). */
export function consoleName(c: Named): string {
  const head = [c.platform, modelShort(c)].filter(Boolean).join(' ');
  return c.edition ? `${head} · ${c.edition}` : head;
}

/** What the generated tile prints under the platform: the model, else the edition. */
export function tileLine(c: Named): string {
  return modelShort(c) || c.edition || '';
}

export const modelsOf = (catalogue: ModelPlatform[] | null, platform: string): ConsoleModel[] =>
  catalogue?.find((g) => g.platform === platform)?.models ?? [];

export const findModel = (catalogue: ModelPlatform[] | null, key: string | null): ConsoleModel | undefined =>
  key ? catalogue?.flatMap((g) => g.models).find((m) => m.key === key) : undefined;

/** Models offered for a new unit of the platform (a retired one stays offered while it is the current choice). */
export const offeredModels = (catalogue: ModelPlatform[] | null, platform: string, current: string | null = null): ConsoleModel[] =>
  modelsOf(catalogue, platform).filter((m) => !m.hidden || m.key === current);

/** Model key to position in the catalogue (release order inside a platform). */
export function modelOrder(catalogue: ModelPlatform[] | null): Map<string, number> {
  const out = new Map<string, number>();
  let i = 0;
  for (const g of catalogue ?? []) for (const m of g.models) out.set(m.key, i++);
  return out;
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

/** Platform A–Z, then catalogue order (units without a model last), then edition, then id (ADR-20). */
function byPlatform(order: Map<string, number>) {
  const at = (c: Console) => (c.model != null ? (order.get(c.model) ?? Number.MAX_SAFE_INTEGER - 1) : Number.MAX_SAFE_INTEGER);
  return (a: Console, b: Console) =>
    a.platform.localeCompare(b.platform) || at(a) - at(b) || (a.edition ?? '').localeCompare(b.edition ?? '') || a.id - b.id;
}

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

export function sortConsoles(items: Console[], sort: ConsoleSort, order: Map<string, number> = new Map()): Console[] {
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
      return out.sort(byPlatform(order));
  }
}

export interface PlatformGroup {
  platform: string;
  units: Console[];
  /** Collection games of the platform, counted once however many units there are. */
  games: number;
}

/** Consecutive units of one platform (the list must already be in Platform order). */
export function groupByPlatform(sorted: Console[]): PlatformGroup[] {
  const groups: PlatformGroup[] = [];
  for (const c of sorted) {
    const last = groups[groups.length - 1];
    if (last && last.platform === c.platform) last.units.push(c);
    else groups.push({ platform: c.platform, units: [c], games: c.gameCount });
  }
  return groups;
}

/** Games for a set of units: each platform counted once (three PS3 units share the same 41 games). */
export function gamesOfPlatforms(units: Pick<Console, 'platform' | 'gameCount'>[]): number {
  const per = new Map<string, number>();
  for (const c of units) per.set(c.platform, c.gameCount);
  return [...per.values()].reduce((s, n) => s + n, 0);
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
  /** Distinct platforms among the units. */
  platforms: number;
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
    games: gamesOfPlatforms(owned),
    platforms: new Set(owned.map((c) => c.platform)).size,
  };
}

/** Percent change of the estimate against the price paid, rounded; null when nothing was paid. */
export function diffPercent(diff: number | null, paid: number): number | null {
  return diff == null || paid <= 0 ? null : Math.round((diff / paid) * 100);
}

/** Game sheet block: owned consoles with exactly the same platform. Always empty for the PC group. */
export function playsOn(all: Console[], platform: string, order: Map<string, number> = new Map()): Console[] {
  if (isPcPlatform(platform)) return [];
  return sortConsoles(all.filter((c) => c.status === 'owned' && c.platform === platform), 'platform', order);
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
