import { useMemo } from 'react';
import { computeConsoleStats, computeStats, pct, type ConsoleStats, type Count } from '../statsModel';
import { STATUS_LABELS, type Console, type Game } from '../types';
import { formatEur } from '../money';
import { Icon } from '../icons';
import { DeltaText } from './Consoles';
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

function HBars({ rows, head }: { rows: (Count & { sub?: string })[]; head: string }) {
  const max = Math.max(1, ...rows.map((r) => r.count));
  return (
    <>
      <div className="hbars" role="list">
        {rows.map((r) => (
          <div className="hb-row" role="listitem" key={r.label}>
            <span className="hb-label" title={r.label}>
              {r.label}
              {r.sub && <small className="hb-sub">{r.sub}</small>}
            </span>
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

export function Statistics({ games, consoles = [], onGoCollection, onGoConsoles }: { games: Game[]; consoles?: Console[]; onGoCollection: () => void; onGoConsoles?: () => void }) {
  const s = useMemo(() => computeStats(games), [games]);
  const cs = useMemo(() => computeConsoleStats(consoles, games), [consoles, games]);

  if (s.all < MIN_GAMES) {
    return (
      <>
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
      {cs && <div className="stats"><ConsoleStatsSection cs={cs} onGoConsoles={onGoConsoles} /></div>}
      </>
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
      {cs && <ConsoleStatsSection cs={cs} onGoConsoles={onGoConsoles} />}
    </div>
  );
}

/** "Value per console": paid (grey) and estimated (accent) bars side by side, with a table alternative. */
function ValueBars({ rows }: { rows: ConsoleStats['valuePerConsole'] }) {
  const max = Math.max(1, ...rows.map((r) => Math.max(r.paid ?? 0, r.value ?? 0)));
  const money = (c: number | null) => (c == null ? 'not set' : formatEur(c));
  return (
    <>
      <ul className="legend" aria-hidden="true">
        <li><span className="sw paid" />Paid</li>
        <li><span className="sw est" />Estimated value</li>
      </ul>
      <div className="vbars" role="list">
        {rows.map((r) => {
          const tip = `${r.label}: paid ${money(r.paid)}, estimated ${money(r.value)}`;
          return (
            <div className="hb-row" role="listitem" key={r.label}>
              <span className="hb-label" title={r.label}>{r.label}</span>
              <span className="vb-pair" tabIndex={0} data-tip={tip} aria-label={tip}>
                <span className="vb-line"><span className="vb-bar paid" style={{ width: `${((r.paid ?? 0) / max) * 100}%` }} /><span className="hb-val" aria-hidden="true">{r.paid != null ? formatEur(r.paid) : '–'}</span></span>
                <span className="vb-line"><span className="vb-bar est" style={{ width: `${((r.value ?? 0) / max) * 100}%` }} /><span className="hb-val" aria-hidden="true">{r.value != null ? formatEur(r.value) : '–'}</span></span>
              </span>
            </div>
          );
        })}
      </div>
      <details className="tbl">
        <summary>Show as table</summary>
        <table>
          <thead><tr><th scope="col">Console</th><th scope="col">Paid</th><th scope="col">Estimated</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.label}><th scope="row">{r.label}</th><td>{r.paid != null ? formatEur(r.paid) : '–'}</td><td>{r.value != null ? formatEur(r.value) : '–'}</td></tr>
            ))}
          </tbody>
        </table>
      </details>
    </>
  );
}

/** ADR-16: hidden by the caller when there are no consoles at all. */
export function ConsoleStatsSection({ cs, onGoConsoles }: { cs: ConsoleStats; onGoConsoles?: () => void }) {
  const without = cs.without.slice(0, 3).map((r) => `${r.label} ${r.count}`).join(', ');
  return (
    <>
      <h2 className="span-12 cons-h" id="cons-h">
        <Icon name="console" />
        Consoles
        {onGoConsoles && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={onGoConsoles}>
            Open Consoles
            <Icon name="arrow-right" className="icon-sm" />
          </button>
        )}
      </h2>
      <section className="panel tile span-3" aria-label="Consoles owned">
        <span className="lbl">Consoles owned</span>
        <span className="val tnum">{cs.owned} <small>{cs.owned === 1 ? 'console' : 'consoles'} · {cs.platforms} {cs.platforms === 1 ? 'platform' : 'platforms'}</small></span>
        <span className="note">plus {cs.wished} on the wishlist</span>
      </section>
      <section className="panel tile span-3" aria-label="Total paid">
        <span className="lbl">Total paid</span>
        <span className="val tnum">{cs.paidCount ? formatEur(cs.paid) : '–'}</span>
        <span className="note">{cs.paidCount} of {cs.owned} {cs.owned === 1 ? 'console has' : 'consoles have'} a price</span>
      </section>
      <section className="panel tile span-3" aria-label="Estimated value">
        <span className="lbl">Estimated value</span>
        <span className="val tnum">{cs.valueCount ? formatEur(cs.value) : '–'}</span>
        <span className="note">{cs.diff != null ? <DeltaText diff={cs.diff} pct={cs.diffPct} /> : `${cs.valueCount} of ${cs.owned} with an estimate`}</span>
      </section>
      <section className="panel tile span-3" aria-label="Games with a console">
        <span className="lbl">Games with a console</span>
        <span className="val tnum">{cs.gamesWith} <small>of {cs.collection}</small></span>
        <span className="note">{cs.gamesWithout === 0 ? 'Every game has a console' : `${cs.gamesWithout} without${without ? `: ${without}` : ''}`}</span>
      </section>
      <section className="panel span-6" aria-labelledby="st-cg">
        <div className="chart-h">
          <h2 id="st-cg">Games per platform</h2>
          <p className="panel-sub">Collection games with the same platform, counted once however many consoles you have</p>
        </div>
        {cs.perPlatform.length ? <HBars rows={cs.perPlatform.map((r) => ({ ...r, sub: `${r.units} ${r.units === 1 ? 'console' : 'consoles'}` }))} head="Platform" /> : <p className="muted">No consoles owned yet.</p>}
      </section>
      <section className="panel span-6" aria-labelledby="st-cv">
        <div className="chart-h">
          <h2 id="st-cv">Value per console</h2>
          <p className="panel-sub">Paid vs estimated, euros</p>
        </div>
        {cs.valuePerConsole.length ? <ValueBars rows={cs.valuePerConsole} /> : <p className="muted">Add a price or an estimate to a console to see its value here.</p>}
      </section>
    </>
  );
}

