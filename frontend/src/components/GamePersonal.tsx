import { useReadOnly } from '../offline/device';
import { useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from '../icons';
import { centsToInput, formatEur, parseEuros } from '../money';
import { formatDate } from '../textFormat';
import { CONDITION_LABELS, type CopyDetails, type Game, type PhotoSlot, type Playthrough } from '../types';
import { ConfirmDelete, DiscardChanges } from './ConfirmDelete';
import { Modal } from './Modal';

type Section = 'copyDetails' | 'playthrough';
type Key = keyof CopyDetails | keyof Playthrough;
interface Field {
  key: Key;
  label: string;
  type?: 'money' | 'date' | 'number' | 'url' | 'duration';
  options?: string[];
  hint?: string;
  max?: number;
}
const edition: Field[] = [
  { key: 'format', label: 'Format', options: ['Physical', 'Digital'] },
  { key: 'edition', label: 'Edition', hint: 'Standard, Collector’s…' },
  { key: 'region', label: 'Region', hint: 'PAL, NTSC-U, NTSC-J…' },
];
const copy: Field[] = [
  ...edition,
  { key: 'condition', label: 'Condition', options: Object.values(CONDITION_LABELS) },
  { key: 'completeness', label: 'Completeness', hint: 'Box, manual, cartridge…' },
  { key: 'location', label: 'Location', hint: 'Shelf, account…' },
  { key: 'acquired', label: 'Acquired', type: 'date' },
  { key: 'source', label: 'Purchased from' },
  { key: 'paid', label: 'Purchase price', type: 'money' },
  { key: 'value', label: 'Estimated value', type: 'money' },
];
const wish: Field[] = [
  ...edition,
  { key: 'priority', label: 'Priority', options: ['High', 'Medium', 'Low'] },
  { key: 'target', label: 'Target price', type: 'money' },
  { key: 'shop', label: 'Store link', type: 'url', hint: 'https://…' },
];
const play: Field[] = [
  { key: 'minutes', label: 'Playtime', type: 'duration' },
  { key: 'percent', label: 'Progress', type: 'number', max: 100 },
  { key: 'completions', label: 'Times finished', type: 'number', max: 99999 },
  { key: 'started', label: 'Started', type: 'date' },
  { key: 'finished', label: 'Finished', type: 'date' },
  { key: 'lastPlayed', label: 'Last session', type: 'date' },
];
const slots: PhotoSlot[] = ['front', 'back', 'contents'];
const slotLabel = { front: 'Front', back: 'Back', contents: 'Contents' };

function display(field: Field, value: string | number) {
  switch (field.type) {
    case 'money': return formatEur(Number(value));
    case 'date': return formatDate(String(value));
    case 'duration': return `${Math.floor(Number(value) / 60)}h ${Number(value) % 60}m`;
    case 'url': return /^https?:\/\//i.test(String(value))
      ? <a href={String(value)} target="_blank" rel="noopener noreferrer">Open store ↗</a> : null;
    default: return field.key === 'percent' ? `${value}%` : value;
  }
}

function PersonalEditor({ fields, name, data, onClose, onSave }: {
  fields: Field[]; name: string; data: CopyDetails & Playthrough; onClose: () => void;
  onSave: (values: CopyDetails & Playthrough) => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [discard, setDiscard] = useState(false);
  const [error, setError] = useState('');
  const close = () => {
    if (!busy) dirty ? setDiscard(true) : onClose();
  };
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (busy) return;
    const form = new FormData(e.currentTarget);
    // Retain hidden fields when a game moves between the wishlist and the collection.
    const next = { ...data };
    for (const field of fields) {
      const { key, type } = field;
      const text = String(form.get(key) ?? '').trim();
      const hours = String(form.get('hours') ?? '');
      delete next[key];
      if (!text && !(type === 'duration' && hours)) continue;
      if (type === 'url' && !/^https?:\/\//.test(text)) return setError('Use a store link beginning with https:// or http://.');
      const value = type === 'money' ? parseEuros(text) : type === 'duration' ? Number(hours) * 60 + Number(text)
        : type === 'number' ? Number(text) : text;
      if (Number.isNaN(value)) return setError('Enter an amount between €0 and €1,000,000 with up to two decimal places.');
      Object.assign(next, { [key]: value });
    }
    if (next.started && next.finished && next.started > next.finished) return setError('Finish date must be on or after the start date.');
    if (next.started && next.lastPlayed && next.started > next.lastPlayed) return setError('Last session must be on or after the start date.');
    setBusy(true);
    try {
      await onSave(next);
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Couldn’t save changes.');
      setBusy(false);
    }
  };
  return <>
    <Modal title={name} onClose={close} hideClose={busy} exitOnClose={!dirty && !busy} className="edit-game personal-editor">
      <form className="game-form" onSubmit={submit} onChange={() => { setDirty(true); setError(''); }}>
        <fieldset className="personal-fields" disabled={busy}>
          {fields.map(({ key, label, type, options, max, hint }) => {
            const value = data[key];
            if (type === 'duration') return <div key={key} className="field">
              <span>Playtime</span>
              <div className="time-pair">
                <input type="number" aria-label="Hours played" min={0} max={999999} name="hours" defaultValue={value == null ? '' : Math.floor(Number(value) / 60)} /> h
                <input type="number" aria-label="Minutes played" min={0} max={59} name={key} defaultValue={value == null ? '' : Number(value) % 60} /> min
              </div>
            </div>;
            return <label className="field" key={key}>
              <span>{label}{type === 'money' ? ' (€)' : key === 'percent' ? ' (%)' : ''}</span>
              {options ? <select className="select" name={key} defaultValue={value ?? ''}>
                <option value="">Not set</option>
                {options.map(opt => <option key={opt}>{opt}</option>)}
              </select> : <input name={key} type={type === 'money' ? 'text' : type ?? 'text'} placeholder={hint}
                inputMode={type === 'money' ? 'decimal' : undefined} min={type === 'number' ? 0 : undefined} max={max}
                maxLength={type === 'url' ? 1000 : 120}
                defaultValue={type === 'money' ? centsToInput(value as number | undefined) : value ?? ''} />}
            </label>;
          })}
        </fieldset>
        {error && <p role="alert" className="form-error">{error}</p>}
        <div className="form-actions">
          <button type="button" className="btn" disabled={busy} onClick={close}>Cancel</button>
          <button className="btn btn-primary" disabled={busy || !dirty}>{busy ? 'Saving…' : 'Save changes'}</button>
        </div>
      </form>
    </Modal>
    {discard && <DiscardChanges onKeep={() => setDiscard(false)} onDiscard={onClose} />}
  </>;
}

export function PersonalSection({ game, section, onSave, onPhoto, disabled }: {
  game: Game; section: Section; disabled: boolean;
  onSave: (patch: Pick<Game, Section>) => Promise<void>;
  onPhoto: (slot: PhotoSlot, file: File | null) => Promise<void>;
}) {
  const [editing, setEditing] = useState(false);
  const readOnly = useReadOnly();
  const playing = section === 'playthrough';
  const owned = game.status === 'owned';
  const fields = playing ? play : owned ? copy : wish;
  const name = playing ? 'My playthrough' : owned ? 'My copy' : 'Wishlist details';
  const data: CopyDetails & Playthrough = game[section] ?? {};
  const filled = fields.filter(f => data[f.key] != null);
  const metrics = playing ? filled.filter(f => f.type !== 'date') : [];
  const rows = filled.filter(f => !metrics.includes(f));
  return <section className="detail-block personal" aria-label={name}>
    <h2 className="block-h">
      <Icon name={playing ? 'gamepad' : owned ? 'layers' : 'heart'} />{name}
      {!readOnly && <button className="btn btn-ghost btn-sm" aria-label={'Edit ' + name.toLowerCase()} disabled={disabled} onClick={() => setEditing(true)}>
        <Icon name="edit" className="icon-sm" />{filled.length ? 'Edit' : 'Add details'}
      </button>}
    </h2>
    {readOnly && !filled.length && <p className="muted">No details recorded.</p>}
    {!readOnly && !filled.length && <p className="muted">{playing ? 'Track playtime, progress and sessions.' : owned ? 'Record the edition, condition and value of your copy.' : 'Set a budget and choose the edition you want.'}</p>}
    {!!metrics.length && <dl className="play-metrics">
      {metrics.map(f => <div key={f.key}><dt>{f.label}</dt><dd>{display(f, data[f.key]!)}</dd></div>)}
    </dl>}
    {playing && data.percent != null && <progress aria-label="Progress" value={data.percent} max={100} />}
    {!!rows.length && <dl className="personal-list">
      {rows.map(f => <div key={f.key}><dt>{f.label}</dt><dd>{display(f, data[f.key]!)}</dd></div>)}
    </dl>}
    {!readOnly && !playing && owned && <CopyPhotos game={game} disabled={disabled} onPhoto={onPhoto} />}
    {editing && createPortal(<PersonalEditor fields={fields} name={name} data={data} onClose={() => setEditing(false)}
      onSave={values => onSave({ [section]: values })} />, document.body)}
  </section>;
}

function CopyPhotos({ game, onPhoto, disabled }: {
  game: Game; disabled: boolean; onPhoto: (slot: PhotoSlot, file: File | null) => Promise<void>;
}) {
  const [slot, setSlot] = useState<PhotoSlot | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [remove, setRemove] = useState(false);
  const save = async (file: File | null) => {
    if (!slot || busy) return;
    if (file && file.size > 5 * 1024 * 1024) return setError('Choose an image up to 5 MiB.');
    setBusy(true);
    setError('');
    try {
      await onPhoto(slot, file);
      setRemove(false);
      setSlot(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Photo update failed.');
    } finally { setBusy(false); }
  };
  return <>
    <div className="copy-photos">
      {slots.map(key => <button key={key} type="button" disabled={disabled} aria-label={slotLabel[key] + ' photo'}
        onClick={() => { setSlot(key); setError(''); }}>
        {game.photos?.[key] ? <img src={game.photos[key]} alt="" /> : <Icon name="camera" />}
        <span>{slotLabel[key]}</span>
      </button>)}
    </div>
    {slot && createPortal(<Modal title={slotLabel[slot] + ' photo'} className="photo-dialog" hideClose={busy}
      onClose={() => !busy && setSlot(null)} exitOnClose={!busy}>
      {game.photos?.[slot] && <img className="photo-preview" src={game.photos[slot]} alt={slotLabel[slot]} />}
      <p>JPG, PNG or WebP up to 5 MiB. Choosing a file saves it immediately.</p>
      <input type="file" aria-label={game.photos?.[slot] ? 'Replace photo' : 'Add photo'} disabled={busy}
        accept="image/jpeg,image/png,image/webp" onChange={e => {
          const file = e.target.files?.[0];
          if (file) void save(file);
          e.target.value = '';
        }} />
      {game.photos?.[slot] && <button className="btn btn-danger-outline" disabled={busy} onClick={() => setRemove(true)}>Remove photo</button>}
      {busy && <p role="status">Saving…</p>}
      {error && !remove && <p className="form-error" role="alert">{error}</p>}
    </Modal>, document.body)}
    {remove && createPortal(<ConfirmDelete title="" heading="Remove photo?" body="This permanently removes the photo from your copy."
      confirmLabel="Remove" busy={busy} error={error} onCancel={() => { setRemove(false); setError(''); }} onConfirm={() => void save(null)} />, document.body)}
  </>;
}
