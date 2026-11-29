import { SORT_FIELDS, STATUSES, type Filters, type SortField, type Status } from './types';

export const DEFAULT_FILTERS: Filters = {
  q: '',
  platform: '',
  status: [],
  minRating: null,
  sort: 'title',
  order: 'asc',
  view: 'grid',
};

export function readUrl(): { filters: Filters; gameId: number | null } {
  const p = new URLSearchParams(window.location.search);
  const sort = p.get('sort');
  const minRating = Number(p.get('minRating'));
  const id = Number(p.get('game'));
  return {
    filters: {
      q: p.get('q') ?? '',
      platform: p.get('platform') ?? '',
      status: (p.get('status') ?? '')
        .split(',')
        .filter((s): s is Status => (STATUSES as readonly string[]).includes(s)),
      minRating: minRating >= 1 && minRating <= 10 ? Math.round(minRating) : null,
      sort: (SORT_FIELDS as readonly string[]).includes(sort ?? '') ? (sort as SortField) : 'title',
      order: p.get('order') === 'desc' ? 'desc' : 'asc',
      view: p.get('view') === 'list' ? 'list' : 'grid',
    },
    gameId: Number.isInteger(id) && id > 0 ? id : null,
  };
}

export function buildUrl(f: Filters, gameId: number | null): string {
  const p = new URLSearchParams();
  if (f.q) p.set('q', f.q);
  if (f.platform) p.set('platform', f.platform);
  if (f.status.length) p.set('status', f.status.join(','));
  if (f.minRating != null) p.set('minRating', String(f.minRating));
  if (f.sort !== DEFAULT_FILTERS.sort) p.set('sort', f.sort);
  if (f.order !== DEFAULT_FILTERS.order) p.set('order', f.order);
  if (f.view !== DEFAULT_FILTERS.view) p.set('view', f.view);
  if (gameId != null) p.set('game', String(gameId));
  const s = p.toString();
  return window.location.pathname + (s ? `?${s}` : '');
}
