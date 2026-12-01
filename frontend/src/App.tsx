import { selectNowPlaying } from './nowPlaying';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ApiError, deleteGame, getHealth, getImportStatus, getSession, getVersion, listGames, logout, setUnauthorizedHandler, updateGame } from './api';
import { AddGame } from './components/AddGame';
import { PhotoImport } from './components/PhotoImport';
import { Collection } from './components/Collection';
import { ConfirmDelete } from './components/ConfirmDelete';
import { GameDetail } from './components/GameDetail';
import { NowPlaying } from './components/NowPlaying';
import { BootScreen, Login, type LoginNotice } from './components/Login';
import { Shell } from './components/Shell';
import { Banner, EmptyState, ServerBanner, SkeletonGrid } from './components/States';
import { Statistics } from './components/Statistics';
import { Wishlist } from './components/Wishlist';
import { ToastProvider, useToast } from './components/Toast';
import { ActiveFilters } from './components/ActiveFilters';
import { FilterSheet } from './components/FilterSheet';
import { SidebarFilters } from './components/FilterPanel';
import { SortMenu } from './components/SortMenu';
import { Icon } from './icons';
import { readDismissed, selectUpdateBadge, writeDismissed } from './updateModel';
import type { VersionInfo } from './types';
import { CLEAR_ALL, computeFacets, defaultOrder, isFiltered as hasFilters } from './filterModel';
import { COLLECTION_STATUSES, STATUS_LABELS, type Filters, type Game, type SortField, type Status } from './types';
import { useTheme } from './theme';
import { useMotionSetting } from './useMotion';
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
  | { kind: 'error'; message: string; offline: boolean }
  | { kind: 'ready'; items: Game[]; total: number };

type Gate =
  | { kind: 'checking' }
  | { kind: 'unreachable' }
  | { kind: 'login'; notice: LoginNotice }
  | { kind: 'app'; authRequired: boolean };

export default function App() {
  return (
    <ToastProvider>
      <AuthGate />
    </ToastProvider>
  );
}

/** ADR-5: ask /api/session first; show the login screen when a password is set and there is no session. */
function AuthGate() {
  const { mode: theme, cycle: cycleTheme } = useTheme();
  const showToast = useToast();
  const [gate, setGate] = useState<Gate>({ kind: 'checking' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    setGate({ kind: 'checking' });
    getSession()
      .then((s) => {
        if (live) setGate(s.authRequired && !s.authenticated ? { kind: 'login', notice: null } : { kind: 'app', authRequired: s.authRequired });
      })
      .catch(() => {
        if (live) setGate({ kind: 'unreachable' });
      });
    return () => {
      live = false;
    };
  }, [attempt]);

  // Any 401 from the API sends the user back to the login screen.
  useEffect(() => {
    setUnauthorizedHandler(() => setGate((g) => (g.kind === 'app' ? { kind: 'login', notice: 'expired' } : g)));
    return () => setUnauthorizedHandler(null);
  }, []);

  const signOut = useCallback(() => {
    logout()
      .then(() => {
        window.history.replaceState(null, '', window.location.pathname);
        setGate({ kind: 'login', notice: 'signedOut' });
      })
      .catch(() => showToast('Couldn’t sign out. Check the connection and try again.', { tone: 'error' }));
  }, [showToast]);

  if (gate.kind === 'checking' || gate.kind === 'unreachable') {
    return <BootScreen failed={gate.kind === 'unreachable'} onRetry={() => setAttempt((n) => n + 1)} />;
  }
  if (gate.kind === 'login') {
    return (
      <Login
        notice={gate.notice}
        theme={theme}
        onCycleTheme={cycleTheme}
        onSignedIn={() => setGate({ kind: 'app', authRequired: true })}
      />
    );
  }
  return <AppContent onSignOut={gate.authRequired ? signOut : undefined} />;
}

function AppContent({ onSignOut }: { onSignOut?: () => void }) {
  const showToast = useToast();
  const [{ path, filters, gameId }, setRoute] = useState(readUrl);
  const { mode: theme, set: setTheme } = useTheme();
  const { mode: motion, set: setMotion } = useMotionSetting();
  const [list, setList] = useState<ListState>({ kind: 'loading' });
  const [reloadKey, setReloadKey] = useState(0);
  const [metadataEnabled, setMetadataEnabled] = useState(false);
  // ADR-15: "Add from photo" exists only while GET /api/import/status says enabled.
  const [importEnabled, setImportEnabled] = useState(false);
  const [photoOpen, setPhotoOpen] = useState(false);
  const [adding, setAdding] = useState<{ tab?: 'search' | 'manual'; query?: string } | null>(null);
  const openAdd = (tab?: 'search' | 'manual', query?: string) => setAdding({ tab, query });
  // Set when a background request finds the server gone; cleared by the next successful load.
  const [offline, setOffline] = useState(false);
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

  // ADR-14: fetched once per page load; a failure shows nothing (no version, no toast).
  const [versionInfo, setVersionInfo] = useState<VersionInfo | null>(null);
  const [dismissed, setDismissed] = useState<string | null>(readDismissed);
  useEffect(() => {
    let live = true;
    getVersion()
      .then((v) => live && setVersionInfo(v))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);
  const updateBadge = selectUpdateBadge(versionInfo, dismissed);

  // Read when the app loads, and again when the window regains focus (at most once a minute).
  useEffect(() => {
    let last = 0;
    let live = true;
    const read = () => {
      last = Date.now();
      getImportStatus()
        .then((r) => live && setImportEnabled(r.enabled === true))
        .catch(() => live && setImportEnabled(false));
    };
    read();
    const onFocus = () => {
      if (Date.now() - last >= 60_000) read();
    };
    window.addEventListener('focus', onFocus);
    return () => {
      live = false;
      window.removeEventListener('focus', onFocus);
    };
  }, []);

  useEffect(() => {
    getHealth()
      .then((h) => setMetadataEnabled(h.metadataEnabled))
      .catch(() => setMetadataEnabled(false));
  }, []);

  useEffect(() => {
    const ctl = new AbortController();
    listGames(DEFAULT_FILTERS, ctl.signal)
      .then((r) => {
        setAllGames(r.items);
        setAllLoaded(true);
        setAllError(null);
        setOffline(false);
      })
      .catch((e: unknown) => {
        if (ctl.signal.aborted) return;
        setAllError(e instanceof Error ? e.message : 'Failed to load');
        setOffline(e instanceof ApiError && e.status === 0);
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
        if (!ctl.signal.aborted)
          setList({ kind: 'error', message: e instanceof Error ? e.message : 'Failed to load', offline: e instanceof ApiError && e.status === 0 });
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
      ? selectNowPlaying(list.items)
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
        onTheme={setTheme}
        motion={motion}
        onMotion={setMotion}
        onAdd={() => openAdd()}
        onAddPhoto={importEnabled ? () => setPhotoOpen(true) : undefined}
        onSignOut={onSignOut}
        version={versionInfo?.version ?? null}
        badge={updateBadge}
        onDismissUpdate={() => {
          if (!updateBadge) return;
          writeDismissed(updateBadge.latest);
          setDismissed(updateBadge.latest);
        }}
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
          {list.kind === 'loading' && <SkeletonGrid label="Loading your collection" />}
          {list.kind === 'error' &&
            (list.offline ? (
              <ServerBanner onRetry={reload} />
            ) : (
              <Banner icon="alert" warn role="alert">
                <b>Couldn’t load your games.</b> {list.message}.{' '}
                <button type="button" className="btn btn-sm banner-btn" onClick={reload}>
                  Try again
                </button>
              </Banner>
            ))}
          {list.kind === 'ready' && offline && <ServerBanner onRetry={reload} />}
          {list.kind === 'ready' && list.items.length === 0 && (
            isFiltered ? (
              <EmptyState
                art="search"
                title={
                  filters.q
                    ? `No games match “${filters.q}”${filters.platform ? ` on ${filters.platform}` : ''}`
                    : 'No games match these filters'
                }
                actions={
                  <>
                    <button type="button" className="btn" onClick={() => updateFilters(CLEAR_ALL)}>
                      Clear filters
                    </button>
                    {filters.q && (
                      <button type="button" className="btn btn-ghost" onClick={() => openAdd(undefined, filters.q)}>
                        <Icon name="plus" className="icon-sm" />
                        Add “{filters.q}”
                      </button>
                    )}
                  </>
                }
              >
                Try another spelling, or remove a filter.
              </EmptyState>
            ) : (
              <EmptyState
                art="shelf"
                title="Your shelf is empty"
                actions={
                  <>
                    {metadataEnabled && (
                      <button type="button" className="btn btn-primary" onClick={() => openAdd('search')}>
                        <Icon name="search" className="icon-sm" />
                        Search RAWG
                      </button>
                    )}
                    <button type="button" className={metadataEnabled ? 'btn' : 'btn btn-primary'} onClick={() => openAdd('manual')}>
                      Add manually
                    </button>
                  </>
                }
              >
                Add your first game. {metadataEnabled ? 'Search RAWG to get the cover and details automatically, or type it in yourself.' : 'Type in its title and platform.'}
              </EmptyState>
            )
          )}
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
              <div className="tools wl-tools">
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
                <button type="button" className="btn btn-primary" onClick={() => openAdd()}>
                  <Icon name="plus" className="icon-sm" />
                  Add to wishlist
                </button>
              </div>
            </div>
            {!allLoaded && !allError && <SkeletonGrid label="Loading your wishlist" count={6} />}
            {!allLoaded && allError &&
              (offline ? (
                <ServerBanner onRetry={reload} />
              ) : (
                <Banner icon="alert" warn role="alert">
                  <b>Couldn’t load your wishlist.</b> {allError}.{' '}
                  <button type="button" className="btn btn-sm banner-btn" onClick={reload}>
                    Try again
                  </button>
                </Banner>
              ))}
            {allLoaded && offline && <ServerBanner onRetry={reload} />}
            {allLoaded && shownWishlist.length === 0 &&
              (wishlistGames.length === 0 ? (
                <EmptyState
                  art="heart"
                  title="Nothing on your wishlist"
                  actions={
                    <button type="button" className="btn btn-primary" onClick={() => openAdd()}>
                      <Icon name="plus" className="icon-sm" />
                      Add to wishlist
                    </button>
                  }
                >
                  Keep track of games you want to buy. When you get one, move it to your collection in one tap.
                </EmptyState>
              ) : (
                <EmptyState
                  art="search"
                  title="No wishlist games match"
                  actions={
                    <button type="button" className="btn" onClick={() => updateFilters({ q: '' })}>
                      Clear search
                    </button>
                  }
                >
                  Try another search, or clear it to show all wishlist games.
                </EmptyState>
              ))}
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
            {!allLoaded && !allError && <SkeletonGrid label="Loading your statistics" count={4} />}
            {!allLoaded && allError &&
              (offline ? (
                <ServerBanner onRetry={reload} />
              ) : (
                <Banner icon="alert" warn role="alert">
                  <b>Couldn’t load your games.</b> {allError}.{' '}
                  <button type="button" className="btn btn-sm banner-btn" onClick={reload}>
                    Try again
                  </button>
                </Banner>
              ))}
            {allLoaded && <Statistics games={allGames} onGoCollection={() => navigate('/')} />}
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
        {photoOpen && (
          <PhotoImport
            games={allGames}
            onClose={() => setPhotoOpen(false)}
            onFinished={(n) => {
              setPhotoOpen(false);
              showToast(`Added ${n} ${n === 1 ? 'game' : 'games'}`);
              reload();
            }}
            onViewCollection={() => navigate('/')}
          />
        )}
        {adding && (
          <AddGame
            metadataEnabled={metadataEnabled}
            initialTab={adding.tab}
            initialQuery={adding.query}
            games={allGames}
            initialStatus={path === '/wishlist' ? 'wishlist' : 'owned'}
            onClose={() => setAdding(null)}
            onCreated={(g) => {
              setAdding(null);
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
