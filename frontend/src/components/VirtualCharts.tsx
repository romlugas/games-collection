import { useState } from 'react';
import { duration } from '../steam';
import { formatVirtualShare } from '../statsModel';
import { COLLECTION_STATUSES, type CollectionStatus } from '../types';
import { buildUrl, DEFAULT_FILTERS } from '../url';
import { onLinkClick, ShelfCover } from './ShelfParts';
import { StatusPanel } from './Statistics';

const buckets = [
  ['zero', 'Never played'],
  ['under1', 'Under 1 h'],
  ['from1', '1 to under 10 h'],
  ['from10', '10 to under 50 h'],
  ['from50', '50 to 100 h'],
  ['over100', 'Over 100 h'],
  ['unknown', 'Unknown'],
] as const;

export type GameSummary = { provider: string; appId: number; title: string; coverUrl: string | null };
type RankedGame = GameSummary & { minutes: number };

export function virtualGameUrl(game: GameSummary) {
  return buildUrl('/virtual', { ...DEFAULT_FILTERS, store: game.provider }, game.appId);
}

export type VirtualChartsData = {
  byStatus: { status: CollectionStatus; count: number }[];
  byPlaytime: { bucket: typeof buckets[number][0]; count: number }[];
  mostPlayed: RankedGame[];
};

export function VirtualCharts({ data, owned, store, navigate }: {
  data: VirtualChartsData;
  owned: number;
  store?: string;
  navigate: (url: string) => void;
}) {
  const byStatus = COLLECTION_STATUSES.map(status => ({
    status, count: data.byStatus.find(row => row.status === status)?.count ?? 0,
  }));
  return (
    <>
      <StatusPanel byStatus={byStatus} collection={owned} links={{
        href: status => buildUrl('/virtual', { ...DEFAULT_FILTERS, store, status: [status] }, null),
        navigate,
      }} />
      <section className="panel span-8 time-distribution" aria-labelledby="st-time">
        <div className="chart-h">
          <h2 id="st-time">Playtime distribution</h2>
          <p className="panel-sub">Games and share of the collection</p>
        </div>
        <ul className="time-buckets">
          {buckets.map(([bucket, label]) => {
            const count = data.byPlaytime.find(row => row.bucket === bucket)?.count ?? 0;
            const ratio = count / owned;
            return (
              <li key={bucket}>
                <span>{label}</span>
                <b className="tnum">{count}</b>
                <span className="muted tnum">{formatVirtualShare(ratio)}</span>
                <span className="hb-rail" aria-hidden="true">
                  <span className="hb-bar" style={{ width: `${ratio * 100}%` }} />
                </span>
              </li>
            );
          })}
        </ul>
      </section>
      <MostPlayed games={data.mostPlayed} navigate={navigate} />
    </>
  );
}

function MostPlayed({ games, navigate }: { games: RankedGame[]; navigate: (url: string) => void }) {
  const [limit, setLimit] = useState(() => {
    const top = Number(new URLSearchParams(window.location.search).get('top'));
    return top === 10 || top === 20 ? top : 5;
  });

  function selectLimit(value: number) {
    setLimit(value);
    // Keep the selection on browser back without adding a history entry for each change.
    const url = new URL(window.location.href);
    if (value === 5) url.searchParams.delete('top');
    else url.searchParams.set('top', String(value));
    window.history.replaceState(window.history.state, '', url);
  }

  return (
    <section className="panel span-12 most-played" aria-labelledby="st-ranking">
      <div className="chart-h">
        <h2 id="st-ranking">Most played</h2>
        {games.length > 0 && (
          <div className="segmented" role="group" aria-label="Ranking size">
            {[5, 10, 20].map(n => (
              <button type="button" key={n} aria-pressed={limit === n} onClick={() => selectLimit(n)}>Top {n}</button>
            ))}
          </div>
        )}
      </div>
      {!games.length ? <p className="muted">No games with recorded playtime yet.</p> : (
        <ol>
          {games.slice(0, limit).map((game, i) => {
            const href = virtualGameUrl(game);
            return (
              <li key={game.provider + ':' + game.appId}>
                <a href={href} onClick={e => onLinkClick(e, () => navigate(href))}>
                  <span className="rank tnum" aria-hidden="true">{i + 1}</span>
                  <ShelfCover game={game} />
                  <span className="rank-title">{game.title}</span>
                  <span className="rank-time tnum">{duration(game.minutes)}</span>
                  <span className="hb-rail" aria-hidden="true">
                    <span className="hb-bar" style={{ width: `${game.minutes / games[0].minutes * 100}%` }} />
                  </span>
                </a>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
