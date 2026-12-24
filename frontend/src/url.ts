import { preference } from './identity';
import { COLLECTION_STATUSES, SORT_FIELDS, type Filters, type SortField, type CollectionStatus } from './types';

import { isBucket } from './playtime';

const VIEW_KEY = 'gc.view';

export function readStoredView(virtual = false): Filters['view'] {
  try {
    return window.localStorage.getItem(preference(virtual ? 'gc.virtual.view' : VIEW_KEY)) === 'list' ? 'list' : 'grid';
  } catch {
    return 'grid';
  }
}

export function storeView(view: Filters['view'], virtual = false): void {
  try {
    window.localStorage.setItem(preference(virtual ? 'gc.virtual.view' : VIEW_KEY), view);
  } catch {
    // Storage can be blocked (private mode); the view then lasts for this page load only.
  }
}

export const ROUTES = ['/', '/virtual', '/consoles', '/wishlist', '/stats', '/settings'] as const;
export type RoutePath = (typeof ROUTES)[number];

export const DEFAULT_FILTERS: Filters = {
  q: '',
  platform: '',
  status: [],
  genre: [],
  sort: 'title',
  order: 'asc',
  view: 'grid',
};

export interface RouteState {
  /** `null` when the path is not one of ROUTES (shows "Page not found"). */
  path: RoutePath | null;
  filters: Filters;
  virtualStats?: boolean;
  gameId: number | null;
  /** ADR-16: `?console=<id>` opens the console sheet on /consoles and /wishlist. */
  consoleId: number | null;
}

function normalizePath(pathname: string): string {
  return pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
}

export function gameHref(id: number, store?: string): string {
  if (store) return '/virtual?' + new URLSearchParams({ store, game: String(id) });
  return `?game=${id}`;
}

export function statsUrl(store?: string) {
  const params = new URLSearchParams({ collection: 'virtual' });
  if (store) params.set('store', store);
  return '/stats?' + params;
}

export function readUrl(): RouteState {
  const p = new URLSearchParams(window.location.search);
  const sort = p.get('sort');
  const id = Number(p.get('game'));
  const cid = Number(p.get('console'));
  const path = normalizePath(window.location.pathname);
  const virtualStats = path === '/stats' && p.get('collection') === 'virtual';
  const store = p.get('store');
  const bucket = p.get('playtime');
  const rating = p.get('rating');
  const genre = (path === '/virtual' && p.has('tag') ? p.getAll('tag') : (p.get('genre') ?? '').split(','))
    .map(g => path === '/virtual' ? g.trim().normalize('NFC') : g.trim())
    .filter(Boolean);
  return {
    path: (ROUTES as readonly string[]).includes(path) ? (path as RoutePath) : null,
    ...(virtualStats && { virtualStats: true }),
    filters: {
      q: p.get('q') ?? '',
      ...(store && (virtualStats || path === '/virtual') ? { store } : {}),
      ...(path === '/virtual' && isBucket(bucket) && { playtime: bucket }),
      ...(path === '/virtual' && rating && /^(?:[1-9]|10)$/.test(rating) && { rating: Number(rating) }),
      platform: p.get('platform') ?? '',
      status: (p.get('status') ?? '')
        .split(',')
        .map(s => s === 'owned' ? 'unset' : s)
        .filter((s): s is CollectionStatus => (COLLECTION_STATUSES as readonly string[]).includes(s)),
      genre,
      ...(path === '/virtual' && !genre.length && p.get('untagged') === '1' && { untagged: true }),
      sort: path === '/virtual' && sort === 'minutes' ? 'minutes' : (SORT_FIELDS as readonly string[]).includes(sort ?? '') ? (sort as SortField) : 'title',
      order: p.get('order') === 'desc' ? 'desc' : 'asc',
      view: readStoredView(path === '/virtual'),
    },
    gameId: Number.isInteger(id) && id > 0 ? id : null,
    consoleId: path !== '/virtual' && Number.isInteger(cid) && cid > 0 ? cid : null,
  };
}

/** Query parameters that older versions wrote and the app no longer reads (ROM-112: the rating filter). */
const RETIRED_PARAMS = ['minRating'];

/** The current address without retired parameters, or null when there is nothing to drop. */
export function withoutRetiredParams(loc: { pathname: string; search: string; hash: string }): string | null {
  const p = new URLSearchParams(loc.search);
  if (!RETIRED_PARAMS.some((name) => p.has(name))) return null;
  RETIRED_PARAMS.forEach((name) => p.delete(name));
  const s = p.toString();
  return loc.pathname + (s ? `?${s}` : '') + loc.hash;
}

export function buildUrl(path: string, f: Filters, gameId: number | null, consoleId: number | null = null): string {
  const p = new URLSearchParams();
  if (f.q) p.set('q', f.q);
  if (path === '/virtual' && f.store) p.set('store', f.store);
  if (f.platform) p.set('platform', f.platform);
  if (f.status.length) p.set('status', f.status.join(','));
  if (path === '/virtual' && f.genre.some(name => name.includes(','))) {
    for (const name of f.genre) p.append('tag', name);
  } else if (f.genre.length) p.set('genre', f.genre.join(','));
  if (path === '/virtual' && !f.genre.length && f.untagged) p.set('untagged', '1');
  if (path === '/virtual' && f.playtime) p.set('playtime', f.playtime);
  if (path === '/virtual' && f.rating) p.set('rating', String(f.rating));
  if (f.sort !== DEFAULT_FILTERS.sort) p.set('sort', f.sort);
  if (f.order !== DEFAULT_FILTERS.order) p.set('order', f.order);
  if (gameId != null) p.set('game', String(gameId));
  if (consoleId != null) p.set('console', String(consoleId));
  const s = p.toString();
  return path + (s ? `?${s}` : '');
}
