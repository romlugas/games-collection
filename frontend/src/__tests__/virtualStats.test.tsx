// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { StatisticsPage } from '../components/StatisticsPage';
import { readUrl, statsUrl } from '../url';

const totals = { owned: 4, known: 3, minutes: 120, completed: 2, unplayed: 1 };
const report = { stores: ['Steam'], totals, covers: [] };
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
