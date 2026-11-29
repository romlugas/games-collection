import { useState, type FormEvent } from 'react';
import { STATUSES, STATUS_LABELS, type GameInput, type Status } from '../types';
import { StarInput } from './Stars';

export interface GameFormValues {
  title: string;
  platform: string;
  status: Status;
  rating: number | null;
  notes: string;
}

export function GameForm({
  initial,
  platformOptions,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  initial: GameFormValues;
  platformOptions: string[];
  submitLabel: string;
  onSubmit: (values: GameInput) => Promise<void>;
  onCancel?: () => void;
}) {
  const [v, setV] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const set = <K extends keyof GameFormValues>(k: K, val: GameFormValues[K]) =>
    setV((prev) => ({ ...prev, [k]: val }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const title = v.title.trim();
    const platform = v.platform.trim();
    if (!title || !platform) {
      setError('Title and platform are required.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSubmit({ title, platform, status: v.status, rating: v.rating, notes: v.notes.trim() || null });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed');
      setSaving(false);
    }
  };

  const listId = 'platform-options';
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
      <label className="field">
        <span>Platform</span>
        <input
          value={v.platform}
          onChange={(e) => set('platform', e.target.value)}
          list={listId}
          placeholder="e.g. PS5, Switch, PC"
          required
          maxLength={100}
        />
        <datalist id={listId}>
          {platformOptions.map((p) => (
            <option key={p} value={p} />
          ))}
        </datalist>
      </label>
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
        <StarInput value={v.rating} onChange={(r) => set('rating', r)} />
      </div>
      <label className="field">
        <span>Notes</span>
        <textarea value={v.notes} onChange={(e) => set('notes', e.target.value)} rows={3} />
      </label>
      {error && <p className="form-error">{error}</p>}
      <div className="form-actions">
        {onCancel && (
          <button type="button" className="btn" onClick={onCancel} disabled={saving}>
            Cancel
          </button>
        )}
        <button type="submit" className="btn btn-primary" disabled={saving}>
          {saving ? 'Saving…' : submitLabel}
        </button>
      </div>
    </form>
  );
}
