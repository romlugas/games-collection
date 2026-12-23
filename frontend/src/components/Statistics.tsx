import { Metric } from '@shradsoft/ui';
import { onLinkClick, ShelfCover } from './ShelfParts';
import { useMemo } from 'react';
import { computeConsoleStats, computeStats, formatVirtualShare, type ConsoleStats, type Count } from '../statsModel';
import { STATUS_LABELS, type CollectionStatus, type Console, type Game } from '../types';
import { formatEur } from '../money';
import { Icon } from '../icons';
import { DeltaText } from './Consoles';
import { EmptyState } from './States';

/** Charts need a few games to say anything. */
const MIN_GAMES = 3;
const share = new Intl.NumberFormat('en', { style: 'percent', maximumFractionDigits: 1 });

type ChartLinks<Row extends Count = Count> = { href: (row: Row) => string; navigate: (url: string) => void };

function TableView<Row extends Count & { sub?: string }>({ head, rows, links }: {
  head: string; rows: Row[]; links?: ChartLinks<Row>;
}) {
  const hasUnits = rows.some(r => r.sub);
  const subject = hasUnits ? 'console platform' : head;
  return (
    <details className="tbl">
      <summary><Icon name="list" className="icon-sm" />Show as table<span className="sr-only"> by {subject}</span><Icon name="chevron-down" className="icon-sm" /></summary>
      <table aria-label={`Games by ${subject}`}>
        <thead>
          <tr>
            <th scope="col">{head}</th>
            {hasUnits && <th scope="col">Consoles</th>}
            <th scope="col">Games</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.label}>
              <th scope="row">{links && r.count > 0
                ? <a href={links.href(r)} onClick={e => onLinkClick(e, () => links.navigate(links.href(r)))}>{r.label}</a>
                : r.label}</th>
              {hasUnits && <td>{r.sub}</td>}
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
              <span className="hb-rail" aria-hidden="true">
                <span className="hb-bar" style={{ width: `${(r.count / max) * 100}%` }} />
              </span>
              <span className="hb-val">{r.count}</span>
            </span>
          </div>
        ))}
      </div>
      <TableView head={head} rows={rows} />
    </>
  );
}

export function Columns({ rows, head, tip, links }: {
  rows: Count[]; head: string; tip: (r: Count) => string; links?: ChartLinks;
}) {
  const max = Math.max(1, ...rows.map((r) => r.count));
  return (
    <>
      <div className="cols-chart" role="list">
        {rows.map((r) => (
          <div className="col" role="listitem" key={r.label}>
            {links && r.count > 0
              ? <a className="column-link" aria-label={tip(r)} href={links.href(r)}
                  onClick={e => onLinkClick(e, () => links.navigate(links.href(r)))} />
              : <span className="sr-only">{tip(r)}</span>}
            <div className="col-plot" aria-hidden="true">
              <span className="col-bar" style={{ height: `${(r.count / max) * 100}%` }}>
                <span className="col-val">{r.count}</span>
              </span>
            </div>
            <span className="col-x" aria-hidden="true">{r.label.split(' ')[0]}</span>
          </div>
        ))}
      </div>
      <TableView head={head} rows={rows} links={links} />
    </>
  );
}

export function StatusPanel({ byStatus, collection, links }: {
  byStatus: { status: CollectionStatus; count: number }[];
  collection: number;
  links?: { href: (status: CollectionStatus) => string; navigate: (url: string) => void };
}) {
  const statusRows = byStatus.map(r => ({ status: r.status, label: STATUS_LABELS[r.status], count: r.count }));
  return (
    <section className="panel span-8" aria-labelledby="st-status">
      <div className="chart-h">
        <h2 id="st-status">By status</h2>
        <p className="panel-sub">{links ? 'Select a status to see its games' : 'Owned games only'}</p>
      </div>
      <div className="status-breakdown">
        <div className="status-ring" aria-hidden="true">
          <svg viewBox="0 0 120 120" fill="none" strokeWidth="13">
            {byStatus.map(({ status, count }, i) => {
              if (!count) return null;
              const start = byStatus.slice(0, i).reduce((n, r) => n + r.count, 0);
              const length = count / collection * 100;
              const gap = count === collection ? 0 : Math.min(.65, length / 4);
              return <circle key={status} cx="60" cy="60" r="52" pathLength="100"
                onClick={links ? () => links.navigate(links.href(status)) : undefined}
                stroke={`var(--${status})`} strokeDasharray={`${length - gap} 100`}
                strokeDashoffset={-start / collection * 100} transform="rotate(-90 60 60)">
                {links && <title>{STATUS_LABELS[status]} · {count}</title>}
              </circle>;
            })}
          </svg>
          <strong>{collection}</strong>
        </div>
        <ul className="legend">
          {byStatus.map(({ status, count }) => {
            const row = <>
              <span className="sw" style={{ background: `var(--${status})` }} aria-hidden="true" />
              {STATUS_LABELS[status]}
              <b className="tnum">{count}</b>
              <span className="muted tnum">{links ? formatVirtualShare(count / collection) : share.format(collection ? count / collection : 0)}</span>
            </>;
            return <li key={status}>
              {links && count > 0
                ? <a href={links.href(status)} onClick={e => onLinkClick(e, () => links.navigate(links.href(status)))}>{row}</a>
                : row}
            </li>;
          })}
        </ul>
      </div>
      <TableView<Count & { status: CollectionStatus }> head="Status" rows={statusRows}
        links={links && { href: r => links.href(r.status), navigate: links.navigate }} />
    </section>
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

  const covers = games.filter(g => g.status !== 'wishlist' && g.coverUrl).slice(0, 3);
  const months = s.perMonth;
  const range = `${months[0].label} – ${months[months.length - 1].label}`;
  const playingNames =
    s.playing.length === 0
      ? 'Nothing in progress'
      : s.playing.length <= 2
        ? s.playing.map((g) => g.title).join(', ')
        : `${s.playing.slice(0, 2).map((g) => g.title).join(', ')} +${s.playing.length - 2}`;

  return (
    <div className="stats">
      <section className="panel hero-tile span-4" aria-label="Games in collection">
        <div className="stat-total">
          <span>Games in your collection</span>
          <strong className="hero-num tnum">{s.collection}</strong>
          <span>{s.wishlist} on the wishlist</span>
        </div>
        <div className="stat-covers" aria-hidden="true">
          {covers.length ? covers.map(g => <ShelfCover key={g.id} game={g} />) : <Icon name="library" />}
        </div>
      </section>

      <StatusPanel byStatus={s.byStatus} collection={s.collection} />

      <section className="panel tile span-3" aria-label="Completed">
        <span className="lbl">Completed</span>
        <span className="val tnum">{s.completed} <small>{s.completedPct}%</small></span>
        <div className="meter" role="img" aria-label={`${s.completedPct}% of the collection completed`}>
          <span style={{ width: `${s.completedPct}%` }} />
        </div>
        <span className="note">Includes 100% Completed and Replaying</span>
      </section>
      <section className="panel tile span-3" aria-label="Playing now">
        <Metric label="Playing now" value={s.playing.length} />
        <span className="note">{playingNames}</span>
      </section>
      <section className="panel tile span-3" aria-label="Backlog">
        <Metric label="Backlog" value={s.backlog} />
        <span className="note">Planned for later</span>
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
        {rows.map((r, i) => {
          const tip = `${r.label}: paid ${money(r.paid)}, estimated ${money(r.value)}`;
          return (
            <div className="hb-row" role="listitem" key={i} aria-label={tip}>
              <span className="hb-label" title={r.label}>{r.label}</span>
              <span className="vb-pair" aria-hidden="true">
                {(['paid', 'value'] as const).map(field => (
                  <span className="vb-line" key={field}>
                    <span className="hb-rail">
                      <span className={`vb-bar ${field === 'paid' ? 'paid' : 'est'}`} style={{ width: `${((r[field] ?? 0) / max) * 100}%` }} />
                    </span>
                    <span className="hb-val">{r[field] == null ? '–' : formatEur(r[field])}</span>
                  </span>
                ))}
              </span>
            </div>
          );
        })}
      </div>
      <details className="tbl">
        <summary><Icon name="list" className="icon-sm" />Show as table<span className="sr-only"> by console</span><Icon name="chevron-down" className="icon-sm" /></summary>
        <table aria-label="Console values in euros">
          <thead><tr><th scope="col">Console</th><th scope="col">Paid</th><th scope="col">Estimated</th></tr></thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}><th scope="row">{r.label}</th><td>{r.paid != null ? formatEur(r.paid) : '–'}</td><td>{r.value != null ? formatEur(r.value) : '–'}</td></tr>
            ))}
          </tbody>
        </table>
      </details>
    </>
  );
}

/** ADR-16: hidden by the caller when there are no consoles at all. */
export function ConsoleStatsSection({ cs, onGoConsoles }: { cs: ConsoleStats; onGoConsoles?: () => void }) {
  const paired = cs.valuePerConsole.filter(r => r.paid != null && r.value != null).length;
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
        <span className="note">{cs.diff != null ? <>
          <DeltaText diff={cs.diff} pct={cs.diffPct} />
          <small>{paired} {paired === 1 ? 'console' : 'consoles'} with both prices</small>
        </> : `${cs.valueCount} of ${cs.owned} with an estimate`}</span>
      </section>
      <section className="panel tile span-3" aria-label="Games with a console">
        <span className="lbl">Games with a console</span>
        <span className="val tnum">{cs.gamesWith} <small>of {cs.collection}</small></span>
        <span className="note">{cs.collection === 0 ? 'No games in the collection' : cs.gamesWithout === 0 ? 'Every game has a console' : `${cs.gamesWithout} without${without ? `: ${without}` : ''}`}</span>
      </section>
      <section className="panel span-6" aria-labelledby="st-cg">
        <div className="chart-h">
          <h2 id="st-cg">Games on your consoles</h2>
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

