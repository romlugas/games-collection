import { useLocalCopy } from '../offline/device';
import { useEffect, useLayoutEffect, useState } from 'react';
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

// The report is loaded asynchronously. Native scroll restoration can run while only
// the loading skeleton exists, so restore the originating entry after its charts mount.
function rememberReport() {
  const panel = document.querySelector('.virtual-stats');
  if (!panel) return;
  const focused = document.activeElement;
  const href = focused?.getAttribute('href');
  const matches = [...panel.querySelectorAll('a')].filter(a => a.getAttribute('href') === href);
  const virtualReport = {
    y: window.scrollY, href, index: matches.findIndex(a => a === focused),
    expanded: !!panel.querySelector('.virtual-genres [aria-expanded=true]'),
    tables: [...panel.querySelectorAll('details')].map(d => d.open),
  };
  history.replaceState({ ...history.state, virtualReport }, '');
}

// Keep the snapshot on its history entry for repeated Back/Forward visits.
// The next drill-down replaces it with the user's current position.
function restoreReport() {
  const saved = history.state?.virtualReport;
  const panel = document.querySelector('.virtual-stats');
  if (!saved || !panel) return;
  panel.querySelectorAll('details').forEach((el, i) => { el.open = !!saved.tables[i]; });
  const targets = [...panel.querySelectorAll('a')].filter(a => a.getAttribute('href') === saved.href);
  targets[saved.index]?.focus({ preventScroll: true });
  if (saved.y !== window.scrollY) window.scrollTo({ top: saved.y, behavior: 'instant' });
}

export default function VirtualStatistics({ store, navigate: goTo }: { store?: string; navigate: (url: string) => void }) {
  function navigate(url: string) {
    rememberReport();
    goTo(url);
  }
  const copy = useLocalCopy();
  const [period, setPeriod] = useState(() => copy?.period ?? readPeriod());
  const { from, to } = period;
  const [snapshot, setSnapshot] = useState<(VirtualStats & { activity?: Activity }) | undefined>(
    () => copy?.reports.find(report => report.store === store)?.stats,
  );
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (copy) return;
    const params = new URLSearchParams({ from: String(from), to: String(to) });
    if (store) params.set('store', store);
    const url = '/api/virtual/stats?' + params;
    let controller: AbortController | undefined;
    async function refresh() {
      // A focus event and the polling timer can coincide on tablet wake-up.
      if (controller) return;
      controller = new AbortController();
      const { signal } = controller;
      try {
        const data = await request<VirtualStats & { activity: Activity }>(url, { signal });
        if (signal.aborted) return;
        setSnapshot(data);
        setFailed(false);
      } catch {
        if (!signal.aborted) setFailed(true);
      } finally {
        controller = undefined;
      }
    }
    void refresh();
    // Refresh on return and pick up scheduled syncs while this view stays open.
    const timer = window.setInterval(() => { if (!document.hidden) void refresh(); }, 60_000);
    window.addEventListener('focus', refresh);
    window.addEventListener('atlas:refresh', refresh);
    return () => {
      controller?.abort();
      window.clearInterval(timer);
      window.removeEventListener('focus', refresh);
      window.removeEventListener('atlas:refresh', refresh);
    };
  }, [store, attempt, from, to, copy]);

  const ready = !!snapshot;
  useLayoutEffect(() => {
    if (ready) restoreReport();
  }, [ready]);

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
  if (copy && !snapshot) return <p>No saved report for this store. <button className="btn" onClick={() => navigate(statsUrl())}>Show all stores</button></p>;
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
            const url = new URL(statsUrl(event.target.value), location.origin);
            const current = new URLSearchParams(location.search);
            if (current.has('period')) {
              url.searchParams.set('period', period.unit);
              url.searchParams.set('anchor', String(from));
            }
            const top = current.get('top');
            if (top === '10' || top === '20') url.searchParams.set('top', top);
            navigate(url.pathname + url.search);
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
        <ActivityPanel readOnly={!!copy} period={period} data={snapshot.activity} navigate={navigate}
          onChange={next => { selectPeriod(next); setPeriod(next); }} />
        {owned > 0 ? <>
          <VirtualCharts data={snapshot} owned={owned} store={store} navigate={navigate} />
          <VirtualInsights store={store} data={snapshot} navigate={navigate} />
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
