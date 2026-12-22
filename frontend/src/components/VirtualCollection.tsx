import { useEffect, useRef, useState } from 'react';
import { Icon } from '../icons';
import { PROGRESS, STATUS_LABELS } from '../types';
import {
  duration,
  report,
  steam,
  summary,
  type Library,
  type Preview,
  type Metadata,
  type VirtualGame,
} from '../steam';
import { SteamPreview } from './SteamPreview';

const date = (n: number) => new Date(n).toLocaleString();
const options = PROGRESS.map((p) => (
  <option key={p} value={p}>
    {STATUS_LABELS[p]}
  </option>
));

function Cover({ game }: { game: VirtualGame }) {
  const [failed, fail] = useState(false);
  return game.metadata?.cover && !failed ? (
    <img className="v-cover" alt="" loading="lazy" src={game.metadata.cover} onError={() => fail(true)} />
  ) : (
    <span
      aria-hidden
      className="v-cover v-placeholder"
      style={{ '--hue': (game.appId * 137) % 360 } as React.CSSProperties}
    >
      <span>{game.title}</span>
    </span>
  );
}

function CoverSearch({ game, updated }: { game: VirtualGame; updated: () => void }) {
  const [query, search] = useState(game.title);
  const [matches, setMatches] = useState<Metadata[]>([]);
  const [message, tell] = useState('');
  const [busy, wait] = useState(false);
  async function lookup(igdbId?: number) {
    wait(true);
    tell('');
    try {
      const results = await steam<Metadata[]>('games/' + game.appId + '/matches', { query, igdbId });
      if (igdbId) updated();
      else {
        setMatches(results);
        if (!results.length) tell('No PC games found.');
      }
    } catch (e) {
      tell((e as Error).message);
    } finally {
      wait(false);
    }
  }
  return (
    <details className="v-match">
      <summary>Change IGDB cover and metadata</summary>
      <div className="v-row">
        <input
          aria-label="PC game title"
          value={query}
          disabled={busy}
          onChange={(e) => {
            search(e.target.value);
            setMatches([]);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              void lookup();
            }
          }}
        />
        <button type="button" className="btn" disabled={busy} onClick={() => lookup()}>
          Search IGDB
        </button>
      </div>
      <p role="status">{message}</p>
      <div className="v-row">
        {matches.map((m) => (
          <button type="button" className="btn" key={m.igdbId} disabled={busy} onClick={() => lookup(m.igdbId)}>
            {m.cover && <img alt="" width="42" src={m.cover} />} Apply {m.title} {m.year}
          </button>
        ))}
      </div>
    </details>
  );
}

function Details({
  game,
  close,
  igdb,
  refresh,
}: {
  game: VirtualGame;
  igdb: boolean;
  refresh: () => void;
  close: (refresh?: boolean) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [error, warn] = useState('');
  const [remove, confirm] = useState(false);
  const [busy, wait] = useState(false);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  async function save(form: FormData | null) {
    wait(true);
    try {
      await steam(
        'games/' + game.appId,
        form
          ? {
              progress: form.get('progress') || null,
              notes: form.get('notes'),
              rating: Number(form.get('rating')) || null,
            }
          : undefined,
        form ? 'PATCH' : 'DELETE',
      );
      close(true);
    } catch (e) {
      warn((e as Error).message);
      wait(false);
    }
  }
  return (
    <dialog
      className="v-dialog"
      ref={ref}
      aria-labelledby="steam-title"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <form
        className="set-card"
        onSubmit={(e) => {
          e.preventDefault();
          void save(new FormData(e.currentTarget));
        }}
      >
        <div className="v-row">
          <span className="v-badge">Steam · PC</span>
          <button type="button" className="icon-btn" aria-label="Close" onClick={() => close()}>
            <Icon name="x" />
          </button>
        </div>
        <div className="v-info">
          <Cover key={game.metadata?.cover} game={game} />
          <div>
            <h2 id="steam-title">{game.title}</h2>
            <p>{[game.metadata?.year, ...(game.metadata?.genres ?? [])].filter(Boolean).join(' · ')}</p>
            <p>Steam time · {duration(game.minutes)}</p>
            <small>Updated {date(game.synced)}</small>
            <a href={'https://store.steampowered.com/app/' + game.appId + '/'} target="_blank" rel="noreferrer">
              View on Steam ↗
            </a>
          </div>
        </div>
        {igdb && <CoverSearch game={game} updated={refresh} />}
        <div className="v-row">
          <label>
            Status
            <select name="progress" defaultValue={game.progress ?? ''}>
              <option value="">Not set</option>
              {options}
            </select>
          </label>
          <label>
            Rating
            <select name="rating" defaultValue={game.rating ?? ''}>
              <option value="">Unrated</option>
              {Array.from({ length: 10 }, (_, i) => (
                <option key={i}>{i + 1}</option>
              ))}
            </select>
          </label>
        </div>
        <label>
          Personal notes
          <textarea rows={4} maxLength={5000} name="notes" defaultValue={game.notes} />
        </label>
        {error && <p role="alert">{error}</p>}
        {remove && <p>Remove this virtual copy, its notes and rating, and exclude it from future imports?</p>}
        <div className="v-row">
          <button type="submit" className="btn btn-primary" disabled={busy}>
            Save changes
          </button>
          <button
            type="button"
            className="btn btn-danger-outline"
            disabled={busy}
            onClick={() => (remove ? save(null) : confirm(true))}
          >
            {remove ? 'Confirm removal' : 'Remove'}
          </button>
        </div>
      </form>
    </dialog>
  );
}

function Shelf({
  games,
  q,
  refresh,
  clear,
  igdb,
}: {
  igdb: boolean;
  games: VirtualGame[];
  q: string;
  refresh: () => void;
  clear: () => void;
}) {
  const [filters, expand] = useState(false);
  const [list, toggle] = useState(false);
  const [sort, order] = useState('title');
  const [genre, filter] = useState('');
  const [status, select] = useState('');
  const [store, setStore] = useState('');
  const [platform, setPlatform] = useState('');
  const [limit, show] = useState(60);
  const [opened, open] = useState<VirtualGame>();
  const genres = [...new Set(games.flatMap((g) => g.metadata?.genres ?? []))].sort();
  const filtered = games.filter(
    (g) =>
      (!store || g.provider === store) &&
      (!platform || g.platform === platform) &&
      (!genre || g.metadata?.genres.includes(genre)) &&
      (!status || (g.progress ?? 'unset') === status) &&
      g.title.toLowerCase().includes(q.trim().toLowerCase()),
  );
  filtered.sort(
    (a, b) =>
      (sort === 'time' ? (b.minutes ?? -1) - (a.minutes ?? -1) : sort === 'import' ? b.imported - a.imported : 0) ||
      a.title.localeCompare(b.title),
  );
  return (
    <>
      <div className="v-row v-toolbar">
        <button className="btn v-filter-trigger" aria-expanded={filters} onClick={() => expand(!filters)}>
          <Icon name="sliders" /> Filters {[store, platform, genre, status].filter(Boolean).length || ''}
        </button>
        <div className={'v-filters' + (filters ? ' v-open' : '')}>
          <select aria-label="Store" value={store} onChange={(e) => setStore(e.target.value)}>
            <option value="">All stores</option>
            <option>Steam</option>
          </select>
          <select aria-label="Platform" value={platform} onChange={(e) => setPlatform(e.target.value)}>
            <option value="">All platforms</option>
            <option>PC</option>
          </select>
          <select aria-label="Genre" value={genre} onChange={(e) => filter(e.target.value)}>
            <option value="">All genres</option>
            {genres.map((g) => (
              <option key={g}>{g}</option>
            ))}
          </select>
          <select aria-label="Status" value={status} onChange={(e) => select(e.target.value)}>
            <option value="">All statuses</option>
            <option value="unset">Not set</option>
            {options}
          </select>
        </div>
        <select aria-label="Sort" value={sort} onChange={(e) => order(e.target.value)}>
          <option value="title">Title</option>
          <option value="time">Most played</option>
          <option value="import">Recently imported</option>
        </select>
        <button className="btn" aria-label="Grid" aria-pressed={!list} onClick={() => toggle(false)}>
          <Icon name="grid" />
        </button>
        <button className="btn" aria-label="List" aria-pressed={list} onClick={() => toggle(true)}>
          <Icon name="list" />
        </button>
      </div>
      {!filtered.length && (
        <div className="v-row">
          No games match your filters.
          <button
            className="btn"
            onClick={() => {
              select('');
              filter('');
              setStore('');
              setPlatform('');
              clear();
            }}
          >
            Clear filters
          </button>
        </div>
      )}
      <div className={list ? 'v-list' : 'v-grid'}>
        {filtered.slice(0, limit).map((g) => (
          <button key={g.appId} className="v-tile" onClick={() => open(g)}>
            <Cover game={g} />
            <span>
              <strong>{g.title}</strong>
              <small>
                <span className="v-badge">Steam</span> · {duration(g.minutes)}
              </small>
            </span>
            {list && <small>{STATUS_LABELS[g.progress ?? 'unset']}</small>}
          </button>
        ))}
      </div>
      {filtered.length > limit && (
        <button className="btn" onClick={() => show(limit + 60)}>
          Show more ({filtered.length - limit} remaining)
        </button>
      )}
      {opened && (
        <Details
          game={games.find((g) => g.appId === opened.appId) ?? opened}
          igdb={igdb}
          refresh={refresh}
          close={(reload) => {
            open(undefined);
            if (reload) refresh();
          }}
        />
      )}
    </>
  );
}

export function VirtualCollection({ q, clear }: { q: string; clear: () => void }) {
  const [library, set] = useState<Library>();
  const [preview, review] = useState<Preview>();
  const [error, warn] = useState('');
  const [message, tell] = useState('');
  const [free, include] = useState(false);
  const [busy, wait] = useState(false);
  const [revision, reload] = useState(0);
  const refresh = () => reload((r) => r + 1);
  useEffect(() => {
    let live = true;
    warn('');
    steam<Library>('library')
      .then((data) => {
        if (live) {
          set(data);
          include(!!data.free);
        }
      })
      .catch((e) => {
        if (live) warn(e.message);
      });
    return () => {
      live = false;
    };
  }, [revision]);
  async function start(sync: boolean) {
    wait(true);
    warn('');
    tell('');
    try {
      review(await steam<Preview>('preview', { sync, free }));
    } catch (e) {
      warn((e as Error).message);
    } finally {
      wait(false);
    }
  }
  if (!library)
    return error ? (
      <div role="alert">
        {error}{' '}
        <button className="btn" onClick={refresh}>
          Retry
        </button>
      </div>
    ) : (
      <p role="status">Loading virtual collection…</p>
    );
  const { games, exclusions, history } = library;
  const stats = summary(games);
  const connected = library.configured && !!library.steamId;
  return (
    <div className="virtual">
      <div className="page-head">
        <h1>Virtual collection</h1>
      </div>
      {preview ? (
        <SteamPreview
          preview={preview}
          igdb={library.igdb}
          cancel={() => {
            void steam('preview/' + preview.token, undefined, 'DELETE').catch(() => {});
            review(undefined);
          }}
          done={(text) => {
            tell(text);
            review(undefined);
            refresh();
          }}
        />
      ) : (
        <>
          {!!games.length && (
            <div className="v-metrics">
              <div>
                <strong>{games.length.toLocaleString()}</strong>Games
              </div>
              <div>
                <strong title={duration(stats.minutes)}>
                  {stats.unknown === games.length
                    ? '—'
                    : stats.minutes >= 6000
                      ? Math.floor(stats.minutes / 60).toLocaleString() + ' h'
                      : duration(stats.minutes)}
                </strong>
                Time played
              </div>
              <div>
                <strong>{stats.unplayed.toLocaleString()}</strong>Never played
              </div>
            </div>
          )}
          <section className={games.length ? 'v-tools' : 'set-card v-empty'}>
            {!games.length && (
              <>
                <Icon name="monitor" />
                <h2>Bring your Steam library here</h2>
                <p>Keep digital games, playtime and notes separate from your physical collection.</p>
              </>
            )}
            <div className="v-row">
              {connected ? (
                <>
                  <button className="btn btn-primary" disabled={busy} onClick={() => start(false)}>
                    Import from Steam
                  </button>
                  {!!games.length && (
                    <button className="btn" disabled={busy} onClick={() => start(true)}>
                      Sync Steam
                    </button>
                  )}
                  <label className="v-check">
                    <input type="checkbox" checked={free} onChange={(e) => include(e.target.checked)} /> Include free
                    games played
                  </label>
                </>
              ) : (
                <a className="btn btn-primary" href="/settings#steam-heading">
                  Set up Steam
                </a>
              )}
              {library.lastSuccess && <small>Last synced {date(library.lastSuccess)}</small>}
            </div>
            {busy && (
              <p role="status">
                Reading games and matching covers… <progress />
              </p>
            )}
            {message && <p role="status">{message}</p>}
            {error && (
              <p role="alert">
                {error}{' '}
                <button className="btn" onClick={refresh}>
                  Reload
                </button>
              </p>
            )}
          </section>
          {!!(history.length + exclusions.length) && (
            <details className="v-history">
              <summary>Sync history · {exclusions.length} excluded</summary>
              {exclusions.map((g) => (
                <div className="v-row" key={g.appId}>
                  {g.title}
                  <button
                    className="btn"
                    onClick={() =>
                      steam('exclusions/' + g.appId, undefined, 'DELETE')
                        .then(refresh)
                        .catch((e) => warn(e.message))
                    }
                  >
                    Allow import
                  </button>
                </div>
              ))}
              {history.map((h) => (
                <p key={h.id}>
                  {date(h.at)} · {h.triggerType} · {report(h)}
                </p>
              ))}
            </details>
          )}
          {!!games.length && <Shelf igdb={library.igdb} games={games} q={q} refresh={refresh} clear={clear} />}
        </>
      )}
    </div>
  );
}
