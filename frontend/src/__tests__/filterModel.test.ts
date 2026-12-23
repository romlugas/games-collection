import { describe, expect, it } from 'vitest';
import { activeChips, activeFilterCount, CLEAR_ALL, computeFacets, defaultOrder, genreOptions, isFiltered, platformOptions, SORT_MENU, sortSummary, toggleGenre, visibleGenres } from '../filterModel';
import { DEFAULT_FILTERS } from '../url';
import { STATUS_LABELS } from '../types';
import { game } from './helpers';

describe('filterModel', () => {
  it('counts facets without wishlist games and merges genres case-insensitively', () => {
    const f = computeFacets([
      game({ platform: 'PS5', status: 'owned', genres: ['RPG'] }),
      game({ platform: 'PS5', progress: 'playing', genres: ['rpg', 'Action'] }),
      game({ platform: 'PC', status: 'wishlist', genres: ['RPG'] }),
    ]);
    expect(f.status).toMatchObject({ unset: 1, playing: 1, completed: 0, unplayed: 0, backlog: 0 });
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
    const chips = activeChips({ ...DEFAULT_FILTERS, q: 'x', status: ['backlog'], platform: 'PC', genre: ['RPG'] }, STATUS_LABELS);
    expect(chips.map((c) => c.key)).toEqual(['q', 'status:backlog', 'platform', 'genre:rpg']);
    expect(chips[1].patch).toEqual({ status: [] });
  });

  it('knows when filters are active', () => {
    expect(isFiltered(DEFAULT_FILTERS)).toBe(false);
    expect(isFiltered({ ...DEFAULT_FILTERS, genre: ['RPG'] })).toBe(true);
    expect(isFiltered({ ...DEFAULT_FILTERS, sort: 'rating' })).toBe(false);
  });

  it('has no rating filter, but still sorts by rating', () => {
    expect(CLEAR_ALL).not.toHaveProperty('minRating');
    expect(DEFAULT_FILTERS).not.toHaveProperty('minRating');
    expect(SORT_MENU.map((o) => o.field)).toContain('rating');
  });

  it('counts the selected filter values, not the search', () => {
    expect(activeFilterCount({ ...DEFAULT_FILTERS, q: 'x', status: ['backlog', 'playing'], platform: 'PC', genre: ['RPG'] })).toBe(4);
    expect(activeFilterCount(DEFAULT_FILTERS)).toBe(0);
  });

  it('keeps an unknown platform listed at 0', () => {
    const facets = [{ name: 'PS5', count: 3 }];
    expect(platformOptions(facets, 'Saturn')).toEqual([{ name: 'Saturn', count: 0 }, ...facets]);
    expect(platformOptions(facets, 'PS5')).toBe(facets);
    expect(platformOptions(facets, '')).toBe(facets);
  });

  it('lists every genre, selected first, then by count', () => {
    const facets = [{ name: 'Action', count: 5 }, { name: 'RPG', count: 3 }, { name: 'Puzzle', count: 1 }];
    expect(genreOptions(facets, ['puzzle', 'Horror']).map((g) => `${g.name} ${g.count}`)).toEqual(['Puzzle 1', 'Horror 0', 'Action 5', 'RPG 3']);
  });

  it('describes sort', () => {
    expect(defaultOrder('rating')).toBe('desc');
    expect(defaultOrder('title')).toBe('asc');
    expect(sortSummary('title', 'asc')).toBe('Title (A–Z)');
    expect(sortSummary('rating', 'desc')).toBe('Rating (high to low)');
  });
});
