import type { Game } from './types';

export type Availability = 'all' | 'out' | 'tba';
export type WishlistSort = 'createdAt' | 'releaseDate' | 'title' | 'platform';

export const WISHLIST_SORTS: { value: WishlistSort; label: string }[] = [
  { value: 'createdAt', label: 'Recently added' },
  { value: 'releaseDate', label: 'Release date' },
  { value: 'title', label: 'Title (A–Z)' },
  { value: 'platform', label: 'Platform' },
];

/** Local calendar day as YYYY-MM-DD. */
export function today(now = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}

/**
 * A game is out once its release date has come. No date, or a date in the future, means "not released yet".
 * A partial date (YYYY or YYYY-MM) counts as its last day, so it never claims a release too early.
 */
export function isReleased(releaseDate: string | null, now = new Date()): boolean {
  if (!releaseDate) return false;
  const m = /^(\d{4})(?:-(\d{2}))?(?:-(\d{2}))?/.exec(releaseDate);
  if (!m) return false;
  const [, y, mo, d] = m;
  let full = releaseDate.slice(0, 10);
  if (!mo) full = `${y}-12-31`;
  else if (!d) {
    const last = new Date(Number(y), Number(mo), 0).getDate();
    full = `${y}-${mo}-${String(last).padStart(2, '0')}`;
  }
  return full <= today(now);
}

export function filterWishlist(games: Game[], show: Availability, q: string, now = new Date()): Game[] {
  const needle = q.trim().toLowerCase();
  return games.filter((g) => {
    if (needle && !g.title.toLowerCase().includes(needle)) return false;
    if (show === 'all') return true;
    return isReleased(g.releaseDate, now) === (show === 'out');
  });
}

export function sortWishlist(games: Game[], sort: WishlistSort): Game[] {
  const byTitle = (a: Game, b: Game) => a.title.localeCompare(b.title);
  const out = [...games];
  switch (sort) {
    case 'title':
      return out.sort(byTitle);
    case 'platform':
      return out.sort((a, b) => a.platform.localeCompare(b.platform) || byTitle(a, b));
    case 'releaseDate':
      // Newest first; games without a date go last.
      return out.sort((a, b) => {
        if (a.releaseDate && b.releaseDate) return b.releaseDate.localeCompare(a.releaseDate) || byTitle(a, b);
        if (a.releaseDate) return -1;
        if (b.releaseDate) return 1;
        return byTitle(a, b);
      });
    default:
      return out.sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id - a.id);
  }
}

/** Wishlist page: Games | Consoles switch. `/wishlist#consoles` opens the Consoles tab. */
export type WishlistTab = 'games' | 'consoles';

export const tabFromHash = (hash: string): WishlistTab => (hash === '#consoles' ? 'consoles' : 'games');
export const hashForTab = (tab: WishlistTab): string => (tab === 'consoles' ? '#consoles' : '');
