import { useMemo } from 'react';
import { computeStats, pct, type Count } from '../statsModel';
import { STATUS_LABELS, type Game } from '../types';
import { EmptyState } from './States';

/** Charts need a few games to say anything. */
const MIN_GAMES = 3;

function TableView({ head, rows }: { head: string; rows: Count[] }) {
  return (
    <details className="tbl">
      <summary>Show as table</summary>
      <table>
        <thead>
          <tr>
            <th scope="col">{head}</th>
            <th scope="col">Games</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.label}>
              <th scope="row">{r.label}</th>
              <td>{r.count}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}

const plural = (n: number) => `${n} ${n === 1 ? 'game' : 'games'}`;

function HBars({ rows, head }: { rows: Count[]; head: string }) {
  const max = Math.max(1, ...rows.map((r) => r.count));
  return (
    <>
      <div className="hbars" role="list">
        {rows.map((r) => (
          <div className="hb-row" role="listitem" key={r.label}>
            <span className="hb-label" title={r.label}>{r.label}</span>
            <span className="hb-track">
              <span
                className="hb-bar"
                style={{ width: `${(r.count / max) * 100}%` }}
                tabIndex={0}
                data-tip={`${r.label}: ${plural(r.count)}`}
                aria-label={`${r.label}: ${plural(r.count)}`}
              />
              <span className="hb-val" aria-hidden="true">{r.count}</span>
            </span>
          </div>
        ))}
      </div>
      <TableView head={head} rows={rows} />
    </>
  );
}

function Columns({ rows, head, tip }: { rows: Count[]; head: string; tip: (r: Count) => string }) {
  const max = Math.max(1, ...rows.map((r) => r.count));
  const peak = rows.reduce((b, r) => (r.count > b.count ? r : b), rows[0]);
  return (
    <>
      <div className="cols-chart" role="list">
        {rows.map((r) => (
          <div className="col" role="listitem" key={r.label}>
            <div className="col-plot">
              {r === peak && r.count > 0 && <span className="col-val" aria-hidden="true">{r.count}</span>}
              <span
                className="col-bar"
                style={{ height: `${(r.count / max) * 100}%` }}
                tabIndex={0}
                data-tip={tip(r)}
                aria-label={tip(r)}
              />
            </div>
            <span className="col-x" aria-hidden="true">{r.label.split(' ')[0]}</span>
          </div>
        ))}
      </div>
      <TableView head={head} rows={rows} />
    </>
  );
}

export function Statistics({ games, onGoCollection }: { games: Game[]; onGoCollection: () => void }) {
  const s = useMemo(() => computeStats(games), [games]);

  if (s.all < MIN_GAMES) {
    return (
      <EmptyState
        art="chart"
        title="Stats need a few more games"
        actions={
          <button type="button" className="btn" onClick={onGoCollection}>
            Go to collection
          </button>
        }
      >
        Charts appear once you have at least {MIN_GAMES} games. You have {s.all}.
      </EmptyState>
    );
  }

  const months = s.perMonth;
  const range = `${months[0].label} – ${months[months.length - 1].label}`;
  const playingNames =
    s.playing.length === 0
      ? 'Nothing in progress'
      : s.playing.length <= 2
        ? s.playing.map((g) => g.title).join(', ')
        : `${s.playing.slice(0, 2).map((g) => g.title).join(', ')} +${s.playing.length - 2}`;
  const statusRows = s.byStatus.map((r) => ({ label: STATUS_LABELS[r.status], count: r.count }));

  return (
    <div className="stats">
      <section className="panel hero-tile span-4" aria-label="Games in collection">
        <span className="muted" style={{ fontWeight: 600 }}>Games in your collection</span>
        <span className="hero-num tnum">{s.collection}</span>
        <span className="muted" style={{ fontSize: 14 }}>plus {s.wishlist} on the wishlist</span>
      </section>

      <section className="panel span-8" aria-labelledby="st-status">
        <div className="chart-h">
          <h2 id="st-status">By status</h2>
          <p className="panel-sub">All {s.all} games, including the wishlist</p>
        </div>
        <div className="stack" role="list" aria-label="Status split">
          {s.byStatus
            .filter((r) => r.count > 0)
            .map((r) => {
              const tip = `${STATUS_LABELS[r.status]}: ${plural(r.count)} (${pct(r.count, s.all)}%)`;
              return (
                <span
                  key={r.status}
                  className="seg"
                  role="listitem"
                  style={{ flex: r.count, background: `var(--${r.status})` }}
                  tabIndex={0}
                  data-tip={tip}
                  aria-label={tip}
                />
              );
            })}
        </div>
        <ul className="legend">
          {s.byStatus.map((r) => (
            <li key={r.status}>
              <span className="sw" style={{ background: `var(--${r.status})` }} aria-hidden="true" />
              {STATUS_LABELS[r.status]}
              <b className="tnum">{r.count}</b>
              <span className="muted tnum">{pct(r.count, s.all)}%</span>
            </li>
          ))}
        </ul>
        <TableView head="Status" rows={statusRows} />
      </section>

      <section className="panel tile span-3" aria-label="Completed">
        <span className="lbl">Completed</span>
        <span className="val tnum">{s.completed} <small>{s.completedPct}%</small></span>
        <div className="meter" role="img" aria-label={`${s.completedPct}% of the collection completed`}>
          <span style={{ width: `${s.completedPct}%` }} />
        </div>
      </section>
      <section className="panel tile span-3" aria-label="Playing now">
        <span className="lbl">Playing now</span>
        <span className="val tnum">{s.playing.length}</span>
        <span className="note">{playingNames}</span>
      </section>
      <section className="panel tile span-3" aria-label="Not started">
        <span className="lbl">Not started (owned)</span>
        <span className="val tnum">{s.backlog}</span>
        <span className="note">Your backlog</span>
      </section>
      <section className="panel tile span-3" aria-label="Average rating">
        <span className="lbl">Average rating</span>
        <span className="val tnum">
          {s.avgRating == null ? '–' : s.avgRating.toFixed(1)} {s.avgRating != null && <small>/ 10</small>}
        </span>
        <span className="note">{s.rated} of {s.collection} games rated</span>
      </section>

      <section className="panel span-6" aria-labelledby="st-platform">
        <div className="chart-h">
          <h2 id="st-platform">Games per platform</h2>
          <p className="panel-sub">Collection only</p>
        </div>
        {s.platforms.length ? <HBars rows={s.platforms} head="Platform" /> : <p className="muted">No games in the collection yet.</p>}
      </section>
      <section className="panel span-6" aria-labelledby="st-genre">
        <div className="chart-h">
          <h2 id="st-genre">Top genres</h2>
          <p className="panel-sub">A game can have several genres</p>
        </div>
        {s.genres.length ? <HBars rows={s.genres} head="Genre" /> : <p className="muted">No genres recorded yet.</p>}
      </section>

      <section className="panel span-6" aria-labelledby="st-rating">
        <div className="chart-h">
          <h2 id="st-rating">Rating distribution</h2>
          <p className="panel-sub">Your ratings, 1–10</p>
        </div>
        {s.rated ? (
          <Columns rows={s.ratings} head="Rating" tip={(r) => `${r.label}: ${plural(r.count)}`} />
        ) : (
          <p className="muted">No rated games yet.</p>
        )}
      </section>
      <section className="panel span-6" aria-labelledby="st-month">
        <div className="chart-h">
          <h2 id="st-month">Games added per month</h2>
          <p className="panel-sub">Last 12 months · {range}</p>
        </div>
        <Columns rows={months} head="Month" tip={(r) => `${r.label}: ${r.count} ${r.count === 1 ? 'game' : 'games'} added`} />
      </section>
    </div>
  );
}
