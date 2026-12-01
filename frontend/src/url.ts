import { COLLECTION_STATUSES, SORT_FIELDS, type Filters, type SortField, type Status } from './types';

const VIEW_KEY = 'gc.view';

export function readStoredView(): Filters['view'] {
  try {
    return window.localStorage.getItem(VIEW_KEY) === 'list' ? 'list' : 'grid';
  } catch {
    return 'grid';
  }
}

export function storeView(view: Filters['view']): void {
  try {
    window.localStorage.setItem(VIEW_KEY, view);
  } catch {
    // Storage can be blocked (private mode); the view then lasts for this page load only.
  }
}

export const ROUTES = ['/', '/consoles', '/wishlist', '/stats'] as const;
export type RoutePath = (typeof ROUTES)[number];

export const DEFAULT_FILTERS: Filters = {
  q: '',
  platform: '',
  status: [],
  genre: [],
  minRating: null,
  sort: 'title',
  order: 'asc',
  view: 'grid',
};

export interface RouteState {
  /** `null` when the path is not one of ROUTES (shows "Page not found"). */
  path: RoutePath | null;
  filters: Filters;
  gameId: number | null;
  /** ADR-16: `?console=<id>` opens the console sheet on /consoles and /wishlist. */
  consoleId: number | null;
}

function normalizePath(pathname: string): string {
  return pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
}

export function readUrl(): RouteState {
  const p = new URLSearchParams(window.location.search);
  const sort = p.get('sort');
  const minRating = Number(p.get('minRating'));
  const id = Number(p.get('game'));
  const cid = Number(p.get('console'));
  const path = normalizePath(window.location.pathname);
  return {
    path: (ROUTES as readonly string[]).includes(path) ? (path as RoutePath) : null,
    filters: {
      q: p.get('q') ?? '',
      platform: p.get('platform') ?? '',
      status: (p.get('status') ?? '')
        .split(',')
        .filter((s): s is Status => (COLLECTION_STATUSES as readonly string[]).includes(s)),
      genre: (p.get('genre') ?? '')
        .split(',')
        .map((g) => g.trim())
        .filter(Boolean),
      minRating: minRating >= 1 && minRating <= 10 ? Math.round(minRating) : null,
      sort: (SORT_FIELDS as readonly string[]).includes(sort ?? '') ? (sort as SortField) : 'title',
      order: p.get('order') === 'desc' ? 'desc' : 'asc',
      view: readStoredView(),
    },
    gameId: Number.isInteger(id) && id > 0 ? id : null,
    consoleId: Number.isInteger(cid) && cid > 0 ? cid : null,
  };
}

export function buildUrl(path: string, f: Filters, gameId: number | null, consoleId: number | null = null): string {
  const p = new URLSearchParams();
  if (f.q) p.set('q', f.q);
  if (f.platform) p.set('platform', f.platform);
  if (f.status.length) p.set('status', f.status.join(','));
  if (f.genre.length) p.set('genre', f.genre.join(','));
  if (f.minRating != null) p.set('minRating', String(f.minRating));
  if (f.sort !== DEFAULT_FILTERS.sort) p.set('sort', f.sort);
  if (f.order !== DEFAULT_FILTERS.order) p.set('order', f.order);
  if (gameId != null) p.set('game', String(gameId));
  if (consoleId != null) p.set('console', String(consoleId));
  const s = p.toString();
  return path + (s ? `?${s}` : '');
}
