import type { GameSummary } from './components/VirtualCharts';

export const periods = ['week', 'month', 'year'] as const;
export type Unit = typeof periods[number];
export type Period = { unit: Unit; from: number; to: number };
export type Interval = { start: number | null; at: number; minutes: number | null; corrections: number };
type SizePoint = { at: number; size: number; added: number; removed: number };
export type Activity = {
  from: number; to: number;
  firstReading: number | null;
  intervals: Interval[];
  ranking: (GameSummary & { minutes: number })[];
  library: { since: number | null; points: SizePoint[] };
};

// Use calendar arithmetic in the display time zone: a local day can be 23 or 25 hours.
export function midnight(at: number) {
  const d = new Date(at);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

export function periodFor(unit: Unit, at: number): Period {
  const d = new Date(midnight(at));
  if (unit === 'week') d.setDate(d.getDate() - (d.getDay() + 6) % 7);
  else if (unit === 'month') d.setDate(1);
  else d.setMonth(0, 1);
  const from = d.getTime();
  if (unit === 'week') d.setDate(d.getDate() + 7);
  else if (unit === 'month') d.setMonth(d.getMonth() + 1);
  else d.setFullYear(d.getFullYear() + 1);
  return { unit, from, to: d.getTime() };
}

export function readPeriod() {
  const params = new URLSearchParams(location.search);
  const unit = periods.find(u => u === params.get('period')) ?? 'month';
  const date = Number(params.get('anchor'));
  return periodFor(unit, Number.isSafeInteger(date) && date > 0 && date <= Date.now() ? date : Date.now());
}

export function selectPeriod(period: Period) {
  const url = new URL(location.href);
  url.searchParams.set('period', period.unit);
  url.searchParams.set('anchor', String(period.from));
  history.replaceState(history.state, '', url);
}

export type Day = { at: number; minutes: number | null; readings: Interval[] };

export function calendar(period: Period, intervals: Interval[]) {
  const dates = new Map<number, Day>();
  for (const d = new Date(period.from); d.getTime() < period.to; d.setDate(d.getDate() + 1)) {
    const at = d.getTime();
    dates.set(at, { at, minutes: null, readings: [] });
  }
  let total: number | null = null;
  let crossesPeriod = false;
  for (const reading of intervals) {
    const day = dates.get(midnight(reading.at));
    if (!day) continue;
    day.readings.push(reading);
    if (reading.minutes == null) continue;
    if (reading.start != null && reading.start < period.from) crossesPeriod = true;
    day.minutes = (day.minutes ?? 0) + reading.minutes;
    total = (total ?? 0) + reading.minutes;
  }
  return { days: [...dates.values()], total, crossesPeriod };
}

// End-of-day counts for weeks and months, end-of-month counts for years.
// Dates before the initial inventory and after today have no value.
export function librarySeries(period: Period, points: SizePoint[], now: number) {
  const series: SizePoint[] = [];
  let i = 0;
  let size: number | undefined;
  const d = new Date(period.from);
  while (d.getTime() < period.to && d.getTime() <= now) {
    if (period.unit === 'year') d.setMonth(d.getMonth() + 1);
    else d.setDate(d.getDate() + 1);
    const at = Math.min(d.getTime() - 1, now);
    let added = 0, removed = 0;
    while (i < points.length && points[i].at <= at) {
      size = points[i].size;
      added += points[i].added;
      removed += points[i].removed;
      i++;
    }
    if (size != null) series.push({ at, size, added, removed });
  }
  return series;
}
