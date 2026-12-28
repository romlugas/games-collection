import { useReadOnly } from '../offline/device';
import { useEffect, useRef, useState } from 'react';
import { pickConsoleLogo, removeConsoleLogo, setConsolePhoto } from '../api';
import { catalogueKey } from '../consolePhotos';
import { consoleHue, consoleName, consoleSubtitle, findModel, gamesOnPlatform, modelOrder, playsOn } from '../consoleModel';
import { Icon } from '../icons';
import { formatEur } from '../money';
import { isPcPlatform, PLATFORM_GROUPS } from '../platformList';
import { CONDITION_LABELS, CONSOLE_STATUSES, type Console, type ConsoleInput, type Game, type ModelPlatform } from '../types';
import { collectionHref, CondBadge, consoleHref } from './ConsoleParts';
import { ConsoleLogo, ConsoleMedia } from './ConsoleMedia';
import { DeltaText } from './Consoles';
import { formatDate } from './GameDetail';
import { IgdbLogoPicker } from './IgdbPickers';
import { gameHref, onLinkClick, ShelfCover, StatusLabel } from './ShelfParts';
import { useToast } from './Toast';

const STATUS_NAME = { owned: 'Owned', wishlist: 'Wishlist' } as const;

/** Serial number: hidden until "Show" is pressed (board decision, ADR-16); "Copy" exists only while it is shown. */
export function SerialNumber({ serial, onAnnounce }: { serial: string; onAnnounce?: (msg: string) => void }) {
  const [shown, setShown] = useState(false);
  const showToast = useToast();
  useEffect(() => {
    const hide = () => { if (document.hidden) setShown(false); };
    document.addEventListener('visibilitychange', hide);
    return () => document.removeEventListener('visibilitychange', hide);
  }, []);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(serial);
      onAnnounce?.('Serial number copied');
    } catch {
      showToast('Couldn’t copy. Select the number and copy it by hand.', { tone: 'error' });
    }
  };
  return (
    <span className="serial">
      {shown ? <span className="serial-val">{serial}</span> : (
        <>
          <span className="serial-hidden" aria-hidden="true">••••••••</span>
          <span className="sr-only">Serial number hidden</span>
        </>
      )}
      <button type="button" className="btn btn-sm" aria-pressed={shown}
        aria-label={shown ? 'Hide serial number' : 'Show serial number'} onClick={() => setShown((s) => !s)}>
        <Icon name={shown ? 'eye-off' : 'eye'} className="icon-sm" />
        {shown ? 'Hide' : 'Show'}
      </button>
      {shown && (
        <button type="button" className="icon-btn" aria-label="Copy serial number" title="Copy" onClick={() => void copy()}>
          <Icon name="copy" className="icon-sm" />
        </button>
      )}
    </span>
  );
}

export function ConsoleDetail({
  console: c,
  loaded,
  error,
  games,
  consoles = [],
  catalogue = null,
  backLabel,
  onClose,
  onEdit,
  onDelete,
  onPatch,
  onOpenGame,
  onShowGames,
  onAddGame,
  onAddAnother,
  onOpenConsole,
  onRetry,
  igdbEnabled = false,
  onImageChanged,
}: {
  console: Console | undefined;
  loaded: boolean;
  error: string | null;
  games: Game[];
  /** All consoles, for "Your other PS3 consoles". */
  consoles?: Console[];
  catalogue?: ModelPlatform[] | null;
  backLabel: string;
  onClose: () => void;
  onEdit: (c: Console) => void;
  onDelete: (c: Console) => void;
  onPatch: (c: Console, patch: ConsoleInput) => Promise<boolean | void>;
  onOpenGame: (g: Game) => void;
  onShowGames: (platform: string) => void;
  onAddGame: () => void;
  /** ADR-20: opens the Add dialog prefilled from this unit. */
  onAddAnother?: (c: Console) => void;
  onOpenConsole?: (c: Console) => void;
  onRetry: () => void;
  /** ADR-19: IGDB credentials are in force. Removing a logo works without them. */
  igdbEnabled?: boolean;
  /** Server response after a photo or logo change. */
  onImageChanged?: (c: Console) => void;
}) {
  const title = useRef<HTMLHeadingElement>(null);
  const notesButton = useRef<HTMLButtonElement>(null);
  const [saving, setSaving] = useState(false);
  const [editingNotes, setEditingNotes] = useState(false);
  const [draft, setDraft] = useState('');
  const [announce, setAnnounce] = useState('');
  const [picking, setPicking] = useState(false);
  const [removingLogo, setRemovingLogo] = useState(false);
  const chooseLogo = useRef<HTMLButtonElement>(null);
  const photoInput = useRef<HTMLInputElement>(null);
  const photoButton = useRef<HTMLButtonElement>(null);
  const [changingPhoto, setChangingPhoto] = useState(false);
  const showToast = useToast();
  const readOnly = useReadOnly();
  const shown = c != null;
  useEffect(() => {
    if (shown) title.current?.focus({ preventScroll: true });
  }, [shown]);

  if (!c) {
    return (
      <div className="detail-state" role={error || loaded ? 'alert' : 'status'}>
        <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
          <Icon name="chevron-left" className="icon-sm" />
          {backLabel}
        </button>
        {error ? (
          <>
            <p className="form-error">Couldn’t load this console: {error}</p>
            <button type="button" className="btn" onClick={onRetry}>Try again</button>
          </>
        ) : loaded ? (
          <p>This console no longer exists.</p>
        ) : (
          <p className="muted">Loading…</p>
        )}
      </div>
    );
  }

  const isOwned = c.status === 'owned';
  const own = gamesOnPlatform(games, c.platform);
  const pc = isPcPlatform(c.platform);
  const group = PLATFORM_GROUPS.find((g) => g.platforms.includes(c.platform))?.label.replace(' consoles', ' console');
  const model = findModel(catalogue, c.model);
  const photoKey = catalogueKey(c);
  const changePhoto = async (file: File | null) => {
    if (changingPhoto || !onImageChanged) return;
    setChangingPhoto(true);
    try {
      onImageChanged(await setConsolePhoto(c.id, file));
      showToast(file ? 'Photo saved' : 'Photo removed');
      photoButton.current?.focus();
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Couldn’t change the photo', { tone: 'error' });
    } finally {
      setChangingPhoto(false);
    }
  };
  const others = playsOn(consoles, c.platform, modelOrder(catalogue)).filter((x) => x.id !== c.id);
  const sub = consoleSubtitle(c);
  const diff = c.purchasePrice != null && c.estimatedValue != null ? c.estimatedValue - c.purchasePrice : null;
  const removeLogo = async () => {
    if (removingLogo) return;
    setRemovingLogo(true);
    try {
      onImageChanged?.(await removeConsoleLogo(c.id));
      showToast('Logo removed');
      // The button is gone: focus goes to "Choose logo", or to the title when IGDB is off.
      (chooseLogo.current ?? title.current)?.focus();
    } catch (e) {
      showToast(`Couldn’t remove the logo: ${e instanceof Error ? e.message : 'request failed'}`, { tone: 'error' });
    } finally {
      setRemovingLogo(false);
    }
  };
  const closeNotes = () => {
    setEditingNotes(false);
    requestAnimationFrame(() => notesButton.current?.focus());
  };

  return (
    <>
      <div className="game-toolbar">
        <button type="button" className="btn btn-ghost btn-sm detail-back" onClick={onClose}>
          <Icon name="chevron-left" className="icon-sm" />
          {backLabel}
        </button>
        {!readOnly && <button type="button" className="btn btn-primary" onClick={() => onEdit(c)} disabled={saving}>
          <Icon name="edit" className="icon-sm" />
          Edit
        </button>}
      </div>
      <article className="cdetail" aria-labelledby="cd-title" style={{ '--h': consoleHue(c.platform) } as React.CSSProperties}>
        <header className="console-hero">
          <ConsoleMedia console={c} size="lg" />
          <div>
            <div className="chips">
              <span className="chip chip-static">
                <Icon name="console" className="icon-sm" />
                {group ?? 'Console'}
              </span>
              {isOwned && <CondBadge condition={c.condition} />}
            </div>
            <h1 id="cd-title" className="cdetail-title" tabIndex={-1} ref={title}>
              {c.platform}
              {sub && <span>{sub}</span>}
            </h1>
          </div>
        </header>
        <div className="cdetail-grid">
          <div className="cdetail-info">
            <section className="cblock" aria-labelledby="cs-h">
              <h2 id="cs-h" className="block-h">Status</h2>
              <div className="segmented" role="group" aria-labelledby="cs-h">
                {CONSOLE_STATUSES.map((s) => (
                  <button
                    key={s}
                    type="button"
                    aria-pressed={c.status === s}
                    disabled={saving || readOnly}
                    onClick={async () => {
                      if (c.status === s) return;
                      setSaving(true);
                      try {
                        if (await onPatch(c, { status: s }) !== false) setAnnounce('Status: ' + STATUS_NAME[s]);
                      } finally {
                        setSaving(false);
                      }
                    }}
                  >
                    <span className={`status ${s}`} style={{ border: 0, background: 'none', padding: 0 }}><StatusLabel status={s} /></span>
                  </button>
                ))}
              </div>
            </section>

            <section className="cblock" aria-labelledby="cf-h">
              <h2 id="cf-h" className="block-h">Details</h2>
              <dl className="facts">
                {(c.model || c.modelLabel) && (
                  <div>
                    <dt>Model</dt>
                    <dd>
                      {c.modelLabel ?? model?.label}
                      {model && (model.codes || model.year) && <small>{[model.codes, model.year].filter(Boolean).join(' · ')}</small>}
                    </dd>
                  </div>
                )}
                {c.edition && <div><dt>Edition / colour</dt><dd>{c.edition}</dd></div>}
                {isOwned && c.condition && (
                  <div><dt>Condition</dt><dd><CondBadge condition={c.condition} /></dd></div>
                )}
                {isOwned && c.purchaseDate && <div><dt>Purchased</dt><dd>{formatDate(c.purchaseDate)}</dd></div>}
                {isOwned && <div><dt>Paid</dt><dd>{c.purchasePrice != null ? formatEur(c.purchasePrice) : '—'}</dd></div>}
                <div>
                  <dt>{isOwned ? 'Estimated value' : 'Expected price'}</dt>
                  <dd>
                    {c.estimatedValue != null ? formatEur(c.estimatedValue) : '—'}
                    {isOwned && diff != null && <small><DeltaText diff={diff} /></small>}
                  </dd>
                </div>
                {isOwned && c.serialNumber && (
                  <div className="serial-fact">
                    <dt>Serial number</dt>
                    <dd><SerialNumber key={c.serialNumber} serial={c.serialNumber} onAnnounce={setAnnounce} /></dd>
                  </div>
                )}
              </dl>
            </section>

            {isOwned && (
              <section className="cblock" aria-labelledby="ca-h">
                <h2 id="ca-h" className="block-h">
                  Accessories <span className="block-note">· what you own</span>
                </h2>
                {c.accessories.length ? (
                  <ul className="acc">
                    {c.accessories.map((a, i) => (
                      <li key={`${a.name}-${i}`}>
                        <Icon name="check" className="icon-sm" />
                        {a.name}
                        <span className="qty"><span aria-hidden="true">× </span><span className="sr-only">quantity </span>{a.quantity}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="muted">No accessories listed. Add the ones you own from Edit.</p>
                )}
              </section>
            )}

            <section className="cblock" aria-labelledby="cn-h">
              <h2 id="cn-h" className="block-h">
                Notes
                {!readOnly && !editingNotes && (
                  <button
                    ref={notesButton}
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => {
                      setDraft(c.notes ?? '');
                      setEditingNotes(true);
                    }}
                  >
                    <Icon name="edit" className="icon-sm" />
                    {c.notes ? 'Edit notes' : 'Add notes'}
                  </button>
                )}
              </h2>
              {editingNotes ? (
                <form
                  className="notes-form"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (saving) return;
                    const next = draft.trim() === '' ? null : draft;
                    setSaving(true);
                    try {
                      if (next === c.notes || await onPatch(c, { notes: next }) !== false) closeNotes();
                    } finally {
                      setSaving(false);
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                      e.stopPropagation();
                      if (!saving) closeNotes();
                    }
                  }}
                >
                  <label className="sr-only" htmlFor="cn-ta">Notes</label>
                  <textarea id="cn-ta" readOnly={saving} className="textarea" value={draft} autoFocus maxLength={2000} onChange={(e) => setDraft(e.target.value)} />
                  <div className="form-actions">
                    <button type="button" className="btn" disabled={saving} onClick={closeNotes}>Cancel</button>
                    <button type="submit" className="btn btn-primary" disabled={saving}>Save notes</button>
                  </div>
                </form>
              ) : c.notes ? (
                <p className="notes prewrap">{c.notes}</p>
              ) : (
                <p className="muted">No notes yet.</p>
              )}
            </section>

            {others.length > 0 && (
              <section className="cblock" aria-labelledby="co-oh">
                <h2 id="co-oh" className="block-h">Your other {c.platform} consoles</h2>
                <div className="runs-on">
                  <ul>
                    {others.map((o) => (
                      <li key={o.id}>
                        <a className="rc" href={consoleHref(o.id, '/consoles')} onClick={(e) => onLinkClick(e, () => onOpenConsole?.(o))}>
                          <ConsoleMedia console={o} size="sm" />
                          <span>
                            <b>{consoleName(o)}</b>
                            {o.condition && <small>{CONDITION_LABELS[o.condition]}</small>}
                          </span>
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              </section>
            )}

            <section className="cblock" aria-labelledby="cg-h">
              <h2 id="cg-h" className="block-h">
                <Icon name="library" className="icon-sm" />
                Your games for this console <span className="gcount">{c.gameCount}</span>
              </h2>
              {c.gameCount > 0 ? (
                <div className="cgames-row">
                  {own.slice(0, 5).map((g) => (
                    <article className="card" key={g.id}>
                      <a className="card-link" href={'/' + gameHref(g.id)} aria-label={`${g.title}, ${g.platform}`} onClick={(e) => onLinkClick(e, () => onOpenGame(g))} />
                      <ShelfCover game={g} />
                      <div className="card-body"><h3 className="card-title" title={g.title}>{g.title}</h3></div>
                    </article>
                  ))}
                  <a className="see-all" href={collectionHref(c.platform)} onClick={(e) => onLinkClick(e, () => onShowGames(c.platform))}>
                    <span>
                      See all {c.gameCount}
                      <br />
                      {c.platform} {c.gameCount === 1 ? 'game' : 'games'} <Icon name="arrow-right" className="icon-sm" />
                    </span>
                  </a>
                </div>
              ) : (
                <p className="muted">
                  No {c.platform} games in your collection yet.{' '}
                  {!readOnly && <button type="button" className="link-btn" onClick={onAddGame}>Add a game</button>}
                </p>
              )}
              <p className="hint-line">
                {pc ? '' : `Every game in your collection with the platform “${c.platform}”. Nothing to enter: the link follows the platform.`}
              </p>
            </section>

            <dl className="cmeta">
              {c.photoUrl ? <div><dt>Image</dt><dd>Personal photo</dd></div> : photoKey && (
                <div><dt>Image</dt><dd>
                  <a href={`/consoles/credits.html#${photoKey}`} target="_blank" rel="noopener noreferrer">Photo credits</a>
                </dd></div>
              )}
              {c.imageUrl && <div><dt>Logo from IGDB</dt><dd className="console-brand"><ConsoleLogo console={c} size="sm" /></dd></div>}
              <div><dt>Added</dt><dd>{formatDate(c.createdAt)}</dd></div>
              <div><dt>Last updated</dt><dd>{formatDate(c.updatedAt)}</dd></div>
            </dl>
          </div>
          {!readOnly && <div className="cdetail-actions" role="group" aria-label="Manage console">
            <h2>Manage console</h2>
            {onAddAnother && (
              <button type="button" className="btn ig-wide-btn" onClick={() => onAddAnother(c)}>
                <Icon name="plus" className="icon-sm" />
                Add another {c.platform}
              </button>
            )}
            {onImageChanged && (
              <>
                <input ref={photoInput} type="file" hidden accept="image/jpeg,image/png,image/webp" aria-label="Console photo"
                  onChange={event => {
                    const file = event.target.files?.[0];
                    event.target.value = '';
                    if (file) void changePhoto(file);
                  }} />
                <button ref={photoButton} type="button" className="btn ig-wide-btn" aria-disabled={changingPhoto}
                  title="JPG, PNG or WebP up to 5 MiB" onClick={() => { if (!changingPhoto) photoInput.current?.click(); }}>
                  <Icon name="image" className="icon-sm" />
                  {changingPhoto ? 'Saving…' : c.photoUrl ? 'Replace photo' : 'Add personal photo'}
                </button>
                {c.photoUrl && (
                  <button type="button" className="btn btn-ghost ig-wide-btn" aria-disabled={changingPhoto} onClick={() => void changePhoto(null)}>
                    <Icon name="x" className="icon-sm" />
                    Remove photo
                  </button>
                )}
              </>
            )}
            {igdbEnabled && (
              <button ref={chooseLogo} type="button" className="btn ig-wide-btn" onClick={() => setPicking(true)}>
                <Icon name="image" className="icon-sm" />
                Choose logo (IGDB)
              </button>
            )}
            {c.imageUrl && (
              <button type="button" className="btn btn-ghost ig-wide-btn" aria-disabled={removingLogo} onClick={() => void removeLogo()}>
                <Icon name="x" className="icon-sm" />
                Remove logo
              </button>
            )}
            <button type="button" className="btn btn-danger-outline" onClick={() => onDelete(c)} disabled={saving}>
              <Icon name="trash" className="icon-sm" />
              Delete
            </button>
          </div>}
        </div>
      </article>
      <p className="sr-only" role="status" aria-live="polite">{announce}</p>
      {picking && (
        <IgdbLogoPicker
          console={c}
          onClose={() => setPicking(false)}
          onApply={async (r) => {
            onImageChanged?.(await pickConsoleLogo(c.id, r.imageId));
            setPicking(false);
            showToast('Logo saved from IGDB');
          }}
        />
      )}
    </>
  );
}
