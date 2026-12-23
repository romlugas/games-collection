import { useEffect, useRef, useState } from 'react';
import { calendar, librarySeries, midnight, periodFor, periods, type Activity, type Day, type Period } from '../activityModel';
import { duration } from '../steam';
import { Icon } from '../icons';
import { onLinkClick, ShelfCover } from './ShelfParts';
import { virtualGameUrl } from './VirtualCharts';

const date = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium' });
const timestamp = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short' });
const month = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric' });
const shortMonth = new Intl.DateTimeFormat('en-GB', { month: 'short' });
const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function periodLabel({ unit, from, to }: Period) {
  if (unit === 'year') return String(new Date(from).getFullYear());
  if (unit === 'month') return month.format(from);
  return date.format(from) + ' – ' + date.format(to - 1);
}

export function ActivityPanel({ period, data, onChange, navigate, readOnly }: {
  readOnly?: boolean;
  period: Period;
  data?: Activity;
  onChange: (period: Period) => void;
  navigate: (url: string) => void;
}) {
  const { unit, from, to } = period;
  const now = Date.now();
  const current = to > now;
  const active = data?.from === from && data.to === to ? data : undefined;
  const start = Math.min(data?.firstReading ?? now, data?.library.since ?? now);
  const title = periodLabel(period);
  return (
    <section className="panel span-12 activity" aria-labelledby="activity-title">
      <div className="activity-header">
        <h2 id="activity-title">Activity</h2>
        {!readOnly && <div className="segmented" role="group" aria-label="Activity period">
          {periods.map(value => (
            <button type="button" key={value} aria-pressed={unit === value}
              onClick={() => unit !== value && onChange(periodFor(value, current ? now : from))}>
              {value[0].toUpperCase() + value.slice(1)}
            </button>
          ))}
        </div>}
      </div>
      <div className="activity-period">
        <button type="button" className="icon-btn" aria-label={'Previous ' + unit} disabled={readOnly || from <= start}
          onClick={() => onChange(periodFor(unit, from - 1))}><Icon name="arrow-left" /></button>
        <strong aria-live="polite">{title}</strong>
        <button type="button" className="icon-btn" aria-label={'Next ' + unit} disabled={readOnly || current}
          onClick={() => onChange(periodFor(unit, to))}><Icon name="arrow-right" /></button>
        {!readOnly && !current && <button type="button" className="btn btn-sm" onClick={() => onChange(periodFor(unit, now))}>Today</button>}
      </div>
      {active ? <ActivityBody key={from + unit} period={period} data={active} navigate={navigate} />
        : <p role="status" className="muted">Loading activity…</p>}
    </section>
  );
}

function ActivityBody({ period, data, navigate }: {
  period: Period; data: Activity; navigate: (url: string) => void;
}) {
  const { days, total, crossesPeriod } = calendar(period, data.intervals);
  const coverage = data.firstReading;
  return (
    <>
      <div className="activity-summary">
        <div>
          <span className="lbl">Observed playtime</span>
          <strong className="val tnum">{total == null ? 'No data' : duration(total)}</strong>
        </div>
        <p className="note">
          {coverage == null ? 'Waiting for the first playtime reading.' : 'First reading · ' + date.format(coverage)}
          {total == null && coverage != null && ' Two comparable readings are needed to measure playtime.'}
          {crossesPeriod && <strong> Includes an interval starting before this {period.unit}.</strong>}
        </p>
      </div>
      <div className={'activity-columns ' + period.unit}>
        <Heatmap days={days} year={period.unit === 'year'} />
        <div className="activity-ranking">
          <h3>Most played this {period.unit}</h3>
          {!data.ranking.length ? <p className="muted">{total == null ? 'No comparable readings.' : 'No increase in playtime.'}</p> :
            <ol>
              {data.ranking.map((game, i) => {
                const href = virtualGameUrl(game);
                return (
                  <li key={game.provider + ':' + game.appId}>
                    <a href={href} onClick={e => onLinkClick(e, () => navigate(href))}>
                      <span className="muted">{i + 1}</span><ShelfCover game={game} />
                      <strong>{game.title}</strong><span className="tnum">{duration(game.minutes)}</span>
                    </a>
                  </li>
                );
              })}
            </ol>}
        </div>
      </div>
      <LibraryTrend period={period} library={data.library} />
    </>
  );
}

const scale = ['No data', '0 min', '1–59 min', '1 to under 3 h', '3 h or more'];
function level(minutes: number | null) {
  return minutes == null ? 0 : minutes === 0 ? 1 : minutes < 60 ? 2 : minutes < 180 ? 3 : 4;
}

function dayLabel(day: Day) {
  return date.format(day.at) + ' · ' + (day.minutes == null ? 'No measured duration' : duration(day.minutes));
}

function Heatmap({ days, year }: { days: Day[]; year: boolean }) {
  const today = midnight(Date.now());
  const last = days.filter(d => d.at <= today).length - 1;
  const [picked, setPicked] = useState<number>();
  const latest = days.reduce((n, d, i) => d.readings.length ? i : n, -1);
  const index = picked ?? (latest >= 0 ? latest : Math.max(0, last));
  const selected = days[index];
  const offset = (new Date(days[0].at).getDay() + 6) % 7;
  const grid = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!year || !grid.current) return;
    const cell = grid.current.querySelector<HTMLButtonElement>('[aria-pressed=true]');
    if (cell && cell.offsetLeft + cell.offsetWidth > grid.current.clientWidth)
      grid.current.scrollLeft = cell.offsetLeft - grid.current.clientWidth / 2;
  }, [year]);
  return (
    <div className="activity-calendar">
      <h3>Daily readings</h3>
      <p className="note">Time is counted on the final reading date. Actual play may span several days.</p>
      <div className="heat-scroll" ref={grid}>
        <div className="heat-grid" role="group" aria-label="Recorded playtime by day">
          {weekdays.map((name, i) => <span className="weekday" aria-hidden="true" key={name}
            style={year ? { gridRow: i + 2, gridColumn: 1 } : { gridRow: 1, gridColumn: i + 1 }}>{name}</span>)}
          {year && days.map((day, i) => new Date(day.at).getDate() === 1 &&
            <span className="month-label" key={day.at} style={{ gridRow: 1, gridColumn: Math.floor((offset + i) / 7) + 2 }}>
              {shortMonth.format(day.at)}
            </span>)}
          {days.map((day, i) => {
            const row = (offset + i) % 7;
            const week = Math.floor((offset + i) / 7);
            return (
              <button type="button" key={day.at} className="heat-cell" data-level={level(day.minutes)}
                style={year ? { gridRow: row + 2, gridColumn: week + 2 } : { gridRow: week + 2, gridColumn: row + 1 }}
                aria-label={dayLabel(day)} title={dayLabel(day)} disabled={i > last}
                aria-pressed={index === i} tabIndex={index === i ? 0 : -1}
                onFocus={() => setPicked(i)} onClick={() => setPicked(i)}
                onKeyDown={e => {
                  const dx = year ? 7 : 1, dy = year ? 1 : 7;
                  const moves: Record<string, number> = {
                    ArrowLeft: i - dx, ArrowRight: i + dx, ArrowUp: i - dy, ArrowDown: i + dy, Home: 0, End: last,
                  };
                  if (!(e.key in moves)) return;
                  e.preventDefault();
                  const next = Math.max(0, Math.min(last, moves[e.key]));
                  grid.current?.querySelectorAll<HTMLButtonElement>('button')[next]?.focus();
                }}>
                {!year && new Date(day.at).getDate()}
              </button>
            );
          })}
        </div>
      </div>
      <ul className="heat-legend">
        {scale.map((label, i) => <li key={label}><span data-level={i} />{label}</li>)}
      </ul>
      <div className="reading-detail" aria-live="polite">
        <strong>{dayLabel(selected)}</strong>
        {!selected.readings.length && <span>No reading on this date.</span>}
        {selected.readings.map(({ start, at, minutes, corrections }) => (
          <span key={String(start) + ':' + at}>
            {start == null ? 'Baseline · ' : timestamp.format(start) + ' → '}{timestamp.format(at)}
            {minutes != null && ' · ' + duration(minutes)}
            {corrections > 0 && ' · Counter reset, new baseline'}
          </span>
        ))}
      </div>
    </div>
  );
}

function LibraryTrend({ period, library }: { period: Period; library: Activity['library'] }) {
  const series = librarySeries(period, library.points, Date.now());
  const last = series[series.length - 1];
  const added = series.reduce((n, p) => n + p.added, 0);
  const removed = series.reduce((n, p) => n + p.removed, 0);
  const sizes = series.map(p => p.size);
  const low = Math.min(...sizes), high = Math.max(...sizes);
  const steps = series.map((p, i) => ({
    ...p, x: series.length === 1 ? 50 : 2 + i * 96 / (series.length - 1),
    y: high === low ? 50 : 88 - (p.size - low) * 76 / (high - low),
  }));
  const path = steps.map(({ x, y }, i) => i ? 'H' + x + ' V' + y : 'M' + x + ' ' + y).join(' ');
  return (
    <div className="library-trend">
      <h3>Library size</h3>
      <p className="note">{library.since == null ? 'No inventory recorded.' : 'Tracking since ' + date.format(library.since)}
        {last && ' · ' + added + ' added to collection · ' + removed + ' removed'}</p>
      {!last ? <p className="muted">No inventory data in this period.</p> : (
        <>
          {series.length > 1 && <div className="size-plot" role="img" aria-label={`Library size from ${series[0].size} to ${last.size} games`}>
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
              {path && <path d={path} fill="none" stroke="currentColor" strokeWidth="3" vectorEffect="non-scaling-stroke" />}
            </svg>
            {steps.map(p => <span key={p.at} style={{ left: p.x + '%', top: p.y + '%' }}
              title={date.format(p.at) + ' · ' + p.size} />)}
          </div>}
          <div className="size-endpoints">
            {series.length > 1 && <span>{date.format(series[0].at)} · {series[0].size}</span>}
            <strong>{last.size} {last.size === 1 ? 'game' : 'games'} · {date.format(last.at)}</strong>
          </div>
          <details className="tbl">
            <summary><Icon name="list" className="icon-sm" />Show as table<span className="sr-only"> by inventory date</span></summary>
            <table aria-label="Virtual library size">
              <thead><tr><th>Date</th><th>Added</th><th>Removed</th><th>Games</th></tr></thead>
              <tbody>{series.map(p => <tr key={p.at}><th scope="row">{date.format(p.at)}</th>
                <td>{p.added}</td><td>{p.removed}</td><td>{p.size}</td></tr>)}</tbody>
            </table>
          </details>
        </>
      )}
    </div>
  );
}
