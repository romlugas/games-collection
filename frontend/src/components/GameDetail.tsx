import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ApiError, deleteCover, deleteGame, getGame, pickGameCover, refreshMetadata, updateGame, uploadCover } from '../api';
import { Icon } from '../icons';
import { formatDate, plainText } from '../textFormat';
import { OWNERSHIP, PROGRESS, STATUS_LABELS, type Game, type GameInput } from '../types';
import { ConfirmDelete, DiscardChanges } from './ConfirmDelete';
import { GameForm, type GameFormValues } from './GameForm';
import { IgdbCoverPicker } from './IgdbPickers';
import { keptCover } from '../rawgLinkModel';
import { EditHeading, Modal } from './Modal';
import { RawgSearch } from './RawgSearch';
import { RatingEditor } from './RatingEditor';
import { ShelfCover, StatusChoice } from './ShelfParts';
import { useToast } from './Toast';
import { consoleName, modelOrder, playsOn } from '../consoleModel';
import { isPcPlatform } from '../platformList';
import { consoleHref } from './ConsoleParts';
import { ConsoleMedia } from './ConsoleMedia';
import { onLinkClick } from './ShelfParts';
import { CONDITION_LABELS, type Console, type ModelPlatform } from '../types';

export { formatDate, plainText };

const EMPTY_VALUES: GameFormValues = { title: '', platform: '', status: 'owned', rating: null, notes: '' };

function toFormValues(g: Game): GameFormValues {
  return {
    title: g.title,
    platform: g.platform,
    status: g.status,
    progress: g.progress,
    rating: g.rating,
    notes: g.notes ?? '',
    releaseDate: g.releaseDate ?? '',
    genres: g.genres,
  };
}

type Patch = Partial<Pick<GameInput, 'status' | 'progress' | 'rating' | 'notes'>>;

/** The game detail screen: a page inside the app shell, opened from `?game=<id>`. */
export function GameDetail({
  id,
  initial,
  backLabel = 'Back to collection',
  metadataEnabled,
  games = [],
  onClose,
  onChanged,
  onDeleted,
  consoles = [],
  consolesLoaded = false,
  catalogue = null,
  onOpenConsole,
  onAddConsole,
  igdbEnabled = false,
}: {
  id: number;
  initial?: Game;
  backLabel?: string;
  metadataEnabled: boolean;
  /** The whole collection, for the "already in your collection" note of the RAWG link dialog. */
  games?: Game[];
  onClose: () => void;
  onChanged: (g: Game) => void;
  onDeleted: (game: Game) => void;
  /** ADR-16: the consoles list, for the "Plays on your console" block. */
  consoles?: Console[];
  consolesLoaded?: boolean;
  /** ADR-20: orders several units of one platform in release order. */
  catalogue?: ModelPlatform[] | null;
  onOpenConsole?: (c: Console) => void;
  onAddConsole?: (platform: string) => void;
  /** ADR-19: IGDB credentials are in force. */
  igdbEnabled?: boolean;
}) {
  const showToast = useToast();
  const [game, setGame] = useState<Game | null>(initial ?? null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [discard, setDiscard] = useState(false);
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [linking, setLinking] = useState(false);
  const [choosingCover, setChoosingCover] = useState(false);
  const coverButton = useRef<HTMLButtonElement>(null);
  const [busy, setBusy] = useState<'refresh' | 'delete' | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [editingNotes, setEditingNotes] = useState(false);
  const [notesDraft, setNotesDraft] = useState('');
  const [announce, setAnnounce] = useState('');
  const title = useRef<HTMLHeadingElement>(null);
  const editButton = useRef<HTMLButtonElement>(null);
  const editDeleteButton = useRef<HTMLButtonElement>(null);
  const editBase = useRef<GameFormValues>(game ? toFormValues(game) : EMPTY_VALUES);
  const deleteButton = useRef<HTMLButtonElement>(null);
  const notesButton = useRef<HTMLButtonElement>(null);

  // A slow initial read must not undo changes made while it was in flight.
  const revision = useRef(0);
  const load = useCallback(() => {
    const started = revision.current;
    setLoadError(null);
    let live = true;
    getGame(id)
      .then((g) => {
        if (live && started === revision.current) {
          server.current = g;
          setGame(g);
        }
      })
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
        const unsaved = { ...patch, ...queued.current };
        if ('notes' in unsaved) {
          setNotesDraft(unsaved.notes ?? '');
          setEditingNotes(true);
        }
        queued.current = {};
        if (server.current) setGame(server.current);
        showToast(`Couldn’t save: ${e instanceof Error ? e.message : 'request failed'}`, { tone: 'error' });
      }
    }
    saving.current = false;
  }, [id, onChanged, showToast]);

  const save = useCallback(
    (patch: Patch) => {
      revision.current++;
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
          {backLabel}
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

  const closeEdit = () => {
    setDirty(false);
    setSubmitting(false);
    setDiscard(false);
    setEditing(false);
    requestAnimationFrame(() => editButton.current?.focus());
  };

  const requestCloseEdit = () => {
    if (submitting || confirming || discard || busy) return;
    if (dirty) setDiscard(true);
    else closeEdit();
  };

  const refresh = async () => {
    revision.current++;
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

  const released = formatDate(game.releaseDate);
  const canRefresh = metadataEnabled && game.rawgId != null;

  return (
    <>
      <div className="game-toolbar">
        <button type="button" className="btn btn-ghost btn-sm detail-back" onClick={onClose}>
          <Icon name="chevron-left" className="icon-sm" />
          {backLabel}
        </button>
        <button ref={editButton} type="button" className="btn btn-primary" disabled={busy !== null} onClick={() => {
          editBase.current = toFormValues(game);
          setEditing(true);
        }}>
          <Icon name="edit" className="icon-sm" />
          Edit
        </button>
      </div>
      <article className="detail-page game-page" aria-labelledby="gd-title">
        <header className="game-hero">
          {game.coverUrl && (
            <img key={game.coverUrl} className="game-landscape" src={game.coverUrl} alt="" onError={e => { e.currentTarget.hidden = true; }} />
          )}
          <div className="game-poster">
            <ShelfCover game={game} />
            {igdbEnabled && !game.coverUrl && (
              <button type="button" className="btn ig-incover" onClick={() => setChoosingCover(true)}>
                <Icon name="image" className="icon-sm" />
                <span>Choose cover</span>
              </button>
            )}
          </div>
          <div className="game-heading">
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
          </div>
        </header>
        <div className="game-content">
          <div className="detail-main">
            <section className="detail-block" aria-labelledby="st-h">
              <h2 id="st-h" className="block-h">Collection</h2>
              <div className="segmented ownership" role="group" aria-labelledby="st-h">
                {OWNERSHIP.map((s) => (
                  <button
                    key={s}
                    type="button"
                    aria-pressed={game.status === s}
                    onClick={() => {
                      if (game.status === s) return;
                      save({ status: s, progress: null });
                      setAnnounce(`Collection: ${STATUS_LABELS[s]}`);
                    }}
                  >
                    <StatusChoice status={s} />
                  </button>
                ))}
              </div>
            </section>

            {game.status === 'owned' && (
              <section className="detail-block" aria-labelledby="progress-h">
                <div className="progress-heading">
                  <h2 id="progress-h" className="block-h">Status</h2>
                  {game.progress && (
                    <button className="btn btn-ghost btn-sm" type="button" onClick={() => {
                      save({ progress: null });
                      setAnnounce('Status cleared');
                    }}>Clear status</button>
                  )}
                </div>
                <div className="segmented progress-options" role="group" aria-labelledby="progress-h">
                  {PROGRESS.map((s) => (
                    <button key={s} type="button" aria-pressed={game.progress === s} onClick={() => {
                      if (game.progress === s) return;
                      save({ progress: s });
                      setAnnounce(`Status: ${STATUS_LABELS[s]}`);
                    }}>
                      <StatusChoice status={s} />
                    </button>
                  ))}
                </div>
              </section>
            )}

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

            {consolesLoaded && !isPcPlatform(game.platform) && (() => {
              const mine = playsOn(consoles, game.platform, modelOrder(catalogue));
              // A wished game with no matching console has nothing useful to say here.
              if (mine.length === 0 && game.status === 'wishlist') return null;
              return (
                <section className="detail-block" aria-labelledby="po-h">
                  <h2 id="po-h" className="block-h">Plays on your console</h2>
                  <div className="runs-on">
                    {mine.length > 0 ? (
                      <ul aria-label={`Your ${game.platform} consoles`}>
                        {mine.map((c) => (
                          <li key={c.id}>
                            <a className="rc" href={consoleHref(c.id, '/consoles')} onClick={(e) => onLinkClick(e, () => onOpenConsole?.(c))}>
                              <ConsoleMedia console={c} size="sm" />
                              <span>
                                <b>{consoleName(c)}</b>
                                {c.condition && <small>{CONDITION_LABELS[c.condition]}</small>}
                              </span>
                            </a>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="none">
                        No {game.platform} console in your collection.{' '}
                        <button type="button" className="link-btn" onClick={() => onAddConsole?.(game.platform)}>Add a console</button>
                      </p>
                    )}
                  </div>
                </section>
              );
            })()}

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
              <div>
                <dt>Cover</dt>
                <dd>
                  {!game.coverUrl
                    ? 'None yet'
                    : game.coverSource === 'upload'
                      ? 'Uploaded by you'
                      : game.coverSource === 'igdb'
                        ? 'From IGDB · kept when you refresh metadata'
                        : 'From RAWG'}
                </dd>
              </div>
              <div>
                <dt>Metadata</dt>
                <dd>
                  {game.rawgId != null
                    ? `RAWG #${game.rawgId}`
                    : metadataEnabled
                      ? 'Not linked to RAWG'
                      : 'Not linked · RAWG search is off on this server'}
                </dd>
              </div>
            </dl>
          </div>
          <div className="detail-actions" role="group" aria-label="Manage game">
            <h2>Manage game</h2>
            {canRefresh && (
              <button type="button" className="btn" onClick={refresh} disabled={busy !== null}>
                <Icon name="refresh" className="icon-sm" />
                {busy === 'refresh' ? 'Refreshing…' : 'Refresh metadata'}
              </button>
            )}
            {metadataEnabled && (
              <button type="button" className="btn" onClick={() => setLinking(true)} disabled={busy !== null}>
                <Icon name="link" className="icon-sm" />
                {game.rawgId == null ? 'Link to RAWG' : 'Fix RAWG link'}
              </button>
            )}
            {igdbEnabled && (
              <button ref={coverButton} type="button" className="btn" onClick={() => setChoosingCover(true)} disabled={busy !== null}>
                <Icon name="image" className="icon-sm" />
                <span>Choose cover<span className="ig-suffix"> (IGDB)</span></span>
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
      </article>
      <p className="sr-only" role="status" aria-live="polite">{announce}</p>

      {editing && (
        <Modal
          title={`Edit — ${game.title}`}
          heading={
            <EditHeading label="Edit game" name={game.title}>
              <ShelfCover game={game} />
            </EditHeading>
          }
          className="edit-game edit-dialog"
          onClose={requestCloseEdit}
          exitOnClose={!dirty && !submitting && !busy}
          hideClose={submitting}
        >
          <GameForm
            manual={game.rawgId == null}
            editing
            blocked={busy !== null}
            onDirtyChange={setDirty}
            onSavingChange={setSubmitting}
            initial={editBase.current}
            submitLabel="Save changes"
            currentCover={game.rawgId == null && keptCover(game) ? game.coverUrl : null}
            extra={
              game.rawgId != null && (
                <div className="linked">
                  <div>
                    <strong><Icon name="link" className="icon-sm" />Linked to RAWG #{game.rawgId}</strong>
                    <p>
                      {game.coverSource === 'upload' || game.coverSource === 'igdb'
                        ? `Release date, genres and description. Your ${game.coverSource === 'igdb' ? 'IGDB' : 'uploaded'} cover is kept.`
                        : 'Release date, genres, description and cover.'}
                    </p>
                  </div>
                  {metadataEnabled && (
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={refresh}
                      disabled={busy !== null || submitting}
                      aria-label={busy === 'refresh' ? 'Refreshing…' : 'Refresh metadata'}
                      title="Refresh metadata"
                    >
                      <Icon name="refresh" className="icon-sm" />
                      <span>{busy === 'refresh' ? 'Refreshing…' : 'Refresh metadata'}</span>
                    </button>
                  )}
                </div>
              )
            }
            footerStart={
              <button
                ref={editDeleteButton}
                aria-label="Delete game"
                disabled={submitting || busy !== null}
                type="button"
                className="btn btn-danger-outline"
                onClick={() => setConfirming(true)}
              >
                <Icon name="trash" className="icon-sm" />
                <span>Delete game</span>
              </button>
            }
            onCancel={requestCloseEdit}
            onSubmit={async (v, cover, removeCover) => {
              revision.current++;
              const base = editBase.current;
              const patch: Partial<GameInput> = {};
              if (v.title !== base.title) patch.title = v.title;
              if (v.platform !== base.platform) patch.platform = v.platform;
              if (v.status !== base.status) patch.status = v.status;
              if (v.progress !== base.progress) patch.progress = v.progress;
              if (v.rating !== base.rating) patch.rating = v.rating;
              if (v.notes !== (base.notes.trim() || null)) patch.notes = v.notes;
              if (v.releaseDate !== undefined && v.releaseDate !== (base.releaseDate || null)) patch.releaseDate = v.releaseDate;
              if (v.genres && v.genres.join('\n') !== (base.genres ?? []).join('\n')) patch.genres = v.genres;
              let g = server.current ?? game;
              const apply = (next: Game) => {
                g = next;
                server.current = next;
                setGame(next);
                onChanged(next);
              };
              if (Object.keys(patch).length > 0) {
                apply(await updateGame(game.id, patch));
                editBase.current = toFormValues(g);
              }
              try {
                if (cover) apply(await uploadCover(game.id, cover));
                else if (removeCover) apply(await deleteCover(game.id));
              } catch (e) {
                const why =
                  e instanceof ApiError && e.status === 413
                    ? 'the image is larger than 5 MiB'
                    : e instanceof ApiError && e.status === 415
                      ? 'the file is not a JPG, PNG or WebP image'
                      : e instanceof Error
                        ? e.message
                        : 'request failed';
                throw new Error(`Your changes were saved, but the cover was not updated: ${why}.`);
              }
              closeEdit();
            }}
          />
        </Modal>
      )}

      {linking && (
        <RawgSearch
          target={{
            kind: 'game',
            game,
            games,
            onLinked: (g) => {
              revision.current++;
              server.current = g;
              setGame(g);
              onChanged(g);
              setLinking(false);
              setAnnounce('Game data replaced from RAWG');
              showToast('Game data replaced from RAWG');
            },
          }}
          initialQuery={game.title}
          onClose={() => setLinking(false)}
        />
      )}

      {choosingCover && (
        <IgdbCoverPicker
          title={game.title}
          platform={game.platform}
          uploadedCover={game.coverSource === 'upload' ? game.coverUrl : null}
          onClose={() => setChoosingCover(false)}
          onApply={async (r) => {
            revision.current++;
            const g = await pickGameCover(game.id, r.imageId);
            // Only the cover fields: a change still being saved stays on screen.
            const merged = { ...(server.current ?? game), coverUrl: g.coverUrl, coverSource: g.coverSource, updatedAt: g.updatedAt };
            server.current = merged;
            setGame({ ...merged, ...queued.current });
            onChanged(merged);
            setChoosingCover(false);
            showToast('Cover updated from IGDB');
            // The button inside an empty cover is gone: leave focus on the one in the actions.
            requestAnimationFrame(() => {
              if (document.activeElement === document.body) coverButton.current?.focus();
            });
          }}
        />
      )}

      {discard && <DiscardChanges onKeep={() => setDiscard(false)} onDiscard={closeEdit} />}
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
