import { useEffect, useMemo, useState } from 'react';
import { Icon } from '../icons';
import {
  duration,
  report,
  saveSteamGame,
  shelfGame,
  steam,
  summary,
  visibleSteamGames,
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
  filters: Filters;
  onChange: (patch: Partial<Filters>) => void;
  gameId: number | null;
  onOpen: (id: number | null, playing?: boolean) => void;
  onForget: () => void;
};

export function VirtualCollection({ filters, onChange, gameId, onOpen, onForget }: Props) {
  const toast = useToast();
  const [tools, showTools] = useState(false);
  const [sheet, showSheet] = useState(false);
  const [limit, show] = useState(60);
  const [library, set] = useState<Library>();
  const [preview, review] = useState<Preview>();
  const [error, warn] = useState('');
  const [message, tell] = useState('');
  const [free, include] = useState(false);
  const [busy, wait] = useState(false);
  const [revision, reload] = useState(0);
  const refresh = () => reload((r) => r + 1);
  useEffect(() => {
    let live = true;
    warn('');
    steam<Library>('library')
      .then((data) => {
        if (live) {
          set(data);
          include(!!data.free);
        }
      })
      .catch((e) => {
        if (live) warn(e.message);
      });
    return () => {
      live = false;
    };
  }, [revision]);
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
  const times = useMemo(() => new Map(library?.games.map((g) => [g.appId, g.minutes])), [library]);
  const results = useMemo(() => visibleSteamGames(shelf, times, filters), [shelf, times, filters]);

  function updateCopy(id: number, patch: Partial<VirtualGame>) {
    set((prev) => prev && { ...prev, games: prev.games.map((g) => (g.appId === id ? { ...g, ...patch } : g)) });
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

  if (!library)
    return error ? (
      <div role="alert">
        {error}{' '}
        <button className="btn" onClick={refresh}>
          Retry
        </button>
      </div>
    ) : (
      <SkeletonGrid label="Loading virtual collection" view={filters.view} />
    );

  const { games, exclusions, history } = library;
  if (gameId != null) {
    const copy = games.find((g) => g.appId === gameId);
    if (!copy)
      return (
        <div className="detail-state" role="alert">
          <button className="btn btn-ghost detail-back" onClick={() => onOpen(null)}>
            Back to virtual collection
          </button>
          <p>Game not found in your virtual collection.</p>
        </div>
      );
    return (
      <GameDetail
        key={gameId}
        id={gameId}
        initial={shelfGame(copy)}
        virtual={{ copy, onMetadata: (metadata) => updateCopy(gameId, { metadata }) }}
        backLabel="Back to virtual collection"
        metadataEnabled={false}
        igdbEnabled={library.igdb}
        onClose={() => onOpen(null)}
        onChanged={changed}
        onDeleted={(g) => {
          onForget();
          set((prev) => prev && { ...prev, games: prev.games.filter((x) => x.appId !== g.id) });
          onOpen(null);
          refresh();
          toast('Removed “' + g.title + '” from Virtual collection');
        }}
      />
    );
  }
  if (preview)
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

  const stats = summary(games);
  const connected = library.configured && !!library.steamId;
  const filtered = isFiltered(filters);
  const controls = (
    <div className="virtual steam-controls">
      <section className={games.length ? 'v-tools' : 'set-card v-empty'}>
        {!!games.length && (
          <p className="steam-totals">
            {stats.unknown === games.length ? 'Time unknown' : duration(stats.minutes) + ' played'} ·{' '}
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
              {!!games.length && (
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
    <div className="library">
      <div className="page-head">
        <div>
          <h1>Virtual collection</h1>
          <p className="sub" aria-live="polite" aria-atomic="true">
            {filtered ? (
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
        {!!games.length && (
          <button className="btn btn-sm steam-access" aria-haspopup="dialog" onClick={() => showTools(true)}>
            <Icon name="monitor" className="icon-sm" />
            Steam
          </button>
        )}
      </div>
      {message && (
        <p role="status" className="sub">
          {message}
        </p>
      )}
      {!games.length ? (
        controls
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
              onOpen={(g) => onOpen(g.id, true)}
              onDone={(g) => void changeStatus(g, 'completed')}
            />
          )}
          <FilterBar
            virtual
            filters={filters}
            facets={facets}
            total={games.length}
            activeCount={activeFilterCount(filters)}
            onChange={onChange}
            onOpenSheet={() => showSheet(true)}
          />
          <ActiveFilters filters={filters} onChange={onChange} />
          {!results.length ? (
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
                virtual={times}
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
                onOpen={(g) => onOpen(g.id)}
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
