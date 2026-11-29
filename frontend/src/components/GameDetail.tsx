import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { deleteGame, getGame, refreshMetadata, updateGame } from '../api';
import { Icon } from '../icons';
import { STATUS_LABELS, type Game, type GameInput, type Status } from '../types';
import { hue } from './Cover';
import { ConfirmDelete } from './ConfirmDelete';
import { GameForm } from './GameForm';
import { Modal } from './Modal';
import { RatingEditor } from './RatingEditor';
import { ShelfCover } from './ShelfParts';
import { useToast } from './Toast';

/** Status order of the mockup's segmented control. */
const STATUS_ORDER: Status[] = ['owned', 'playing', 'completed', 'wishlist'];

export function plainText(s: string): string {
  // RAWG descriptions can contain HTML; render as text only (never as markup).
  if (!/[<&]/.test(s)) return s;
  const doc = new DOMParser().parseFromString(s.replace(/<br\s*\/?>|<\/p>/gi, '\n'), 'text/html');
  return (doc.body.textContent ?? '').replace(/\n{3,}/g, '\n\n').trim();
}

export function formatDate(iso: string | null | undefined, withDay = true): string | null {
  if (!iso) return null;
  const d = new Date(iso.length === 10 ? `${iso}T00:00:00` : iso);
  return isNaN(d.getTime())
    ? iso
    : d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', ...(withDay ? { day: 'numeric' } : {}) });
}

type Patch = Partial<Pick<GameInput, 'status' | 'rating' | 'notes'>>;

/** The game detail screen: a page inside the app shell, opened from `?game=<id>`. */
export function GameDetail({
  id,
  initial,
  metadataEnabled,
  platforms,
  onClose,
  onChanged,
  onDeleted,
}: {
  id: number;
  initial?: Game;
  metadataEnabled: boolean;
  platforms: string[];
  onClose: () => void;
  onChanged: (g: Game) => void;
  onDeleted: (game: Game) => void;
}) {
  const showToast = useToast();
  const [game, setGame] = useState<Game | null>(initial ?? null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState<'refresh' | 'delete' | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [editingNotes, setEditingNotes] = useState(false);
  const [notesDraft, setNotesDraft] = useState('');
  const [announce, setAnnounce] = useState('');
  const title = useRef<HTMLHeadingElement>(null);
  const editButton = useRef<HTMLButtonElement>(null);
  const deleteButton = useRef<HTMLButtonElement>(null);
  const notesButton = useRef<HTMLButtonElement>(null);

  const load = useCallback(() => {
    setLoadError(null);
    let live = true;
    getGame(id)
      .then((g) => live && setGame(g))
      .catch((e: unknown) => live && setLoadError(e instanceof Error ? e.message : 'Failed to load'));
    return () => {
      live = false;
    };
  }, [id]);
  useEffect(load, [load]);

  // Move focus to the title when the screen opens, like a page change.
  const shown = game != null;
  useEffect(() => {
    if (shown) title.current?.focus({ preventScroll: true });
  }, [shown]);

  // Saves one change at a time; changes made while a save is running are merged and sent after it.
  const saving = useRef(false);
  const queued = useRef<Patch>({});
  const server = useRef<Game | null>(game);
  server.current = server.current ?? game;
  const flush = useCallback(async () => {
    if (saving.current) return;
    saving.current = true;
    while (Object.keys(queued.current).length > 0) {
      const patch = queued.current;
      queued.current = {};
      try {
        const g = await updateGame(id, patch);
        server.current = g;
        // Keep unsent edits visible on top of the server copy.
        setGame({ ...g, ...queued.current });
        onChanged(g);
      } catch (e) {
        queued.current = {};
        if (server.current) setGame(server.current);
        showToast(`Couldn’t save: ${e instanceof Error ? e.message : 'request failed'}`, { tone: 'error' });
      }
    }
    saving.current = false;
  }, [id, onChanged, showToast]);

  const save = useCallback(
    (patch: Patch) => {
      server.current = server.current ?? game;
      queued.current = { ...queued.current, ...patch };
      setGame((g) => (g ? { ...g, ...patch } : g));
      void flush();
    },
    [flush, game],
  );

  const description = useMemo(() => (game?.description ? plainText(game.description) : null), [game?.description]);

  if (!game) {
    return (
      <div className="detail-state" role={loadError ? 'alert' : 'status'}>
        <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
          <Icon name="chevron-left" className="icon-sm" />
          Back to collection
        </button>
        {loadError ? (
          <>
            <p className="form-error">Couldn’t load this game: {loadError}</p>
            <button type="button" className="btn" onClick={load}>
              Try again
            </button>
          </>
        ) : (
          <p className="muted">Loading…</p>
        )}
      </div>
    );
  }

  const refresh = async () => {
    setBusy('refresh');
    try {
      const g = await refreshMetadata(game.id);
      server.current = g;
      setGame(g);
      onChanged(g);
      setAnnounce('Metadata refreshed');
      showToast('Metadata refreshed');
    } catch (e) {
      showToast(`Refresh failed: ${e instanceof Error ? e.message : 'request failed'}`, { tone: 'error' });
    } finally {
      setBusy(null);
    }
  };

  const remove = async () => {
    setBusy('delete');
    setDeleteError(null);
    try {
      await deleteGame(game.id);
      onDeleted(game);
    } catch (e) {
      setDeleteError(e instanceof Error ? e.message : 'Delete failed');
      setBusy(null);
    }
  };

  const h = hue(game.title);
  const released = formatDate(game.releaseDate);
  const canRefresh = metadataEnabled && game.rawgId != null;

  return (
    <>
      <button type="button" className="btn btn-ghost btn-sm detail-back" onClick={onClose}>
        <Icon name="chevron-left" className="icon-sm" />
        Back to collection
      </button>
      <article className="detail-page" aria-labelledby="gd-title">
        <div
          className="detail-hero"
          aria-hidden="true"
          style={{ background: `radial-gradient(80% 140% at 20% 0%, hsl(${h} 80% 55% / .55), transparent 60%), linear-gradient(120deg, hsl(${h} 55% 32%), hsl(${(h + 40) % 360} 50% 18%))` }}
        />
        <div className="detail-grid">
          <div className="detail-cover">
            <ShelfCover game={game} />
            <div className="detail-actions">
              <button ref={editButton} type="button" className="btn" onClick={() => setEditing(true)}>
                <Icon name="edit" className="icon-sm" />
                Edit
              </button>
              {canRefresh && (
                <button type="button" className="btn" onClick={refresh} disabled={busy !== null}>
                  <Icon name="refresh" className="icon-sm" />
                  {busy === 'refresh' ? 'Refreshing…' : 'Refresh metadata'}
                </button>
              )}
              <button
                ref={deleteButton}
                type="button"
                className="btn btn-danger-outline"
                onClick={() => setConfirming(true)}
                disabled={busy !== null}
              >
                <Icon name="trash" className="icon-sm" />
                Delete
              </button>
            </div>
          </div>

          <div className="detail-main">
            <div className="chips">
              <span className="chip chip-static">
                <Icon name="gamepad" className="icon-sm" />
                {game.platform}
              </span>
              {released && (
                <span className="chip chip-static">
                  <Icon name="calendar" className="icon-sm" />
                  <span className="sr-only">Released </span>
                  {released}
                </span>
              )}
            </div>
            <h1 id="gd-title" className="detail-title" tabIndex={-1} ref={title}>
              {game.title}
            </h1>
            {game.genres.length > 0 && (
              <ul className="chips" aria-label="Genres">
                {game.genres.map((g) => (
                  <li key={g} className="chip chip-static">
                    {g}
                  </li>
                ))}
              </ul>
            )}

            <section className="detail-block" aria-labelledby="st-h">
              <h2 id="st-h" className="block-h">Status</h2>
              <div className="segmented" role="group" aria-labelledby="st-h">
                {STATUS_ORDER.map((s) => (
                  <button
                    key={s}
                    type="button"
                    aria-pressed={game.status === s}
                    onClick={() => {
                      if (game.status === s) return;
                      save({ status: s });
                      setAnnounce(`Status: ${STATUS_LABELS[s]}`);
                    }}
                  >
                    <span className={`status ${s}`} style={{ border: 0, background: 'none', padding: 0 }}>
                      {STATUS_LABELS[s]}
                    </span>
                  </button>
                ))}
              </div>
            </section>

            <section className="detail-block" aria-labelledby="rt-h">
              <h2 id="rt-h" className="block-h">Your rating</h2>
              <RatingEditor
                value={game.rating}
                onChange={(rating) => {
                  save({ rating });
                  setAnnounce(rating == null ? 'Rating cleared' : `Rating: ${rating} out of 10`);
                }}
              />
            </section>

            <section className="detail-block" aria-labelledby="nt-h">
              <h2 id="nt-h" className="block-h">
                Notes
                {!editingNotes && (
                  <button
                    ref={notesButton}
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => {
                      setNotesDraft(game.notes ?? '');
                      setEditingNotes(true);
                    }}
                  >
                    <Icon name="edit" className="icon-sm" />
                    {game.notes ? 'Edit notes' : 'Add notes'}
                  </button>
                )}
              </h2>
              {editingNotes ? (
                <form
                  className="notes-form"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const next = notesDraft.trim() === '' ? null : notesDraft;
                    if (next !== game.notes) save({ notes: next });
                    setEditingNotes(false);
                    requestAnimationFrame(() => notesButton.current?.focus());
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                      e.stopPropagation();
                      setEditingNotes(false);
                      requestAnimationFrame(() => notesButton.current?.focus());
                    }
                  }}
                >
                  <label className="sr-only" htmlFor="notes-ta">Notes</label>
                  <textarea
                    id="notes-ta"
                    className="textarea"
                    value={notesDraft}
                    autoFocus
                    onChange={(e) => setNotesDraft(e.target.value)}
                  />
                  <div className="form-actions">
                    <button type="button" className="btn" onClick={() => {
                      setEditingNotes(false);
                      requestAnimationFrame(() => notesButton.current?.focus());
                    }}>
                      Cancel
                    </button>
                    <button type="submit" className="btn btn-primary">Save notes</button>
                  </div>
                </form>
              ) : game.notes ? (
                <p className="notes prewrap">{game.notes}</p>
              ) : (
                <p className="muted">No notes yet.</p>
              )}
            </section>

            {description && (
              <section className="detail-block" aria-labelledby="ds-h">
                <h2 id="ds-h" className="block-h">
                  About <span className="block-note">from RAWG</span>
                </h2>
                <p className="desc prewrap">{description}</p>
              </section>
            )}

            <dl className="meta">
              <div>
                <dt>Added</dt>
                <dd>{formatDate(game.createdAt)}</dd>
              </div>
              <div>
                <dt>Last updated</dt>
                <dd>{formatDate(game.updatedAt)}</dd>
              </div>
              {game.rawgId != null && (
                <div>
                  <dt>Metadata</dt>
                  <dd>RAWG #{game.rawgId}</dd>
                </div>
              )}
            </dl>
          </div>
        </div>
      </article>
      <p className="sr-only" role="status" aria-live="polite">{announce}</p>

      {editing && (
        <Modal
          title={`Edit — ${game.title}`}
          onClose={() => {
            setEditing(false);
            requestAnimationFrame(() => editButton.current?.focus());
          }}
        >
          <GameForm
            initial={{
              title: game.title,
              platform: game.platform,
              status: game.status,
              rating: game.rating,
              notes: game.notes ?? '',
            }}
            platformOptions={platforms}
            submitLabel="Save changes"
            onCancel={() => {
              setEditing(false);
              requestAnimationFrame(() => editButton.current?.focus());
            }}
            onSubmit={async (v) => {
              const g = await updateGame(game.id, v);
              server.current = g;
              setGame(g);
              onChanged(g);
              setEditing(false);
              requestAnimationFrame(() => editButton.current?.focus());
            }}
          />
        </Modal>
      )}

      {confirming && (
        <ConfirmDelete
          title={game.title}
          busy={busy === 'delete'}
          error={deleteError}
          onCancel={() => {
            setConfirming(false);
            setDeleteError(null);
          }}
          onConfirm={remove}
        />
      )}
    </>
  );
}
