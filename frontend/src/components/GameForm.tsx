import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { OWNERSHIP, PROGRESS, type GameInput, type Ownership, type Progress } from '../types';
import { PLATFORM_GROUPS, isListedPlatform } from '../platformList';
import { StatusChoice } from './ShelfParts';
import { Icon } from '../icons';
import { CoverPicker } from './CoverPicker';
import { RatingEditor } from './RatingEditor';
import { TagInput } from './TagInput';

export interface GameFormValues {
  title: string;
  platform: string;
  status: Ownership;
  progress?: Progress | null;
  rating: number | null;
  notes: string;
  releaseDate?: string;
  genres?: string[];
}

export function GameForm({
  initial,
  submitLabel,
  steamCopy = false,
  manual = false,
  editing = false,
  blocked = false,
  currentCover = null,
  renderSummary,
  draftCoverId,
  extra,
  footerStart,
  onDirtyChange,
  onSavingChange,
  prefill,
  onSubmit,
  onCancel,
}: {
  initial: GameFormValues;
  submitLabel?: string;
  /** Manual entry: adds release date, genres and a cover picker. */
  steamCopy?: boolean;
  manual?: boolean;
  /** Edit mode: Save stays disabled until a value differs from `initial`. */
  editing?: boolean;
  blocked?: boolean;
  /** Manual edit: the uploaded cover already stored, which can be removed. */
  currentCover?: string | null;
  /** The RAWG summary can open a cover search using the current title and platform. */
  renderSummary?: (values: GameFormValues) => ReactNode;
  draftCoverId?: string;
  /** Rendered above the buttons (e.g. the RAWG link box). */
  extra?: ReactNode;
  /** Rendered at the left of the buttons (e.g. Delete game). */
  footerStart?: ReactNode;
  onDirtyChange?: (dirty: boolean) => void;
  onSavingChange?: (saving: boolean) => void;
  /** Only refill an empty title on returning to the manual tab. */
  prefill?: string;
  onSubmit: (values: GameInput, cover: File | null, removeCover: boolean) => Promise<void>;
  onCancel?: () => void;
}) {
  const platformId = useId();
  const platformErrorId = platformId + '-error';
  const base = useRef(initial);
  const [v, setV] = useState(initial);
  useEffect(() => {
    if (prefill) setV(prev => prev.title.trim() ? prev : { ...prev, title: prefill });
  }, [prefill]);
  const [cover, setCover] = useState<File | null>(null);
  const [removeCover, setRemoveCover] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const errorMessage = useRef<HTMLParagraphElement>(null);
  useEffect(() => { setError(null); }, [draftCoverId]);
  useEffect(() => {
    if (error) errorMessage.current?.scrollIntoView?.({ block: 'nearest' });
  }, [error]);
  const [platformError, setPlatformError] = useState<string | null>(null);

  const norm = (x: GameFormValues) =>
    JSON.stringify([x.title.trim(), x.platform.trim(), x.status, x.status === 'owned' ? x.progress : null, x.rating, x.notes.trim(), x.releaseDate || '', x.genres ?? []]);
  const dirty = norm(v) !== norm(base.current) || cover != null || removeCover || !!draftCoverId;

  useEffect(() => { onDirtyChange?.(dirty); }, [dirty, onDirtyChange]);
  useEffect(() => { onSavingChange?.(saving); }, [saving, onSavingChange]);
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = true; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const set = <K extends keyof GameFormValues>(k: K, val: GameFormValues[K]) => {
    setV((prev) => ({ ...prev, [k]: val }));
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (saving || blocked) return;
    const title = v.title.trim();
    const platform = v.platform.trim();
    if (!title) {
      setError('Title is required.');
      return;
    }
    if (!platform) {
      setPlatformError('Choose a platform');
      document.getElementById(platformId)?.focus();
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const input: GameInput = {
        title, platform, status: v.status,
        progress: v.status === 'owned' ? v.progress ?? null : null,
        rating: v.rating, notes: v.notes.trim() || null,
      };
      if (manual) {
        input.releaseDate = v.releaseDate || null;
        input.genres = v.genres ?? [];
      }
      await onSubmit(input, manual ? cover : null, manual && removeCover && !cover);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed');
      setSaving(false);
    }
  };

  // A stored value outside the list stays selectable so saving never changes it silently.
  const legacy = initial.platform.trim() && !isListedPlatform(initial.platform) ? initial.platform : null;
  const errorAlert = error && <p ref={errorMessage} className="form-error" role="alert">{error}</p>;
  const fields = (
    <>
      {renderSummary?.(v)}
      {renderSummary && errorAlert}
      <label className="field form-title">
        <span>Title</span>
        <input
          readOnly={steamCopy}
          value={v.title}
          onChange={(e) => set('title', e.target.value)}
          required
          maxLength={300}
        />
      </label>
      <div className="field form-platform">
        <label htmlFor={platformId}>Platform</label>
        <select
          disabled={steamCopy}
          id={platformId}
          className="select"
          value={v.platform}
          onChange={(e) => {
            set('platform', e.target.value);
            setPlatformError(null);
          }}
          aria-invalid={platformError ? true : undefined}
          aria-describedby={platformError ? platformErrorId : undefined}
        >
          <option value="">Choose a platform</option>
          {legacy && <option value={legacy}>{legacy}</option>}
          {PLATFORM_GROUPS.map((g) => (
            <optgroup key={g.label} label={g.label}>
              {g.platforms.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
        {editing && <Icon name="chevron-down" className="icon-sm" />}
        {platformError && (
          <p id={platformErrorId} className="field-error" role="alert">
            {platformError}
          </p>
        )}
      </div>
      {!steamCopy && <fieldset className="field">
        <legend>Collection</legend>
        <div className="segmented ownership">
          {OWNERSHIP.map((s) => (
            <label key={s} className={`segment ${v.status === s ? 'active' : ''}`}>
              <input
                type="radio"
                name="status"
                value={s}
                checked={v.status === s}
                onChange={() => set('status', s)}
              />
              <StatusChoice status={s} />
            </label>
          ))}
        </div>
      </fieldset>}
      {v.status === 'owned' && (
        <fieldset className="field">
          <legend>Status</legend>
          <div className="segmented progress-options">
            {PROGRESS.map((s) => (
              <label key={s} className={`segment ${v.progress === s ? 'active' : ''}`}>
                <input type="radio" name="progress" value={s} checked={v.progress === s} onChange={() => set('progress', s)} />
                <StatusChoice status={s} />
              </label>
            ))}
          </div>
          {v.progress && <button className="link-btn clear-progress" type="button" onClick={() => set('progress', null)}>Clear status</button>}
        </fieldset>
      )}
      <div className="field">
        <span>Rating</span>
        <RatingEditor value={v.rating} onChange={(r) => set('rating', r)} />
      </div>
      {manual && (
        <>
          <label className="field form-date">
            <span>Release date</span>
            <input type="date" value={v.releaseDate ?? ''} onChange={(e) => set('releaseDate', e.target.value)} />
          </label>
          <div className="field form-genres">
            <span>Genres</span>
            <TagInput label="Genres" value={v.genres ?? []} onChange={(g) => set('genres', g)} />
          </div>
          {currentCover && (
            <div className="field current-cover">
              <span>Current cover</span>
              {removeCover && !cover ? (
                <p className="muted">
                  The cover will be removed when you save.{' '}
                  <button type="button" className="link-btn" onClick={() => setRemoveCover(false)}>
                    Keep it
                  </button>
                </p>
              ) : (
                <div className="current-cover-row">
                  <img src={currentCover} alt="" className="cover-thumb" />
                  <button type="button" className="btn btn-sm" onClick={() => setRemoveCover(true)}>
                    Remove cover
                  </button>
                </div>
              )}
            </div>
          )}
          <CoverPicker file={cover} onChange={setCover} />
        </>
      )}
      <label className="field">
        <span>Notes</span>
        <textarea maxLength={steamCopy ? 5000 : undefined} value={v.notes} onChange={(e) => set('notes', e.target.value)} rows={editing ? 2 : 3} />
      </label>
      {extra}
      {!renderSummary && errorAlert}
    </>
  );

  return (
    <form className="game-form" aria-busy={saving} onSubmit={submit}>
      {editing ? <div className="edit-fields">{fields}</div> : fields}
      <div className="form-actions">
        {footerStart && <div className="form-actions-start">{footerStart}</div>}
        {onCancel && (
          <button type="button" className="btn" onClick={onCancel} disabled={saving || blocked}>
            Cancel
          </button>
        )}
        <button type="submit" className="btn btn-primary" disabled={saving || blocked || (editing && !dirty)}>
          {editing && <Icon name={saving ? "refresh" : "check"} className="icon-sm" />}
          {saving ? 'Saving…' : submitLabel ?? (v.status === 'wishlist' ? 'Add to wishlist' : 'Add to collection')}
        </button>
      </div>
    </form>
  );
}
