import { describe, expect, it } from 'vitest';
import { activeChips, computeFacets, defaultOrder, isFiltered, sortSummary, toggleGenre, visibleGenres } from '../filterModel';
import { DEFAULT_FILTERS } from '../url';
import { STATUS_LABELS } from '../types';
import { game } from './helpers';

describe('filterModel', () => {
  it('counts facets without wishlist games and merges genres case-insensitively', () => {
    const f = computeFacets([
      game({ platform: 'PS5', status: 'owned', genres: ['RPG'] }),
      game({ platform: 'PS5', status: 'playing', genres: ['rpg', 'Action'] }),
      game({ platform: 'PC', status: 'wishlist', genres: ['RPG'] }),
    ]);
    expect(f.status).toEqual({ owned: 1, playing: 1, completed: 0 });
    expect(f.platforms).toEqual([{ name: 'PS5', count: 2 }]);
    expect(f.genres).toEqual([{ name: 'RPG', count: 2 }, { name: 'Action', count: 1 }]);
  });

  it('toggles genres ignoring case', () => {
    expect(toggleGenre(['RPG'], 'rpg')).toEqual([]);
    expect(toggleGenre([], 'RPG')).toEqual(['RPG']);
  });

  it('shows top genres plus selected ones', () => {
    const facets = Array.from({ length: 8 }, (_, i) => ({ name: `G${i}`, count: 10 - i }));
    expect(visibleGenres(facets, [], false)).toHaveLength(6);
    expect(visibleGenres(facets, ['g7'], false).map((g) => g.name)).toContain('G7');
    expect(visibleGenres(facets, [], true)).toHaveLength(8);
  });

  it('builds removable chips', () => {
    const chips = activeChips({ ...DEFAULT_FILTERS, q: 'x', status: ['owned'], platform: 'PC', minRating: 8, genre: ['RPG'] }, STATUS_LABELS);
    expect(chips.map((c) => c.key)).toEqual(['q', 'status:owned', 'platform', 'rating', 'genre:rpg']);
    expect(chips[1].patch).toEqual({ status: [] });
  });

  it('knows when filters are active', () => {
    expect(isFiltered(DEFAULT_FILTERS)).toBe(false);
    expect(isFiltered({ ...DEFAULT_FILTERS, minRating: 6 })).toBe(true);
  });

  it('describes sort', () => {
    expect(defaultOrder('rating')).toBe('desc');
    expect(defaultOrder('title')).toBe('asc');
    expect(sortSummary('title', 'asc')).toBe('Title (A–Z)');
    expect(sortSummary('rating', 'desc')).toBe('Rating (high to low)');
  });
});
