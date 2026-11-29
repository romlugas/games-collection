import { useCallback, useEffect, useState } from 'react';
import { getHealth, getPlatforms, listGames, updateGame } from './api';
import { AddGame } from './components/AddGame';
import { Collection } from './components/Collection';
import { GameDetail } from './components/GameDetail';
import { NowPlaying } from './components/NowPlaying';
import { Shell } from './components/Shell';
import { ToastProvider, useToast } from './components/Toast';
import { Toolbar } from './components/Toolbar';
import { STATUS_LABELS, type Filters, type Game, type SortField, type Status } from './types';
import { useTheme } from './theme';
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

  // The view (grid/list) only changes how the list is drawn, so it must not trigger a refetch.
  const queryKey = JSON.stringify({ ...filters, view: undefined });

  useEffect(() => {
    if (path !== '/') return;
    const ctl = new AbortController();
    setList((prev) => (prev.kind === 'ready' ? prev : { kind: 'loading' }));
    listGames(filters, ctl.signal)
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
    else updateFilters({ sort: field, order: field === 'rating' || field === 'releaseDate' || field === 'createdAt' ? 'desc' : 'asc' });
  };

  const finishNowPlaying = (game: Game) =>
    changeStatus(game, 'completed', () => {
      // Keep keyboard focus inside the page: the card the button was on is about to disappear.
      const next = document.getElementById('np-h');
      (next ?? document.getElementById('main'))?.focus({ preventScroll: true });
    });

  const isFiltered = Boolean(filters.q || filters.platform || filters.status.length || filters.genre.length || filters.minRating != null);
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
      >
        {path === '/' && (
          <>
          <div className="coll-head">
            <h1>Collection</h1>
            {list.kind === 'ready' && (
              <p className="muted">
                {list.total} {list.total === 1 ? 'game' : 'games'}
              </p>
            )}
          </div>
          <div className="legacy">
            <Toolbar filters={filters} platforms={platforms} onChange={updateFilters} />
          </div>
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
        {path === '/wishlist' && <Placeholder title="Wishlist" text="The wishlist page arrives in a later ticket." />}
        {path === '/stats' && <Placeholder title="Statistics" text="The statistics page arrives in a later ticket." />}
        {path === null && (
          <Placeholder title="Page not found" text="That address does not exist. Use the navigation to get back." />
        )}
      </Shell>

      <div className="legacy">
        {adding && (
          <AddGame
            metadataEnabled={metadataEnabled}
            platforms={platforms}
            onClose={() => setAdding(false)}
            onCreated={(g) => {
              setAdding(false);
              showToast(`Added “${g.title}”`);
              reload();
            }}
          />
        )}
        {gameId != null && (
          <GameDetail
            key={gameId}
            id={gameId}
            initial={selected}
            metadataEnabled={metadataEnabled}
            platforms={platforms}
            onClose={() => openGame(null)}
            onChanged={() => reload()}
            onDeleted={(id) => {
              openGame(null);
              const title = list.kind === 'ready' ? list.items.find((g) => g.id === id)?.title : undefined;
              showToast(title ? `Deleted “${title}”` : 'Game deleted');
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
