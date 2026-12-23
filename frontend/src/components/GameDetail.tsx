import { useReadOnly } from '../offline/device';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { duration, saveSteamGame, shelfGame, steam, type Metadata, type VirtualGame } from '../steam';
import { ApiError, deleteCover, deleteGame, getGame, setGamePhoto, pickGameCover, refreshMetadata, updateGame, uploadCover } from '../api';
import { Icon } from '../icons';
import { formatDate, plainText } from '../textFormat';
import { OWNERSHIP, PROGRESS, STATUS_LABELS, type Game, type GameInput, type PhotoSlot } from '../types';
import { ConfirmDelete, DiscardChanges } from './ConfirmDelete';
import { GameForm, type GameFormValues } from './GameForm';
import { IgdbCoverPicker } from './IgdbPickers';
import { keptCover } from '../rawgLinkModel';
import { EditHeading, Modal } from './Modal';
import { RawgSearch } from './RawgSearch';
import { RatingEditor } from './RatingEditor';
import { PersonalSection } from './GamePersonal';
import { ActionMenu, Rating, ShelfCover, StatusChoice } from './ShelfParts';
import { useToast } from './Toast';
import { consoleName, modelOrder, playsOn } from '../consoleModel';
import { isPcPlatform } from '../platformList';
import { consoleHref } from './ConsoleParts';
import { ConsoleMedia } from './ConsoleMedia';
import { onLinkClick } from './ShelfParts';
import { type Console, type ModelPlatform } from '../types';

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

type Patch = Partial<Pick<GameInput, 'status' | 'progress' | 'rating' | 'notes' | 'favorite'>>;

/** The game detail screen: a page inside the app shell, opened from `?game=<id>`. */
export function GameDetail({
  id,
  initial,
  virtual,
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
  virtual?: { copy: VirtualGame; onMetadata: (match: Metadata) => void };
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
  const readOnly = useReadOnly();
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
  const [zoom, setZoom] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [pending, setPending] = useState(false);
  const notesButton = useRef<HTMLButtonElement>(null);

  // A slow initial read must not undo changes made while it was in flight.
  const revision = useRef(0);
  const load = useCallback(() => {
    if (virtual || readOnly) return;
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
  }, [id, virtual, readOnly]);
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
    setPending(true);
    while (Object.keys(queued.current).length > 0) {
      const patch = queued.current;
      queued.current = {};
      try {
        const g = virtual ? await saveSteamGame(server.current!, patch) : await updateGame(id, patch);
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
    setPending(false);
  }, [id, onChanged, showToast, virtual]);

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
        {readOnly ? <p>This game isn’t in your offline copy.</p> : loadError ? (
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
      if (virtual) await steam('games/'+game.id, undefined, 'DELETE');
      else await deleteGame(game.id);
      onDeleted(game);
    } catch (e) {
      setDeleteError(e instanceof Error ? e.message : 'Delete failed');
      setBusy(null);
    }
  };

  const savePersonal = async (request: Promise<Game>) => {
    revision.current++;
    const next = await request;
    server.current = next;
    setGame(next);
    onChanged(next);
  };
  const personal = {
    game,
    disabled: pending || busy !== null,
    onSave: (patch: Pick<Game, 'copyDetails' | 'playthrough'>) => savePersonal(updateGame(game.id, patch)),
    onPhoto: (slot: PhotoSlot, file: File | null) => savePersonal(setGamePhoto(game.id, slot, file)),
  };
  const backdrop = game.coverSource === 'rawg' && game.coverUrl ? game.coverUrl : game.backdropUrl ?? game.coverUrl;
  const logo = consoles.find(c => c.platform === game.platform && c.imageUrl)?.imageUrl;
  const released = virtual ? game.releaseDate : formatDate(game.releaseDate);
  const canRefresh = metadataEnabled && game.rawgId != null;

  return (
    <>
      <div className="game-toolbar">
        <button type="button" className="btn btn-ghost btn-sm detail-back" onClick={onClose}>
          <Icon name="chevron-left" className="icon-sm" />
          {backLabel}
        </button>
        {!readOnly && <div className="game-tools">
          <button ref={editButton} type="button" className="btn btn-primary" disabled={personal.disabled} onClick={() => {
            editBase.current = toFormValues(game);
            setEditing(true);
          }}>
            <Icon name="edit" className="icon-sm" />
            Edit
          </button>
          <ActionMenu label="Manage game" menuLabel="Manage game" disabled={personal.disabled} items={[
            ...(canRefresh ? [{ label: 'Refresh metadata', onClick: refresh }] : []),
            ...(metadataEnabled ? [{ label: game.rawgId == null ? 'Link to RAWG' : 'Fix RAWG link', onClick: () => setLinking(true) }] : []),
            { label: 'Delete', onClick: () => setConfirming(true) },
          ]} />
        </div>}
      </div>
      {busy === 'refresh' && <p role="status">Refreshing metadata…</p>}
      <article className="detail-page game-page" aria-labelledby="gd-title">
        <header className="game-hero">
          {backdrop && (
            <img key={backdrop} className="game-landscape" src={backdrop} alt="" referrerPolicy="no-referrer"
              onError={e => {
                if (game.coverUrl && e.currentTarget.getAttribute('src') !== game.coverUrl) e.currentTarget.src = game.coverUrl;
                else e.currentTarget.hidden = true;
              }} />
          )}
          <div className="game-poster">
            {game.coverUrl ? (
              <button type="button" className="poster-zoom" aria-label="View full cover" onClick={() => setZoom(true)}>
                <ShelfCover game={game} />
              </button>
            ) : <ShelfCover game={game} />}
            {!readOnly && igdbEnabled && (
              <button ref={coverButton} type="button" className="poster-change" aria-label="Choose cover (IGDB)"
                title="Choose cover (IGDB)" disabled={personal.disabled} onClick={() => setChoosingCover(true)}>
                <Icon name="image" className="icon-sm" /><span>Choose cover</span>
              </button>
            )}
          </div>
          <div className="game-heading">
            <div className="chips">
              <span className="chip chip-static">
                {logo ? <img className="game-platform-logo" src={logo} alt="" /> : <Icon name="gamepad" className="icon-sm" />}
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
        <div className="game-quick">
          {readOnly ? <>
            <StatusChoice status={game.status} />
            {game.progress && <StatusChoice status={game.progress} />}
            <Rating rating={game.rating} showNumber />
            {game.favorite && <span className="chip chip-static"><Icon name="heart" />Favorite</span>}
          </> : game.status === 'owned' ? <>
            {virtual ? <span className="game-choice"><StatusChoice status="owned" /></span> : <label className="game-choice">
              <StatusChoice status={game.status} /><Icon name="chevron-down" className="icon-sm" />
              <select aria-label="Collection" value={game.status} disabled={!!busy}
                onChange={() => { save({ status: 'wishlist', progress: null }); setAnnounce('Moved to wishlist'); }}>
                {OWNERSHIP.map(s => <option value={s} key={s}>{STATUS_LABELS[s]}</option>)}
              </select>
            </label>}
            <label className="game-choice">
              {game.progress ? <StatusChoice status={game.progress} /> : <span className="status unset">Set status</span>}
              <Icon name="chevron-down" className="icon-sm" />
              <select aria-label="Status" value={game.progress ?? ''} disabled={!!busy} onChange={e => {
                const progress = PROGRESS.find(s => s === e.target.value) ?? null;
                save({ progress });
                setAnnounce(progress ? STATUS_LABELS[progress] : 'Status cleared');
              }}>
                <option value="">{game.progress ? 'Clear status' : 'Not set'}</option>
                {PROGRESS.map(s => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
              </select>
            </label>
            <RatingEditor value={game.rating} disabled={!!busy} onChange={rating => {
              save({ rating });
              setAnnounce(rating == null ? 'Rating cleared' : `Rating: ${rating} out of 10`);
            }} />
          </> : <>
            <StatusChoice status="wishlist" />
            <button type="button" className="btn btn-primary" disabled={!!busy} onClick={() => {
              save({ status: 'owned', progress: null });
              setAnnounce('Added to collection');
            }}><Icon name="plus" className="icon-sm" /> Add to collection</button>
          </>}
          {!readOnly && <button type="button" className="icon-btn game-favorite" aria-label="Favorite" aria-pressed={!!game.favorite}
            title={game.favorite ? 'Remove from favorites' : 'Add to favorites'} disabled={!!busy}
            onClick={() => save({ favorite: !game.favorite })}><Icon name="heart" /></button>}
        </div>
        <div className="game-content">
          <div className="detail-main">
            {virtual ? (
              <section className="detail-block personal" aria-label="My playthrough">
                <h2 className="block-h"><Icon name="gamepad" />My playthrough</h2>
                <dl className="play-metrics">
                  <div><dt>Steam playtime</dt><dd>{duration(virtual.copy.minutes)}</dd></div>
                </dl>
              </section>
            ) : game.status === 'owned' && <PersonalSection section="playthrough" {...personal} />}
            <section className="detail-block" aria-labelledby="nt-h">
              <h2 id="nt-h" className="block-h">
                Notes
                {!readOnly && !editingNotes && (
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
                    maxLength={virtual ? 5000 : undefined}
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
                <p className="desc prewrap">{!expanded && description.length > 360 ? description.slice(0, 360).trimEnd() + '…' : description}</p>
                {description.length > 360 && <button className="btn btn-ghost btn-sm read-more" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
                  {expanded ? 'Show less' : 'Read more'}
                </button>}
              </section>
            )}

            <details className="game-technical">
              <summary>Technical details</summary>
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
                          ? virtual ? 'From IGDB' : 'From IGDB · kept when you refresh metadata'
                          : 'From RAWG'}
                  </dd>
                </div>
                <div>
                  <dt>Metadata</dt>
                  <dd>
                    {virtual ? (virtual.copy.metadata ? 'IGDB #' + virtual.copy.metadata.igdbId : 'Steam') : game.rawgId != null
                      ? `RAWG #${game.rawgId}`
                      : metadataEnabled
                        ? 'Not linked to RAWG'
                        : 'Not linked · RAWG search is off on this server'}
                  </dd>
                </div>
              </dl>
            </details>
          </div>
          <div className="game-aside">
            {virtual ? (
              <section className="detail-block personal" aria-label="My copy">
                <h2 className="block-h"><Icon name="layers" />My copy</h2>
                <dl className="personal-list">
                  <div><dt>Format</dt><dd>Digital</dd></div>
                  <div><dt>Store</dt><dd>Steam</dd></div>
                  <div><dt>AppID</dt><dd>{game.id}</dd></div>
                  <div><dt>Last synced</dt><dd>{new Date(virtual.copy.synced).toLocaleString()}</dd></div>
                </dl>
                {!readOnly && <a className="btn btn-ghost btn-sm" href={'https://store.steampowered.com/app/'+game.id+'/'} target="_blank" rel="noreferrer">
                  <Icon name="link" className="icon-sm" />View on Steam
                </a>}
              </section>
            ) : <PersonalSection section="copyDetails" {...personal} />}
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
                              </span>
                            </a>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="none">
                        No {game.platform} console in your collection.{' '}
                        {!readOnly && <button type="button" className="link-btn" onClick={() => onAddConsole?.(game.platform)}>Add a console</button>}
                      </p>
                    )}
                  </div>
                </section>
              );
            })()}
          </div>
        </div>
      </article>
      <p className="sr-only" role="status" aria-live="polite">{announce}</p>

      {zoom && game.coverUrl && (
        <Modal title={game.title} className="cover-viewer" onClose={() => setZoom(false)}>
          <img className="photo-preview" src={game.coverUrl} alt={game.title + ' cover'} />
        </Modal>
      )}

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
            steamCopy={!!virtual}
            manual={!virtual && game.rawgId == null}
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
                apply(virtual ? await saveSteamGame(g, patch) : await updateGame(game.id, patch));
                editBase.current = toFormValues(g);
              }
              if (virtual) return closeEdit();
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
          steamId={virtual?.copy.appId}
          title={game.title}
          platform={game.platform}
          uploadedCover={game.coverSource === 'upload' ? game.coverUrl : null}
          onClose={() => setChoosingCover(false)}
          onApply={async (r, query) => {
            revision.current++;
            if (virtual) {
              const matches = await steam<Metadata[]>('games/'+game.id+'/matches', {query, igdbId:r.igdbId});
              const match = matches.find(m => m.igdbId === r.igdbId);
              if (!match) throw new Error('Search again to confirm this match.');
              const {coverUrl,coverSource,genres,releaseDate} = shelfGame({...virtual.copy, metadata:match});
              const merged = {...(server.current ?? game),coverUrl,coverSource,genres,releaseDate};
              server.current = merged;
              setGame({...merged,...queued.current});
              virtual.onMetadata(match);
              setChoosingCover(false);
              showToast('Steam cover and metadata updated');
              return;
            }
            const g = await pickGameCover(game.id, r.imageId);
            // Only the cover fields: a change still being saved stays on screen.
            const merged = { ...(server.current ?? game), coverUrl: g.coverUrl, coverSource: g.coverSource, updatedAt: g.updatedAt };
            server.current = merged;
            setGame({ ...merged, ...queued.current });
            onChanged(merged);
            setChoosingCover(false);
            showToast('Cover updated from IGDB');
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
          body={virtual ? 'Remove this virtual copy, its notes and rating, and exclude it from future Steam imports? Physical copies stay unchanged.' : undefined}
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
