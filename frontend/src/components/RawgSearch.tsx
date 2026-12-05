import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { ApiError, getRawgGame, linkRawg, searchMetadata } from '../api';
import { Icon } from '../icons';
import { CHANGE_LABELS, COVER_SOURCE_LABELS, describeProblem, diffGame, inCollection, platformLine, type Change, type SearchProblem } from '../rawgLinkModel';
import { formatDate, plainText } from '../textFormat';
import type { Game, MetadataResult, RawgGamePreview } from '../types';
import { Cover } from './Cover';
import { Modal } from './Modal';
import { Banner } from './States';

/** Where the dialog was opened from. */
export type RawgSearchTarget =
  /** Photo import row: a pick is handed back at once. */
  | { kind: 'row'; detectedText: string; onPick: (m: MetadataResult) => void }
  /** Game sheet: a pick goes to the confirmation step, then POST /api/games/:id/rawg-link. */
  | { kind: 'game'; game: Game; games: readonly Game[]; onLinked: (g: Game) => void };

type Phase = { name: 'search' } | { name: 'confirm'; pick: MetadataResult };

function ProblemBanner({ p, onRetry }: { p: SearchProblem; onRetry?: () => void }) {
  return (
    <Banner icon={p.kind === 'down' ? 'cloud-off' : 'clock'} warn={p.kind !== 'down'} role="alert" className="rs-problem">
      <b>{p.title}</b>
      <p>{p.detail}</p>
      {onRetry && p.kind !== 'off' && (
        <button type="button" className="btn btn-sm banner-btn" onClick={onRetry}>
          Try again
        </button>
      )}
    </Banner>
  );
}

/**
 * ADR-17: the one RAWG search dialog. Desktop dialog, phone bottom sheet. The search runs on the Search button or
 * Enter (never while typing: 30 requests a minute). Opened pre-filled and searched once.
 */
export function RawgSearch({ target, initialQuery, onClose }: { target: RawgSearchTarget; initialQuery: string; onClose: () => void }) {
  const [phase, setPhase] = useState<Phase>({ name: 'search' });
  const [query, setQuery] = useState(initialQuery);
  const [results, setResults] = useState<MetadataResult[] | null>(null);
  const [searched, setSearched] = useState('');
  const [loading, setLoading] = useState(false);
  const [problem, setProblem] = useState<SearchProblem | null>(null);
  const ctl = useRef<AbortController | null>(null);
  const input = useRef<HTMLInputElement>(null);

  const run = useCallback((q: string) => {
    const text = q.trim();
    if (text.length < 2) return;
    ctl.current?.abort();
    const c = new AbortController();
    ctl.current = c;
    setLoading(true);
    setProblem(null);
    searchMetadata(text, c.signal)
      .then((r) => {
        if (c.signal.aborted) return;
        setResults(r.results);
        setSearched(text);
        setLoading(false);
      })
      .catch((e: unknown) => {
        if (c.signal.aborted) return;
        setResults(null);
        setLoading(false);
        setProblem(describeProblem(e));
      });
  }, []);

  useEffect(() => {
    run(initialQuery);
    return () => ctl.current?.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const game = target.kind === 'game' ? target.game : null;
  const linked = game?.rawgId ?? null;
  const fix = linked != null;
  const heading = target.kind === 'row' ? 'Search something else' : fix ? 'Fix RAWG link' : 'Link to RAWG';

  const submit = (e: FormEvent) => {
    e.preventDefault();
    run(query);
  };

  const pick = (m: MetadataResult) => {
    if (m.rawgId === linked) return;
    if (target.kind === 'row') {
      target.onPick(m);
      onClose();
    } else {
      setPhase({ name: 'confirm', pick: m });
    }
  };

  if (phase.name === 'confirm' && target.kind === 'game') {
    return (
      <Modal
        title={`${heading}: replace the game data?`}
        onClose={onClose}
        onBack={() => setPhase({ name: 'search' })}
        backLabel="Back to results"
        className="rs-dialog rs-confirm"
      >
        <RawgConfirm game={target.game} games={target.games} pick={phase.pick} onCancel={onClose} onLinked={target.onLinked} />
      </Modal>
    );
  }

  const count = results
    ? results.length === 0
      ? ''
      : `${results.length} ${results.length === 1 ? 'result' : 'results'} from RAWG`
    : '';

  return (
    <Modal title={heading} onClose={onClose} className="rs-dialog">
      <div className="rs">
        <p className="rs-for">
          {target.kind === 'row' ? (
            <>
              Row: read on the spine <q>{target.detectedText}</q>
            </>
          ) : (
            <>
              Pick the RAWG game that matches <b>{target.game.title}</b>. Nothing changes until you confirm.
            </>
          )}
        </p>
        <form className="rs-form" role="search" onSubmit={submit}>
          <div className="search">
            <Icon name="search" />
            <label className="sr-only" htmlFor="rs-q">
              Search RAWG
            </label>
            <input
              ref={input}
              id="rs-q"
              className="input"
              type="search"
              value={query}
              maxLength={200}
              autoComplete="off"
              autoFocus
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <button type="submit" className="btn" aria-label="Search" aria-disabled={loading || query.trim().length < 2}>
            <Icon name="search" className="icon-sm" />
            <span className="rs-wide">Search</span>
          </button>
        </form>
        <p className="rs-count" role="status">
          {loading ? 'Searching RAWG…' : problem ? '' : count}
        </p>
        {loading && (
          <div aria-hidden="true">
            {[0, 1, 2].map((i) => (
              <div className="rs-sk" key={i}>
                <i />
                <span>
                  <i />
                  <i />
                </span>
              </div>
            ))}
          </div>
        )}
        {!loading && problem && <ProblemBanner p={problem} onRetry={() => run(query)} />}
        {!loading && !problem && results && results.length === 0 && (
          <div className="empty rs-empty" role="status">
            <Icon name="search" className="icon-lg" />
            <h3>No game found for “{searched}”</h3>
            <p>Check the spelling, or try fewer words (for example only the main title).</p>
          </div>
        )}
        {!loading && !problem && results && results.length > 0 && (
          <ul className="rs-list" aria-label="RAWG results">
            {results.map((r) => {
              const now = r.rawgId === linked;
              const dup = target.kind === 'game' && !now ? inCollection(target.games, r.rawgId, target.game.id) : null;
              const year = r.releaseDate?.slice(0, 4);
              const plats = platformLine(r.platforms);
              return (
                <li key={r.rawgId}>
                  <button
                    type="button"
                    className="rs-row"
                    aria-disabled={now || undefined}
                    aria-label={[r.title, year, plats, now ? 'linked now' : dup ? `in your collection on ${dup.platform}` : ''].filter(Boolean).join(', ')}
                    onClick={() => pick(r)}
                  >
                    <Cover src={r.coverUrl} title={r.title} className="rs-cover" />
                    <span>
                      <b>{r.title}</b>
                      <small>{[year, plats].filter(Boolean).join(' · ') || 'Unknown year'}</small>
                    </span>
                    {now && <span className="rs-tag now">Linked now</span>}
                    {dup && <span className="rs-tag dup">In your collection ({dup.platform})</span>}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        <div className="pi-foot">
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
        </div>
      </div>
    </Modal>
  );
}

function Cell({ change, children }: { change: Change; children: React.ReactNode }) {
  return (
    <>
      <span className={`rs-chg ${change}`}>{CHANGE_LABELS[change]}</span>
      {children}
    </>
  );
}

function Chips({ items }: { items: readonly string[] }) {
  return items.length === 0 ? (
    <span className="rs-none">None</span>
  ) : (
    <div className="chips">
      {items.map((g) => (
        <span key={g} className="chip chip-static">
          {g}
        </span>
      ))}
    </div>
  );
}

/** Step 2: before / after table, then POST /api/games/:id/rawg-link. */
function RawgConfirm({
  game,
  games,
  pick,
  onCancel,
  onLinked,
}: {
  game: Game;
  games: readonly Game[];
  pick: MetadataResult;
  onCancel: () => void;
  onLinked: (g: Game) => void;
}) {
  const [preview, setPreview] = useState<RawgGamePreview | null>(null);
  const [problem, setProblem] = useState<SearchProblem | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [keepTitle, setKeepTitle] = useState(false);
  const [busy, setBusy] = useState(false);
  const [applyProblem, setApplyProblem] = useState<SearchProblem | null>(null);

  useEffect(() => {
    const c = new AbortController();
    setPreview(null);
    setProblem(null);
    getRawgGame(pick.rawgId, c.signal)
      .then((p) => !c.signal.aborted && setPreview(p))
      .catch((e: unknown) => !c.signal.aborted && setProblem(describeProblem(e)));
    return () => c.abort();
  }, [pick.rawgId, attempt]);

  const dup = inCollection(games, pick.rawgId, game.id);
  const d = preview ? diffGame(game, preview, keepTitle) : null;

  const replace = async () => {
    if (!preview || busy) return;
    setBusy(true);
    setApplyProblem(null);
    try {
      onLinked(await linkRawg(game.id, preview.rawgId, keepTitle));
    } catch (e) {
      setBusy(false);
      if (!(e instanceof ApiError && e.status === 401)) setApplyProblem(describeProblem(e));
    }
  };

  const year = pick.releaseDate?.slice(0, 4);
  const plats = platformLine(pick.platforms);
  const none = <span className="rs-none">None</span>;

  return (
    <div className="rs">
      <div className="rs-picked">
        <Cover src={pick.coverUrl} title={pick.title} className="rs-cover" />
        <div>
          <b>{pick.title}</b>
          <small>{['From RAWG', year, plats].filter(Boolean).join(' · ')}</small>
        </div>
      </div>
      {dup && (
        <Banner icon="info" warn role="status">
          <b>
            Already in your collection as “{dup.title}” on {dup.platform}
          </b>
          <p>That is fine if you own it on two platforms: both games keep their own platform, status and notes.</p>
        </Banner>
      )}
      {problem && <ProblemBanner p={problem} onRetry={() => setAttempt((n) => n + 1)} />}
      {!preview && !problem && (
        <p className="rs-count" role="status">
          Loading the RAWG data…
        </p>
      )}
      {preview && d && (
        <table className="rs-table">
          <caption className="sr-only">What will be replaced</caption>
          <thead>
            <tr>
              <th scope="col">Field</th>
              <th scope="col">Now</th>
              <th scope="col">After</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row">Title</th>
              <td className="now">{game.title}</td>
              <td className="after">
                {keepTitle ? (
                  <>
                    <span className="rs-same">No change: your title is kept</span>
                    <br />
                    <span className="rs-struck">{preview.title}</span>
                  </>
                ) : (
                  <Cell change={d.title}>{d.title === 'same' ? null : <><br />{preview.title}</>}</Cell>
                )}
                {game.title !== preview.title.trim() && (
                  <label className="rs-keep">
                    <input type="checkbox" checked={keepTitle} onChange={(e) => setKeepTitle(e.target.checked)} />
                    Keep my title
                  </label>
                )}
              </td>
            </tr>
            <tr>
              <th scope="row">Cover</th>
              <td className="now">
                {game.coverUrl ? (
                  <div className="rs-cv">
                    <Cover src={game.coverUrl} title={game.title} className="rs-cover rs-cover-sm" />
                    <span className="rs-badge">{COVER_SOURCE_LABELS[game.coverSource ?? 'rawg']}</span>
                  </div>
                ) : (
                  none
                )}
              </td>
              <td className="after">
                {d.cover === 'kept' ? (
                  <span className="rs-kept">
                    <Icon name="lock" className="icon-sm" />
                    Your cover is kept
                  </span>
                ) : (
                  <Cell change={d.cover}>
                    {preview.coverUrl ? (
                      <div className="rs-cv">
                        <Cover src={preview.coverUrl} title={preview.title} className="rs-cover rs-cover-sm" />
                      </div>
                    ) : (
                      <>
                        <br />
                        {none}
                      </>
                    )}
                  </Cell>
                )}
              </td>
            </tr>
            <tr>
              <th scope="row">Release date</th>
              <td className="now">{formatDate(game.releaseDate) ?? none}</td>
              <td className="after">
                <Cell change={d.releaseDate}>
                  <br />
                  {formatDate(preview.releaseDate) ?? none}
                </Cell>
              </td>
            </tr>
            <tr>
              <th scope="row">Genres</th>
              <td className="now">
                <Chips items={game.genres} />
              </td>
              <td className="after">
                <Cell change={d.genres}>
                  <Chips items={preview.genres} />
                </Cell>
              </td>
            </tr>
            <tr>
              <th scope="row">Description</th>
              <td className="now">{game.description ? <span className="rs-clamp">{plainText(game.description)}</span> : none}</td>
              <td className="after">
                <Cell change={d.description}>{preview.description ? <span className="rs-clamp">{plainText(preview.description)}</span> : <><br />{none}</>}</Cell>
              </td>
            </tr>
          </tbody>
        </table>
      )}
      <p className="rs-untouched">
        <Icon name="lock" className="icon-sm" />
        <span>Not changed: platform, status, rating, notes, console link and dates added.</span>
      </p>
      {applyProblem && <ProblemBanner p={applyProblem} />}
      <div className="pi-foot">
        <button type="button" className="btn" onClick={onCancel}>
          Cancel
        </button>
        <button type="button" className="btn btn-primary" aria-disabled={!preview || busy} onClick={() => void replace()}>
          <Icon name="check" className="icon-sm" />
          {busy ? 'Replacing…' : 'Replace'}
        </button>
      </div>
    </div>
  );
}
