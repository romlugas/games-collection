import { selectNowPlaying } from './nowPlaying';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ApiError, createConsole, deleteConsole, deleteGame, getHealth, getConsoleModels, getImportStatus, getVersion, listConsoles, listGames, logout, updateConsole, updateGame } from './api';
import { AddGame } from './components/AddGame';
import { Collection } from './components/Collection';
import { ConfirmDelete } from './components/ConfirmDelete';
import { GameDetail } from './components/GameDetail';
import { NowPlaying } from './components/NowPlaying';
import { useAccess } from './offline/access';
import { DeviceProvider, useLocalCopy } from './offline/device';
import { offlineGames } from './offline/filter';
import { BootScreen, Login } from './components/Login';
import type { Library as SteamLibrary } from './steam';
import { VirtualCollection } from './components/VirtualCollection';
import { SettingsPage } from './components/Settings';
import { Shell } from './components/Shell';
import { Banner, EmptyState, ServerBanner, SkeletonGrid } from './components/States';
import { Statistics } from './components/Statistics';
import { StatisticsPage } from './components/StatisticsPage';
import { Wishlist, WishlistConsoles, WishlistTabs } from './components/Wishlist';
import { ConsoleDetail } from './components/ConsoleDetail';
import { ConsoleDialog, type ConsoleDialogProps } from './components/ConsoleDialog';
import { ConsoleGrid, ConsoleSummary, SortConsoles } from './components/Consoles';
import { ModelMatchBanner, ModelMatchReview, useModelSuggestions } from './components/ModelMatch';
import { consoleName, filterConsoles, modelOrder, navCounts, owned as ownedOf, sortConsoles, wished as wishedOf, type ConsoleSort } from './consoleModel';
import { ToastProvider, useToast } from './components/Toast';
import { ActiveFilters } from './components/ActiveFilters';
import { FilterSheet } from './components/FilterSheet';
import { FilterBar } from './components/FilterBar';
import { Icon } from './icons';
import { readDismissed, selectUpdateBadge, writeDismissed } from './updateModel';
import type { Console, ConsoleInput, ModelPlatform, VersionInfo } from './types';
import { activeFilterCount, CLEAR_ALL, computeFacets, defaultOrder, isFiltered as hasFilters } from './filterModel';
import { STATUS_LABELS, type Ownership, type Progress, type Filters, type Game, type SortField } from './types';
import { useTheme } from './theme';
import { useMotionSetting } from './useMotion';
import { useDetailTransition } from './useDetailTransition';
import {
  filterWishlist,
  sortWishlist,
  hashForTab,
  tabFromHash,
  WISHLIST_SORTS,
  type Availability,
  type WishlistTab,
  type WishlistSort,
} from './wishlistModel';
import { buildUrl, DEFAULT_FILTERS, readUrl, storeView, withoutRetiredParams, type RoutePath } from './url';

type ListState =
  | { kind: 'loading' }
  | { kind: 'error'; message: string; offline: boolean }
  | { kind: 'ready'; items: Game[]; total: number };

export default function App() {
  return (
    <ToastProvider>
      <AuthGate />
    </ToastProvider>
  );
}

/** ADR-5: ask /api/session first; show the login screen when a password is set and there is no session. */
function AuthGate() {
  const appearance = useTheme();
  const showToast = useToast();
  const clearError = useCallback(() => showToast('Couldn’t remove the offline copy. Clear site data on this device.', { tone: 'error' }), [showToast]);
  const { gate, enter, lock, checkSession } = useAccess(clearError);
  const retry = useCallback(() => {
    enter({ kind: 'checking' });
    void checkSession();
  }, [enter, checkSession]);

  const [leaving, setLeaving] = useState(false);
  const signOut = useCallback(() => {
    setLeaving(true);
    logout()
      .then(() => {
        window.history.replaceState(null, '', window.location.pathname);
        lock('signedOut');
      })
      .catch(() => showToast('Couldn’t sign out. Check the connection and try again.', { tone: 'error' }))
      .finally(() => setLeaving(false));
  }, [showToast, lock]);

  if (gate.kind === 'checking' || gate.kind === 'unreachable') {
    return <BootScreen failed={gate.kind === 'unreachable'} onRetry={retry} />;
  }
  if (gate.kind === 'login') {
    return (
      <Login
        notice={gate.notice}
        theme={appearance.mode}
        onCycleTheme={appearance.cycle}
        onSignedIn={() => enter({ kind: 'app', authRequired: true })}
      />
    );
  }
  return (
    <DeviceProvider key={gate.local ? 'local' : 'server'} local={gate.local} retry={retry}>
      <AppContent appearance={appearance} leaving={leaving} onSignOut={gate.authRequired ? signOut : undefined} />
    </DeviceProvider>
  );
}

function AppContent({ onSignOut, leaving, appearance }: {
  onSignOut?: () => void;
  leaving: boolean;
  appearance: ReturnType<typeof useTheme>;
}) {
  const showToast = useToast();
  const copy = useLocalCopy();
  const [{ path, filters, gameId, consoleId, virtualStats = false }, setRoute] = useState(readUrl);
  const { mode: theme, set: setTheme, cycle: cycleTheme } = appearance;
  const { mode: motion, set: setMotion } = useMotionSetting();
  // Keep the last Steam shelf across section changes, scoped to this signed-in session.
  const [steamLibrary, setSteamLibrary] = useState<SteamLibrary | undefined>(copy?.library);
  const [list, setList] = useState<ListState>({ kind: 'loading' });
  const [reloadKey, setReloadKey] = useState(0);
  const [metadataEnabled, setMetadataEnabled] = useState(false);
  // ADR-19: every IGDB action is hidden unless /api/health says credentials are in force.
  const [igdbEnabled, setIgdbEnabled] = useState(false);
  // ADR-15: "Add from photo" exists only while GET /api/import/status says enabled.
  const [importEnabled, setImportEnabled] = useState(false);
  // The tab set is decided when the dialog opens: importEnabled is captured here, not read later.
  const [adding, setAdding] = useState<{ tab?: 'photo' | 'search' | 'manual'; query?: string; photo: boolean } | null>(null);
  // The Wishlist page starts on Search RAWG: the photo import adds games you own.
  const openAdd = (tab?: 'photo' | 'search' | 'manual', query?: string) =>
    setAdding({ tab: tab ?? (path === '/wishlist' ? 'search' : undefined), query, photo: path !== '/wishlist' && importEnabled });
  // Set when a background request finds the server gone; cleared by the next successful load.
  const [offline, setOffline] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  // The whole collection, unfiltered: the source of the counts next to every filter option.
  const [allGames, setAllGames] = useState<Game[]>(copy?.games ?? []);
  const [allLoaded, setAllLoaded] = useState(!!copy);
  const [allError, setAllError] = useState<string | null>(null);
  const [wlShow, setWlShow] = useState<Availability>('all');
  const [wlSort, setWlSort] = useState<WishlistSort>('createdAt');
  // ADR-16: consoles. The whole list (owned and wished); every console screen reads from it.
  const [consoles, setConsoles] = useState<Console[]>(copy?.consoles ?? []);
  const [consolesLoaded, setConsolesLoaded] = useState(!!copy);
  const [consolesError, setConsolesError] = useState<string | null>(null);
  const [consoleSort, setConsoleSort] = useState<ConsoleSort>('platform');
  // ADR-20: the model catalogue is static reference data, fetched once. Without it the dialog keeps the stored model.
  const [catalogue, setCatalogue] = useState<ModelPlatform[] | null>(copy?.catalogue ?? null);
  const [matchOpen, setMatchOpen] = useState(false);
  const [wlTab, setWlTab] = useState<WishlistTab>(() => tabFromHash(window.location.hash));
  const [consoleDialog, setConsoleDialog] = useState<Omit<ConsoleDialogProps, 'countGames' | 'catalogue' | 'onClose' | 'onSaved' | 'onDelete'> | null>(null);
  const [consoleRemoving, setConsoleRemoving] = useState<Console | null>(null);
  const [consoleRemoveBusy, setConsoleRemoveBusy] = useState(false);
  const [consoleRemoveError, setConsoleRemoveError] = useState<string | null>(null);
  const [removing, setRemoving] = useState<Game | null>(null);
  const [removeBusy, setRemoveBusy] = useState(false);
  const [removeError, setRemoveError] = useState<string | null>(null);

  const reload = useCallback(() => setReloadKey((k) => k + 1), []);

  useEffect(() => {
    window.addEventListener('atlas:refresh', reload);
    window.addEventListener('atlas:reload', reload);
    return () => {
      window.removeEventListener('atlas:refresh', reload);
      window.removeEventListener('atlas:reload', reload);
    };
  }, [reload]);

  // A bookmark from an older version may carry a retired parameter: drop it from the address bar.
  useEffect(() => {
    const url = withoutRetiredParams(window.location);
    if (url) window.history.replaceState(window.history.state, '', url);
  }, []);

  const { prepare: prepareGame, forget: forgetGame } = useDetailTransition('game', path, gameId);
  const { prepare: prepareConsole, forget: forgetConsole } = useDetailTransition('console', path, consoleId);

  // Back/forward navigation restores filters and the open detail.
  useEffect(() => {
    const onPop = (event: PopStateEvent) => {
      const next = readUrl();
      if (next.path === path && next.gameId !== gameId) prepareGame(next.gameId, event.state?.fromNowPlaying === true);
      if (next.path === path && next.consoleId !== consoleId) prepareConsole(next.consoleId);
      setRoute(next);
      setWlTab(tabFromHash(window.location.hash));
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [path, gameId, consoleId, prepareGame, prepareConsole]);

  const updateFilters = useCallback((patch: Partial<Filters>) => {
    if (patch.view) storeView(patch.view, path === '/virtual');
    setRoute((r) => {
      const next = { ...r, filters: { ...r.filters, ...patch } };
      if (next.filters.q === r.filters.q && Object.keys(patch).length === 1 && 'q' in patch) return r;
      window.history.replaceState(window.history.state, '', buildUrl(window.location.pathname, next.filters, next.gameId, next.consoleId) + window.location.hash);
      return next;
    });
  }, [path]);

  const openGame = (id: number | null, playing = false, store?: string) => {
    if (id == null && path === '/virtual' && window.history.state?.returnToShelf) {
      window.history.back();
      return;
    }
    prepareGame(id, playing);
    setRoute((r) => {
      const next = { ...r, gameId: id, filters: store ? { ...r.filters, store } : r.filters };
      const url = buildUrl(window.location.pathname, next.filters, id, next.consoleId);
      if (id != null && r.gameId == null) {
        const returnToShelf = path === '/virtual' && (store || window.history.state?.fromReport);
        const state = returnToShelf ? { returnToShelf: true, fromNowPlaying: playing } : playing ? { fromNowPlaying: true } : null;
        window.history.pushState(state, '', url);
      } else window.history.replaceState(null, '', url);
      return next;
    });
  };

  const openConsole = (id: number | null) => {
    prepareConsole(id);
    setRoute((r) => {
      const next = { ...r, consoleId: id };
      const url = buildUrl(window.location.pathname, next.filters, next.gameId, id) + window.location.hash;
      if (id != null && r.consoleId == null) window.history.pushState(null, '', url);
      else window.history.replaceState(null, '', url);
      return next;
    });
  };

  // Section change: new history entry, clean query string, focus moves to the new page.
  const goTo = useCallback((url: string) => {
    const fromReport = window.location.pathname === '/stats' && url.startsWith('/virtual?');
    window.history.pushState(fromReport ? { fromReport: true } : null, '', url);
    setRoute(readUrl());
    setWlTab(tabFromHash(window.location.hash));
    window.scrollTo(0, 0);
    document.getElementById('main')?.focus({ preventScroll: true });
  }, []);
  const navigate = useCallback((to: RoutePath) => goTo(buildUrl(to, DEFAULT_FILTERS, null)), [goTo]);
  /** The Collection filtered on one platform (the existing `?platform=` filter). */
  const showGames = useCallback((platform: string) => goTo(buildUrl('/', { ...DEFAULT_FILTERS, platform }, null)), [goTo]);
  const showConsole = useCallback((c: Console) => goTo(buildUrl('/consoles', DEFAULT_FILTERS, null, c.id)), [goTo]);
  const showGame = useCallback((g: Game) => goTo(buildUrl('/', DEFAULT_FILTERS, g.id)), [goTo]);
  const changeTab = (t: WishlistTab) => {
    setWlTab(t);
    window.history.replaceState(null, '', window.location.pathname + window.location.search + hashForTab(t));
  };

  // ADR-14: fetched once per page load; a failure shows nothing (no version, no toast).
  const [versionInfo, setVersionInfo] = useState<VersionInfo | null>(null);
  const [dismissed, setDismissed] = useState<string | null>(readDismissed);
  useEffect(() => {
    if (copy) return;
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
    if (copy) return;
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

  // `fallback`: what a settings card just learnt, used if the health read fails.
  const readHealth = useCallback((fallback: { metadata?: boolean; igdb?: boolean } = {}) => {
    getHealth()
      .then((h) => {
        setMetadataEnabled(h.metadataEnabled);
        setIgdbEnabled(h.igdbEnabled === true);
      })
      .catch(() => {
        if (fallback.metadata !== undefined) setMetadataEnabled(fallback.metadata);
        if (fallback.igdb !== undefined) setIgdbEnabled(fallback.igdb);
      });
  }, []);
  useEffect(() => { if (!copy) readHealth(); }, [copy, readHealth]);

  useEffect(() => {
    if (copy) return;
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
  }, [reloadKey, copy]);

  useEffect(() => {
    if (copy) return;
    const ctl = new AbortController();
    listConsoles(ctl.signal)
      .then((r) => {
        setConsoles(r.items);
        setConsolesLoaded(true);
        setConsolesError(null);
      })
      .catch((e: unknown) => {
        if (ctl.signal.aborted) return;
        setConsolesError(e instanceof Error ? e.message : 'Failed to load');
      });
    return () => ctl.abort();
  }, [reloadKey, copy]);

  useEffect(() => {
    if (copy) return;
    const ctl = new AbortController();
    getConsoleModels(ctl.signal)
      .then((r) => setCatalogue((prev) => prev ?? r.platforms))
      .catch(() => undefined);
    return () => ctl.abort();
  }, [reloadKey, copy]);

  const applyConsole = useCallback((c: Console) => setConsoles((prev) => prev.map((x) => (x.id === c.id ? c : x))), []);

  const patchConsole = useCallback(
    async (c: Console, patch: ConsoleInput) => {
      try {
        applyConsole(await updateConsole(c.id, patch));
        reload();
        return true;
      } catch (e) {
        showToast(`Couldn’t update “${consoleName(c)}”: ${e instanceof Error ? e.message : 'request failed'}`, { tone: 'error' });
        return false;
      }
    },
    [applyConsole, reload, showToast],
  );

  /** Move a console between Collection (owned) and Wishlist. Nothing is deleted by a status switch, so Undo is the reverse PATCH. */
  const moveConsole = useCallback(
    async (c: Console, status: Console['status'], after?: () => void) => {
      const previous = c.status;
      const name = consoleName(c);
      try {
        applyConsole(await updateConsole(c.id, { status }));
      } catch (e) {
        showToast(`Couldn’t update “${name}”: ${e instanceof Error ? e.message : 'request failed'}`, { tone: 'error' });
        return;
      }
      reload();
      after?.();
      const undo = {
        label: 'Undo',
        onClick: () => {
          updateConsole(c.id, { status: previous })
            .then((x) => {
              applyConsole(x);
              reload();
            })
            .catch(() => showToast(`Couldn’t undo the change to “${name}”`, { tone: 'error' }));
        },
      };
      showToast(
        status === 'owned' ? `${name} moved to Consoles` : `${name} moved to the wishlist`,
        {
          actions:
            status === 'owned'
              ? [{ label: 'Add details', onClick: () => setConsoleDialog({ console: { ...c, status: 'owned' }, focusPurchase: true }) }, undo]
              : [undo],
        },
      );
    },
    [applyConsole, reload, showToast],
  );

  const confirmRemoveConsole = async () => {
    if (!consoleRemoving) return;
    const c = consoleRemoving;
    setConsoleRemoveBusy(true);
    setConsoleRemoveError(null);
    try {
      await deleteConsole(c.id);
    } catch (e) {
      setConsoleRemoveError(e instanceof Error ? e.message : 'Could not delete the console');
      setConsoleRemoveBusy(false);
      return;
    }
    setConsoleRemoving(null);
    setConsoleDialog(null);
    setConsoleRemoveBusy(false);
    setConsoles((prev) => prev.filter((x) => x.id !== c.id));
    if (consoleId === c.id) {
      forgetConsole();
      openConsole(null);
    }
    reload();
    document.getElementById(path === '/wishlist' ? 'wl-h' : 'co-h')?.focus({ preventScroll: true });
    showToast(`Deleted “${consoleName(c)}”`, {
      action: {
        label: 'Undo',
        onClick: () => {
          // The logo file went with the console (ADR-19): the restored one gets its tile back.
          const { id: _id, gameCount: _g, imageUrl: _i, imageSource: _s, createdAt: _c, updatedAt: _u, ...fields } = c;
          createConsole(fields)
            .then(() => reload())
            .catch(() => showToast(`Couldn’t restore “${consoleName(c)}”`, { tone: 'error' }));
        },
      },
    });
  };

  // ADR-20: the one-time "Match models" suggestions, looked up while the Consoles page is open.
  const matches = useModelSuggestions(!copy && path === '/consoles' && consolesLoaded, consoles);
  const matchBanner = matches.visible && (
    <ModelMatchBanner count={matches.suggestions.length} onReview={() => setMatchOpen(true)} onNotNow={matches.notNow} onHide={matches.hide} />
  );

  const gamesByPlatform = useCallback(
    (platform: string) => allGames.filter((g) => g.platform === platform && g.status !== 'wishlist').length,
    [allGames],
  );

  // ADR-11: the Collection page covers all owned games; wishlist games have their own page.
  const collectionGames = useMemo(() => allGames.filter((g) => g.status !== 'wishlist'), [allGames]);
  const wishlistGames = useMemo(() => allGames.filter((g) => g.status === 'wishlist'), [allGames]);
  const facets = useMemo(() => computeFacets(allGames), [allGames]);

  // The view (grid/list) only changes how the list is drawn, so it must not trigger a refetch.
  const queryKey = JSON.stringify({ ...filters, view: undefined });

  useEffect(() => {
    if (path !== '/') return;
    if (copy) {
      const items = offlineGames(copy.games, filters);
      setList({ kind: 'ready', items, total: items.length });
      return;
    }
    const ctl = new AbortController();
    setRefreshing(true);
    setList((prev) => (prev.kind === 'ready' ? prev : { kind: 'loading' }));
    listGames(filters, ctl.signal, 'owned')
      .then((r) => {
        if (!ctl.signal.aborted) setList({ kind: 'ready', items: r.items, total: r.total });
      })
      .catch((e: unknown) => {
        if (!ctl.signal.aborted)
          setList({ kind: 'error', message: e instanceof Error ? e.message : 'Failed to load', offline: e instanceof ApiError && e.status === 0 });
      })
      .finally(() => { if (!ctl.signal.aborted) setRefreshing(false); });
    return () => ctl.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, queryKey, reloadKey, copy]);

  /** Replace one game in the loaded list with the server's copy, so the UI updates before the refetch. */
  const applyUpdated = useCallback((g: Game) => {
    setList((prev) => (prev.kind === 'ready' ? { ...prev, items: prev.items.map((x) => (x.id === g.id ? g : x)) } : prev));
    setAllGames((prev) => prev.map((x) => (x.id === g.id ? g : x)));
  }, []);

  const changeStatus = useCallback(
    async (game: Game, status: Ownership | Progress, after?: () => void) => {
      const move = status === 'owned' || status === 'wishlist';
      const previous = move ? { status: game.status, progress: game.progress } : { progress: game.progress };
      try {
        applyUpdated(await updateGame(game.id, move ? { status } : { progress: status }));
      } catch (e) {
        showToast(`Couldn’t update “${game.title}”: ${e instanceof Error ? e.message : 'request failed'}`, { tone: 'error' });
        return;
      }
      reload();
      after?.();
      showToast(
        move
          ? `“${game.title}” moved to ${status === 'owned' ? 'your collection' : 'the wishlist'}`
          : `“${game.title}” marked as ${STATUS_LABELS[status].toLowerCase()}`,
        {
          action: {
            label: 'Undo',
            onClick: () => {
              updateGame(game.id, previous)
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
  const wishedConsoles = wishedOf(consoles);
  const shownWishedConsoles = filterConsoles(sortConsoles(wishedConsoles, 'createdAt'), filters.q);

  const isFiltered = hasFilters(filters);
  const activeCount = activeFilterCount(filters);
  const nowPlaying =
    list.kind === 'ready'
      ? selectNowPlaying(list.items)
      : [];
  const selected = list.kind === 'ready' ? list.items.find((g) => g.id === gameId) : undefined;

  return (
    <>
      <Shell
        path={path}
        detailOpen={gameId != null || consoleId != null}
        hideAdd={!!copy || gameId != null || path === '/virtual' || virtualStats}
        q={filters.q}
        theme={theme}
        onCycleTheme={cycleTheme}
        onSearch={(q) => updateFilters({ q })}
        onSubmitSearch={path === '/stats' || path === '/settings' || gameId != null || consoleId != null || path == null
          ? (q) => goTo(buildUrl(path === '/virtual' || virtualStats ? '/virtual' : '/', { ...DEFAULT_FILTERS, q, store: filters.store }, null))
          : undefined}
        onNavigate={navigate}
        onAdd={(kind) => (kind === 'game' ? openAdd() : setConsoleDialog(path === '/wishlist' ? { status: 'wishlist' } : {}))}
        searchNoun={path === '/consoles' || (path === '/wishlist' && wlTab === 'consoles') ? 'consoles' : 'games'}
        counts={allLoaded && consolesLoaded ? navCounts(allGames, consoles) : null}
        leaving={leaving}
        version={versionInfo?.version ?? null}
        badge={updateBadge}
        onDismissUpdate={() => {
          if (!updateBadge) return;
          writeDismissed(updateBadge.latest);
          setDismissed(updateBadge.latest);
        }}
      >
        {(path === '/' || path === '/wishlist') && gameId != null && (
          <GameDetail
            key={gameId}
            id={gameId}
            backLabel={path === '/wishlist' ? 'Back to wishlist' : 'Back to collection'}
            initial={selected ?? allGames.find((g) => g.id === gameId)}
            metadataEnabled={metadataEnabled}
            igdbEnabled={igdbEnabled}
            games={allGames}
            consoles={consoles}
            consolesLoaded={consolesLoaded}
            catalogue={catalogue}
            onOpenConsole={showConsole}
            onAddConsole={(platform) => setConsoleDialog({ platform })}
            onClose={() => openGame(null)}
            onChanged={reload}
            onDeleted={(game) => {
              forgetGame();
              openGame(null);
              showToast(`Deleted “${game.title}”`);
              reload();
              document.getElementById('main')?.focus({ preventScroll: true });
            }}
          />
        )}
        {path === '/' && gameId == null && (
          <div className="library" aria-busy={refreshing}>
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
            </div>
            {!isFiltered && list.kind === 'ready' && (
              <NowPlaying games={nowPlaying} onOpen={(g) => openGame(g.id, true)} onDone={finishNowPlaying} />
            )}
            <FilterBar
              filters={filters}
              facets={facets}
              total={collectionGames.length}
              activeCount={activeCount}
              onChange={updateFilters}
              onOpenSheet={() => setSheetOpen(true)}
            />
            <ActiveFilters filters={filters} onChange={updateFilters} />
            {list.kind === 'loading' && <SkeletonGrid label="Loading your collection" view={filters.view} />}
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
                      {!copy && filters.q && (
                        <button type="button" className="btn btn-ghost" onClick={() => openAdd('search', filters.q)}>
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
                    copy ? null : importEnabled ? (
                      <button type="button" className="btn btn-primary" onClick={() => openAdd()}>
                        <Icon name="plus" className="icon-sm" />
                        Add your first game
                      </button>
                    ) : (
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
                    )
                  }
                >
                  {copy ? 'Reconnect to add games.' : metadataEnabled ? 'Search RAWG to get the cover and details automatically, or type it in yourself.' : 'Add your first game. Type in its title and platform.'}
                </EmptyState>
              )
            )}
            {list.kind === 'ready' && list.items.length > 0 && (
              <>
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
          </div>
        )}
        {(path === '/consoles' || path === '/wishlist') && consoleId != null && (
          <ConsoleDetail
            key={consoleId}
            console={consoles.find((c) => c.id === consoleId)}
            consoles={consoles}
            catalogue={catalogue}
            onAddAnother={(c) => setConsoleDialog({ another: c })}
            onOpenConsole={(c) => openConsole(c.id)}
            loaded={consolesLoaded}
            error={consolesError}
            games={allGames}
            backLabel={path === '/wishlist' ? 'Back to wishlist' : 'Back to consoles'}
            onClose={() => openConsole(null)}
            onEdit={(c) => setConsoleDialog({ console: c })}
            onDelete={(c) => {
              setConsoleRemoveError(null);
              setConsoleRemoving(c);
            }}
            onPatch={patchConsole}
            onOpenGame={showGame}
            onShowGames={showGames}
            onAddGame={() => openAdd()}
            onRetry={reload}
            igdbEnabled={igdbEnabled}
            onImageChanged={(c) => {
              applyConsole(c);
              reload();
            }}
          />
        )}
        {path === '/consoles' && consoleId == null && (() => {
          const mine = ownedOf(consoles);
          const shown = filterConsoles(sortConsoles(mine, consoleSort, modelOrder(catalogue)), filters.q);
          const wishCount = wishedOf(consoles).length;
          return (
            <div className="hardware">
              <div className="page-head">
                <div>
                  <h1 id="co-h" tabIndex={-1}>Consoles</h1>
                  <p className="sub" aria-live="polite" aria-atomic="true">
                    {consolesLoaded && (
                      <>
                        {filters.q ? `${shown.length} of ${mine.length} ${mine.length === 1 ? 'console matches' : 'consoles match'}` : `${mine.length} ${mine.length === 1 ? 'console' : 'consoles'} you own`}
                        {' · '}
                        {wishCount} {wishCount === 1 ? 'console' : 'consoles'} on the{' '}
                        <a
                          href="/wishlist#consoles"
                          onClick={(e) => {
                            if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
                            e.preventDefault();
                            goTo('/wishlist#consoles');
                          }}
                        >
                          wishlist
                        </a>
                      </>
                    )}
                  </p>
                </div>
                <div className="tools">
                  <SortConsoles sort={consoleSort} onChange={setConsoleSort} />
                </div>
              </div>
              {!consolesLoaded && !consolesError && <SkeletonGrid label="Loading your consoles" count={4} />}
              {!consolesLoaded && consolesError &&
                (offline ? (
                  <ServerBanner onRetry={reload} />
                ) : (
                  <Banner icon="alert" warn role="alert">
                    <b>Couldn’t load your consoles.</b> {consolesError}.{' '}
                    <button type="button" className="btn btn-sm banner-btn" onClick={reload}>Try again</button>
                  </Banner>
                ))}
              {consolesLoaded && offline && <ServerBanner onRetry={reload} />}
              {consolesLoaded && mine.length > 0 && <ConsoleSummary owned={mine} />}
              {consolesLoaded && matchBanner}
              {consolesLoaded && mine.length === 0 && (
                <EmptyState
                  art="console"
                  title="No consoles yet"
                  actions={
                    !copy && <button type="button" className="btn btn-primary" onClick={() => setConsoleDialog({})}>
                      <Icon name="plus" className="icon-sm" />
                      Add console
                    </button>
                  }
                >
                  Keep the consoles you own, with what you paid and what they are worth. Your games with the same platform show up on each one automatically.
                </EmptyState>
              )}
              {consolesLoaded && mine.length > 0 && shown.length === 0 && (
                <EmptyState
                  art="search"
                  title={`No consoles match “${filters.q}”`}
                  actions={<button type="button" className="btn" onClick={() => updateFilters({ q: '' })}>Clear search</button>}
                >
                  Try another spelling, or clear the search to show every console.
                </EmptyState>
              )}
              {consolesLoaded && shown.length > 0 && (
                <>
                  <h2 className="sr-only">All consoles</h2>
                  <ConsoleGrid
                    items={shown}
                    grouped={consoleSort === 'platform'}
                    onAddAnother={(c) => setConsoleDialog({ another: c })}
                    onOpen={(c) => openConsole(c.id)}
                    onEdit={(c) => setConsoleDialog({ console: c })}
                    onToWishlist={(c) => void moveConsole(c, 'wishlist')}
                    onDelete={(c) => {
                      setConsoleRemoveError(null);
                      setConsoleRemoving(c);
                    }}
                    onShowGames={showGames}
                  />
                </>
              )}
            </div>
          );
        })()}
        {path === '/wishlist' && gameId == null && consoleId == null && (
          <div className="wishes">
            <div className="page-head">
              <div>
                <h1 id="wl-h" tabIndex={-1}>Wishlist</h1>
                <p className="sub" aria-live="polite" aria-atomic="true">
                  {wlTab === 'consoles'
                    ? consolesLoaded && `${wishedConsoles.length} ${wishedConsoles.length === 1 ? 'console' : 'consoles'} you want`
                    : allLoaded &&
                      `${wishlistGames.length} ${wishlistGames.length === 1 ? 'game' : 'games'} you want${
                        notReleased ? ` · ${notReleased} not released yet` : ''
                      }`}
                </p>
              </div>
            </div>
            <WishlistTabs tab={wlTab} games={wishlistGames.length} consoles={wishedConsoles.length} onChange={changeTab} />
            <div id="wl-panel" role="tabpanel" aria-labelledby={`wl-tab-${wlTab}`} className="wl-panel">
              {wlTab === 'games' && (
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
              </div>
              )}
            {wlTab === 'consoles' && (
              <>
                {!consolesLoaded && !consolesError && <SkeletonGrid label="Loading your wished consoles" count={2} />}
                {!consolesLoaded && consolesError && (
                  <Banner icon="alert" warn role="alert">
                    <b>Couldn’t load your consoles.</b> {consolesError}.{' '}
                    <button type="button" className="btn btn-sm banner-btn" onClick={reload}>Try again</button>
                  </Banner>
                )}
                {consolesLoaded && shownWishedConsoles.length === 0 &&
                  (wishedConsoles.length === 0 ? (
                    <EmptyState
                      art="console"
                      title="No consoles on your wishlist"
                      actions={
                        !copy && <button type="button" className="btn btn-primary" onClick={() => setConsoleDialog({ status: 'wishlist' })}>
                          <Icon name="plus" className="icon-sm" />
                          Add a console to the wishlist
                        </button>
                      }
                    >
                      Note the consoles you want, with the price you expect. When you get one, move it to Consoles in one tap.
                    </EmptyState>
                  ) : (
                    <EmptyState
                      art="search"
                      title="No wished consoles match"
                      actions={<button type="button" className="btn" onClick={() => updateFilters({ q: '' })}>Clear search</button>}
                    >
                      Try another search, or clear it to show all wished consoles.
                    </EmptyState>
                  ))}
                {consolesLoaded && shownWishedConsoles.length > 0 && (
                  <WishlistConsoles
                    items={shownWishedConsoles}
                    onOpen={(c) => openConsole(c.id)}
                    onGotIt={(c) =>
                      void moveConsole(c, 'owned', () => (document.getElementById('wl-h') ?? document.getElementById('main'))?.focus({ preventScroll: true }))
                    }
                    onRemove={(c) => {
                      setConsoleRemoveError(null);
                      setConsoleRemoving(c);
                    }}
                  />
                )}
              </>
            )}
            {wlTab === 'games' && (
              <>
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
                  art="favorite"
                  title="Nothing on your wishlist"
                  actions={
                    !copy && <button type="button" className="btn btn-primary" onClick={() => openAdd()}>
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
                    <button type="button" className="btn" onClick={() => { setWlShow('all'); updateFilters({ q: '' }); }}>
                      Clear filters
                    </button>
                  }
                >
                  Try another search or clear the release filter.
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
            </div>
          </div>
        )}
        {path === '/virtual' && <VirtualCollection library={steamLibrary} setLibrary={setSteamLibrary}
          filters={filters} onChange={updateFilters} gameId={gameId}
          onOpen={openGame} onForget={forgetGame} />}
        {path === '/stats' && (
          <StatisticsPage virtual={virtualStats} store={filters.store} navigate={goTo}>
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
            {allLoaded && <Statistics games={allGames} consoles={consoles} onGoCollection={() => navigate('/')} onGoConsoles={() => navigate('/consoles')} />}
          </StatisticsPage>
        )}
        {path === '/settings' && (
          <SettingsPage
            onSignOut={onSignOut}
            leaving={leaving}
            theme={theme}
            onTheme={setTheme}
            motion={motion}
            onMotion={setMotion}
            onRawgChange={(metadata) => readHealth({ metadata })}
            igdbEnabled={igdbEnabled}
            onIgdbChange={(igdb) => readHealth({ igdb })}
            library={{
              ready: allLoaded && consolesLoaded,
              games: allGames,
              consoles,
              onGame: applyUpdated,
              onConsole: applyConsole,
              onDone: reload,
            }}
          />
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
          matching={!refreshing && list.kind === 'ready' ? list.total : null}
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

      {consoleDialog && (
        <ConsoleDialog
          {...consoleDialog}
          catalogue={catalogue}
          countGames={gamesByPlatform}
          onClose={() => setConsoleDialog(null)}
          onDelete={(c) => {
            setConsoleRemoveError(null);
            setConsoleRemoving(c);
          }}
          onSaved={(c, created) => {
            setConsoleDialog(null);
            setConsoles((prev) => (created ? [...prev, c] : prev.map((x) => (x.id === c.id ? c : x))));
            showToast(
              created ? (c.status === 'wishlist' ? `${consoleName(c)} added to the wishlist` : `${consoleName(c)} added to Consoles`) : `Saved “${consoleName(c)}”`,
            );
            reload();
          }}
        />
      )}

      {matchOpen && (
        <ModelMatchReview
          suggestions={matches.suggestions}
          consoles={consoles}
          catalogue={catalogue}
          onClose={() => setMatchOpen(false)}
          onApplied={(c) => {
            applyConsole(c);
            matches.remove([c.id]);
          }}
          onDone={(n) => {
            if (n > 0) showToast(`Model set on ${n} ${n === 1 ? 'console' : 'consoles'}`);
          }}
        />
      )}

      {consoleRemoving && (
        <ConfirmDelete
          title={consoleName(consoleRemoving)}
          heading={`Delete “${consoleName(consoleRemoving)}”?`}
          body={
            <>
              The console, its accessories and notes are removed.{' '}
              <b>
                {consoleRemoving.gameCount > 0
                  ? `Your ${consoleRemoving.gameCount} ${consoleRemoving.platform} ${consoleRemoving.gameCount === 1 ? 'game stays' : 'games stay'} in your collection.`
                  : 'Your games are never touched.'}
              </b>
            </>
          }
          confirmLabel="Delete console"
          busy={consoleRemoveBusy}
          error={consoleRemoveError}
          onCancel={() => setConsoleRemoving(null)}
          onConfirm={() => void confirmRemoveConsole()}
        />
      )}

      <div className="legacy">
        {adding && (
          <AddGame
            metadataEnabled={metadataEnabled}
            igdbEnabled={igdbEnabled}
            importEnabled={adding.photo}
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
            onImported={(n) => {
              setAdding(null);
              showToast(`Added ${n} ${n === 1 ? 'game' : 'games'}`);
              reload();
            }}
            onViewCollection={() => navigate('/')}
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
