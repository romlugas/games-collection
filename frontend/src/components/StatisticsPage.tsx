import { useEffect, useState, type ReactNode } from 'react';
import { request } from '../api';
import { readPeriod, selectPeriod, type Activity } from '../activityModel';
import { ActivityPanel } from './ActivityPanel';
import { Icon } from '../icons';
import { duration } from '../steam';
import { formatVirtualShare } from '../statsModel';
import { statsUrl } from '../url';
import { ShelfCover } from './ShelfParts';
import { Banner, EmptyState, SkeletonGrid } from './States';
import { VirtualCharts } from './VirtualCharts';
import { VirtualInsights, type VirtualStats } from './VirtualInsights';

export function StatisticsPage({ virtual, store, navigate, children }: {
  virtual: boolean;
  store?: string;
  navigate: (url: string) => void;
  children: ReactNode;
}) {
  return (
    <div className="statistics">
      <div className="page-head">
        <div>
          <h1 id="st-h" tabIndex={-1}>Statistics</h1>
          <p className="sub">{virtual ? 'Your virtual collection at a glance' : 'Your collection at a glance · updated live'}</p>
        </div>
        <div className="segmented stats-switch" role="group" aria-label="Statistics collection">
          <button type="button" aria-pressed={!virtual} onClick={() => virtual && navigate('/stats')}>
            <Icon name="library" className="icon-sm" /> Physical collection
          </button>
          <button type="button" aria-pressed={virtual} onClick={() => !virtual && navigate(statsUrl())}>
            <Icon name="monitor" className="icon-sm" /> Virtual collection
          </button>
        </div>
      </div>
      {virtual ? <VirtualStatistics key={store ?? ''} store={store} navigate={navigate} /> : children}
    </div>
  );
}

function VirtualStatistics({ store, navigate }: { store?: string; navigate: (url: string) => void }) {
  const [period, setPeriod] = useState(readPeriod);
  const { from, to } = period;
  const [snapshot, setSnapshot] = useState<VirtualStats & { activity?: Activity }>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const params = new URLSearchParams({ from: String(from), to: String(to) });
    if (store) params.set('store', store);
    const url = '/api/virtual/stats?' + params;
    let controller: AbortController | undefined;
    async function refresh() {
      controller?.abort();
      controller = new AbortController();
      const { signal } = controller;
      try {
        const data = await request<VirtualStats & { activity: Activity }>(url, { signal });
        if (signal.aborted) return;
        setSnapshot(data);
        setFailed(false);
      } catch {
        if (!signal.aborted) setFailed(true);
      }
    }
    void refresh();
    // Refresh on return and pick up scheduled syncs while this view stays open.
    const timer = window.setInterval(() => { if (!document.hidden) void refresh(); }, 60_000);
    window.addEventListener('focus', refresh);
    return () => {
      controller?.abort();
      window.clearInterval(timer);
      window.removeEventListener('focus', refresh);
    };
  }, [store, attempt, from, to]);

  if (failed) return (
    <Banner icon="alert" warn role="alert">
      <b>Couldn’t load your virtual statistics.</b>{' '}
      <button type="button" className="btn btn-sm banner-btn" onClick={() => {
        setSnapshot(undefined);
        setFailed(false);
        setAttempt(n => n + 1);
      }}>Try again</button>
    </Banner>
  );
  if (!snapshot) return <SkeletonGrid label="Loading virtual statistics" count={4} />;

  const { stores, totals, covers } = snapshot;
  const { owned, known, minutes, completed, unplayed } = totals;
  const missing = owned - known;
  if (!owned && (!stores.length || (store && !stores.includes(store)))) return (
    <EmptyState art="chart" title={store ? 'No games in this store' : 'Your virtual collection is empty'}
      actions={<button type="button" className="btn" onClick={() => navigate(store ? statsUrl() : '/virtual')}>
        {store ? 'Show all stores' : 'Go to virtual collection'}
      </button>}>
      {store ? 'Choose another store to see your statistics.' : 'Import games from Steam to see your statistics.'}
    </EmptyState>
  );

  return (
    <>
      {stores.length > 1 && (
        <select className="select stats-store" value={store ?? ''} aria-label="Store"
          onChange={event => {
            const url = statsUrl(event.target.value);
            const selected = new URLSearchParams(location.search).has('period');
            navigate(selected ? url + '&period=' + period.unit + '&anchor=' + from : url);
          }}>
          <option value="">All stores</option>
          {stores.map(name => <option key={name}>{name}</option>)}
        </select>
      )}
      <div className="stats virtual-stats">
        {owned > 0 && <>
        <section className="panel hero-tile span-6" aria-label="Games owned">
          <div className="stat-total">
            <span>Games owned</span>
            <strong className="hero-num tnum">{owned}</strong>
            <span>{store || (stores.length === 1 ? stores[0] : 'All stores')}</span>
          </div>
          <div className="stat-covers" aria-hidden="true">
            {covers.length ? covers.map((game, i) => <ShelfCover key={i} game={game} />) : <Icon name="monitor" />}
          </div>
        </section>
        <section className="panel tile span-6 playtime" aria-label="Playtime">
          <span className="lbl">Total playtime</span>
          <strong className="val tnum">{duration(minutes)}</strong>
          {minutes != null && known > 0 && <span>Average per game · {duration(Math.round(minutes / known))}</span>}
          <span className="note">{missing ? `Playtime unavailable for ${missing} of ${owned} ${owned === 1 ? 'game' : 'games'}` : 'Includes games with zero minutes'}</span>
        </section>
        <Share label="Completed" count={completed} owned={owned} note="Includes 100% Completed and Replaying" />
        <Share label="Never played" count={unplayed} owned={owned} note="Only games with zero minutes recorded" />
        </>}
        <ActivityPanel period={period} data={snapshot.activity} navigate={navigate}
          onChange={next => { selectPeriod(next); setPeriod(next); }} />
        {owned > 0 ? <>
          <VirtualCharts data={snapshot} owned={owned} store={store} navigate={navigate} />
          <VirtualInsights data={snapshot} navigate={navigate} />
        </> : <p className="span-12 muted">No games currently owned in this collection.</p>}
      </div>
    </>
  );
}

function Share({ label, count, owned, note }: { label: string; count: number; owned: number; note: string }) {
  const ratio = count / owned;
  return (
    <section className="panel tile span-6" aria-label={label}>
      <span className="lbl">{label}</span>
      <span className="val tnum">{count} <small>{formatVirtualShare(ratio)}</small></span>
      <div className="meter" aria-hidden="true"><span style={{ width: `${ratio * 100}%` }} /></div>
      <span className="note">{note}</span>
    </section>
  );
}
