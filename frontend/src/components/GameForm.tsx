import { useState, type FormEvent, type ReactNode } from 'react';
import { STATUSES, STATUS_LABELS, type GameInput, type Status } from '../types';
import { PLATFORM_GROUPS, isListedPlatform } from '../platformList';
import { CoverPicker } from './CoverPicker';
import { RatingEditor } from './RatingEditor';
import { TagInput } from './TagInput';

export interface GameFormValues {
  title: string;
  platform: string;
  status: Status;
  rating: number | null;
  notes: string;
  releaseDate?: string;
  genres?: string[];
}

export function GameForm({
  initial,
  submitLabel,
  manual = false,
  requireChange = false,
  currentCover = null,
  extra,
  footerStart,
  onTitleChange,
  onSubmit,
  onCancel,
}: {
  initial: GameFormValues;
  submitLabel: string;
  /** Manual entry: adds release date, genres and a cover picker. */
  manual?: boolean;
  /** Edit mode: Save stays disabled until a value differs from `initial`. */
  requireChange?: boolean;
  /** Manual edit: the uploaded cover already stored, which can be removed. */
  currentCover?: string | null;
  /** Rendered above the buttons (e.g. the RAWG link box). */
  extra?: ReactNode;
  /** Rendered at the left of the buttons (e.g. Delete game). */
  footerStart?: ReactNode;
  /** Called with every edit of the title (the caller may keep it across a remount). */
  onTitleChange?: (title: string) => void;
  onSubmit: (values: GameInput, cover: File | null, removeCover: boolean) => Promise<void>;
  onCancel?: () => void;
}) {
  const [v, setV] = useState(initial);
  const [cover, setCover] = useState<File | null>(null);
  const [removeCover, setRemoveCover] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [platformError, setPlatformError] = useState<string | null>(null);

  const norm = (x: GameFormValues) =>
    JSON.stringify([x.title.trim(), x.platform.trim(), x.status, x.rating, x.notes.trim(), x.releaseDate || '', x.genres ?? []]);
  const dirty = norm(v) !== norm(initial) || cover != null || removeCover;

  const set = <K extends keyof GameFormValues>(k: K, val: GameFormValues[K]) => {
    setV((prev) => ({ ...prev, [k]: val }));
    if (k === 'title') onTitleChange?.(val as string);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const title = v.title.trim();
    const platform = v.platform.trim();
    if (!title) {
      setError('Title is required.');
      return;
    }
    if (!platform) {
      setPlatformError('Choose a platform');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const input: GameInput = { title, platform, status: v.status, rating: v.rating, notes: v.notes.trim() || null };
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
  return (
    <form className="game-form" onSubmit={submit}>
      <label className="field">
        <span>Title</span>
        <input
          value={v.title}
          onChange={(e) => set('title', e.target.value)}
          required
          maxLength={300}
        />
      </label>
      <div className="field">
        <label htmlFor="game-platform">Platform</label>
        <select
          id="game-platform"
          className="select"
          value={v.platform}
          onChange={(e) => {
            set('platform', e.target.value);
            setPlatformError(null);
          }}
          aria-invalid={platformError ? true : undefined}
          aria-describedby={platformError ? 'game-platform-error' : undefined}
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
        {platformError && (
          <p id="game-platform-error" className="field-error" role="alert">
            {platformError}
          </p>
        )}
      </div>
      <fieldset className="field">
        <legend>Status</legend>
        <div className="segmented">
          {STATUSES.map((s) => (
            <label key={s} className={`segment ${v.status === s ? 'active' : ''}`}>
              <input
                type="radio"
                name="status"
                value={s}
                checked={v.status === s}
                onChange={() => set('status', s)}
              />
              {STATUS_LABELS[s]}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="field">
        <span>Rating</span>
        <RatingEditor value={v.rating} onChange={(r) => set('rating', r)} />
      </div>
      {manual && (
        <>
          <label className="field">
            <span>Release date</span>
            <input type="date" value={v.releaseDate ?? ''} onChange={(e) => set('releaseDate', e.target.value)} />
          </label>
          <div className="field">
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
        <textarea value={v.notes} onChange={(e) => set('notes', e.target.value)} rows={3} />
      </label>
      {error && <p className="form-error">{error}</p>}
      {extra}
      <div className="form-actions">
        {footerStart && <div className="form-actions-start">{footerStart}</div>}
        {onCancel && (
          <button type="button" className="btn" onClick={onCancel} disabled={saving}>
            Cancel
          </button>
        )}
        <button type="submit" className="btn btn-primary" disabled={saving || (requireChange && !dirty)}>
          {saving ? 'Saving…' : submitLabel}
        </button>
      </div>
    </form>
  );
}
