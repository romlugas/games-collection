// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { StatisticsPage } from '../components/StatisticsPage';
import { Statistics } from '../components/Statistics';
import { game } from './helpers';
import { readUrl, statsUrl } from '../url';
import { formatVirtualShare } from '../statsModel';

const totals = { owned: 4, known: 3, minutes: 120, completed: 2, unplayed: 1 };
const report = {
  stores: ['Steam'], totals, covers: [],
  byStatus: [{ status: 'unset', count: 1 }, { status: 'playing', count: 1 }, { status: 'completed', count: 2 }],
  byPlaytime: ['zero', 'under1', 'from1', 'unknown'].map(bucket => ({ bucket, count: 1 })),
  mostPlayed: [],
  byGenre: [{ genre: null, count: 4, minutes: 120, known: 3 }],
  byRating: [],
  bestRated: null,
};
const navigate = vi.fn();
const page = (virtual = true, store?: string) => (
  <StatisticsPage virtual={virtual} store={store} navigate={navigate}>
    <div>Physical charts</div>
  </StatisticsPage>
);
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  navigate.mockClear();
  history.replaceState(null, '', '/');
});

it('keeps collection and store selection in the stats URL alone', () => {
  for (const url of ['/stats', '/stats?collection=unknown&store=Steam', '/?collection=virtual&store=Steam']) {
    history.replaceState(null, '', url);
    expect(readUrl().virtualStats).toBeFalsy();
    expect(readUrl().filters.store).toBeUndefined();
  }
  history.replaceState(null, '', statsUrl('Test Store'));
  expect(readUrl()).toMatchObject({ path: '/stats', virtualStats: true, filters: { store: 'Test Store' } });
});

it('isolates the physical view and ignores late virtual responses', async () => {
  let finish!: (data: Response) => void;
  const fetcher = vi.fn((_url: string, _init: RequestInit) => new Promise<Response>(resolve => { finish = resolve; }));
  vi.stubGlobal('fetch', fetcher);
  const view = render(page(false));
  expect(fetcher).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Virtual collection' }));
  expect(navigate).toHaveBeenCalledWith('/stats?collection=virtual');
  view.rerender(page());
  expect(screen.getByLabelText('Loading virtual statistics')).toBeTruthy();
  await waitFor(() => expect(fetcher).toHaveBeenCalledOnce());
  expect(screen.queryByText('Physical charts')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Physical collection' }));
  expect(navigate).toHaveBeenCalledWith('/stats');
  view.rerender(page(false));
  expect(fetcher.mock.calls[0][1].signal?.aborted).toBe(true);
  await act(async () => finish(Response.json(report)));
  expect(screen.getByText('Physical charts')).toBeTruthy();
  expect(screen.queryByLabelText('Games owned')).toBeNull();
});

it('shows four virtual metrics, averaging only known durations including zero', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => Response.json(report)));
  render(page());
  expect((await screen.findByLabelText('Games owned')).textContent).toContain('4');
  const duration = screen.getByLabelText('Playtime').textContent;
  expect(duration).toContain('2 h');
  expect(duration).toContain('40 min');
  expect(duration).toContain('unavailable for 1 of 4');
  expect(screen.getByLabelText('Completed').textContent).toContain('2 50%');
  expect(screen.getByLabelText('Never played').textContent).toContain('1 25%');
  expect(screen.queryByRole('combobox')).toBeNull();
  expect(screen.queryByText('Physical charts')).toBeNull();
});

it('keeps stores separate and refreshes the selected scope on focus', async () => {
  const data = { ...report, stores: ['Steam', 'Test Store'] };
  const fetcher = vi.fn().mockResolvedValueOnce(Response.json(data))
    .mockResolvedValueOnce(Response.json({ ...data, totals: { ...totals, known: 0, minutes: null, unplayed: 0 } }))
    .mockResolvedValueOnce(Response.json({ ...data, totals: { ...totals, minutes: 180 } }));
  vi.stubGlobal('fetch', fetcher);
  const view = render(page());
  fireEvent.change(await screen.findByLabelText('Store'), { target: { value: 'Test Store' } });
  expect(navigate).toHaveBeenCalledWith(statsUrl('Test Store'));
  view.rerender(page(true, 'Test Store'));
  expect((await screen.findByLabelText('Playtime')).textContent).toContain('Unknown');
  expect(screen.queryByText(/Average per game/)).toBeNull();
  fireEvent.focus(window);
  await within(screen.getByLabelText('Playtime')).findByText('3 h');
  const urls = fetcher.mock.calls.map(([url]) => new URL(url, location.origin));
  expect(urls.map(url => url.searchParams.get('store'))).toEqual([null, 'Test Store', 'Test Store']);
  expect(urls.every(url => url.pathname === '/api/virtual/stats' && url.searchParams.has('from') && url.searchParams.has('to'))).toBe(true);
});

it('keeps an explicit activity period when switching stores, including after the last removal', async () => {
  const anchor = new Date(2025, 0, 1).getTime();
  history.replaceState(null, '', statsUrl('Steam') + '&period=year&anchor=' + anchor);
  const data = {
    ...report, stores: ['Steam', 'Test Store'], totals: { ...totals, owned: 0 },
    activity: {
      from: anchor, to: new Date(2026, 0, 1).getTime(), firstReading: null, intervals: [], ranking: [],
      library: { since: anchor, points: [{ at: anchor, size: 0, added: 0, removed: 1 }] },
    },
  };
  vi.stubGlobal('fetch', vi.fn(async () => Response.json(data)));
  render(page(true, 'Steam'));
  expect(await screen.findByText(/0 games ·/)).toBeTruthy();
  expect(screen.queryByLabelText('Games owned')).toBeNull();
  fireEvent.change(screen.getByLabelText('Store'), { target: { value: 'Test Store' } });
  expect(navigate).toHaveBeenCalledWith(statsUrl('Test Store') + '&period=year&anchor=' + anchor);
});

it('distinguishes very small shares from empty and full categories', () => {
  expect([0, 1, 5, 4999, 5000].map(n => formatVirtualShare(n / 5000))).toEqual(['0%', '<0.1%', '0.1%', '>99.9%', '100%']);
});

it('opens virtual statuses including unset in the selected store, without deriving them from zero minutes', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => Response.json(report)));
  const { container } = render(page(true, 'Steam'));
  const unset = await screen.findByRole('link', { name: /Not set.*25%/ });
  const tableLink = screen.getByRole('link', { name: 'Not set' });
  expect(tableLink.getAttribute('href')).toBe(unset.getAttribute('href'));
  expect(unset.textContent).toContain('25%');
  expect(unset.getAttribute('href')).toBe('/virtual?store=Steam&status=unset');
  expect(screen.queryByRole('link', { name: /Unplayed/ })).toBeNull();
  expect(container.querySelectorAll('.status-breakdown li')).toHaveLength(9);
  expect(container.querySelectorAll('.status-ring circle')).toHaveLength(3);
  fireEvent.click(unset);
  expect(navigate).toHaveBeenLastCalledWith('/virtual?store=Steam&status=unset');
  fireEvent.click(container.querySelector('.status-ring circle')!);
  expect(navigate).toHaveBeenLastCalledWith('/virtual?store=Steam&status=playing');
  const buckets = container.querySelectorAll('.time-buckets li');
  expect(buckets).toHaveLength(7);
  expect(buckets[0].textContent).toBe('Never played125%');
  expect(buckets[6].textContent).toBe('Unknown125%');
  expect(screen.getByText('No games with recorded playtime yet.')).toBeTruthy();
  expect(screen.queryByRole('group', { name: 'Ranking size' })).toBeNull();
});

it('limits the leaderboard locally, scales durations and keeps the selected store and top on return', async () => {
  history.replaceState(null, '', statsUrl('Steam'));
  const mostPlayed = Array.from({ length: 14 }, (_, i) => ({
    provider: 'Steam', appId: i + 1, title: 'Summit ' + i,
    coverUrl: i ? null : '/cover.png', minutes: i ? 60 : 120,
  }));
  const fetcher = vi.fn(async () => Response.json({ ...report, mostPlayed }));
  vi.stubGlobal('fetch', fetcher);
  const { container, unmount } = render(page(true, 'Steam'));
  const rows = () => container.querySelectorAll('.most-played li');
  await screen.findByText('Top 5');
  const first = rows()[0].querySelector('a')!;
  expect(rows()).toHaveLength(5);
  expect(first.querySelector('img')?.getAttribute('src')).toBe('/cover.png');
  expect(rows()[1].querySelector('.shelf-cover.missing')).toBeTruthy();
  expect(rows()[1].querySelector<HTMLElement>('.hb-bar')?.style.width).toBe('50%');
  fireEvent.click(screen.getByText('Top 10'));
  expect(rows()).toHaveLength(10);
  fireEvent.click(screen.getByText('Top 20'));
  expect(rows()).toHaveLength(14);
  expect(fetcher).toHaveBeenCalledOnce();
  fireEvent.click(first);
  expect(navigate).toHaveBeenCalledWith('/virtual?store=Steam&game=1');
  expect(location.search).toBe('?collection=virtual&store=Steam&top=20');
  unmount();
  render(page(true, readUrl().filters.store));
  expect((await screen.findByText('Top 20')).getAttribute('aria-pressed')).toBe('true');
  fireEvent.click(screen.getByText('Top 5'));
  expect(location.search).toBe('?collection=virtual&store=Steam');
});

it('ranks genres separately, shows coverage and keeps missing time distinct from zero', async () => {
  const byGenre = [
    { genre: 'RPG', count: 2, minutes: 30, known: 1 },
    { genre: 'Action', count: 1, minutes: 90, known: 1 },
    { genre: 'Simulation', count: 1, minutes: 0, known: 1 },
    { genre: 'Puzzle', count: 1, minutes: null, known: 0 },
    { genre: null, count: 1, minutes: 0, known: 1 },
  ];
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ ...report, byGenre })));
  render(page());
  await screen.findByText('3 of 4 games tagged · 75% · 1 without a genre');
  const games = within(screen.getByRole('list', { name: 'Games by genre' })).getAllByRole('listitem');
  const times = within(screen.getByRole('list', { name: 'Playtime by genre' })).getAllByRole('listitem');
  expect(games[0].textContent).toBe('RPG2');
  expect(times.map(row => row.textContent)).toEqual([
    'Action1 h 30 min', 'RPG30 minTime available for 1 of 2 games', 'Simulation0 min', 'PuzzleUnknown',
  ]);
});

it('computes rating coverage and average on personal scores, links to the best virtual copy', async () => {
  const byRating = [{ rating: 6, count: 1 }, { rating: 8, count: 1 }];
  const bestRated = { provider: 'Test Store', appId: 7, title: 'Aurora', rating: 8, coverUrl: null };
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({
    ...report, totals: { ...totals, owned: 3 }, byGenre: [], byRating, bestRated,
  })));
  render(page(true, 'Test Store'));
  await screen.findByText('2 of 3 games rated · 66.7%');
  const ratings = within(screen.getByRole('region', { name: 'Rating distribution' }));
  expect(ratings.getByText('7.0')).toBeTruthy();
  const rows = ratings.getByLabelText('Games by Rating').querySelectorAll('tbody tr');
  expect(rows).toHaveLength(10);
  expect(rows[5].textContent).toBe('61');
  expect(rows[7].textContent).toBe('81');
  const link = screen.getByRole('link', { name: /Highest rated.*Aurora/ });
  fireEvent.click(link);
  expect(navigate).toHaveBeenLastCalledWith('/virtual?store=Test+Store&game=7');
});

it('derives highlights from virtual statuses and measured durations only', async () => {
  const byStatus = [{ status: 'backlog', count: 1 }, { status: 'completed-100', count: 2 }, { status: 'unset', count: 1 }];
  const mostPlayed = [{ provider: 'Steam', appId: 7, title: 'Aurora', minutes: 90, coverUrl: null }];
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ ...report, byStatus, mostPlayed })));
  render(page());
  const highlights = within(await screen.findByRole('region', { name: 'Collection highlights' }));
  expect(highlights.getByText('Backlog').nextElementSibling?.textContent).toBe('1');
  expect(highlights.getByText('100% Completed').nextElementSibling?.textContent).toBe('2');
  expect(highlights.getByText('50%')).toBeTruthy();
  expect(highlights.getByText('2 of 4 games · 1 unknown')).toBeTruthy();
  expect(highlights.getByText('No ratings yet')).toBeTruthy();
  expect(screen.getByText(/No genre information/)).toBeTruthy();
  expect(screen.queryByLabelText('Games by Rating')).toBeNull();
  fireEvent.click(highlights.getByRole('link', { name: /Most played game.*Aurora/ }));
  expect(navigate).toHaveBeenLastCalledWith('/virtual?store=Steam&game=7');
});

it('shows days with remaining time and makes tied ratings explicit', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({
    ...report, totals: { ...totals, minutes: 3065 },
    byRating: [{ rating: 9, count: 2 }],
    bestRated: { provider: 'Steam', appId: 1, title: 'A', rating: 9, coverUrl: null },
  })));
  render(page());
  await screen.findByText('2 days 3 h 5 min');
  expect(screen.getByText('9 / 10 · 2 tied')).toBeTruthy();
});

it('keeps homonymous physical ratings and genre counts unchanged when a virtual score changes', async () => {
  const games = [
    game({ id: 1, title: 'Aurora', rating: 10, genres: ['Physical only'] }),
    game({ id: 2, rating: 8 }), game({ id: 3, rating: null }),
  ];
  const renderPage = (virtual: boolean) => (
    <StatisticsPage virtual={virtual} navigate={navigate}>
      <Statistics games={games} onGoCollection={navigate} />
    </StatisticsPage>
  );
  let score = 6;
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({
    ...report, byRating: [{ rating: score, count: 1 }],
    bestRated: { title: 'Aurora', provider: 'Steam', appId: 1, rating: score, coverUrl: null },
  })));
  const view = render(renderPage(false));
  const baseline = screen.getByLabelText('Average rating').textContent;
  expect(baseline).toContain('9.0');
  for (score of [6, 8]) {
    view.rerender(renderPage(true));
    await screen.findByText(score.toFixed(1));
    expect(screen.queryByText('Physical only')).toBeNull();
    view.rerender(renderPage(false));
    expect(screen.getByLabelText('Average rating').textContent).toBe(baseline);
    expect(screen.getAllByText('Physical only').length).toBeGreaterThan(0);
    expect(screen.queryByText('Collection highlights')).toBeNull();
  }
});

it('offers a retry and shows an empty virtual library without physical placeholders', async () => {
  vi.stubGlobal('fetch', vi.fn().mockRejectedValueOnce(Error('offline'))
    .mockResolvedValueOnce(Response.json({ stores: [], totals: { ...totals, owned: 0 }, covers: [] })));
  render(page());
  await screen.findByRole('alert');
  fireEvent.click(screen.getByText('Try again'));
  await screen.findByText('Your virtual collection is empty');
  expect(screen.queryByText('Physical charts')).toBeNull();
  fireEvent.click(screen.getByText('Go to virtual collection'));
  expect(navigate).toHaveBeenCalledWith('/virtual');
});
