import { useEffect, useMemo, useRef, useState } from 'react';
import { getModelSuggestions, updateConsole } from '../api';
import { consoleName, findModel } from '../consoleModel';
import { Icon } from '../icons';
import {
  buildRows, editionAfter, filterRows, highlight, isCheck, needsPick, patchFor, pickModel, pillLabel, setKeepText, tickedRows, toggleRow,
  type MatchFilter, type MatchRow,
} from '../modelMatch';
import type { Console, ModelPlatform, ModelSuggestion } from '../types';
import { Modal } from './Modal';

const DISMISS_KEY = 'gc.modelMatch.dismissed';
const signature = (s: ModelSuggestion[]) => s.map((x) => x.consoleId).sort((a, b) => a - b).join(',');

/** "Hide this message" is remembered for exactly this set of consoles: a console that can newly be matched brings it back. */
function readDismissed(): string | null {
  try {
    return window.localStorage.getItem(DISMISS_KEY);
  } catch {
    return null;
  }
}

/**
 * The one-time "Match models" suggestions (ADR-20, section 6). Fetched while the Consoles page is open and refetched
 * when the consoles change; a failure only means no banner. Nothing is written here.
 */
export function useModelSuggestions(enabled: boolean, consoles: Console[]) {
  const [suggestions, setSuggestions] = useState<ModelSuggestion[]>([]);
  const [session, setSession] = useState(false);
  const [dismissed, setDismissed] = useState<string | null>(readDismissed);
  // The suggestions depend on platform, edition and model only.
  const key = consoles.map((c) => `${c.id}:${c.platform}:${c.edition ?? ''}:${c.model ?? ''}`).join('|');
  useEffect(() => {
    if (!enabled) return;
    const ctl = new AbortController();
    getModelSuggestions(ctl.signal)
      .then(setSuggestions)
      .catch(() => {
        if (!ctl.signal.aborted) setSuggestions([]);
      });
    return () => ctl.abort();
  }, [enabled, key]);
  const sig = signature(suggestions);
  const visible = suggestions.length > 0 && !session && dismissed !== sig;
  return {
    suggestions,
    visible,
    notNow: () => setSession(true),
    hide: () => {
      try {
        window.localStorage.setItem(DISMISS_KEY, sig);
      } catch {
        /* storage is optional */
      }
      setDismissed(sig);
    },
    /** Drop applied rows without waiting for the next fetch. */
    remove: (ids: number[]) => setSuggestions((s) => s.filter((x) => !ids.includes(x.consoleId))),
  };
}

/** Banner on the Consoles page. Dismissible; shown while there are suggestions. */
export function ModelMatchBanner({ count, onReview, onNotNow, onHide }: { count: number; onReview: () => void; onNotNow: () => void; onHide: () => void }) {
  return (
    <section className="banner mm-banner" aria-label="Console models">
      <Icon name="sparkles" />
      <div>
        <b>{count} {count === 1 ? 'console could get a model' : 'consoles could get a model'}</b>
        <p>We found a model name in what you typed, for example “Slim 120GB” → PS3 Slim · 120GB. Nothing changes until you review and apply.</p>
        <div className="bn-actions">
          <button type="button" className="btn btn-primary btn-sm" onClick={onReview}>Review</button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onNotNow}>Not now</button>
        </div>
      </div>
      <button type="button" className="icon-btn" aria-label="Hide this message" onClick={onHide}>
        <Icon name="x" className="icon-sm" />
      </button>
    </section>
  );
}

const CHIPS: [MatchFilter, string][] = [['all', 'All'], ['sure', 'Sure'], ['check', 'To check']];

/** Review screen: before → after per console, nothing written before Apply (same pattern as the photo import and the IGDB batch). */
export function ModelMatchReview({
  suggestions,
  consoles,
  catalogue,
  onClose,
  onApplied,
  onDone,
}: {
  suggestions: ModelSuggestion[];
  consoles: Console[];
  catalogue: ModelPlatform[] | null;
  onClose: () => void;
  /** One console was saved. */
  onApplied: (c: Console) => void;
  /** Apply finished: how many were saved. */
  onDone: (saved: number) => void;
}) {
  const [rows, setRows] = useState<MatchRow[]>(() => buildRows(suggestions, consoles));
  const [filter, setFilter] = useState<MatchFilter>('all');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<Record<number, string>>({});
  const [status, setStatus] = useState('');
  const byId = useMemo(() => new Map(consoles.map((c) => [c.id, c])), [consoles]);
  const body = useRef<HTMLDivElement>(null);

  const patch = (id: number, f: (r: MatchRow) => MatchRow) => setRows((all) => all.map((r) => (r.consoleId === id ? f(r) : r)));
  const ticked = tickedRows(rows);
  const counts = { all: rows.length, sure: filterRows(rows, 'sure').length, check: filterRows(rows, 'check').length };
  const shown = filterRows(rows, filter);

  const apply = async () => {
    if (busy || ticked.length === 0) return;
    setBusy(true);
    setFailed({});
    const done: number[] = [];
    const errs: Record<number, string> = {};
    for (const [i, r] of ticked.entries()) {
      setStatus(`Saving ${i + 1} of ${ticked.length}`);
      try {
        onApplied(await updateConsole(r.consoleId, patchFor(r)));
        done.push(r.consoleId);
      } catch (e) {
        errs[r.consoleId] = e instanceof Error ? e.message : 'Save failed';
      }
    }
    setBusy(false);
    setStatus('');
    onDone(done.length);
    if (Object.keys(errs).length === 0) {
      onClose();
      return;
    }
    setFailed(errs);
    setRows((all) => all.filter((r) => !done.includes(r.consoleId)));
  };

  return (
    <Modal title="Match models" className="bf-dialog mm-dialog" wide exitOnClose={!busy} hideClose={busy} onClose={() => !busy && onClose()}>
      <div className="bf mm" ref={body}>
        <p className="ig-note">
          <Icon name="info" className="icon-sm" />
          <span>
            We looked for a model name in what you typed. Ticked rows get the model and lose the matched words from “Edition / colour”.{' '}
            <b>Nothing is saved before Apply.</b> Untouched consoles keep their text, which stays valid.
          </span>
        </p>
        <div className="bf-filt" role="group" aria-label="Show">
          {CHIPS.map(([key, label]) => (
            <button key={key} type="button" className="chip" aria-pressed={filter === key} onClick={() => setFilter(key)}>
              {label}
              <span className="chip-n"> {counts[key]}</span>
            </button>
          ))}
        </div>
        {rows.length === 0 && <p className="set-note" role="status">Nothing left to match.</p>}
        {rows.length > 0 && shown.length === 0 && <p className="set-note" role="status">Nothing in this list.</p>}
        {shown.length > 0 && (
          <ul className="mm-list" aria-label="Suggested models">
            {shown.map((r) => (
              <MatchItem key={r.consoleId} row={r} console={byId.get(r.consoleId)} catalogue={catalogue} error={failed[r.consoleId]} busy={busy} onChange={(f) => patch(r.consoleId, f)} />
            ))}
          </ul>
        )}
        <p className="sr-only" role="status" aria-live="polite">{status}</p>
        <div className="pi-foot">
          <button type="button" className="btn" disabled={busy} onClick={onClose}>Cancel</button>
          <button type="button" className="btn btn-primary" aria-disabled={ticked.length === 0 || busy} onClick={() => void apply()}>
            <Icon name="check" className="icon-sm" />
            {busy ? status || 'Saving…' : `Apply to ${ticked.length} ${ticked.length === 1 ? 'console' : 'consoles'}`}
          </button>
        </div>
      </div>
    </Modal>
  );
}

function MatchItem({ row: r, console: c, catalogue, error, busy, onChange }: { row: MatchRow; console?: Console; catalogue: ModelPlatform[] | null; error?: string; busy: boolean; onChange: (f: (r: MatchRow) => MatchRow) => void }) {
  const model = findModel(catalogue, r.model);
  const name = c ? consoleName(c) : r.platform;
  const typed = r.before ?? '';
  const after = editionAfter(r);
  const pieces = r.keepText ? [{ text: typed, hit: false }] : highlight(typed, r.after);
  const check = isCheck(r);
  const unresolved = needsPick(r);
  const tag = unresolved ? { cls: 'check', icon: 'info' as const, text: 'Check: pick a model' } : r.picked ? { cls: 'picked', icon: 'check' as const, text: 'Picked by you' } : { cls: 'ok', icon: 'check' as const, text: 'Sure match' };
  const labelId = `mm-k${r.consoleId}`;
  return (
    <li className={`mm-row${r.ticked ? ' on' : ''}`}>
      <input
        type="checkbox"
        checked={r.ticked}
        disabled={unresolved || busy}
        aria-label={`Set a model for ${r.platform}${typed ? ` “${typed}”` : ''}`}
        onChange={(e) => onChange((x) => toggleRow(x, e.target.checked))}
      />
      <div className="mm-b">
        <small>Now</small>
        <b>{r.platform}</b>
        {typed ? (
          <span className="typed">
            “{pieces.map((p, i) => (p.hit ? <mark key={i}>{p.text}</mark> : <span key={i}>{p.text}</span>))}”
          </span>
        ) : (
          <span className="typed none">no edition typed</span>
        )}
      </div>
      <span className="mm-ar" aria-hidden="true">
        <Icon name="arrow-right" />
      </span>
      <div className="mm-a">
        <small>After</small>
        {unresolved ? (
          <b>{r.platform} · which model?</b>
        ) : (
          <b>
            {r.platform} <span className="mpill">{pillLabel(model, r.platform) || r.model}</span>
          </b>
        )}
        {check && (
          <div className="alts" role="radiogroup" aria-label={`Model for ${name}`}>
            {r.candidates.map((k) => {
              const m = findModel(catalogue, k);
              return (
                <label className="alt" key={k}>
                  <input type="radio" name={`mm-pick-${r.consoleId}`} checked={r.model === k} disabled={busy} onChange={() => onChange((x) => pickModel(x, k))} />
                  <span>
                    <b>{pillLabel(m, r.platform) || k}</b>
                    {m?.codes && <small>{m.codes}</small>}
                  </span>
                </label>
              );
            })}
          </div>
        )}
        {!unresolved && (after ? <span className="typed">“{after}”</span> : <span className="typed none">no edition</span>)}
      </div>
      <div className="mm-side">
        <div className="rv-tags">
          <span className={`mini ${tag.cls}`}>
            <Icon name={tag.icon} />
            {tag.text}
          </span>
        </div>
        {r.before !== null && (
          <label className="swt">
            <input type="checkbox" role="switch" checked={r.keepText} disabled={busy} aria-describedby={labelId} onChange={(e) => onChange((x) => setKeepText(x, e.target.checked))} />
            <span className="trk" aria-hidden="true" />
            <span id={labelId}>Keep my text as is</span>
          </label>
        )}
      </div>
      {error && <p className="field-error mm-err" role="alert">Couldn’t save {name}: {error}</p>}
    </li>
  );
}
