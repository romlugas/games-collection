import { describe, expect, it } from 'vitest';
import { filterWishlist, isReleased, sortWishlist, today } from '../wishlistModel';
import { game } from './helpers';

const now = new Date(2026, 5, 15); // 15 June 2026

describe('isReleased (out now / not released)', () => {
  it('is false without a date', () => expect(isReleased(null, now)).toBe(false));
  it('is true for past dates and today', () => {
    expect(isReleased('2025-01-01', now)).toBe(true);
    expect(isReleased(today(now), now)).toBe(true);
  });
  it('is false for future dates', () => expect(isReleased('2026-06-16', now)).toBe(false));
  it('treats partial dates as their last day', () => {
    expect(isReleased('2026-06', now)).toBe(false);
    expect(isReleased('2026-05', now)).toBe(true);
    expect(isReleased('2026', now)).toBe(false);
    expect(isReleased('2025', now)).toBe(true);
  });
  it('accepts an ISO timestamp', () => expect(isReleased('2026-06-01T00:00:00Z', now)).toBe(true));
  it('rejects garbage', () => expect(isReleased('soon', now)).toBe(false));
});

describe('filterWishlist', () => {
  const games = [
    game({ id: 1, title: 'Out Now', releaseDate: '2025-01-01' }),
    game({ id: 2, title: 'Future', releaseDate: '2027-01-01' }),
    game({ id: 3, title: 'No Date', releaseDate: null }),
  ];
  it('splits by availability', () => {
    expect(filterWishlist(games, 'out', '', now).map((g) => g.id)).toEqual([1]);
    expect(filterWishlist(games, 'tba', '', now).map((g) => g.id)).toEqual([2, 3]);
    expect(filterWishlist(games, 'all', '', now)).toHaveLength(3);
  });
  it('searches the title case-insensitively', () => {
    expect(filterWishlist(games, 'all', ' fut ', now).map((g) => g.id)).toEqual([2]);
  });
});

describe('sortWishlist', () => {
  const games = [
    game({ id: 1, title: 'B', platform: 'PS5', releaseDate: '2025-01-01', createdAt: '2026-01-01' }),
    game({ id: 2, title: 'A', platform: 'PC', releaseDate: null, createdAt: '2026-03-01' }),
    game({ id: 3, title: 'C', platform: 'PC', releaseDate: '2027-01-01', createdAt: '2026-02-01' }),
  ];
  const ids = (s: Parameters<typeof sortWishlist>[1]) => sortWishlist(games, s).map((g) => g.id);
  it('sorts by title', () => expect(ids('title')).toEqual([2, 1, 3]));
  it('sorts by platform then title', () => expect(ids('platform')).toEqual([2, 3, 1]));
  it('sorts release date newest first, undated last', () => expect(ids('releaseDate')).toEqual([3, 1, 2]));
  it('sorts recently added first', () => expect(ids('createdAt')).toEqual([2, 3, 1]));
});
