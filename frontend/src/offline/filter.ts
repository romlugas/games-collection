import type { Filters, Game } from '../types';

// Mirror the physical repository query. Keep nulls last and ties stable in either direction.
const fold = (s: string) => s.replace(/[A-Z]/g, c => c.toLowerCase());
function compare(a: string | number, b: string | number) {
  const x = typeof a === 'string' ? fold(a) : a;
  const y = typeof b === 'string' ? fold(b) : b;
  return x < y ? -1 : x > y ? 1 : 0;
}

export function offlineGames(games: Game[], f: Filters) {
  const query = f.q.trim().toLowerCase();
  const tags = f.genre.map(tag => tag.toLowerCase());
  const field = f.sort === 'status' ? 'progress' : f.sort === 'minutes' ? 'title' : f.sort;
  return games.filter(g =>
    g.status === 'owned' &&
    (!query || g.title.toLowerCase().includes(query) || g.notes?.toLowerCase().includes(query)) &&
    (!f.platform || f.platform === g.platform) &&
    (!f.status.length || f.status.includes(g.progress ?? 'unset')) &&
    (!tags.length || g.genres.some(tag => tags.includes(tag.toLowerCase())))
  ).sort((a, b) => {
    const x = a[field], y = b[field];
    if ((x == null) !== (y == null)) return x == null ? 1 : -1;
    const cmp = x == null || y == null ? 0 : compare(x, y);
    return (f.order === 'asc' ? cmp : -cmp) || compare(a.title, b.title) || a.id - b.id;
  });
}
