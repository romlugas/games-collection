import { useState } from 'react';
import { Icon } from '../icons';
import { duration } from '../steam';
import { formatVirtualShare } from '../statsModel';
import { onLinkClick, ShelfCover } from './ShelfParts';
import { Columns } from './Statistics';
import { virtualGameUrl, type GameSummary, type VirtualChartsData } from './VirtualCharts';

type Genre = { genre: string | null; count: number; known: number; minutes: number | null };
type Rating = { rating: number; count: number };

export type VirtualStats = VirtualChartsData & {
  stores: string[];
  totals: { owned: number; minutes: number | null; known: number; completed: number; unplayed: number };
  covers: { title: string; coverUrl: string }[];
  byGenre: Genre[];
  byRating: Rating[];
  bestRated: (GameSummary & { rating: number }) | null;
};

function GenreChart({ rows, time = false }: { rows: Genre[]; time?: boolean }) {
  const max = Math.max(1, ...rows.map(row => time ? row.minutes ?? 0 : row.count));
  const title = time ? 'Playtime by genre' : 'Games by genre';
  return (
    <div>
      <h3>{title}</h3>
      <ol aria-label={title} className="hbars">
        {rows.map(row => {
          const value = time ? row.minutes : row.count;
          return (
            <li key={row.genre} className="genre-row">
              <span>{row.genre}</span>
              <span className="tnum">{time ? duration(value) : value}</span>
              <span className="hb-rail" aria-hidden="true">
                <span className="hb-bar" style={{ width: `${(value ?? 0) / max * 100}%` }} />
              </span>
              {time && row.known > 0 && row.known < row.count &&
                <small className="muted">Time available for {row.known} of {row.count} games</small>}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function Genres({ data, owned }: { data: Genre[]; owned: number }) {
  const [expanded, setExpanded] = useState(false);
  const missing = data.find(row => row.genre == null)?.count ?? 0;
  const byCount = data.filter((row): row is Genre & { genre: string } => row.genre != null);
  const byTime = [...byCount].sort((a, b) =>
    (b.minutes ?? -1) - (a.minutes ?? -1) || a.genre.localeCompare(b.genre));
  const limit = expanded ? byCount.length : 6;
  return (
    <section className="panel span-12 virtual-genres" aria-labelledby="st-genres">
      <div className="chart-h">
        <h2 id="st-genres">Genres</h2>
        <p className="panel-sub">
          {owned - missing} of {owned} games tagged · {formatVirtualShare((owned - missing) / owned)} · {missing} without a genre
        </p>
      </div>
      {byCount.length ? (
        <>
          <div className="genre-charts">
            <GenreChart rows={byCount.slice(0, limit)} />
            <GenreChart rows={byTime.slice(0, limit)} time />
          </div>
          {byCount.length > 6 && (
            <button type="button" className="btn btn-sm" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
              {expanded ? 'Show top 6' : `Show all ${byCount.length} genres`}
            </button>
          )}
          <p className="note">Each game and its playtime count once per genre. A game with several genres contributes to several bars.</p>
        </>
      ) : <p className="muted">No genre information is available for these games yet. Charts appear when games have genre tags.</p>}
    </section>
  );
}

function Ratings({ data, owned }: { data: Rating[]; owned: number }) {
  const rated = data.reduce((sum, row) => sum + row.count, 0);
  const sum = data.reduce((total, row) => total + row.rating * row.count, 0);
  const rows = Array.from({ length: 10 }, (_, i) => ({
    label: String(i + 1), count: data.find(row => row.rating === i + 1)?.count ?? 0,
  }));
  return (
    <section className="panel span-8 virtual-ratings" aria-labelledby="st-ratings">
      <div className="chart-h">
        <h2 id="st-ratings">Rating distribution</h2>
        <p className="panel-sub">{rated} of {owned} games rated · {formatVirtualShare(rated / owned)}</p>
      </div>
      {rated ? (
        <>
          <div className="rating-average">
            <span className="lbl">Average rating</span>
            <strong className="val tnum">{(sum / rated).toFixed(1)} <small>/ 10</small></strong>
          </div>
          <Columns head="Rating" rows={rows} tip={r => `Rating ${r.label} · ${r.count} ${r.count === 1 ? 'game' : 'games'}`} />
        </>
      ) : (
        <p className="muted ratings-empty">
          <Icon name="chart" />
          Rate a virtual game to see your average and distribution.
        </p>
      )}
    </section>
  );
}

function RecordLink({ game, label, value, navigate }: {
  game?: GameSummary | null;
  label: string;
  value: string;
  navigate: (url: string) => void;
}) {
  if (!game) return <div className="record-empty"><span className="lbl">{label}</span>{value}</div>;
  const href = virtualGameUrl(game);
  return (
    <a className="record-link" href={href} onClick={e => onLinkClick(e, () => navigate(href))}>
      <ShelfCover game={game} />
      <span className="record-detail">
        <span className="lbl">{label}</span>
        <strong>{game.title}</strong>
        <span className="tnum">{value}</span>
      </span>
      <Icon name="chevron-down" className="icon-sm record-arrow" />
    </a>
  );
}

function daysPlayed(minutes: number | null) {
  if (minutes == null) return 'Unknown';
  if (minutes < 1440) return duration(minutes);
  const days = Math.floor(minutes / 1440);
  const rest = minutes % 1440;
  return `${days} ${days === 1 ? 'day' : 'days'}${rest ? ' ' + duration(rest) : ''}`;
}

export function VirtualInsights({ data, navigate }: { data: VirtualStats; navigate: (url: string) => void }) {
  const { owned, known, minutes, unplayed } = data.totals;
  const played = known - unplayed;
  const first = data.mostPlayed[0];
  const best = data.bestRated;
  const tied = data.byRating.find(row => row.rating === best?.rating)?.count ?? 0;
  const count = (status: 'backlog' | 'completed-100') => data.byStatus.find(row => row.status === status)?.count ?? 0;
  return (
    <>
      <Genres data={data.byGenre} owned={owned} />
      <Ratings data={data.byRating} owned={owned} />
      <section className="panel span-8 virtual-highlights" aria-labelledby="st-highlights">
        <h2 id="st-highlights">Collection highlights</h2>
        <div className="record-pair">
          <RecordLink game={first} navigate={navigate} label="Most played game"
            value={first ? duration(first.minutes) : 'No playtime recorded'} />
          <RecordLink game={best} navigate={navigate} label="Highest rated"
            value={best ? `${best.rating} / 10${tied > 1 ? ' · ' + tied + ' tied' : ''}` : 'No ratings yet'} />
        </div>
        <dl className="highlight-grid">
          <div><dt>Backlog</dt><dd>{count('backlog')}</dd></div>
          <div><dt>100% Completed</dt><dd>{count('completed-100')}</dd></div>
          <div><dt>Total time played</dt><dd>{daysPlayed(minutes)}</dd></div>
          <div>
            <dt>Library played</dt>
            <dd>
              {formatVirtualShare(played / owned)}
              <span className="note">{played} of {owned} games · {owned - known} unknown</span>
            </dd>
          </div>
        </dl>
      </section>
    </>
  );
}
