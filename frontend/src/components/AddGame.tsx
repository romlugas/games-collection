import { useEffect, useState } from 'react';
import { createGame, searchMetadata } from '../api';
import { useDebounced } from '../hooks';
import type { Game, MetadataResult } from '../types';
import { Cover } from './Cover';
import { GameForm, type GameFormValues } from './GameForm';
import { Modal } from './Modal';

const EMPTY: GameFormValues = { title: '', platform: '', status: 'owned', rating: null, notes: '' };

type Step = { kind: 'search' } | { kind: 'manual' } | { kind: 'picked'; result: MetadataResult };

export function AddGame({
  metadataEnabled,
  platforms,
  onClose,
  onCreated,
}: {
  metadataEnabled: boolean;
  platforms: string[];
  onClose: () => void;
  onCreated: (g: Game) => void;
}) {
  const [step, setStep] = useState<Step>(metadataEnabled ? { kind: 'search' } : { kind: 'manual' });
  const [query, setQuery] = useState('');

  const save = async (values: Parameters<typeof createGame>[0], rawgId?: number) => {
    const game = await createGame(rawgId != null ? { ...values, rawgId } : values);
    onCreated(game);
  };

  return (
    <Modal title="Add a game" onClose={onClose} wide={step.kind === 'search'}>
      {step.kind === 'search' && (
        <MetadataSearch
          query={query}
          setQuery={setQuery}
          onPick={(result) => setStep({ kind: 'picked', result })}
          onManual={() => setStep({ kind: 'manual' })}
        />
      )}
      {step.kind === 'picked' && (
        <>
          <div className="picked">
            <Cover src={step.result.coverUrl} title={step.result.title} className="cover-thumb" />
            <div>
              <strong>{step.result.title}</strong>
              <div className="muted">
                {step.result.releaseDate?.slice(0, 4) ?? 'Unknown year'}
                {step.result.platforms.length > 0 && ` · ${step.result.platforms.join(', ')}`}
              </div>
              <button type="button" className="link-btn" onClick={() => setStep({ kind: 'search' })}>
                ← Pick a different game
              </button>
            </div>
          </div>
          <GameForm
            initial={{
              ...EMPTY,
              title: step.result.title,
              platform: step.result.platforms.length === 1 ? step.result.platforms[0] : '',
            }}
            platformOptions={uniq([...step.result.platforms, ...platforms])}
            submitLabel="Add to collection"
            onSubmit={(v) => save(v, step.result.rawgId)}
            onCancel={onClose}
          />
        </>
      )}
      {step.kind === 'manual' && (
        <>
          {metadataEnabled ? (
            <button type="button" className="link-btn back-link" onClick={() => setStep({ kind: 'search' })}>
              ← Search the RAWG database instead
            </button>
          ) : (
            <p className="notice">
              Metadata lookup is disabled (no RAWG API key configured). Enter the game details manually.
            </p>
          )}
          <GameForm
            initial={{ ...EMPTY, title: query }}
            platformOptions={platforms}
            submitLabel="Add to collection"
            onSubmit={(v) => save(v)}
            onCancel={onClose}
          />
        </>
      )}
    </Modal>
  );
}

function uniq(xs: string[]): string[] {
  return [...new Set(xs)];
}

function MetadataSearch({
  query,
  setQuery,
  onPick,
  onManual,
}: {
  query: string;
  setQuery: (q: string) => void;
  onPick: (r: MetadataResult) => void;
  onManual: () => void;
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
      <div className="meta-results">
        {loading && <p className="muted center">Searching…</p>}
        {!loading && error && (
          <p className="form-error center">
            {error}. You can still add the game manually.
          </p>
        )}
        {!loading && !error && results && results.length === 0 && (
          <p className="muted center">No matches for “{debounced}”.</p>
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
            </button>
          ))}
      </div>
      <div className="form-actions">
        <button type="button" className="btn" onClick={onManual}>
          Enter manually
        </button>
      </div>
    </div>
  );
}
