import { useEffect, useRef, useState, type FormEvent } from 'react';
import { createConsole, updateConsole } from '../api';
import { consoleName, findModel, offeredModels } from '../consoleModel';
import { Icon } from '../icons';
import { centsToInput, parseEuros } from '../money';
import { CONSOLE_PLATFORM_GROUPS, CONSOLE_PLATFORMS } from '../platformList';
import { CONDITION_LABELS, CONDITIONS, CONSOLE_STATUSES, type Accessory, type Condition, type Console, type ConsoleInput, type ConsoleStatus, type ModelPlatform } from '../types';
import { ConsoleMedia } from './ConsoleMedia';
import { DiscardChanges } from './ConfirmDelete';
import { EditHeading, Modal } from './Modal';
import { StatusChoice } from './ShelfParts';
import { ModelPicker } from './ModelPicker';
import { Banner } from './States';

const MAX_ACCESSORIES = 30;
const EDITION_SUGGESTIONS = ['120 GB', '500 GB', '1 TB', 'Digital edition', 'Bundle', 'Collector', 'Limited edition'];
const ACCESSORY_SUGGESTIONS = ['Controller', 'Original box', 'Manual', 'Power cable', 'HDMI cable', 'AV cable', 'Dock', 'Charger', 'Memory card', 'Stylus'];
const QUICK_ADD = ['Controller', 'Original box', 'Manual', 'Power cable', 'HDMI cable', 'Charger', 'Dock', 'Memory card'];
const STATUS_NAME = { owned: 'Owned', wishlist: 'Wishlist' } as const;

interface Row extends Accessory {
  key: number;
}

export interface ConsoleDialogProps {
  /** Present when editing. */
  console?: Console;
  /** "Add another": the unit to copy. Serial number, purchase date, price and notes are left empty; its logo is copied by the server (ADR-20). */
  another?: Console;
  /** ADR-20: the model catalogue; null while it is not loaded (the model is then left as it is). */
  catalogue?: ModelPlatform[] | null;
  /** Status preselected when adding (Wishlist from the wishlist page). */
  status?: ConsoleStatus;
  /** Platform preselected when adding (from a game sheet). */
  platform?: string;
  /** Edit opened right after "I got it": focus lands on the purchase section. */
  focusPurchase?: boolean;
  /** Collection games per platform, for the "N games will show on this console" note. */
  countGames: (platform: string) => number;
  onClose: () => void;
  onSaved: (c: Console, created: boolean) => void;
  onDelete?: (c: Console) => void;
}

/** Add / edit a console (ADR-16). Reuses Modal: same header, focus handling and phone full-screen layout as the game dialog. */
export function ConsoleDialog({ console: c, another, catalogue = null, status: initialStatus, platform: initialPlatform, focusPurchase, countGames, onClose, onSaved, onDelete }: ConsoleDialogProps) {
  const editing = c != null;
  const nextKey = useRef(1);
  const key = () => nextKey.current++;
  // Editing starts from the unit; "Add another" starts from it too, minus what is personal to one unit.
  const from = c ?? another;
  const [platform, setPlatform] = useState(from?.platform ?? initialPlatform ?? '');
  const [model, setModel] = useState<string | null>(() => (from ? from.model : onlyModel(catalogue, initialPlatform ?? '')));
  const [edition, setEdition] = useState(from?.edition ?? '');
  const [status, setStatus] = useState<ConsoleStatus>(from?.status ?? initialStatus ?? 'owned');
  const [condition, setCondition] = useState<Condition | null>(from?.condition ?? null);
  const [date, setDate] = useState(c?.purchaseDate ?? '');
  const [price, setPrice] = useState(centsToInput(c?.purchasePrice));
  const [value, setValue] = useState(centsToInput(from?.estimatedValue));
  const [serial, setSerial] = useState(c?.serialNumber ?? '');
  const [notes, setNotes] = useState(c?.notes ?? '');
  const [rows, setRows] = useState<Row[]>(() => (from?.accessories ?? []).map((a) => ({ ...a, key: nextKey.current++ })));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [discard, setDiscard] = useState(false);
  const [showSerial, setShowSerial] = useState(false);
  const snapshot = JSON.stringify([platform, model, edition, status, condition, date, price, value, serial, notes,
    rows.map(({ name, quantity }) => [name, quantity])]);
  const initialFields = useRef(snapshot);
  const dirty = snapshot !== initialFields.current;
  const requestClose = () => {
    if (saving || discard) return;
    if (dirty) setDiscard(true);
    else onClose();
  };

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = true; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
  useEffect(() => {
    const hide = () => { if (document.hidden) setShowSerial(false); };
    document.addEventListener('visibilitychange', hide);
    return () => document.removeEventListener('visibilitychange', hide);
  }, []);
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (editing && error) form.current?.querySelector('.form-error')?.scrollIntoView?.({ block: 'nearest' });
  }, [editing, error]);
  const focusRow = useRef<number | null>(null);

  useEffect(() => {
    if (!focusPurchase) return;
    const el = form.current?.querySelector<HTMLElement>('#cf-date');
    el?.scrollIntoView({ block: 'center' });
    el?.focus();
  }, [focusPurchase]);

  useEffect(() => {
    if (!another) return;
    form.current?.querySelector<HTMLElement>('#cf-edition')?.focus();
  }, [another]);

  useEffect(() => {
    if (focusRow.current == null) return;
    form.current?.querySelector<HTMLElement>(`[data-row="${focusRow.current}"]`)?.focus();
    focusRow.current = null;
  }, [rows.length]);

  const owned = status === 'owned';
  const stored = c?.platform && !CONSOLE_PLATFORMS.includes(c.platform) ? c.platform : null;
  const games = platform ? countGames(platform) : 0;
  const models = offeredModels(catalogue, platform, model);
  const chosen = findModel(catalogue, model);
  const editionIdeas = chosen?.editions ?? [];
  const another1 = another ? consoleName(another) : '';

  const addRow = (name: string) => {
    if (rows.length >= MAX_ACCESSORIES) return;
    const k = key();
    focusRow.current = k;
    setRows((r) => [...r, { key: k, name, quantity: 1 }]);
  };
  const patchRow = (k: number, p: Partial<Accessory>) => setRows((r) => r.map((x) => (x.key === k ? { ...x, ...p } : x)));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (saving || (editing && !dirty)) return;
    const errs: Record<string, string> = {};
    if (!platform.trim()) errs.platform = 'Choose a platform';
    const paid = owned ? parseEuros(price) : null;
    const worth = parseEuros(value);
    if (Number.isNaN(paid)) errs.price = 'Enter an amount like 449 or 449,99';
    if (Number.isNaN(worth)) errs.value = 'Enter an amount like 449 or 449,99';
    if (owned && date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) errs.date = 'Enter a valid date';
    if (owned && rows.some((r) => r.name.trim().length > 60)) errs.acc = 'Accessory names are limited to 60 characters';
    setErrors(errs);
    if (Object.keys(errs).length) {
      requestAnimationFrame(() => form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      return;
    }
    // Wishlist form: only the short fields. Hidden purchase fields are left as they are (nothing is deleted by a status switch).
    const input: ConsoleInput = {
      platform: platform.trim(),
      edition: edition.trim() || null,
      status,
      estimatedValue: worth as number | null,
      notes: notes.trim() || null,
    };
    // Without the catalogue the model is left alone, except that a new platform cannot keep the old platform's model.
    if (catalogue) input.model = model;
    else if (c && platform.trim() !== c.platform) input.model = null;
    if (owned) {
      input.condition = condition;
      input.purchaseDate = date || null;
      input.purchasePrice = paid as number | null;
      input.serialNumber = serial.trim() || null;
      input.accessories = rows.filter((r) => r.name.trim()).map((r) => ({ name: r.name.trim(), quantity: r.quantity }));
    }
    setSaving(true);
    setError(null);
    try {
      const saved = c ? await updateConsole(c.id, input) : await createConsole({ ...input, platform: input.platform!, status, ...(another ? { copyImageFrom: another.id } : {}) });
      onSaved(saved, !c);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed');
      setSaving(false);
    }
  };

  const title = editing ? 'Edit console' : another ? `Add another ${another.platform}` : status === 'wishlist' ? 'Add a console to the wishlist' : 'Add a console';
  const submitLabel = editing ? 'Save changes' : status === 'wishlist' ? 'Add to wishlist' : another ? `Add this ${another.platform}` : 'Add console';

  const preview = {
    platform: platform || 'Platform', model, modelLabel: chosen?.label ?? null, edition: edition.trim() || null,
    photoModel: from?.platform === platform && from.model === model && (from.edition ?? '') === edition ? from.photoModel : null,
    imageUrl: from?.platform === platform ? from.imageUrl : null,
    photoUrl: c?.platform === platform && c.model === model ? c.photoUrl : null,
  };

  const fields = (
    <>
        {another && (
          <Banner icon="copy" className="copied-note" role="status">
            <b>Copied from your {another1}</b>
            <p>
              Platform, model, edition, condition, estimated value, accessories{another.imageUrl ? ' and the logo' : ''}. <b>Serial number, purchase date, price paid and notes are empty.</b>
            </p>
          </Banner>
        )}
        <div className={editing ? 'cf-identity' : 'cf-preview'}>
          {!editing && <ConsoleMedia console={preview} />}
          <div className="cf-grid">
            <div className={editing ? 'field form-platform' : 'field'}>
              <label htmlFor="cf-platform">Platform <span className="req" aria-hidden="true">*</span></label>
              <select
                id="cf-platform"
                className="select"
                value={platform}
                aria-required="true"
                aria-invalid={errors.platform ? true : undefined}
                aria-describedby={errors.platform ? 'cf-platform-e' : undefined}
                onChange={(e) => {
                  // A model belongs to one platform: the choice is cleared, or preselected when the platform has one model.
                  setPlatform(e.target.value);
                  setModel(onlyModel(catalogue, e.target.value));
                  setErrors((x) => ({ ...x, platform: '' }));
                }}
              >
                <option value="">Choose a platform…</option>
                {stored && <option value={stored}>{stored} (current)</option>}
                {CONSOLE_PLATFORM_GROUPS.map((g) => (
                  <optgroup key={g.label} label={g.label}>
                    {g.platforms.map((p) => (
                      <option key={p} value={p}>{p}</option>
                    ))}
                  </optgroup>
                ))}
              </select>
              {editing && <Icon name="chevron-down" className="icon-sm" />}
              {errors.platform && <p id="cf-platform-e" className="field-error" role="alert">{errors.platform}</p>}
            </div>
            <div className="field">
              <span className="label" id="cf-model-l">Model</span>
              {catalogue ? (
                platform && models.length > 0 ? (
                  <ModelPicker id="cf-model" labelledBy="cf-model-l" models={models} value={model} onChange={setModel} />
                ) : (
                  <p className="hint mpick-none" id="cf-model-none">{platform ? `No models listed for ${platform}. Use “Edition / colour”.` : 'Choose a platform first.'}</p>
                )
              ) : (
                <p className="hint mpick-none" id="cf-model-none">The model list isn’t available right now. The current model is kept as it is.</p>
              )}
            </div>
            <div className="field cf-full">
              <label htmlFor="cf-edition">Edition / colour</label>
              <input id="cf-edition" className="input" value={edition} maxLength={60} list="cf-editions" placeholder="Storage, colour, special edition…" onChange={(e) => setEdition(e.target.value)} />
              <datalist id="cf-editions">{(editionIdeas.length ? editionIdeas : EDITION_SUGGESTIONS).map((s) => <option key={s} value={s} />)}</datalist>
              {editionIdeas.length > 0 && (
                <div className="quick-add ed-ideas">
                  <span>Suggestions:</span>
                  {editionIdeas.map((n) => (
                    <button key={n} type="button" className="chip" aria-pressed={edition.trim().toLowerCase() === n.toLowerCase()} onClick={() => setEdition(n)}>
                      {n}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <fieldset className="field cf-full">
              <legend>Status <span className="req" aria-hidden="true">*</span></legend>
              <div className="segmented">
                {CONSOLE_STATUSES.map((s) => (
                  <label key={s} className={`segment ${status === s ? 'active' : ''}`}>
                    <input type="radio" name="cf-status" value={s} checked={status === s} onChange={() => { setShowSerial(false); setStatus(s); }} />
                    {editing ? <StatusChoice status={s} /> : STATUS_NAME[s]}
                  </label>
                ))}
              </div>
            </fieldset>
          </div>
        </div>

        {platform && (
          <p className="link-note" role="status">
            <Icon name="library" className="icon-sm" />
            <span>
              {editing ? (
                <><b>{games} {platform} {games === 1 ? 'game' : 'games'}</b> in your collection</>
              ) : games > 0 ? (
                <><b>{games} {platform} {games === 1 ? 'game' : 'games'}</b> in your collection will show on this console. Nothing to link by hand.</>
              ) : (
                <>No {platform} games in your collection yet. Games you add with this platform will show here.</>
              )}
            </span>
          </p>
        )}

        {owned ? (
          <>
            <section className="fsec" aria-labelledby="cf-ph">
              <h2 id="cf-ph">Condition and purchase</h2>
              <div className="cf-grid">
                <fieldset className="field cf-full">
                  <legend>Condition</legend>
                  <div className="segmented">
                    {CONDITIONS.map((k) => (
                      <label key={k} className={`segment ${condition === k ? 'active' : ''}`}>
                        {/* Clicking the chosen condition again clears it. */}
                        <input
                          type="radio"
                          name="cf-condition"
                          value={k}
                          checked={condition === k}
                          onChange={() => setCondition(k)}
                          onClick={() => condition === k && setCondition(null)}
                        />
                        {CONDITION_LABELS[k]}
                      </label>
                    ))}
                  </div>
                </fieldset>
                <div className="field">
                  <label htmlFor="cf-date">Purchase date</label>
                  <input id="cf-date" className="input" type="date" value={date} aria-invalid={errors.date ? true : undefined} aria-describedby={errors.date ? 'cf-date-e' : undefined} onChange={(e) => setDate(e.target.value)} />
                  {errors.date && <p id="cf-date-e" className="field-error" role="alert">{errors.date}</p>}
                </div>
                <div className="field">
                  <label htmlFor="cf-price">Price paid</label>
                  <div className="money">
                    <span aria-hidden="true">€</span>
                    <input id="cf-price" className="input" inputMode="decimal" value={price} aria-invalid={errors.price ? true : undefined} aria-describedby={errors.price ? 'cf-price-e' : undefined} onChange={(e) => setPrice(e.target.value)} />
                  </div>
                  {errors.price && <p id="cf-price-e" className="field-error" role="alert">{errors.price}</p>}
                </div>
                <div className="field">
                  <label htmlFor="cf-value">Estimated value</label>
                  <div className="money">
                    <span aria-hidden="true">€</span>
                    <input id="cf-value" className="input" inputMode="decimal" value={value} aria-invalid={errors.value ? true : undefined} aria-describedby={errors.value ? 'cf-value-e' : 'cf-value-h'} onChange={(e) => setValue(e.target.value)} />
                  </div>
                  {errors.value ? <p id="cf-value-e" className="field-error" role="alert">{errors.value}</p> : <span className="hint" id="cf-value-h">What it would sell for today. Your own estimate.</span>}
                </div>
                <div className="field">
                  <label htmlFor="cf-serial">Serial number</label>
                  <div className="serial-input">
                    <input id="cf-serial" className="input mono" type={showSerial ? 'text' : 'password'} value={serial} maxLength={60} autoComplete="off" spellCheck={false} onChange={(e) => setSerial(e.target.value)} />
                    <button type="button" className="icon-btn" aria-label={showSerial ? 'Hide serial number' : 'Show serial number'} aria-pressed={showSerial} onClick={() => setShowSerial(s => !s)}>
                      <Icon name={showSerial ? 'eye-off' : 'eye'} className="icon-sm" />
                    </button>
                  </div>
                </div>
              </div>
            </section>

            <section className="fsec" aria-labelledby="cf-ah">
              <h2 id="cf-ah">Accessories you own</h2>
              {rows.length > 0 && (
                <div className="acc-rows">
                  {rows.map((r, i) => (
                    <div className="acc-row" key={r.key}>
                      <label className="sr-only" htmlFor={`cf-a${r.key}`}>Accessory {i + 1}</label>
                      <input id={`cf-a${r.key}`} data-row={r.key} className="input" value={r.name} maxLength={60} list="cf-acc" onChange={(e) => patchRow(r.key, { name: e.target.value })} />
                      <span className="stepper" role="group" aria-label={`Quantity of ${r.name || `accessory ${i + 1}`}`}>
                        <button type="button" className="icon-btn" aria-label={`Fewer ${r.name || 'accessories'}`} disabled={r.quantity <= 1} onClick={() => patchRow(r.key, { quantity: r.quantity - 1 })}><Icon name="minus" className="icon-sm" /></button>
                        <output aria-live="polite">{r.quantity}</output>
                        <button type="button" className="icon-btn" aria-label={`More ${r.name || 'accessories'}`} disabled={r.quantity >= 99} onClick={() => patchRow(r.key, { quantity: r.quantity + 1 })}><Icon name="plus" className="icon-sm" /></button>
                      </span>
                      <button type="button" className="icon-btn" aria-label={`Remove ${r.name || `accessory ${i + 1}`}`} onClick={() => setRows((all) => all.filter((x) => x.key !== r.key))}>
                        <Icon name="x" className="icon-sm" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
              {errors.acc && <p className="field-error" role="alert">{errors.acc}</p>}
              <datalist id="cf-acc">{ACCESSORY_SUGGESTIONS.map((s) => <option key={s} value={s} />)}</datalist>
              <div className="quick-add">
                <span>Quick add:</span>
                {QUICK_ADD.filter((n) => !rows.some((r) => r.name.trim().toLowerCase() === n.toLowerCase())).map((n) => (
                  <button key={n} type="button" className="chip" disabled={rows.length >= MAX_ACCESSORIES} onClick={() => addRow(n)}>
                    <Icon name="plus" className="icon-sm" />
                    {n}
                  </button>
                ))}
                <button type="button" className="btn btn-ghost btn-sm" disabled={rows.length >= MAX_ACCESSORIES} onClick={() => addRow('')}>
                  <Icon name="plus" className="icon-sm" />
                  Other accessory
                </button>
              </div>
              {rows.length >= MAX_ACCESSORIES && <p className="hint">You can list up to {MAX_ACCESSORIES} accessories.</p>}
            </section>
          </>
        ) : (
          <section className="fsec" aria-labelledby="cf-ph">
            <h2 id="cf-ph">Price</h2>
            <div className="field">
              <label htmlFor="cf-value">Expected price</label>
              <div className="money">
                <span aria-hidden="true">€</span>
                <input id="cf-value" className="input" inputMode="decimal" value={value} aria-invalid={errors.value ? true : undefined} aria-describedby={errors.value ? 'cf-value-e' : 'cf-value-h'} onChange={(e) => setValue(e.target.value)} />
              </div>
              {errors.value ? <p id="cf-value-e" className="field-error" role="alert">{errors.value}</p> : <span className="hint" id="cf-value-h">Stored as the estimated value. Condition, purchase and accessories appear when you mark it as owned.</span>}
            </div>
          </section>
        )}

        <section className="fsec" aria-labelledby="cf-nh">
          <h2 id="cf-nh">Notes</h2>
          <label className="sr-only" htmlFor="cf-notes">Notes</label>
          <textarea id="cf-notes" className="textarea" rows={3} maxLength={2000} value={notes} placeholder="Where you bought it, repairs, who borrowed it…" onChange={(e) => setNotes(e.target.value)} />
        </section>

        {error && <p className="form-error" role="alert">{error}</p>}
    </>
  );

  return (
    <>
    <Modal
      title={title}
      heading={c ? (
        <EditHeading label={title} name={consoleName(c)}>
          <ConsoleMedia console={preview} />
        </EditHeading>
      ) : undefined}
      className={editing ? 'console-dialog edit-dialog edit-console' : 'console-dialog'}
      onClose={requestClose}
      exitOnClose={!dirty && !saving}
      hideClose={saving}
      wide
    >
      <form ref={form} className="game-form cform" onSubmit={(e) => void submit(e)} noValidate>
        {editing ? <div className="edit-fields">{fields}</div> : fields}
        <div className="form-actions">
          {editing && onDelete && (
            <div className="form-actions-start">
              <button type="button" className="btn btn-danger-outline" aria-label="Delete console" disabled={saving} onClick={() => onDelete(c)}>
                <Icon name="trash" className="icon-sm" />
                <span>Delete console</span>
              </button>
            </div>
          )}
          <button type="button" className="btn" onClick={requestClose} disabled={saving}>Cancel</button>
          <button type="submit" className="btn btn-primary" disabled={saving || (editing && !dirty)}>
            {editing && <Icon name={saving ? "refresh" : "check"} className="icon-sm" />}
            {saving ? 'Saving…' : submitLabel}
          </button>
        </div>
      </form>
    </Modal>
    {discard && <DiscardChanges onKeep={() => setDiscard(false)} onDiscard={onClose} />}
    </>
  );
}

/** A platform with exactly one offered model gets it preselected; any other platform starts on "Other / not listed". */
function onlyModel(catalogue: ModelPlatform[] | null, platform: string): string | null {
  const offered = offeredModels(catalogue, platform);
  return offered.length === 1 ? offered[0].key : null;
}
