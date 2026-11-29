import { useEffect, useRef, useState } from 'react';
import { ApiError, createGame, searchMetadata, uploadCover } from '../api';
import { useDebounced } from '../hooks';
import { shortPlatforms } from '../platformNames';
import type { Game, GameInput, MetadataResult, Status } from '../types';
import { Icon } from '../icons';
import { Cover } from './Cover';
import { GameForm, type GameFormValues } from './GameForm';
import { Modal } from './Modal';
import { Banner, EmptyState } from './States';

const EMPTY: GameFormValues = { title: '', platform: '', status: 'owned', rating: null, notes: '' };

type Tab = 'search' | 'manual';

function coverError(e: unknown): string {
  if (e instanceof ApiError) {
    if (e.status === 413) return 'the image is larger than 5 MiB';
    if (e.status === 415) return 'the file is not a JPG, PNG or WebP image';
    return e.message;
  }
  return e instanceof Error ? e.message : 'upload failed';
}

export function AddGame({
  metadataEnabled,
  initialTab,
  initialQuery = '',
  platforms,
  games,
  initialStatus = 'owned',
  onClose,
  onCreated,
}: {
  metadataEnabled: boolean;
  /** Tab to open on; defaults to search when RAWG is on, manual otherwise. */
  initialTab?: Tab;
  /** Pre-filled title, e.g. the search text that found nothing. */
  initialQuery?: string;
  platforms: string[];
  games: Game[];
  /** Status the form starts with; the Wishlist page opens the dialog with 'wishlist'. */
  initialStatus?: Status;
  onClose: () => void;
  onCreated: (g: Game) => void;
}) {
  const [tab, setTab] = useState<Tab>(metadataEnabled ? (initialTab ?? 'search') : 'manual');
  const [picked, setPicked] = useState<MetadataResult | null>(null);
  const [query, setQuery] = useState(initialQuery);
  // Set once the game exists but its cover upload failed: retries must not create a duplicate.
  const created = useRef<Game | null>(null);
  // Mirrors created.current so the other tab can be disabled: a pick there would be ignored.
  const [locked, setLocked] = useState(false);

  const close = () => (created.current ? onCreated(created.current) : onClose());

  const save = async (values: GameInput, cover: File | null, rawgId?: number) => {
    if (!created.current) {
      created.current = await createGame(rawgId != null ? { ...values, rawgId } : values);
      setLocked(true);
    }
    if (cover) {
      try {
        created.current = await uploadCover(created.current.id, cover);
      } catch (e) {
        throw new Error(
          `“${created.current.title}” was added, but the cover was rejected: ${coverError(e)}. Choose another image, or remove it and save to finish.`,
        );
      }
    }
    onCreated(created.current);
  };

  const tabButton = (t: Tab, label: string, disabled = false) => (
    <button
      type="button"
      role="tab"
      id={`tab-${t}`}
      aria-selected={tab === t}
      aria-controls={`panel-${t}`}
      className="tab"
      disabled={disabled || (locked && tab !== t)}
      onClick={() => setTab(t)}
    >
      {label}
    </button>
  );

  return (
    <Modal title="Add a game" onClose={close} wide={tab === 'search' && !picked}>
      <div className="tabs" role="tablist" aria-label="How to add the game">
        {tabButton('search', 'Search RAWG', !metadataEnabled)}
        {tabButton('manual', 'Manual entry')}
      </div>
      {!metadataEnabled && (
        <Banner icon="cloud-off" warn role="status" className="rawg-off">
          <b>Game search is turned off.</b>
          <br />
          The server has no RAWG API key, so covers and details can’t be fetched. You can still add games by hand. To enable search, set{' '}
          <code>RAWG_API_KEY</code> in the server’s environment and restart the container (see README).
        </Banner>
      )}
      {tab === 'search' && (
        <div role="tabpanel" id="panel-search" aria-labelledby="tab-search">
          {picked ? (
            <>
              <div className="picked">
                <Cover src={picked.coverUrl} title={picked.title} className="cover-thumb" />
                <div>
                  <strong>{picked.title}</strong>
                  <div className="muted">
                    {picked.releaseDate?.slice(0, 4) ?? 'Unknown year'}
                    {picked.platforms.length > 0 && ` · ${picked.platforms.join(', ')}`}
                  </div>
                  <button type="button" className="link-btn" onClick={() => setPicked(null)}>
                    ← Pick a different game
                  </button>
                </div>
              </div>
              <GameForm
                initial={{
                  ...EMPTY,
                  status: initialStatus,
                  title: picked.title,
                  platform: shortPlatforms(picked.platforms).length === 1 ? shortPlatforms(picked.platforms)[0] : '',
                }}
                platformOptions={[...new Set([...shortPlatforms(picked.platforms), ...platforms])]}
                submitLabel={initialStatus === 'wishlist' ? 'Add to wishlist' : 'Add to collection'}
                onSubmit={(v) => save(v, null, picked.rawgId)}
                onCancel={close}
              />
            </>
          ) : (
            <MetadataSearch
              query={query}
              setQuery={setQuery}
              owned={new Set(games.map((g) => g.rawgId).filter((x): x is number => x != null))}
              onPick={setPicked}
              onManual={() => setTab('manual')}
            />
          )}
        </div>
      )}
      {tab === 'manual' && (
        <div role="tabpanel" id="panel-manual" aria-labelledby="tab-manual">
          <GameForm
            manual
            initial={{ ...EMPTY, status: initialStatus, title: query, releaseDate: '', genres: [] }}
            platformOptions={platforms}
            submitLabel={initialStatus === 'wishlist' ? 'Add to wishlist' : 'Add to collection'}
            onSubmit={(v, cover) => save(v, cover)}
            onCancel={close}
          />
        </div>
      )}
    </Modal>
  );
}

function MetadataSearch({
  query,
  setQuery,
  owned,
  onPick,
  onManual,
}: {
  query: string;
  setQuery: (q: string) => void;
  owned: Set<number>;
  onPick: (r: MetadataResult) => void;
  onManual: () => void;
}) {
  const debounced = useDebounced(query.trim(), 400);
  const [results, setResults] = useState<MetadataResult[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    if (debounced.length < 2) {
      setResults(null);
      setError(null);
      setLoading(false);
      return;
    }
    const ctl = new AbortController();
    setLoading(true);
    setError(null);
    searchMetadata(debounced, ctl.signal)
      .then((r) => setResults(r.results))
      .catch((e: unknown) => {
        if (ctl.signal.aborted) return;
        setResults(null);
        setError(
          e instanceof ApiError && e.status === 429
            ? 'Too many searches. Wait a moment and try again'
            : e instanceof ApiError && e.status === 0
              ? 'Couldn’t reach the server'
              : e instanceof Error
                ? e.message
                : 'Search failed',
        );
      })
      .finally(() => {
        if (!ctl.signal.aborted) setLoading(false);
      });
    return () => ctl.abort();
  }, [debounced, retry]);

  return (
    <div className="meta-search">
      <input
        className="search-input"
        type="search"
        autoFocus
        placeholder="Search for a game title…"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        aria-label="Search game database"
      />
      <div className="meta-results" aria-live="polite">
        {loading && <p className="muted center">Searching…</p>}
        {!loading && error && (
          <EmptyState
            art="alert"
            title={error.startsWith('Too many') ? 'Too many searches' : 'Couldn’t reach RAWG, try again'}
            actions={
              <>
                <button type="button" className="btn" onClick={() => setRetry((n) => n + 1)}>
                  <Icon name="refresh" className="icon-sm" />
                  Try again
                </button>
                <button type="button" className="btn btn-primary" onClick={onManual}>
                  Add manually
                </button>
              </>
            }
          >
            {error.startsWith('Too many') ? 'Wait a moment and try again' : error}. You can still add the game by hand.
          </EmptyState>
        )}
        {!loading && !error && results && results.length === 0 && (
          <EmptyState
            art="alert"
            title={`No match on RAWG for “${debounced}”`}
            actions={
              <button type="button" className="btn btn-primary" onClick={onManual}>
                Add manually
              </button>
            }
          >
            Check the spelling, or add it manually.
          </EmptyState>
        )}
        {!loading && !error && results === null && (
          <p className="muted center">Type at least 2 characters to search.</p>
        )}
        {!loading &&
          results?.map((r) => (
            <button type="button" key={r.rawgId} className="meta-result" onClick={() => onPick(r)}>
              <Cover src={r.coverUrl} title={r.title} className="cover-thumb" />
              <span className="meta-result-text">
                <strong>{r.title}</strong>
                <span className="muted">
                  {r.releaseDate?.slice(0, 4) ?? 'Unknown year'}
                  {r.platforms.length > 0 && ` · ${r.platforms.slice(0, 4).join(', ')}`}
                  {r.platforms.length > 4 && ` +${r.platforms.length - 4}`}
                </span>
              </span>
              {owned.has(r.rawgId) && <span className="in-collection">In collection</span>}
            </button>
          ))}
      </div>
    </div>
  );
}
