// @vitest-environment jsdom
import { useState } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { SteamPreview } from '../components/SteamPreview';
import { buildUrl, DEFAULT_FILTERS, readUrl, storeView } from '../url';
import { VirtualCollection } from '../components/VirtualCollection';
import type { Filters } from '../types';
import { type Library, duration, summary, shelfGame, visibleSteamGames, type VirtualGame } from '../steam';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
const game = { recommended: 0, appId: 1, title: 'Summit', minutes: 90, owned: false, excluded: false, matches: [] };
it('keeps unknown playtime separate from zero', () => {
  const games = [null, 0, 90].map((minutes) => ({ minutes }) as VirtualGame);
  expect(summary(games)).toEqual({ minutes: 90, unplayed: 1, unknown: 1 });
  expect(duration(90)).toBe('1 h 30 min');
  expect(duration(0)).toBe('0 min');
  expect(duration(null)).toBe('Unknown');
});
it('distinguishes exclusions, skip once and games already in the virtual collection', async () => {
  const request = vi.fn(async (_url: string, _init: RequestInit) =>
    Response.json({ added: 1, updated: 0, skipped: 3, errors: 0, message: '' }),
  );
  vi.stubGlobal('fetch', request);
  const games = [
    game,
    { ...game, title: 'Skip', appId: 2 },
    { ...game, title: 'Exclude', appId: 3 },
    { ...game, title: 'Owned', appId: 4, owned: true },
  ];
  render(
    <SteamPreview
      igdb={false}
      preview={{ games, token: 'preview', invalid: 0, duplicates: 0, warning: false, sync: false }}
      done={() => {}}
      cancel={() => {}}
    />,
  );
  expect(screen.queryByLabelText('Action for Owned')).toBeNull();
  fireEvent.change(screen.getByLabelText('Action for Skip'), { target: { value: 'skip' } });
  fireEvent.change(screen.getByLabelText('Action for Exclude'), { target: { value: 'exclude' } });
  fireEvent.click(screen.getByText('Import into Virtual collection (1)'));
  expect(request.mock.calls[0][0]).toBe('/api/steam/import');
  expect(JSON.parse(String(request.mock.calls[0][1].body))).toEqual({
    token: 'preview',
    include: [1],
    exclude: [3],
    matches: {},
  });
});
function LibrarySession({
  filters,
  onChange,
  active = true,
}: {
  filters: Filters;
  onChange: (patch: Partial<Filters>) => void;
  active?: boolean;
}) {
  const [library, setLibrary] = useState<Library>();
  return active ? (
    <VirtualCollection
      filters={filters}
      onChange={onChange}
      library={library}
      setLibrary={setLibrary}
      gameId={null}
      onOpen={() => {}}
      onForget={() => {}}
    />
  ) : null;
}

it('shows the previous shelf while refreshing within the same session only', async () => {
  const data = (title: string) =>
    Response.json({
      games: [{ ...game, title, imported: 1, synced: 1, platform: 'PC', provider: 'Steam', progress: null }],
      exclusions: [],
      history: [],
      configured: false,
    });
  let resolveRead!: (value: Response) => void;
  const delayed = new Promise<Response>((resolve) => {
    resolveRead = resolve;
  });
  const fetchLibrary = vi
    .fn()
    .mockResolvedValueOnce(data('Summit'))
    .mockReturnValueOnce(delayed)
    .mockResolvedValueOnce(Response.json({ ok: true }))
    .mockImplementation(() => new Promise(() => {}));
  vi.stubGlobal('fetch', fetchLibrary);
  const props = { filters: DEFAULT_FILTERS, onChange: vi.fn() };
  const view = render(<LibrarySession {...props} />);
  const heading = screen.getByRole('heading', { name: 'Virtual collection' });
  const filters = screen.getByRole('group', { name: 'Filter and sort games' });
  expect(screen.getByLabelText('Loading virtual collection').closest('.library')).toBeTruthy();
  await screen.findByRole('link', { name: /Summit/ });
  expect(screen.getByRole('heading', { name: 'Virtual collection' })).toBe(heading);
  expect(screen.getByRole('group', { name: 'Filter and sort games' })).toBe(filters);
  view.rerender(<LibrarySession {...props} active={false} />);
  view.rerender(<LibrarySession {...props} />);
  expect(screen.queryByLabelText('Loading virtual collection')).toBeNull();
  expect(screen.getByRole('link', { name: /Summit/ })).toBeTruthy();
  expect(fetchLibrary).toHaveBeenCalledTimes(2);
  fireEvent.click(screen.getByLabelText('Quick actions for Summit'));
  fireEvent.click(screen.getByText('Mark as backlog'));
  await screen.findByRole('link', { name: /Summit.*Backlog/ });
  await act(async () => resolveRead(data('Summit')));
  expect(screen.getByRole('link', { name: /Summit.*Backlog/ })).toBeTruthy();
  view.rerender(<LibrarySession {...props} active={false} />);
  view.rerender(<LibrarySession {...props} />);
  view.unmount();
  expect(fetchLibrary.mock.calls[3][1].signal.aborted).toBe(true);
  render(<LibrarySession {...props} />);
  expect(screen.queryByRole('link', { name: /Summit/ })).toBeNull();
  expect(screen.getByLabelText('Loading virtual collection')).toBeTruthy();
});

it('filters virtual games without calling the physical API', async () => {
  const request = vi.fn(async (_url: string) =>
    Response.json({
      games: [{ ...game, imported: 1, synced: 1, genres: [], platform: 'PC', progress: null }],
      exclusions: [],
      history: [],
      configured: false,
    }),
  );
  vi.stubGlobal('fetch', request);
  const clear = vi.fn();
  const props = { onChange: clear };
  const { rerender } = render(<LibrarySession {...props} filters={{ ...DEFAULT_FILTERS, q: 'unrelated' }} />);
  fireEvent.click(await screen.findByText('Clear filters'));
  expect(clear).toHaveBeenCalled();
  rerender(<LibrarySession {...props} filters={{ ...DEFAULT_FILTERS, q: 'summ' }} />);
  expect(screen.getByRole('link', { name: /Summit/ })).toBeTruthy();
  expect(request.mock.calls.map((c) => c[0])).toEqual(['/api/steam/library']);
});

it('keeps AppID links, playtime sorting and the chosen view on the virtual route only', () => {
  try {
    storeView('list', true);
    window.history.replaceState(null, '', '/virtual?game=17&sort=minutes');
    expect(readUrl()).toMatchObject({ gameId: 17, filters: { view: 'list', sort: 'minutes' } });
    window.history.replaceState(null, '', '/?sort=minutes');
    expect(readUrl()).toMatchObject({ gameId: null, filters: { view: 'grid', sort: 'title' } });
  } finally {
    localStorage.clear();
    window.history.replaceState(null, '', '/');
  }
});

it('uses the shared shelf and keeps unknown times last in either direction', () => {
  const games = [null, 0, 90].map((minutes, i) =>
    shelfGame({
      ...game,
      minutes,
      appId: i + 1,
      platform: 'PC',
      provider: 'Steam',
      imported: 1,
      synced: 1,
      progress: null,
      rating: null,
      notes: '',
      favorite: 1,
      metadata: {
        igdbId: 20,
        title: 'Summit',
        year: 2024,
        genres: ['RPG'],
        cover: 'https://images.igdb.com/igdb/image/upload/t_cover_big/co1.jpg',
      },
    }),
  );
  expect(games[0]).toMatchObject({ coverSource: 'igdb', favorite: true, releaseDate: '2024', status: 'owned' });
  const times = new Map([
    [1, null],
    [2, 0],
    [3, 90],
  ]);
  for (const order of ['asc', 'desc'] as const) {
    const results = visibleSteamGames(games, times, { ...DEFAULT_FILTERS, genre: ['rpg'], sort: 'minutes', order });
    expect(results.map((g) => g.id)).toEqual(order === 'asc' ? [2, 3, 1] : [3, 2, 1]);
  }
});
it('combines storefront with title, platform, genre and progress on virtual URLs only', () => {
  const filters = {
    ...DEFAULT_FILTERS,
    store: 'Steam',
    q: 'summ',
    platform: 'PC',
    genre: ['adventure'],
    status: ['playing' as const],
  };
  expect(buildUrl('/virtual', filters, null)).toContain('store=Steam');
  expect(buildUrl('/', filters, null)).not.toContain('store=');
  const copy = shelfGame({
    ...game,
    provider: 'Steam',
    platform: 'PC',
    notes: '',
    rating: null,
    progress: 'playing',
    imported: 1,
    synced: 1,
    metadata: {
      igdbId: 1,
      title: game.title,
      genres: ['Adventure'],
      year: 2020,
      releaseDate: '2020-04-15',
      cover: null,
    },
  });
  expect(copy.releaseDate).toBe('2020-04-15');
  expect(visibleSteamGames([copy], new Map(), filters)).toEqual([copy]);
  expect(visibleSteamGames([copy], new Map(), { ...filters, store: 'Other' })).toEqual([]);
});
it('retries failed writes with the server token only', async () => {
  const request = vi.fn(async (url: string, _init: RequestInit) =>
    Response.json({
      added: 1,
      updated: 0,
      skipped: 0,
      errors: 0,
      message: '',
      ...(url.endsWith('import') ? { errors: 1, retryToken: 'failed', failed: [game] } : {}),
    }),
  );
  vi.stubGlobal('fetch', request);
  const done = vi.fn();
  render(
    <SteamPreview
      igdb={false}
      preview={{ games: [game], token: 'token', invalid: 0, duplicates: 0, warning: false, sync: false }}
      done={done}
      cancel={() => {}}
    />,
  );
  fireEvent.click(screen.getByText('Import into Virtual collection (1)'));
  fireEvent.click(await screen.findByText('Retry failed games (1)'));
  expect(request.mock.calls[1][0]).toBe('/api/steam/retry');
  expect(JSON.parse(String(request.mock.calls[1][1].body))).toEqual({ token: 'failed' });
});
