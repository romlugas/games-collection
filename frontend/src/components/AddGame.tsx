import { useEffect, useRef, useState } from 'react';
import { ApiError, createGame, searchMetadata, uploadCover } from '../api';
import { useDebounced } from '../hooks';
import { shortPlatforms } from '../platformNames';
import type { Game, GameInput, MetadataResult, Status } from '../types';
import { Cover } from './Cover';
import { GameForm, type GameFormValues } from './GameForm';
import { Modal } from './Modal';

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
  platforms,
  games,
  initialStatus = 'owned',
  onClose,
  onCreated,
}: {
  metadataEnabled: boolean;
  platforms: string[];
  games: Game[];
  /** Status the form starts with; the Wishlist page opens the dialog with 'wishlist'. */
  initialStatus?: Status;
  onClose: () => void;
  onCreated: (g: Game) => void;
}) {
  const [tab, setTab] = useState<Tab>(metadataEnabled ? 'search' : 'manual');
  const [picked, setPicked] = useState<MetadataResult | null>(null);
  const [query, setQuery] = useState('');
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
        <p className="notice">Search is unavailable: no RAWG API key is configured. Enter the game manually.</p>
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
}: {
  query: string;
  setQuery: (q: string) => void;
  owned: Set<number>;
  onPick: (r: MetadataResult) => void;
}) {
  const debounced = useDebounced(query.trim(), 400);
  const [results, setResults] = useState<MetadataResult[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
        setError(e instanceof Error ? e.message : 'Search failed');
      })
      .finally(() => {
        if (!ctl.signal.aborted) setLoading(false);
      });
    return () => ctl.abort();
  }, [debounced]);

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
          <p className="form-error center">{error}. You can still add the game on the Manual entry tab.</p>
        )}
        {!loading && !error && results && results.length === 0 && (
          <p className="muted center">No matches for “{debounced}”. Try Manual entry.</p>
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
