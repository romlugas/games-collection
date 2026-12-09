import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildUrl, DEFAULT_FILTERS, readUrl, withoutRetiredParams } from '../url';

function at(pathname: string, search = '') {
  vi.stubGlobal('window', { location: { pathname, search }, localStorage: { getItem: () => null, setItem: () => {} } });
}

afterEach(() => vi.unstubAllGlobals());

describe('readUrl', () => {
  it('returns defaults for a bare path', () => {
    at('/');
    expect(readUrl()).toEqual({ path: '/', filters: DEFAULT_FILTERS, gameId: null, consoleId: null });
  });

  it('reads every filter', () => {
    at('/', '?q=zelda&platform=Switch&status=playing,owned&genre=RPG,Action&sort=rating&order=desc&game=12');
    const s = readUrl();
    expect(s.filters).toMatchObject({
      q: 'zelda',
      platform: 'Switch',
      status: ['playing', 'owned'],
      genre: ['RPG', 'Action'],
      sort: 'rating',
      order: 'desc',
    });
    expect(s.gameId).toBe(12);
  });

  it('drops invalid values', () => {
    at('/', '?status=wishlist,bogus,completed&sort=nope&order=sideways&game=-3&genre=,x,');
    const s = readUrl();
    expect(s.filters.status).toEqual(['completed']);
    expect(s.filters.sort).toBe('title');
    expect(s.filters.order).toBe('asc');
    expect(s.filters.genre).toEqual(['x']);
    expect(s.gameId).toBeNull();
  });

  it('ignores the retired minRating parameter', () => {
    for (const value of ['8', '99', 'abc', '']) {
      at('/', `?minRating=${value}&platform=PS5`);
      expect(readUrl().filters).toEqual({ ...DEFAULT_FILTERS, platform: 'PS5' });
    }
    expect(buildUrl('/', readUrl().filters, null)).toBe('/?platform=PS5');
  });

  it('drops retired parameters from the address, keeping the rest', () => {
    expect(withoutRetiredParams({ pathname: '/', search: '?minRating=8&sort=rating&game=3', hash: '' })).toBe('/?sort=rating&game=3');
    expect(withoutRetiredParams({ pathname: '/wishlist', search: '?minRating=8', hash: '#consoles' })).toBe('/wishlist#consoles');
    expect(withoutRetiredParams({ pathname: '/', search: '?sort=rating', hash: '' })).toBeNull();
  });

  it('recognises routes, trailing slash and unknown paths', () => {
    at('/wishlist/');
    expect(readUrl().path).toBe('/wishlist');
    at('/stats');
    expect(readUrl().path).toBe('/stats');
    at('/nope');
    expect(readUrl().path).toBeNull();
  });

  it('reads the stored list view', () => {
    vi.stubGlobal('window', { location: { pathname: '/', search: '' }, localStorage: { getItem: () => 'list' } });
    expect(readUrl().filters.view).toBe('list');
  });
});

describe('buildUrl', () => {
  it('omits defaults', () => {
    expect(buildUrl('/', DEFAULT_FILTERS, null)).toBe('/');
  });

  it('round-trips through readUrl', () => {
    const filters = {
      ...DEFAULT_FILTERS,
      q: 'a b&c',
      platform: 'PS5',
      status: ['owned', 'completed'] as const,
      genre: ['Role-playing', 'Action'],
      sort: 'releaseDate' as const,
      order: 'desc' as const,
    };
    const url = buildUrl('/', { ...filters, status: [...filters.status] }, 7);
    const [pathname, search] = url.split('?');
    at(pathname, `?${search}`);
    const back = readUrl();
    expect(back.filters).toEqual({ ...filters, status: [...filters.status] });
    expect(back.gameId).toBe(7);
  });
});

describe('platform labels with special characters (ADR-21)', () => {
  it.each(['Xbox Series X|S', 'Mega-CD', '32X'])('keeps %s through the address bar', (platform) => {
    const url = buildUrl('/', { ...DEFAULT_FILTERS, platform }, null);
    at('/', url.slice(url.indexOf('?')));
    expect(readUrl().filters.platform).toBe(platform);
  });
});
