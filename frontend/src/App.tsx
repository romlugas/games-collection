import { useCallback, useEffect, useMemo, useState } from 'react';
import { deleteGame, getHealth, getPlatforms, listGames, updateGame } from './api';
import { AddGame } from './components/AddGame';
import { Collection } from './components/Collection';
import { ConfirmDelete } from './components/ConfirmDelete';
import { GameDetail } from './components/GameDetail';
import { NowPlaying } from './components/NowPlaying';
import { Shell } from './components/Shell';
import { Statistics } from './components/Statistics';
import { Wishlist } from './components/Wishlist';
import { ToastProvider, useToast } from './components/Toast';
import { ActiveFilters } from './components/ActiveFilters';
import { FilterSheet } from './components/FilterSheet';
import { SidebarFilters } from './components/FilterPanel';
import { SortMenu } from './components/SortMenu';
import { Icon } from './icons';
import { CLEAR_ALL, computeFacets, defaultOrder, isFiltered as hasFilters } from './filterModel';
import { COLLECTION_STATUSES, STATUS_LABELS, type Filters, type Game, type SortField, type Status } from './types';
import { useTheme } from './theme';
import {
  filterWishlist,
  sortWishlist,
  WISHLIST_SORTS,
  type Availability,
  type WishlistSort,
} from './wishlistModel';
import { buildUrl, DEFAULT_FILTERS, readUrl, storeView, type RoutePath } from './url';

type ListState =
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; items: Game[]; total: number };

export default function App() {
  return (
    <ToastProvider>
      <AppContent />
    </ToastProvider>
  );
}

function AppContent() {
  const showToast = useToast();
  const [{ path, filters, gameId }, setRoute] = useState(readUrl);
  const { mode: theme, cycle: cycleTheme } = useTheme();
  const [list, setList] = useState<ListState>({ kind: 'loading' });
  const [reloadKey, setReloadKey] = useState(0);
  const [platforms, setPlatforms] = useState<string[]>([]);
  const [metadataEnabled, setMetadataEnabled] = useState(false);
  const [adding, setAdding] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  // The whole collection, unfiltered: the source of the counts next to every filter option.
  const [allGames, setAllGames] = useState<Game[]>([]);
  const [allLoaded, setAllLoaded] = useState(false);
  const [allError, setAllError] = useState<string | null>(null);
  const [wlShow, setWlShow] = useState<Availability>('all');
  const [wlSort, setWlSort] = useState<WishlistSort>('createdAt');
  const [removing, setRemoving] = useState<Game | null>(null);
  const [removeBusy, setRemoveBusy] = useState(false);
  const [removeError, setRemoveError] = useState<string | null>(null);

  const reload = useCallback(() => setReloadKey((k) => k + 1), []);

  // Back/forward navigation restores filters and the open game.
  useEffect(() => {
    const onPop = () => setRoute(readUrl());
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const updateFilters = useCallback((patch: Partial<Filters>) => {
    if (patch.view) storeView(patch.view);
    setRoute((r) => {
      const next = { ...r, filters: { ...r.filters, ...patch } };
      if (next.filters.q === r.filters.q && Object.keys(patch).length === 1 && 'q' in patch) return r;
      window.history.replaceState(null, '', buildUrl(window.location.pathname, next.filters, next.gameId));
      return next;
    });
  }, []);

  const openGame = (id: number | null) => {
    setRoute((r) => {
      const next = { ...r, gameId: id };
      const url = buildUrl(window.location.pathname, next.filters, id);
      if (id != null && r.gameId == null) window.history.pushState(null, '', url);
      else window.history.replaceState(null, '', url);
      return next;
    });
  };

  // Section change: new history entry, clean query string, focus moves to the new page.
  const navigate = useCallback((to: RoutePath) => {
    window.history.pushState(null, '', buildUrl(to, DEFAULT_FILTERS, null));
    setRoute(readUrl());
    window.scrollTo(0, 0);
    document.getElementById('main')?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    getHealth()
      .then((h) => setMetadataEnabled(h.metadataEnabled))
      .catch(() => setMetadataEnabled(false));
  }, []);

  useEffect(() => {
    getPlatforms()
      .then(setPlatforms)
      .catch(() => setPlatforms([]));
  }, [reloadKey]);

  useEffect(() => {
    const ctl = new AbortController();
    listGames(DEFAULT_FILTERS, ctl.signal)
      .then((r) => {
        setAllGames(r.items);
        setAllLoaded(true);
        setAllError(null);
      })
      .catch((e: unknown) => {
        if (!ctl.signal.aborted) setAllError(e instanceof Error ? e.message : 'Failed to load');
      });
    return () => ctl.abort();
  }, [reloadKey]);

  // ADR-11: the Collection page covers owned/playing/completed; wishlist games have their own page.
  const collectionGames = useMemo(() => allGames.filter((g) => g.status !== 'wishlist'), [allGames]);
  const wishlistGames = useMemo(() => allGames.filter((g) => g.status === 'wishlist'), [allGames]);
  const facets = useMemo(() => computeFacets(allGames), [allGames]);

  // The view (grid/list) only changes how the list is drawn, so it must not trigger a refetch.
  const queryKey = JSON.stringify({ ...filters, view: undefined });

  useEffect(() => {
    if (path !== '/') return;
    const ctl = new AbortController();
    setList((prev) => (prev.kind === 'ready' ? prev : { kind: 'loading' }));
    listGames(filters.status.length ? filters : { ...filters, status: [...COLLECTION_STATUSES] }, ctl.signal)
      .then((r) => setList({ kind: 'ready', items: r.items, total: r.total }))
      .catch((e: unknown) => {
        if (!ctl.signal.aborted) setList({ kind: 'error', message: e instanceof Error ? e.message : 'Failed to load' });
      });
    return () => ctl.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, queryKey, reloadKey]);

  /** Replace one game in the loaded list with the server's copy, so the UI updates before the refetch. */
  const applyUpdated = useCallback((g: Game) => {
    setList((prev) => (prev.kind === 'ready' ? { ...prev, items: prev.items.map((x) => (x.id === g.id ? g : x)) } : prev));
    setAllGames((prev) => prev.map((x) => (x.id === g.id ? g : x)));
  }, []);

  const changeStatus = useCallback(
    async (game: Game, status: Status, after?: () => void) => {
      const previous = game.status;
      try {
        applyUpdated(await updateGame(game.id, { status }));
      } catch (e) {
        showToast(`Couldn’t update “${game.title}”: ${e instanceof Error ? e.message : 'request failed'}`, { tone: 'error' });
        return;
      }
      reload();
      after?.();
      showToast(
        status === 'completed' ? `“${game.title}” marked as completed` : `“${game.title}” is now ${STATUS_LABELS[status].toLowerCase()}`,
        {
          action: {
            label: 'Undo',
            onClick: () => {
              updateGame(game.id, { status: previous })
                .then((g) => {
                  applyUpdated(g);
                  reload();
                })
                .catch(() => showToast(`Couldn’t undo the change to “${game.title}”`, { tone: 'error' }));
            },
          },
        },
      );
    },
    [applyUpdated, reload, showToast],
  );

  const onSort = (field: SortField) => {
    if (field === filters.sort) updateFilters({ order: filters.order === 'asc' ? 'desc' : 'asc' });
    else updateFilters({ sort: field, order: defaultOrder(field) });
  };

  const finishNowPlaying = (game: Game) =>
    changeStatus(game, 'completed', () => {
      // Keep keyboard focus inside the page: the card the button was on is about to disappear.
      const next = document.getElementById('np-h');
      (next ?? document.getElementById('main'))?.focus({ preventScroll: true });
    });

  const gotIt = (game: Game) =>
    changeStatus(game, 'owned', () => {
      // The card is about to disappear: keep keyboard focus on the page.
      (document.getElementById('wl-h') ?? document.getElementById('main'))?.focus({ preventScroll: true });
    });

  const confirmRemove = async () => {
    if (!removing) return;
    setRemoveBusy(true);
    setRemoveError(null);
    try {
      await deleteGame(removing.id);
    } catch (e) {
      setRemoveError(e instanceof Error ? e.message : 'Could not remove the game');
      setRemoveBusy(false);
      return;
    }
    showToast(`Removed “${removing.title}” from the wishlist`);
    setRemoving(null);
    setRemoveBusy(false);
    reload();
    (document.getElementById('wl-h') ?? document.getElementById('main'))?.focus({ preventScroll: true });
  };

  const shownWishlist = sortWishlist(filterWishlist(wishlistGames, wlShow, filters.q), wlSort);
  const notReleased = filterWishlist(wishlistGames, 'tba', '').length;

  const isFiltered = hasFilters(filters);
  const activeCount =
    (filters.platform ? 1 : 0) + filters.status.length + filters.genre.length + (filters.minRating != null ? 1 : 0);
  const nowPlaying =
    list.kind === 'ready'
      ? list.items.filter((g) => g.status === 'playing').sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      : [];
  const selected = list.kind === 'ready' ? list.items.find((g) => g.id === gameId) : undefined;

  return (
    <>
      <Shell
        path={path}
        q={filters.q}
        onSearch={(q) => updateFilters({ q })}
        onNavigate={navigate}
        theme={theme}
        onCycleTheme={cycleTheme}
        onAdd={() => setAdding(true)}
        filters={
          path === '/' && gameId == null && (
            <SidebarFilters filters={filters} facets={facets} total={collectionGames.length} onChange={updateFilters} />
          )
        }
      >
        {(path === '/' || path === '/wishlist') && gameId != null && (
          <GameDetail
            key={gameId}
            id={gameId}
            initial={selected ?? allGames.find((g) => g.id === gameId)}
            metadataEnabled={metadataEnabled}
            platforms={platforms}
            onClose={() => openGame(null)}
            onChanged={reload}
            onDeleted={(game) => {
              openGame(null);
              showToast(`Deleted “${game.title}”`);
              reload();
              document.getElementById('main')?.focus({ preventScroll: true });
            }}
          />
        )}
        {path === '/' && gameId == null && (
          <>
          <div className="page-head">
            <div>
              <h1>Collection</h1>
              <p className="sub" aria-live="polite" aria-atomic="true">
                {list.kind === 'ready' &&
                  (isFiltered ? (
                    <>
                      <b className="tnum" style={{ color: 'var(--text)' }}>{list.total}</b> of {collectionGames.length || list.total}{' '}
                      {(collectionGames.length || list.total) === 1 ? 'game matches' : 'games match'}
                    </>
                  ) : (
                    `${list.total} ${list.total === 1 ? 'game' : 'games'}`
                  ))}
              </p>
            </div>
            <div className="tools">
              <button type="button" className="btn btn-sm mobile-only" aria-haspopup="dialog" onClick={() => setSheetOpen(true)}>
                <Icon name="filter" className="icon-sm" />
                Filters{activeCount ? ` · ${activeCount}` : ''}
              </button>
              <SortMenu sort={filters.sort} order={filters.order} onChange={updateFilters} />
              <div className="segmented view-switch" role="group" aria-label="View">
                <button type="button" aria-pressed={filters.view === 'grid'} onClick={() => updateFilters({ view: 'grid' })}>
                  <Icon name="grid" className="icon-sm" />
                  <span className="seg-text">Grid</span>
                </button>
                <button type="button" aria-pressed={filters.view === 'list'} onClick={() => updateFilters({ view: 'list' })}>
                  <Icon name="list" className="icon-sm" />
                  <span className="seg-text">List</span>
                </button>
              </div>
            </div>
          </div>
          <ActiveFilters filters={filters} onChange={updateFilters} />
          <div className="legacy">
          {list.kind === 'loading' && (
            <div className="state">
              <div className="spinner" aria-hidden />
              <p>Loading your collection…</p>
            </div>
          )}
          {list.kind === 'error' && (
            <div className="state">
              <p className="form-error">Couldn’t load games: {list.message}</p>
              <button type="button" className="btn" onClick={reload}>
                Try again
              </button>
            </div>
          )}
          {list.kind === 'ready' && list.items.length === 0 && (
            <div className="state">
              {isFiltered ? (
                <p>No games match these filters.</p>
              ) : (
                <>
                  <p className="state-title">Your collection is empty</p>
                  <p className="muted">Add your first game to get started.</p>
                  <button type="button" className="btn btn-primary" onClick={() => setAdding(true)}>
                    + Add game
                  </button>
                </>
              )}
            </div>
          )}
          </div>
          {list.kind === 'ready' && list.items.length > 0 && (
            <>
              {!isFiltered && (
                <NowPlaying games={nowPlaying} onOpen={(g) => openGame(g.id)} onDone={finishNowPlaying} />
              )}
              {!isFiltered && nowPlaying.length > 0 && <hr className="divider" />}
              <h2 className="sr-only">All games</h2>
              <Collection
                games={list.items}
                view={filters.view}
                sort={filters.sort}
                order={filters.order}
                onSort={onSort}
                onOpen={(g) => openGame(g.id)}
                onStatus={(g, s) => void changeStatus(g, s)}
              />
            </>
          )}
          </>
        )}
        {path === '/wishlist' && gameId == null && (
          <>
            <div className="page-head">
              <div>
                <h1 id="wl-h" tabIndex={-1}>Wishlist</h1>
                <p className="sub" aria-live="polite" aria-atomic="true">
                  {allLoaded &&
                    `${wishlistGames.length} ${wishlistGames.length === 1 ? 'game' : 'games'} you want${
                      notReleased ? ` · ${notReleased} not released yet` : ''
                    }`}
                </p>
              </div>
              <div className="tools">
                <div className="segmented" role="group" aria-label="Show">
                  {(
                    [
                      ['all', 'All'],
                      ['out', 'Out now'],
                      ['tba', 'Not released'],
                    ] as const
                  ).map(([value, label]) => (
                    <button key={value} type="button" aria-pressed={wlShow === value} onClick={() => setWlShow(value)}>
                      {label}
                    </button>
                  ))}
                </div>
                <label className="sort">
                  <span className="desktop-only">Sort</span>
                  <select className="select" aria-label="Sort by" value={wlSort} onChange={(e) => setWlSort(e.target.value as WishlistSort)}>
                    {WISHLIST_SORTS.map((o) => (
                      <option key={o.value} value={o.value}>{o.label}</option>
                    ))}
                  </select>
                </label>
                <button type="button" className="btn btn-primary" onClick={() => setAdding(true)}>
                  <Icon name="plus" className="icon-sm" />
                  Add to wishlist
                </button>
              </div>
            </div>
            <div className="legacy">
              {!allLoaded && !allError && (
                <div className="state">
                  <div className="spinner" aria-hidden />
                  <p>Loading your wishlist…</p>
                </div>
              )}
              {!allLoaded && allError && (
                <div className="state">
                  <p className="form-error">Couldn’t load games: {allError}</p>
                  <button type="button" className="btn" onClick={reload}>
                    Try again
                  </button>
                </div>
              )}
              {allLoaded && shownWishlist.length === 0 && (
                <div className="state w-empty">
                  {wishlistGames.length === 0 ? (
                    <>
                      <p className="state-title">Your wishlist is empty</p>
                      <p className="muted">Add games you want to get.</p>
                      <button type="button" className="btn btn-primary" onClick={() => setAdding(true)}>
                        + Add to wishlist
                      </button>
                    </>
                  ) : (
                    <p>No wishlist games match.</p>
                  )}
                </div>
              )}
            </div>
            {allLoaded && shownWishlist.length > 0 && (
              <Wishlist
                games={shownWishlist}
                onOpen={(g) => openGame(g.id)}
                onGotIt={(g) => void gotIt(g)}
                onRemove={(g) => {
                  setRemoveError(null);
                  setRemoving(g);
                }}
              />
            )}
          </>
        )}
        {path === '/stats' && (
          <>
            <div className="page-head">
              <div>
                <h1 id="st-h" tabIndex={-1}>Statistics</h1>
                <p className="sub">Your collection at a glance · updated live</p>
              </div>
            </div>
            {!allLoaded && !allError && (
              <div className="state" role="status">
                <div className="spinner" aria-hidden />
                <p>Loading your statistics…</p>
              </div>
            )}
            {!allLoaded && allError && (
              <div className="state">
                <p className="form-error">Couldn’t load games: {allError}</p>
                <button type="button" className="btn" onClick={reload}>
                  Try again
                </button>
              </div>
            )}
            {allLoaded && <Statistics games={allGames} />}
          </>
        )}
        {path === null && (
          <Placeholder title="Page not found" text="That address does not exist. Use the navigation to get back." />
        )}
      </Shell>

      {sheetOpen && path === '/' && gameId == null && (
        <FilterSheet
          filters={filters}
          facets={facets}
          allTotal={collectionGames.length}
          matching={list.kind === 'ready' ? list.total : null}
          onChange={updateFilters}
          onReset={() => updateFilters(CLEAR_ALL)}
          onClose={() => setSheetOpen(false)}
        />
      )}

      {removing && (
        <ConfirmDelete
          title={removing.title}
          busy={removeBusy}
          error={removeError}
          onCancel={() => setRemoving(null)}
          onConfirm={() => void confirmRemove()}
        />
      )}

      <div className="legacy">
        {adding && (
          <AddGame
            metadataEnabled={metadataEnabled}
            platforms={platforms}
            games={allGames}
            initialStatus={path === '/wishlist' ? 'wishlist' : 'owned'}
            onClose={() => setAdding(false)}
            onCreated={(g) => {
              setAdding(false);
              showToast(`Added “${g.title}”`);
              reload();
            }}
          />
        )}
      </div>
    </>
  );
}

function Placeholder({ title, text }: { title: string; text: string }) {
  return (
    <div className="page-head">
      <div className="page-placeholder">
        <h1>{title}</h1>
        <p className="sub">{text}</p>
      </div>
    </div>
  );
}
