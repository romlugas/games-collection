import { playtimeLabels } from './playtime';
import { COLLECTION_STATUSES, type CollectionStatus, type Filters, type Game, type Order, type SortField } from './types';

export const TOP_GENRES = 6;

/** Sort fields in the order of the sort menu, with the labels the design uses. */
export const SORT_MENU: { field: SortField; label: string }[] = [
  { field: 'title', label: 'Title' },
  { field: 'createdAt', label: 'Recently added' },
  { field: 'rating', label: 'Rating' },
  { field: 'releaseDate', label: 'Release date' },
  { field: 'platform', label: 'Platform' },
  { field: 'status', label: 'Status' },
  { field: 'updatedAt', label: 'Last updated' },
];

export const VIRTUAL_SORT_MENU = [...SORT_MENU, {field: 'minutes' as const, label: 'Time played'}];

const DESC_FIRST: SortField[] = ['minutes', 'rating', 'releaseDate', 'createdAt', 'updatedAt'];

/** The order a field starts in when picked from the menu: newest/highest first, text A-Z. */
export const defaultOrder = (field: SortField): Order => (DESC_FIRST.includes(field) ? 'desc' : 'asc');

const SORT_LABEL = Object.fromEntries(VIRTUAL_SORT_MENU.map((o) => [o.field, o.label])) as Record<SortField, string>;

const HIGH_LOW: Partial<Record<SortField, [string, string]>> = {
  title: ['A–Z', 'Z–A'],
  minutes: ['low to high', 'high to low'],
  rating: ['low to high', 'high to low'],
  releaseDate: ['oldest', 'newest'],
  createdAt: ['oldest', 'newest'],
  updatedAt: ['oldest', 'newest'],
  platform: ['A–Z', 'Z–A'],
  status: ['A–Z', 'Z–A'],
};

export function sortSummary(sort: SortField, order: Order): string {
  const hint = HIGH_LOW[sort]?.[order === 'asc' ? 0 : 1];
  return hint ? `${SORT_LABEL[sort]} (${hint})` : SORT_LABEL[sort];
}

export interface Facets {
  status: Record<CollectionStatus, number>;
  platforms: { name: string; count: number }[];
  genres: { name: string; count: number }[];
}

/** Counts for every filter option, from the whole collection (not the filtered result). Wishlist games are not part of it (ADR-11). */
export function computeFacets(allGames: Game[]): Facets {
  const games = allGames.filter((g) => g.status !== 'wishlist');
  const status = Object.fromEntries(COLLECTION_STATUSES.map((s) => [s, 0])) as Record<CollectionStatus, number>;
  const platforms = new Map<string, number>();
  const genres = new Map<string, { name: string; count: number }>();
  for (const g of games) {
    status[g.progress ?? 'unset'] += 1;
    platforms.set(g.platform, (platforms.get(g.platform) ?? 0) + 1);
    // Genres match case-insensitively on the server, so count them the same way.
    for (const name of new Set(g.genres.map((x) => x.trim()).filter(Boolean))) {
      const key = name.toLowerCase();
      const hit = genres.get(key);
      if (hit) hit.count += 1;
      else genres.set(key, { name, count: 1 });
    }
  }
  const byCount = (a: { name: string; count: number }, b: { name: string; count: number }) =>
    b.count - a.count || a.name.localeCompare(b.name);
  return {
    status,
    platforms: [...platforms].map(([name, count]) => ({ name, count })).sort(byCount),
    genres: [...genres.values()].sort(byCount),
  };
}

export const sameGenre = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** Genres to list: the top few by count, plus any selected one that is not among them. */
export function visibleGenres(facets: Facets['genres'], selected: string[], showAll: boolean) {
  if (showAll) return facets;
  const top = facets.slice(0, TOP_GENRES);
  const extra = facets.slice(TOP_GENRES).filter((g) => selected.some((s) => sameGenre(s, g.name)));
  return [...top, ...extra];
}

export function toggleGenre(selected: string[], name: string): string[] {
  return selected.some((s) => sameGenre(s, name)) ? selected.filter((s) => !sameGenre(s, name)) : [...selected, name];
}

export const toggleStatus = (selected: CollectionStatus[], status: CollectionStatus): CollectionStatus[] =>
  selected.includes(status) ? selected.filter((s) => s !== status) : [...selected, status];

/** Platforms to offer. One from the URL that is not in the collection stays listed (at 0) so it can be cleared. */
export function platformOptions(platforms: Facets['platforms'], selected: string): Facets['platforms'] {
  return selected && !platforms.some((p) => p.name === selected) ? [{ name: selected, count: 0 }, ...platforms] : platforms;
}

/** The genre menu: every genre, selected ones first, then by count. Selected ones nobody has stay listed at 0. */
export function genreOptions(genres: Facets['genres'], selected: string[]): Facets['genres'] {
  const isSelected = (name: string) => selected.some((s) => sameGenre(s, name));
  const unknown = selected.filter((s, i) => !genres.some((g) => sameGenre(g.name, s)) && selected.findIndex((x) => sameGenre(x, s)) === i);
  return [
    ...genres.filter((g) => isSelected(g.name)),
    ...unknown.map((name) => ({ name, count: 0 })),
    ...genres.filter((g) => !isSelected(g.name)),
  ];
}

/** Number of selected filter values (search excluded): the badge on the phone "Filters" button. */
export const activeFilterCount = (f: Filters) => [f.store, f.platform, f.untagged, f.playtime, f.rating].filter(Boolean).length + f.status.length + f.genre.length;

export interface FilterChip {
  key: string;
  label: string;
  /** Spoken label of the remove button. */
  removeLabel: string;
  patch: Partial<Filters>;
}

export function activeChips(f: Filters, statusLabels: Record<CollectionStatus, string>): FilterChip[] {
  const chips: FilterChip[] = [];
  if (f.q) chips.push({ key: 'q', label: `“${f.q}”`, removeLabel: `Remove filter Search: ${f.q}`, patch: { q: '' } });
  for (const s of f.status)
    chips.push({
      key: `status:${s}`,
      label: statusLabels[s],
      removeLabel: `Remove filter Status: ${statusLabels[s]}`,
      patch: { status: f.status.filter((x) => x !== s) },
    });
  if (f.untagged) chips.push({
    key: 'untagged', label: 'No genre', removeLabel: 'Remove filter No genre', patch: { untagged: undefined },
  });
  if (f.playtime) {
    const label = 'Playtime · ' + playtimeLabels[f.playtime];
    chips.push({ key: 'playtime', label, removeLabel: 'Remove filter ' + label, patch: { playtime: undefined } });
  }
  if (f.rating) {
    const label = 'Rating · ' + f.rating + '/10';
    chips.push({ key: 'rating', label, removeLabel: 'Remove filter ' + label, patch: { rating: undefined } });
  }
  if (f.store)
    chips.push({ key: 'store', label: f.store, removeLabel: `Remove filter Store: ${f.store}`, patch: { store: '' } });
  if (f.platform)
    chips.push({ key: 'platform', label: f.platform, removeLabel: `Remove filter Platform: ${f.platform}`, patch: { platform: '' } });
  for (const g of f.genre)
    chips.push({
      key: `genre:${g.toLowerCase()}`,
      label: g,
      removeLabel: `Remove filter Genre: ${g}`,
      patch: { genre: f.genre.filter((x) => x !== g) },
    });
  return chips;
}

export const CLEAR_ALL: Partial<Filters> = { q: '', platform: '', status: [], genre: [] };

export const clearFilters = (filters: Filters): Partial<Filters> => ({
  ...CLEAR_ALL,
  ...(filters.store && { store: '' }),
  ...(filters.untagged && { untagged: undefined }),
  ...(filters.playtime && { playtime: undefined }),
  ...(filters.rating && { rating: undefined }),
});

export const isFiltered = (f: Filters) => Boolean(f.q || activeFilterCount(f));
