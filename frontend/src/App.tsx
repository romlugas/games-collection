import { useCallback, useEffect, useState } from 'react';
import { getHealth, getPlatforms, listGames } from './api';
import { AddGame } from './components/AddGame';
import { Collection } from './components/Collection';
import { GameDetail } from './components/GameDetail';
import { Toolbar } from './components/Toolbar';
import type { Filters, Game } from './types';
import { buildUrl, readUrl } from './url';

type ListState =
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; items: Game[]; total: number };

export default function App() {
  const [{ filters, gameId }, setRoute] = useState(readUrl);
  const [list, setList] = useState<ListState>({ kind: 'loading' });
  const [reloadKey, setReloadKey] = useState(0);
  const [platforms, setPlatforms] = useState<string[]>([]);
  const [metadataEnabled, setMetadataEnabled] = useState(false);
  const [adding, setAdding] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const reload = useCallback(() => setReloadKey((k) => k + 1), []);

  // Back/forward navigation restores filters and the open game.
  useEffect(() => {
    const onPop = () => setRoute(readUrl());
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const updateFilters = useCallback((patch: Partial<Filters>) => {
    setRoute((r) => {
      const next = { ...r, filters: { ...r.filters, ...patch } };
      window.history.replaceState(null, '', buildUrl(next.filters, next.gameId));
      return next;
    });
  }, []);

  const openGame = (id: number | null) => {
    setRoute((r) => {
      const next = { ...r, gameId: id };
      const url = buildUrl(next.filters, id);
      if (id != null && r.gameId == null) window.history.pushState(null, '', url);
      else window.history.replaceState(null, '', url);
      return next;
    });
  };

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
    setList((prev) => (prev.kind === 'ready' ? prev : { kind: 'loading' }));
    listGames(filters, ctl.signal)
      .then((r) => setList({ kind: 'ready', items: r.items, total: r.total }))
      .catch((e: unknown) => {
        if (!ctl.signal.aborted) setList({ kind: 'error', message: e instanceof Error ? e.message : 'Failed to load' });
      });
    return () => ctl.abort();
  }, [filters, reloadKey]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3000);
    return () => clearTimeout(t);
  }, [toast]);

  const isFiltered = Boolean(filters.q || filters.platform || filters.status.length || filters.minRating != null);
  const selected = list.kind === 'ready' ? list.items.find((g) => g.id === gameId) : undefined;

  return (
    <div className="app">
      <header className="app-header">
        <h1>
          <img className="logo" src="/favicon.svg" alt="" />
          Games Collection
        </h1>
        <button type="button" className="btn btn-primary" onClick={() => setAdding(true)}>
          + Add game
        </button>
      </header>
      <main>
        <Toolbar filters={filters} platforms={platforms} onChange={updateFilters} />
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
        {list.kind === 'ready' && list.items.length > 0 && (
          <>
            <p className="count muted">
              {list.total} {list.total === 1 ? 'game' : 'games'}
            </p>
            <Collection games={list.items} view={filters.view} onOpen={(g) => openGame(g.id)} />
          </>
        )}
      </main>

      {adding && (
        <AddGame
          metadataEnabled={metadataEnabled}
          platforms={platforms}
          onClose={() => setAdding(false)}
          onCreated={(g) => {
            setAdding(false);
            setToast(`Added “${g.title}”`);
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
            setToast(title ? `Deleted “${title}”` : 'Game deleted');
            reload();
          }}
        />
      )}
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </div>
  );
}
