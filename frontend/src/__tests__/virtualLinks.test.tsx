// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { activeChips, activeFilterCount, clearFilters, isFiltered } from '../filterModel';
import { STATUS_LABELS } from '../types';
import { buildUrl, DEFAULT_FILTERS, readUrl } from '../url';
import { playtimeLabels } from '../playtime';
import { shelfGame, visibleSteamGames } from '../steam';
import { VirtualCharts } from '../components/VirtualCharts';
import { VirtualInsights } from '../components/VirtualInsights';

afterEach(() => {
  cleanup();
  history.replaceState(null, '', '/');
});

const games = [null, 0, 1, 59, 60, 599, 600, 2999, 3000, 6000, 6001].map((minutes, i) => shelfGame({
  appId: i + 1, title: 'Aurora', platform: 'PC', minutes, provider: 'Steam',
  progress: null, imported: 1, synced: 1, rating: i ? 8 : null, notes: '',
  metadata: { title: 'Aurora', genres: [' Adventure, RPG '], year: null, cover: null, igdbId: 1 },
}));

it('matches the chart intervals at each minute boundary, including missing and zero', () => {
  const expected = [[0], [1, 59], [60, 599], [600, 2999], [3000, 6000], [6001], [null]];
  Object.keys(playtimeLabels).forEach((bucket, i) => {
    history.replaceState(null, '', '/virtual?playtime=' + bucket);
    const filters = readUrl().filters;
    expect(visibleSteamGames(games, filters).map(g => g.minutes)).toEqual(expected[i]);
    expect(buildUrl('/virtual', filters, null)).toBe(location.pathname + location.search);
  });
});

it('limits new filters to the virtual shelf and lets the user remove or combine them', () => {
  for (const address of ['/?playtime=zero&rating=8', '/virtual?playtime=constructor&rating=11',
    '/virtual?playtime=other&rating=1.5', '/stats?playtime=zero&rating=8']) {
    history.replaceState(null, '', address);
    expect(isFiltered(readUrl().filters)).toBe(false);
  }
  const link = buildUrl('/virtual', { ...DEFAULT_FILTERS, store: 'Steam', genre: ['Adventure, RPG'],
    playtime: 'zero', rating: 8 }, null);
  history.replaceState(null, '', link);
  const filters = readUrl().filters;
  const other = { ...games[1], store: 'Other', minutes: 45 };
  expect(visibleSteamGames([...games, other], filters)).toEqual([games[1]]);
  expect(visibleSteamGames([...games, other], { ...filters, store: 'Other' })).toEqual([]);
  expect(activeFilterCount(filters)).toBe(4);
  const chips = activeChips(filters, STATUS_LABELS);
  expect(chips.map(c => c.label)).toContain('Rating · 8/10');
  expect(chips.map(c => c.label)).toContain('Playtime · Never played');
  expect(isFiltered({ ...filters, ...clearFilters(filters) })).toBe(false);
  expect(buildUrl('/', { ...filters, genre: [] }, null)).toBe('/');
});

it('keeps normalized genre and untagged counts in sync with the virtual report', () => {
  const copy = (genres: string[]) => shelfGame({
    appId: 1, title: 'Aurora', platform: 'PC', minutes: 0, provider: 'Steam',
    progress: null, imported: 1, synced: 1, rating: null, notes: '',
    metadata: { title: 'Aurora', genres, year: null, cover: null, igdbId: 1 },
  });
  const tagged = copy(['Épopée', ' épopée ', 'E\u0301pope\u0301e']);
  const missing = copy(['\t']);
  expect(tagged.genres).toEqual(['Épopée']);
  const url = buildUrl('/virtual', { ...DEFAULT_FILTERS, store: 'Steam', untagged: true }, null);
  history.replaceState(null, '', url);
  const filters = readUrl().filters;
  expect(visibleSteamGames([tagged, missing, { ...missing, store: 'Other' }], filters)).toEqual([missing]);
  expect(activeFilterCount(filters)).toBe(2);
  expect(activeChips(filters, STATUS_LABELS).map(c => c.label)).toContain('No genre');
  expect(isFiltered({ ...filters, ...clearFilters(filters) })).toBe(false);
  history.replaceState(null, '', url + '&genre=e\u0301pope\u0301e');
  expect(visibleSteamGames([tagged, missing], readUrl().filters)).toEqual([tagged]);
  history.replaceState(null, '', '/?untagged=1');
  expect(isFiltered(readUrl().filters)).toBe(false);
});

it('makes only non-empty categories actionable and keeps store and rating in both chart and table links', () => {
  const navigate = vi.fn();
  const data = {
    stores: ['Steam', 'Test Store'], totals: { owned: 1, known: 0, minutes: null, completed: 0, unplayed: 0 },
    covers: [], byStatus: [{ status: 'unset' as const, count: 1 }], mostPlayed: [], byPlaytime: [{ bucket: 'unknown' as const, count: 1 }],
    byGenre: [{ genre: 'RPG', count: 1, minutes: null, known: 0 }], byRating: [{ rating: 10, count: 1 }], bestRated: null,
  };
  const props = { data, navigate, store: 'Test Store' };
  const { container } = render(<><VirtualCharts owned={1} {...props} /><VirtualInsights {...props} /></>);
  expect(container.querySelectorAll('.time-buckets a')).toHaveLength(1);
  expect(container.querySelectorAll('.genre-row')).toHaveLength(2);
  expect(container.querySelectorAll('.column-link')).toHaveLength(1);
  expect(container.querySelectorAll('.status-breakdown + .tbl a')).toHaveLength(1);
  expect(container.querySelector('a[href*="untagged"]')).toBeNull();
  for (const [selector, filter] of [['.status-breakdown + .tbl a', 'status=unset'], ['.column-link', 'rating=10'], ['.virtual-ratings .tbl a', 'rating=10'],
    ['.genre-row', 'genre=RPG'], ['.time-row[href]', 'playtime=unknown']]) {
    const link = container.querySelector(selector)!;
    fireEvent.click(link);
    expect(navigate).toHaveBeenLastCalledWith('/virtual?store=Test+Store&' + filter);
  }
  expect(screen.getByRole('link', { name: 'Rating 10 · 1 game' })).toBeTruthy();
});
