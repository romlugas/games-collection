import { useState } from 'react';
import { duration, report, steam, type Preview, type ImportReport, type Entry, type Metadata } from '../steam';

function Match({
  game,
  choose,
  refresh,
  selected,
}: {
  game: Entry;
  choose: (id: number) => void;
  refresh: (q: string) => Promise<void>;
  selected: number;
}) {
  const [query, search] = useState(game.title);
  const [busy, wait] = useState(false);
  const [error, warn] = useState('');
  const match = game.matches.find((m) => m.igdbId === selected);
  return (
    <details className="v-match">
      <summary>
        {match
          ? match.title + (match.year ? ' · ' + match.year : '')
          : game.matches.length > 0 && !game.recommended
            ? 'Review IGDB matches'
            : 'Choose IGDB cover'}
      </summary>
      <form
        className="v-row"
        onSubmit={async (e) => {
          e.preventDefault();
          wait(true);
          warn('');
          try {
            await refresh(query);
          } catch (e) {
            warn((e as Error).message);
          } finally {
            wait(false);
          }
        }}
      >
        <input aria-label="PC game title" required value={query} onChange={(e) => search(e.target.value)} />
        <button className="btn" disabled={busy}>
          {busy ? 'Searching…' : 'Search IGDB'}
        </button>
      </form>
      {error && <p role="alert">{error}</p>}
      <div className="v-row">
        <button className="btn" aria-pressed={!selected} onClick={() => choose(0)}>
          Steam only
        </button>
        {game.matches.map((m) => (
          <button key={m.igdbId} className="btn" aria-pressed={selected === m.igdbId} onClick={() => choose(m.igdbId)}>
            {m.cover && <img width="40" alt="" src={m.cover} />}
            {m.title} {m.year}
          </button>
        ))}
      </div>
    </details>
  );
}

export function SteamPreview({
  preview,
  igdb,
  done,
  cancel,
}: {
  preview: Preview;
  igdb: boolean;
  done: (message: string) => void;
  cancel: () => void;
}) {
  const [partial, setPartial] = useState<ImportReport>();
  const [reviewOnly, setReviewOnly] = useState(false);
  const [games, setGames] = useState(preview.games);
  const [choices, setChoices] = useState<Record<number, string>>({});
  const [matches, setMatches] = useState<Record<number, number>>({});
  const [busy, wait] = useState(false);
  const [error, warn] = useState('');
  const [query, search] = useState('');
  const [limit, show] = useState(50);
  const available = games.filter((g) => !g.owned && !g.excluded);
  const needsReview = (g: Entry) => g.matches.length > 0 && !g.recommended && matches[g.appId] === undefined;
  const visible = available.filter(
    (g) => (!reviewOnly || needsReview(g)) && g.title.toLowerCase().includes(query.toLowerCase()),
  );
  const include = available.filter((g) => !choices[g.appId] || choices[g.appId] === 'add').map((g) => g.appId);
  const exclude = available.filter((g) => choices[g.appId] === 'exclude').map((g) => g.appId);
  const owned = games.filter((g) => g.owned);
  function bulk(value: string) {
    const next = { ...choices };
    visible.forEach((g) => (next[g.appId] = value));
    setChoices(next);
  }
  async function apply() {
    wait(true);
    warn('');
    try {
      const result = partial
        ? await steam<ImportReport>('retry', { token: partial.retryToken })
        : await steam<ImportReport>('import', { token: preview.token, include, exclude, matches });
      if (result.retryToken) {
        setPartial(result);
        wait(false);
        return;
      }
      done(report(result));
    } catch (e) {
      warn((e as Error).message);
      wait(false);
    }
  }
  if (partial)
    return (
      <section className="set-card">
        <h2>Steam import report</h2>
        <p role="status">{report(partial)}</p>
        <ul className="v-review">
          {partial.failed.map((g) => (
            <li key={g.appId}>
              {g.title} · Steam {g.appId}
            </li>
          ))}
        </ul>
        {error && <p role="alert">{error}</p>}
        {busy && <progress aria-label="Retrying failed games" />}
        <div className="v-row">
          <button className="btn btn-primary" disabled={busy} onClick={apply}>
            Retry failed games ({partial.failed.length})
          </button>
          <button
            className="btn"
            disabled={busy}
            onClick={() => {
              void steam('preview/' + partial.retryToken, undefined, 'DELETE').catch(() => {});
              done(report(partial));
            }}
          >
            Finish
          </button>
        </div>
      </section>
    );
  return (
    <section className="set-card">
      <h2>{preview.sync ? 'Sync Steam' : 'Import from Steam'}</h2>
      <p>
        {available.length} new · {owned.length} in library · {games.filter((g) => g.excluded).length} excluded ·{' '}
        {available.filter(needsReview).length} to review
      </p>
      {preview.sync && (
        <p>Refresh Steam time for {owned.length} games. Games missing from Steam will stay in your library.</p>
      )}
      {preview.warning && <p role="status">IGDB unavailable for some games. You can still import them.</p>}
      {!!(preview.invalid + preview.duplicates) && (
        <p>
          {preview.invalid} invalid rows · {preview.duplicates} duplicates ignored
        </p>
      )}
      <div className="v-row">
        {igdb && (
          <label className="v-check">
            <input type="checkbox" checked={reviewOnly} onChange={(e) => setReviewOnly(e.target.checked)} /> Needs
            review
          </label>
        )}
        <input
          type="search"
          aria-label="Find new games"
          placeholder="Find new games"
          value={query}
          onChange={(e) => search(e.target.value)}
        />
        <button className="btn" onClick={() => bulk('add')}>
          Select all ({visible.length})
        </button>
        <button className="btn" onClick={() => bulk('skip')}>
          Skip all
        </button>
      </div>
      <div className="v-review">
        {visible.slice(0, limit).map((g) => {
          const id = g.appId;
          const selected = matches[id] ?? g.recommended;
          const cover = g.matches.find((m) => m.igdbId === selected)?.cover;
          return (
            <div key={id} className="v-entry">
              {cover && <img width="42" alt="" src={cover} />}
              <div>
                <strong>{g.title}</strong>
                <small>
                  Steam {id} · {duration(g.minutes)}
                </small>
              </div>
              <select
                aria-label={'Action for ' + g.title}
                value={choices[id] ?? 'add'}
                onChange={(e) => setChoices({ ...choices, [id]: e.target.value })}
              >
                <option value="add">Import</option>
                <option value="skip">Skip once</option>
                <option value="exclude">Exclude</option>
              </select>
              {igdb && (
                <Match
                  game={g}
                  selected={selected}
                  choose={(value) => setMatches({ ...matches, [id]: value })}
                  refresh={async (q) => {
                    const list = await steam<Metadata[]>('matches', { appId: id, query: q, token: preview.token });
                    if (!list.length) throw Error('No matches found.');
                    setGames((prev) => prev.map((x) => (x.appId === id ? { ...x, matches: list } : x)));
                    if (selected) setMatches((prev) => ({ ...prev, [id]: selected }));
                  }}
                />
              )}
            </div>
          );
        })}
        {visible.length > limit && (
          <button className="btn" onClick={() => show(limit + 50)}>
            Show more
          </button>
        )}
      </div>
      <p>
        Only Virtual collection will change.{' '}
        {exclude.length > 0 && (
          <>
            {exclude.length} {exclude.length === 1 ? 'exclusion' : 'exclusions'} will also apply to future syncs.
          </>
        )}
      </p>
      {error && <p role="alert">{error}</p>}
      {busy && (
        <p role="status">
          Saving {include.length + exclude.length + (preview.sync ? owned.length : 0)} choices…{' '}
          <progress aria-label="Saving selection" />
        </p>
      )}
      <div className="v-row">
        <button
          className="btn btn-primary"
          disabled={busy || !(include.length || exclude.length || preview.sync)}
          onClick={apply}
        >
          {preview.sync ? 'Sync' : 'Import into'} Virtual collection ({include.length})
        </button>
        <button className="btn" disabled={busy} onClick={cancel}>
          Cancel
        </button>
      </div>
    </section>
  );
}
