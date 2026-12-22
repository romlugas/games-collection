// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { StatisticsPage } from '../components/StatisticsPage';
import { readUrl, statsUrl } from '../url';
import { formatVirtualShare } from '../statsModel';

const totals = { owned: 4, known: 3, minutes: 120, completed: 2, unplayed: 1 };
const report = {
  stores: ['Steam'], totals, covers: [],
  byStatus: [{ status: 'unset', count: 1 }, { status: 'playing', count: 1 }, { status: 'completed', count: 2 }],
  byPlaytime: ['zero', 'under1', 'from1', 'unknown'].map(bucket => ({ bucket, count: 1 })),
  mostPlayed: [],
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
  await screen.findByText('3 h');
  expect(fetcher.mock.calls.map(([url]) => url)).toEqual([
    '/api/virtual/stats', '/api/virtual/stats?store=Test+Store', '/api/virtual/stats?store=Test+Store',
  ]);
});

it('distinguishes very small shares from empty and full categories', () => {
  expect([0, 1, 5, 4999, 5000].map(n => formatVirtualShare(n / 5000))).toEqual(['0%', '<0.1%', '0.1%', '>99.9%', '100%']);
});

it('opens virtual statuses including unset in the selected store, without deriving them from zero minutes', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => Response.json(report)));
  const { container } = render(page(true, 'Steam'));
  const unset = await screen.findByRole('link', { name: /Not set/ });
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
  const first = await screen.findByRole('link', { name: /Summit 0/ });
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
