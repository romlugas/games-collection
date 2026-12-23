// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { calendar, librarySeries, periodFor, readPeriod, selectPeriod, type Activity } from '../activityModel';
import { ActivityPanel } from '../components/ActivityPanel';

const jan = (day: number, hour = 0) => new Date(2025, 0, day, hour).getTime();
const month = periodFor('month', jan(18));
const data: Activity = {
  ...month,
  firstReading: jan(0, 9),
  intervals: [
    { start: jan(0, 9), at: jan(2, 14), minutes: 45, corrections: 0 },
    { start: jan(2, 14), at: jan(3), minutes: 0, corrections: 0 },
    { start: jan(3), at: jan(4), minutes: null, corrections: 1 },
    { start: jan(4), at: jan(7), minutes: 20, corrections: 0 },
    { start: jan(7), at: jan(7, 10), minutes: 60, corrections: 0 },
  ],
  ranking: [{ provider: 'Steam', appId: 10, title: 'Aurora', coverUrl: null, minutes: 125 }],
  library: { since: jan(2), points: [
    { at: jan(2), size: 12, added: 0, removed: 0 },
    { at: jan(3), size: 14, added: 2, removed: 0 },
    { at: jan(3, 10), size: 13, added: 0, removed: 1 },
  ] },
};

afterEach(() => {
  cleanup();
  history.replaceState(null, '', '/');
});

it('uses local calendar boundaries, including Mondays, leap years and the DST transition month', () => {
  expect(periodFor('week', jan(1))).toEqual({ unit: 'week', from: jan(-1), to: jan(6) });
  const march = periodFor('month', new Date(2025, 2, 31, 23).getTime());
  expect(march.from).toBe(new Date(2025, 2, 1).getTime());
  expect(march.to).toBe(new Date(2025, 3, 1).getTime());
  expect(calendar(march, []).days).toHaveLength(31);
  expect(calendar(periodFor('year', jan(0)), []).days).toHaveLength(366);
  history.replaceState(null, '', '/stats?collection=virtual&store=Steam');
  selectPeriod(month);
  expect(readPeriod()).toEqual(month);
  expect(location.search).toContain('collection=virtual&store=Steam');
});

it('keeps gains on the final date, preserving unknown, zero and corrections across a year boundary', () => {
  const { days, total, crossesPeriod } = calendar(month, data.intervals);
  expect(days.slice(0, 7).map(d => d.minutes)).toEqual([null, 45, 0, null, null, null, 80]);
  expect(total).toBe(125);
  expect(crossesPeriod).toBe(true);
  expect(calendar(periodFor('year', jan(1)), data.intervals).total).toBe(total);
  expect(calendar(periodFor('year', jan(0)), data.intervals).total).toBeNull();
  expect(calendar(month, data.intervals.slice(1, 3)).total).toBe(0);
});

it('flags a correction from the previous period without inferring any playtime', () => {
  const result = calendar(month, [{ start: jan(0), at: jan(1), minutes: null, corrections: 1 }]);
  expect(result).toMatchObject({ crossesPeriod: true, total: null });
});

it('carries inventory forward only within the observed range and counts all intra-day changes', () => {
  const series = librarySeries(month, data.library.points, jan(4, 12));
  expect(series.map(p => p.size)).toEqual([12, 13, 13]);
  expect(series[1]).toMatchObject({ added: 2, removed: 1 });
  expect(series[2]).toMatchObject({ added: 0, removed: 0, at: jan(4, 12) });
  const year = periodFor('year', jan(1));
  expect(librarySeries(year, data.library.points, jan(35)).map(p => p.size)).toEqual([13, 13]);
});

it('provides day details by click and keyboard, links to the virtual copy and changes periods', () => {
  const onChange = vi.fn();
  const navigate = vi.fn();
  const view = render(<ActivityPanel period={month} data={data} onChange={onChange} navigate={navigate} />);
  expect(screen.getByText(/Includes an interval/)).toBeTruthy();
  const button = (name: RegExp) => screen.getByRole('button', { name });
  const second = button(/^2 Jan 2025/);
  fireEvent.click(second);
  expect(screen.getByText(/31 Dec 2024.*→.*2 Jan 2025/)).toBeTruthy();
  fireEvent.keyDown(second, { key: 'ArrowRight' });
  expect(document.activeElement).toBe(button(/^3 Jan 2025 · 0 min/));
  fireEvent.keyDown(document.activeElement!, { key: 'ArrowRight' });
  expect(screen.getByText(/Counter reset/)).toBeTruthy();
  fireEvent.keyDown(document.activeElement!, { key: 'Home' });
  expect(screen.getByText(/No reading on this date/)).toBeTruthy();
  fireEvent.click(screen.getByRole('link', { name: /Aurora/ }));
  expect(navigate).toHaveBeenCalledWith('/virtual?store=Steam&game=10');
  fireEvent.click(button(/Previous month/));
  expect(onChange).toHaveBeenCalledWith(periodFor('month', jan(0)));
  view.rerender(<ActivityPanel period={periodFor('year', jan(1))} data={data} onChange={onChange} navigate={navigate} />);
  expect(screen.queryByText('Aurora')).toBeNull();
  expect(screen.getByText(/Loading activity/)).toBeTruthy();
});

it('distinguishes a first reading from two equal readings', () => {
  const baseline = { start: null, at: jan(1), minutes: null, corrections: 0 };
  const panel = (intervals: Activity['intervals']) => (
    <ActivityPanel period={month} data={{ ...data, firstReading: jan(1), ranking: [], intervals }}
      navigate={vi.fn()} onChange={vi.fn()} />
  );
  const view = render(panel([baseline]));
  expect(screen.getByText(/Baseline ·/)).toBeTruthy();
  expect(screen.getByText('No comparable readings.')).toBeTruthy();
  view.rerender(panel([baseline, { start: jan(1), at: jan(3), minutes: 0, corrections: 0 }]));
  expect(screen.getByText('No increase in playtime.')).toBeTruthy();
});
