import { useReadOnly } from '../offline/device';
import { useEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { request } from '../api';
import { Icon } from '../icons';
import {
  duration,
  report,
  saveSteamGame,
  shelfGame,
  steam,
  summary,
  visibleSteamGames,
  type DisplayGame,
  type Library,
  type Preview,
  type VirtualGame,
} from '../steam';
import type { Filters, Game, Progress } from '../types';
import { activeFilterCount, clearFilters, computeFacets, defaultOrder, isFiltered } from '../filterModel';
import { selectNowPlaying } from '../nowPlaying';
import { Collection } from './Collection';
import { GameDetail } from './GameDetail';
import { NowPlaying } from './NowPlaying';
import { FilterBar } from './FilterBar';
import { FilterSheet } from './FilterSheet';
import { ActiveFilters } from './ActiveFilters';
import { EmptyState, SkeletonGrid } from './States';
import { Modal } from './Modal';
import { useToast } from './Toast';
import { SteamPreview } from './SteamPreview';

const date = (n: number) => new Date(n).toLocaleString();

type Analysis = { stage: string; checked: number; total: number };
function SteamAnalysis() {
  const [progress, setProgress] = useState<Analysis | null>(null);
  useEffect(() => {
    let live = true;
    let timer: number;
    async function poll() {
      try {
        const data = await steam<{ progress: Analysis | null }>('progress');
        if (live) setProgress(data.progress);
      } catch {
        /* The preview request reports failures independently. */
      }
      if (live) timer = window.setTimeout(poll, 750);
    }
    timer = window.setTimeout(poll, 750);
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
  }, []);
  return (
    <p role="status">
      {progress ? (
        <>
          Checking IGDB by {progress.stage} · {progress.checked} of {progress.total}{' '}
          <progress value={progress.checked} max={progress.total} />
        </>
      ) : (
        <>
          Reading Steam library… <progress />
        </>
      )}
    </p>
  );
}

type Props = {
  library: Library | undefined;
  setLibrary: Dispatch<SetStateAction<Library | undefined>>;
  filters: Filters;
  onChange: (patch: Partial<Filters>) => void;
  gameId: number | null;
  onOpen: (id: number | null, playing?: boolean, store?: string) => void;
  onForget: () => void;
};

export function VirtualCollection({ library, setLibrary, filters, onChange: changeFilters, gameId, onOpen, onForget }: Props) {
  const onChange = (patch: Partial<Filters>) =>
    changeFilters(filters.untagged && patch.genre?.length ? { ...patch, untagged: undefined } : patch);
  const readOnly = useReadOnly();
  const toast = useToast();
  const [tools, showTools] = useState(false);
  const [sheet, showSheet] = useState(false);
  const [limit, show] = useState(60);
  const [loadError, setLoadError] = useState('');
  const [preview, review] = useState<Preview>();
  const [error, warn] = useState('');
  const [message, tell] = useState('');
  const [freeOverride, include] = useState<boolean>();
  const free = freeOverride ?? !!library?.free;
  const [refreshing, setRefreshing] = useState(!readOnly);
  const edits = useRef(0);
  const [busy, wait] = useState(false);
  const [revision, reload] = useState(0);
  const refresh = () => reload((r) => r + 1);
  useEffect(() => {
    if (readOnly) return;
    window.addEventListener('atlas:refresh', refresh);
    const controller = new AbortController();
    const started = edits.current;
    setRefreshing(true);
    setLoadError('');
    warn('');
    request<Library>('/api/virtual/library', { signal: controller.signal })
      .then((data) => {
        // A cached copy can be edited before the background read finishes.
        if (!controller.signal.aborted && started === edits.current) setLibrary(data);
      })
      .catch((e) => {
        if (!controller.signal.aborted) setLoadError(e.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setRefreshing(false);
      });
    return () => {
      controller.abort();
      window.removeEventListener('atlas:refresh', refresh);
    };
  }, [revision, setLibrary, readOnly]);
  async function start(sync: boolean) {
    wait(true);
    warn('');
    tell('');
    try {
      review(await steam<Preview>('preview', { sync, free }));
      showTools(false);
    } catch (e) {
      warn((e as Error).message);
    } finally {
      wait(false);
    }
  }

  const shelf = useMemo(() => library?.games.map(shelfGame) ?? [], [library]);
  const facets = useMemo(() => computeFacets(shelf), [shelf]);
  const stores = useMemo(() => {
    const counts = new Map<string, number>();
    for (const { store } of shelf) counts.set(store, (counts.get(store) ?? 0) + 1);
    return [...counts].map(([name, count]) => ({ name, count }));
  }, [shelf]);
  const { steamCount, stats } = useMemo(() => {
    const copies = library?.games.filter(g => g.provider === 'Steam') ?? [];
    return { steamCount: copies.length, stats: summary(copies) };
  }, [library]);
  const results = useMemo(() => visibleSteamGames(shelf, filters), [shelf, filters]);
  function openCopy(g: DisplayGame, playing = false) {
    onOpen(g.id, playing, g.store !== 'Steam' ? g.store : undefined);
  }

  function updateCopy(id: number, patch: Partial<VirtualGame>) {
    edits.current++;
    setLibrary(prev => prev && {
      ...prev,
      games: prev.games.map(g => g.provider === 'Steam' && g.appId === id ? { ...g, ...patch } : g),
    });
  }
  function changed(g: Game) {
    updateCopy(g.id, { progress: g.progress, rating: g.rating, notes: g.notes ?? '', favorite: Number(g.favorite) });
  }
  async function changeStatus(g: Game, progress: Progress | 'wishlist') {
    if (progress === 'wishlist') return;
    try {
      changed(await saveSteamGame(g, { progress }));
      toast('Status updated');
    } catch (e) {
      toast((e as Error).message, { tone: 'error' });
    }
  }

  const { games = [], exclusions = [], history = [] } = library ?? {};
  const fromReport = window.history.state?.fromReport === true;
  const closeDetail = () => fromReport ? window.history.back() : onOpen(null);
  const backLabel = fromReport ? 'Back to statistics' : 'Back to virtual collection';
  if (library && gameId != null) {
    const copy = games.find((g) => g.appId === gameId && g.provider === (filters.store || 'Steam'));
    if (!copy)
      return (
        <div className="detail-state" role="alert">
          <button className="btn btn-ghost detail-back" onClick={closeDetail}>
            {backLabel}
          </button>
          <p>Game not found in your virtual collection.</p>
        </div>
      );
    if (copy.provider !== 'Steam') {
      // No Steam actions for another store, even with the same numeric AppID.
      return (
        <section className="statistics">
          <button className="btn btn-ghost detail-back" onClick={closeDetail}>{backLabel}</button>
          <div className="stats">
            <article className="panel span-12">
              <h1>{copy.title}</h1>
              <p>{copy.provider} · {copy.platform} · {duration(copy.minutes)}</p>
              <p>{copy.rating == null ? 'Not rated' : copy.rating + ' / 10'}</p>
              <p>{copy.metadata?.genres?.join(', ')}</p>
              <p>{copy.notes}</p>
            </article>
          </div>
        </section>
      );
    }
    return (
      <GameDetail
        key={gameId}
        id={gameId}
        initial={shelfGame(copy)}
        virtual={{ copy, onMetadata: (metadata) => updateCopy(gameId, { metadata }) }}
        backLabel={backLabel}
        metadataEnabled={false}
        igdbEnabled={library.igdb}
        onClose={closeDetail}
        onChanged={changed}
        onDeleted={(g) => {
          edits.current++;
          onForget();
          setLibrary((prev) => prev && { ...prev, games: prev.games.filter((x) => x.provider !== 'Steam' || x.appId !== g.id) });
          onOpen(null);
          refresh();
          toast('Removed “' + g.title + '” from Virtual collection');
        }}
      />
    );
  }
  if (library && preview)
    return (
      <div className="virtual">
        <SteamPreview
          preview={preview}
          igdb={library.igdb}
          cancel={() => {
            void steam('preview/' + preview.token, undefined, 'DELETE').catch(() => {});
            review(undefined);
          }}
          done={(text) => {
            tell(text);
            review(undefined);
            refresh();
          }}
        />
      </div>
    );

  const connected = library?.configured && !!library.steamId;
  const filtered = isFiltered(filters);
  const controls = library && (
    <div className="virtual steam-controls">
      <section className={games.length ? 'v-tools' : 'set-card v-empty'}>
        {!!steamCount && (
          <p className="steam-totals">
            {stats.unknown === steamCount ? 'Time unknown' : duration(stats.minutes) + ' played'} ·{' '}
            {stats.unplayed.toLocaleString()} never played
          </p>
        )}
        {!games.length && (
          <>
            <Icon name="monitor" />
            <h2>Bring your Steam library here</h2>
            <p>Keep digital games, playtime and notes separate from your physical collection.</p>
          </>
        )}
        <div className="v-row">
          {connected ? (
            <>
              <button className="btn btn-primary" disabled={busy} onClick={() => start(false)}>
                Import from Steam
              </button>
              {!!steamCount && (
                <button className="btn" disabled={busy} onClick={() => start(true)}>
                  Sync Steam
                </button>
              )}
              <label className="v-check">
                <input type="checkbox" checked={free} onChange={(e) => include(e.target.checked)} /> Include free games
                played
              </label>
            </>
          ) : (
            <a className="btn btn-primary" href="/settings#steam-heading">
              Set up Steam
            </a>
          )}
          {library.lastSuccess && <small>Last synced {date(library.lastSuccess)}</small>}
        </div>
        {busy && <SteamAnalysis />}

        {error && (
          <p role="alert">
            {error}{' '}
            <button className="btn" onClick={refresh}>
              Reload
            </button>
          </p>
        )}
      </section>
      {!!(history.length + exclusions.length) && (
        <details className="v-history">
          <summary>Sync history · {exclusions.length} excluded</summary>
          {exclusions.map((g) => (
            <div className="v-row" key={g.appId}>
              {g.title}
              <button
                className="btn"
                onClick={() =>
                  steam('exclusions/' + g.appId, undefined, 'DELETE')
                    .then(refresh)
                    .catch((e) => warn(e.message))
                }
              >
                Allow import
              </button>
            </div>
          ))}
          {history.map((h) => (
            <p key={h.id}>
              {date(h.at)} · {h.triggerType} · {report(h)}
            </p>
          ))}
        </details>
      )}
    </div>
  );
  return (
    <div className="library virtual-shelf" aria-busy={refreshing}>
      {fromReport && (
        <button className="btn btn-ghost btn-sm" onClick={() => window.history.back()}>
          <Icon name="arrow-left" className="icon-sm" />Back to statistics
        </button>
      )}
      <div className="page-head">
        <div>
          <h1>Virtual collection</h1>
          <p className="sub" aria-live="polite" aria-atomic="true">
            {!library ? (
              '…'
            ) : filtered ? (
              <>
                <b className="tnum">{results.length}</b> of {games.length}{' '}
                {games.length === 1 ? 'game matches' : 'games match'}
              </>
            ) : (
              <>
                {games.length} {games.length === 1 ? 'game' : 'games'}
              </>
            )}
          </p>
        </div>
        {!readOnly && (!library || !!games.length) && (
          <button
            disabled={!library}
            className="btn btn-sm steam-access"
            aria-haspopup="dialog"
            onClick={() => showTools(true)}
          >
            <Icon name="monitor" className="icon-sm" />
            Steam
          </button>
        )}
      </div>
      {loadError && (
        <div role="alert">
          {loadError}{' '}
          <button className="btn" onClick={refresh}>
            Retry
          </button>
        </div>
      )}
      {message && (
        <p role="status" className="sub">
          {message}
        </p>
      )}
      {library && !games.length ? (
        readOnly ? <p>No digital games in your offline copy.</p> : controls
      ) : (
        <>
          {tools && (
            <Modal
              title="Steam"
              className="steam-dialog"
              hideClose={busy}
              onClose={() => {
                if (!busy) showTools(false);
              }}
            >
              {controls}
            </Modal>
          )}
          {!filtered && (
            <NowPlaying
              virtual
              games={selectNowPlaying(shelf)}
              onOpen={(g) => openCopy(g, true)}
              onDone={(g) => void changeStatus(g, 'completed')}
            />
          )}
          <FilterBar
            stores={stores}
            virtual
            filters={filters}
            facets={facets}
            total={games.length}
            activeCount={activeFilterCount(filters)}
            onChange={onChange}
            onOpenSheet={() => showSheet(true)}
          />
          <ActiveFilters filters={filters} onChange={onChange} />
          {!library ? (
            !loadError && <SkeletonGrid label="Loading virtual collection" view={filters.view} />
          ) : !results.length ? (
            <EmptyState
              art="search"
              title="No games match these filters"
              actions={
                <button className="btn" onClick={() => onChange(clearFilters(filters))}>
                  Clear filters
                </button>
              }
            >
              Try another spelling, or remove a filter.
            </EmptyState>
          ) : (
            <>
              <h2 className="sr-only">All games</h2>
              <Collection
                virtual
                games={results.slice(0, limit)}
                view={filters.view}
                sort={filters.sort}
                order={filters.order}
                onSort={(sort) =>
                  onChange({
                    sort,
                    order: filters.sort === sort ? (filters.order === 'asc' ? 'desc' : 'asc') : defaultOrder(sort),
                  })
                }
                onStatus={changeStatus}
                onOpen={openCopy}
              />
              {results.length > limit && (
                <button className="btn virtual-more" onClick={() => show(limit + 60)}>
                  Show more ({results.length - limit} remaining)
                </button>
              )}
            </>
          )}
          {sheet && (
            <FilterSheet
              stores={stores}
              virtual
              filters={filters}
              facets={facets}
              allTotal={games.length}
              matching={results.length}
              onChange={onChange}
              onReset={() => onChange(clearFilters(filters))}
              onClose={() => showSheet(false)}
            />
          )}
        </>
      )}
    </div>
  );
}
