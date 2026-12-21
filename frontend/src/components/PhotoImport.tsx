import { isolateDialog } from '../dialogFocus';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { analysePhoto, ApiError, createGame } from '../api';
import {
  applyPick,
  applyPlatformToAll,
  type AddState,
  checkedRows,
  checkPhoto,
  clock,
  firstInvalid,
  formatMiB,
  type ImportRow,
  initialRows,
  isDuplicate,
  rowMatch,
  rowProblems,
  rowTitle,
  setAllChecked,
  summarise,
  toGameInput,
  TYPED,
} from '../importModel';
import { Icon } from '../icons';
import { PLATFORM_GROUPS } from '../platformList';
import { STATUS_LABELS, OWNERSHIP, PROGRESS, type Game } from '../types';
import { Cover } from './Cover';
import { RawgSearch } from './RawgSearch';
import { Banner, EmptyState } from './States';

export type Step = 'upload' | 'analysing' | 'check' | 'adding';
const STEP_ORDER: Step[] = ['upload', 'analysing', 'check', 'adding'];

interface UploadError {
  title: string;
  detail: string;
  icon: 'alert' | 'clock' | 'cloud-off';
}

interface Item {
  row: ImportRow;
  state: AddState;
  error: string | null;
}

/** Maps a failed POST /api/import/photo to the banner of design/photo-import.html, section 6. */
function describeError(e: unknown, size: number): { error: UploadError | null; clearFile: boolean; wait: number } {
  if (!(e instanceof ApiError)) {
    return { error: { title: 'The analysis failed', detail: 'Something went wrong. Try again.', icon: 'alert' }, clearFile: false, wait: 0 };
  }
  switch (e.status) {
    case 401:
      // The login screen takes over (setUnauthorizedHandler); nothing to show here.
      return { error: null, clearFile: false, wait: 0 };
    case 413:
      return {
        error: { title: `This photo is too big (${formatMiB(size)})`, detail: 'The limit is 15 MiB. Crop it, or take it again at a lower resolution.', icon: 'alert' },
        clearFile: true,
        wait: 0,
      };
    case 415:
      return {
        error: { title: 'This file is not a supported image', detail: 'Use a JPEG, PNG or WebP photo. Phone photos (HEIC) are converted by the picker.', icon: 'alert' },
        clearFile: true,
        wait: 0,
      };
    case 429:
      return {
        error: { title: 'Another analysis is running', detail: 'Only one photo can be analysed at a time on the NAS. Your photo is still selected.', icon: 'clock' },
        clearFile: false,
        wait: e.retryAfter ?? 10,
      };
    case 503:
      return {
        error: {
          title: 'Photo analysis is not available right now',
          detail: 'The analysis service on your NAS is not responding. You can still add games one by one with “Add game”.',
          icon: 'cloud-off',
        },
        clearFile: false,
        wait: 0,
      };
    case 504:
      return {
        error: { title: 'The analysis took too long and was stopped', detail: 'It ran for more than 60 seconds. Try again, or use a photo with fewer games.', icon: 'clock' },
        clearFile: false,
        wait: 0,
      };
    case 0:
      return {
        error: { title: 'Can’t reach the server', detail: 'Check that the container is running on the NAS, then try again.', icon: 'cloud-off' },
        clearFile: false,
        wait: 0,
      };
    default:
      return { error: { title: 'The analysis failed', detail: e.message, icon: 'alert' }, clearFile: false, wait: 0 };
  }
}

function addError(e: unknown): string {
  if (e instanceof ApiError) return e.status === 0 ? 'The server did not answer. Nothing was added.' : e.message;
  return e instanceof Error ? e.message : 'Could not add this game.';
}

/** What AddGame needs to know to draw the tab, decide how to close and size the dialog. */
export interface PhotoStatus {
  step: Step;
  /** Suggestions found (check step). */
  suggestions: number;
  /** Rows still ticked: closing then asks for confirmation. */
  ticked: number;
  /** Games are being added right now. */
  running: boolean;
  /** Games added so far: closing on the Done step still reports them. */
  added: number;
}

export function PhotoImport({
  games,
  metadataEnabled = true,
  onClose,
  onFinished,
  onViewCollection,
  onStatus,
}: {
  /** The whole collection, for the duplicate warning. */
  games: Game[];
  /** ADR-17: "Search something else" needs the RAWG key; hidden without it. */
  metadataEnabled?: boolean;
  onClose: () => void;
  /** Called when the dialog closes after at least one game was added, so the app can reload. */
  onFinished: (added: number) => void;
  onViewCollection: () => void;
  /** Reported on every change that matters outside the panel. */
  onStatus?: (s: PhotoStatus) => void;
}) {
  const [step, setStep] = useState<Step>('upload');
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [error, setError] = useState<UploadError | null>(null);
  const [wait, setWait] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [rows, setRows] = useState<ImportRow[]>([]);
  const [attempted, setAttempted] = useState(false);
  const [searching, setSearching] = useState<number | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [running, setRunning] = useState(false);
  const stepRef = useRef<HTMLDivElement>(null);
  const ticked = checkedRows(rows).length;
  const added = items.filter((it) => it.state === 'added').length;
  const statusRef = useRef(onStatus);
  statusRef.current = onStatus;
  useEffect(() => {
    statusRef.current?.({ step, suggestions: rows.length, ticked: step === 'check' ? ticked : 0, running, added });
  }, [step, rows.length, ticked, running, added]);
  // Step changes slide the new step in from the right (forward) or the left (back).
  const lastStep = useRef(step);
  const back = STEP_ORDER.indexOf(step) < STEP_ORDER.indexOf(lastStep.current);
  useEffect(() => {
    lastStep.current = step;
  }, [step]);
  const abortRef = useRef<AbortController | null>(null);
  const alive = useRef(true);
  const addedRef = useRef(0);
  const queue = useRef<number[]>([]);
  const pumping = useRef(false);
  const stopped = useRef(false);
  const itemRows = useRef<ImportRow[]>([]);

  // The browser's own copy of the photo. Revoked when the file changes, on confirm (file cleared), cancel and unmount.
  useEffect(() => {
    if (!file) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      abortRef.current?.abort();
    };
  }, []);

  // Focus moves to the new step so keyboard and screen-reader users land on its content.
  const mounted = useRef(false);
  useEffect(() => {
    if (!mounted.current) {
      mounted.current = true; // on open, focus stays on the selected tab
      return;
    }
    stepRef.current?.focus({ preventScroll: true });
  }, [step]);

  useEffect(() => {
    if (step !== 'analysing') return;
    setElapsed(0);
    const t = window.setInterval(() => setElapsed((n) => n + 1), 1000);
    return () => window.clearInterval(t);
  }, [step]);

  useEffect(() => {
    if (wait <= 0) return;
    const t = window.setTimeout(() => setWait((n) => Math.max(0, n - 1)), 1000);
    return () => window.clearTimeout(t);
  }, [wait]);

  const choose = (f: File | undefined) => {
    if (!f) return;
    const check = checkPhoto(f);
    setWait(0);
    if (!check.ok) {
      setFile(null);
      setError({ title: check.message, detail: check.detail, icon: 'alert' });
      return;
    }
    setError(null);
    setFile(f);
  };

  const analyse = async () => {
    if (!file || wait > 0) return;
    const ctl = new AbortController();
    abortRef.current = ctl;
    setError(null);
    setStep('analysing');
    try {
      const r = await analysePhoto(file, ctl.signal);
      if (ctl.signal.aborted) return;
      setRows(initialRows(r.candidates, games));
      setAttempted(false);
      setStep('check');
    } catch (e) {
      if (ctl.signal.aborted) return;
      const d = describeError(e, file.size);
      setError(d.error);
      setWait(d.wait);
      if (d.clearFile) setFile(null);
      setStep('upload');
    }
  };

  const cancelAnalysis = () => {
    abortRef.current?.abort();
    setStep('upload');
  };

  const patchItem = useCallback((i: number, patch: Partial<Item>) => {
    if (alive.current) setItems((prev) => prev.map((it, k) => (k === i ? { ...it, ...patch } : it)));
  }, []);

  // Rows are added one at a time, in list order (never in parallel: RAWG and the NAS are not flooded).
  const pump = useCallback(async () => {
    if (pumping.current) return;
    pumping.current = true;
    if (alive.current) setRunning(true);
    while (queue.current.length > 0 && alive.current) {
      const i = queue.current.shift() as number;
      if (stopped.current) {
        patchItem(i, { state: 'stopped' });
        continue;
      }
      patchItem(i, { state: 'adding', error: null });
      try {
        await createGame(toGameInput(itemRows.current[i]));
        addedRef.current += 1;
        patchItem(i, { state: 'added' });
      } catch (e) {
        patchItem(i, { state: 'failed', error: addError(e) });
        // The session ended: the login screen is showing; do not fire the other rows at it.
        if (e instanceof ApiError && e.status === 401) stopped.current = true;
      }
    }
    pumping.current = false;
    if (alive.current) setRunning(false);
  }, [patchItem]);

  const confirm = () => {
    const bad = firstInvalid(rows);
    if (bad) {
      setAttempted(true);
      requestAnimationFrame(() => document.querySelector<HTMLElement>('.pi-rows [aria-invalid="true"]')?.focus());
      return;
    }
    const picked = checkedRows(rows);
    if (picked.length === 0) return;
    itemRows.current = picked;
    queue.current = picked.map((_, i) => i);
    stopped.current = false;
    setItems(picked.map((row) => ({ row, state: 'waiting' as AddState, error: null })));
    setFile(null); // revokes the object URL
    setStep('adding');
    void pump();
  };

  const stop = () => {
    stopped.current = true;
  };

  const retry = (i: number) => {
    stopped.current = false;
    patchItem(i, { state: 'waiting', error: null });
    queue.current.push(i);
    void pump();
  };

  const finish = () => {
    if (addedRef.current > 0) onFinished(addedRef.current);
    else onClose();
  };

  const searchingRow = rows.find((r) => r.id === searching) ?? null;
  const states = items.map((it) => it.state);
  const sum = summarise(states);
  const done = sum.added + sum.failed + sum.stopped;
  return (
    <>
        <div className="pi" ref={stepRef} tabIndex={-1} data-dir={back ? 'back' : 'fwd'}>
          {(step === 'check' || step === 'adding') && (
            <h2 className="pi-step-h">{step === 'check' ? 'Check the suggestions' : running ? 'Adding games' : 'Done'}</h2>
          )}
          {step === 'upload' && (
            <UploadStep
              file={file}
              previewUrl={previewUrl}
              error={error}
              metadataEnabled={metadataEnabled}
              wait={wait}
              onChoose={choose}
              onCancel={onClose}
              onAnalyse={() => void analyse()}
            />
          )}
          {step === 'analysing' && <AnalysingStep previewUrl={previewUrl} elapsed={elapsed} onCancel={cancelAnalysis} />}
          {step === 'check' && (
            <CheckStep
              rows={rows}
              setRows={setRows}
              games={games}
              metadataEnabled={metadataEnabled}
              onSearchRow={setSearching}
              previewUrl={previewUrl}
              attempted={attempted}
              onAnother={() => {
                setFile(null);
                setRows([]);
                setStep('upload');
              }}
              onConfirm={confirm}
            />
          )}
          {step === 'adding' && (
            <AddingStep
              items={items}
              running={running}
              done={done}
              sum={sum}
              onStop={stop}
              onRetry={retry}
              onClose={finish}
              onView={() => {
                onViewCollection();
                finish();
              }}
            />
          )}
        </div>
      {searchingRow && (
        <RawgSearch
          target={{
            kind: 'row',
            detectedText: searchingRow.detectedText,
            onPick: (m) => setRows((rs) => rs.map((r) => (r.id === searchingRow.id ? applyPick(r, m) : r))),
          }}
          initialQuery={searchingRow.detectedText}
          onClose={() => setSearching(null)}
        />
      )}
    </>
  );
}

function Tips() {
  return (
    <>
      <ul className="pi-tips" aria-label="Tips">
        <li>
          <Icon name="check" className="icon-sm" />
          Spines upright, side by side. Box fronts are not supported.
        </li>
        <li>
          <Icon name="check" className="icon-sm" />
          Good light, no glare. Fill the frame with the shelf.
        </li>
      </ul>
      <p className="pi-privacy">
        <Icon name="lock" className="icon-sm" />
        Analysed on your NAS, the photo is not kept.
      </p>
    </>
  );
}

function UploadStep({
  file,
  previewUrl,
  error,
  metadataEnabled,
  wait,
  onChoose,
  onCancel,
  onAnalyse,
}: {
  file: File | null;
  previewUrl: string | null;
  error: UploadError | null;
  metadataEnabled: boolean;
  wait: number;
  onChoose: (f: File | undefined) => void;
  onCancel: () => void;
  onAnalyse: () => void;
}) {
  const [over, setOver] = useState(false);
  const library = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  const pick = (e: React.ChangeEvent<HTMLInputElement>) => {
    onChoose(e.target.files?.[0]);
    e.target.value = ''; // the same file can be chosen again after an error
  };
  const busy429 = wait > 0;
  return (
    <>
      {error && (
        <Banner icon={error.icon} warn={error.icon === 'clock'} role="alert" className="pi-banner">
          <b>{error.title}</b>
          <p>{error.detail}</p>
        </Banner>
      )}
      {file ? (
        <div className="pi-chosen">
          {previewUrl && <img src={previewUrl} alt="The photo you chose" />}
          <div>
            <p>
              <b className="pi-file">{file.name}</b>
            </p>
            <p>
              {(file.type.split('/')[1] ?? 'Image').toUpperCase()} · {formatMiB(file.size)}
            </p>
            <button type="button" className="btn btn-sm" onClick={() => library.current?.click()}>
              <Icon name="refresh" className="icon-sm" />
              Choose another
            </button>
          </div>
        </div>
      ) : (
        <div
          className={`pi-pick${over ? ' over' : ''}`}
          onDragOver={(e) => {
            e.preventDefault();
            setOver(true);
          }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setOver(false);
            onChoose(e.dataTransfer.files[0]);
          }}
        >
          <Icon name="camera" className="pi-big" />
          <p className="pi-lead">Photograph a shelf of game spines</p>
          <div className="pi-actions">
            <button type="button" className="btn pi-take mobile-only" onClick={() => camera.current?.click()}>
              <Icon name="camera" className="icon-sm" />
              Take a photo
            </button>
            <button type="button" className="btn btn-primary" onClick={() => library.current?.click()}>
              <Icon name="image" className="icon-sm" />
              <span className="desktop-only">Choose a photo</span>
              <span className="mobile-only">Choose from library</span>
            </button>
          </div>
          <p className="pi-drop desktop-only">or drop it here</p>
          <p className="pi-limits">JPEG, PNG or WebP, up to 15 MiB</p>
        </div>
      )}
      <input
        ref={library}
        type="file"
        hidden
        accept="image/jpeg,image/png,image/webp,image/*"
        tabIndex={-1}
        aria-label="Choose a photo"
        onChange={pick}
      />
      <input ref={camera} hidden type="file" accept="image/*" capture="environment" tabIndex={-1} aria-label="Take a photo" onChange={pick} />
      <Tips />
      {!metadataEnabled && (
        <p className="off-note">
          <Icon name="cloud-off" className="icon-sm" />
          <span>RAWG search is off on this server: titles are read but not matched, so you type or confirm each one, without a cover.</span>
        </p>
      )}
      <div className="pi-foot">
        <button type="button" className="btn" onClick={onCancel}>
          Cancel
        </button>
        <button
          type="button"
          className="btn btn-primary"
          aria-disabled={!file || busy429}
          onClick={() => file && !busy429 && onAnalyse()}
        >
          <Icon name={busy429 ? 'refresh' : 'arrow-right'} className="icon-sm" />
          {busy429 ? `Try again in ${clock(wait)}` : 'Analyse photo'}
        </button>
      </div>
    </>
  );
}

function AnalysingStep({ previewUrl, elapsed, onCancel }: { previewUrl: string | null; elapsed: number; onCancel: () => void }) {
  return (
    <>
      <div className="pi-busy">
        {previewUrl && <img src={previewUrl} alt="" />}
        <div role="status" aria-live="polite">
          <p className="pi-busy-title">Reading the spines…</p>
          <p className="pi-sub">Then each title is matched with RAWG. This can take up to a minute on the NAS.</p>
        </div>
        <div className="pi-bar" aria-hidden="true" />
        {/* Not part of the live region: it would be read out every second. */}
        <p className="pi-elapsed" aria-hidden="true">
          {clock(elapsed)} elapsed
        </p>
      </div>
      <div className="pi-foot">
        <button type="button" className="btn" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </>
  );
}

/* The notice stays stuck under the tabs, and its height changes with the width and the text size. It is published on
   the dialog body so that a control focused with Tab / Shift+Tab is scrolled clear of it (add.css). */
function SuggestionsNotice() {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const notice = ref.current;
    const body = notice?.closest<HTMLElement>('.modal-body');
    if (!notice || !body) return;
    const publish = () => body.style.setProperty('--pi-notice-h', `${Math.ceil(notice.getBoundingClientRect().height)}px`);
    publish();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(publish);
    observer?.observe(notice);
    return () => {
      observer?.disconnect();
      body.style.removeProperty('--pi-notice-h');
    };
  }, []);
  return (
    <div ref={ref} className="pi-notice banner warn" role="note">
      <Icon name="info" />
      <span>These are suggestions. Check every row before adding.</span>
    </div>
  );
}

function CheckStep({
  rows,
  setRows,
  games,
  metadataEnabled,
  onSearchRow,
  previewUrl,
  attempted,
  onAnother,
  onConfirm,
}: {
  rows: ImportRow[];
  setRows: (fn: (rows: ImportRow[]) => ImportRow[]) => void;
  games: Game[];
  metadataEnabled: boolean;
  onSearchRow: (id: number) => void;
  previewUrl: string | null;
  attempted: boolean;
  onAnother: () => void;
  onConfirm: () => void;
}) {
  const [allPlatform, setAllPlatform] = useState('');
  const [zoom, setZoom] = useState(false);
  const n = checkedRows(rows).length;
  const patch = (id: number, p: Partial<ImportRow>) => setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...p } : r)));
  const anyMatch = rows.some((r) => r.matches.length > 0);

  if (rows.length === 0) {
    return (
      <>
        <EmptyState
          art="alert"
          title="No titles found in this photo"
          actions={
            <button type="button" className="btn btn-primary" onClick={onAnother}>
              Try another photo
            </button>
          }
        >
          Make sure the spines face the camera, upright and well lit, then try again. You can also add games one by one with “Add game”.
        </EmptyState>
      </>
    );
  }

  return (
    <>
      <SuggestionsNotice />
      <div className="pi-top">
        {previewUrl && (
          <div className={`pi-photo${zoom ? ' zoom' : ''}`}>
            <button type="button" aria-expanded={zoom} aria-label={zoom ? 'Your photo, show smaller' : 'Your photo, open larger'} onClick={() => setZoom((z) => !z)}>
              <img src={previewUrl} alt="" />
            </button>
            <span>Your photo</span>
          </div>
        )}
        <div className="pi-tools">
          <p className="pi-sub">
            {rows.length} {rows.length === 1 ? 'title' : 'titles'} found. Unsure matches start unticked.
            {!anyMatch && ' Nothing was matched with RAWG: type the title of each row you want to add.'}
          </p>
          <div className="pi-bar-row">
            <span className="pi-count" aria-live="polite">
              {n} of {rows.length} selected
            </span>
            <span className="pi-group">
              <button type="button" className="btn btn-sm" onClick={() => setRows((rs) => setAllChecked(rs, true))}>
                Select all
              </button>
              <button type="button" className="btn btn-sm" onClick={() => setRows((rs) => setAllChecked(rs, false))}>
                Select none
              </button>
            </span>
            <div className="pi-allplat">
              <label htmlFor="pi-all-p">Platform for all rows</label>
              <select id="pi-all-p" className="select" value={allPlatform} onChange={(e) => setAllPlatform(e.target.value)}>
                <option value="">Choose…</option>
                <PlatformOptions />
              </select>
              <button
                type="button"
                className="btn btn-sm"
                aria-disabled={!allPlatform}
                onClick={() => allPlatform && setRows((rs) => applyPlatformToAll(rs, allPlatform))}
              >
                Apply to all
              </button>
            </div>
          </div>
        </div>
      </div>
      <div>
        <div className="pi-head" aria-hidden="true">
          <span>Title</span>
          <span>Platform</span>
          <span>Collection</span>
        </div>
        <ul className="pi-rows" aria-label="Suggested games">
          {rows.map((r) => {
            const m = rowMatch(r);
            const problems = rowProblems(r);
            const dup = isDuplicate(r, games);
            const p = `pi-r${r.id}`;
            const noTitle = attempted && r.checked && problems.includes('title');
            const noPlat = attempted && r.checked && problems.includes('platform');
            return (
              <li key={r.id} className={`pi-row${r.checked ? ' on' : ''}`}>
                <input
                  type="checkbox"
                  checked={r.checked}
                  aria-label={`Add ${rowTitle(r) || r.detectedText}`}
                  aria-describedby={`${p}-read`}
                  onChange={(e) => patch(r.id, { checked: e.target.checked })}
                />
                <div className="pi-cover" aria-hidden="true">
                  <Cover src={m?.coverUrl ?? null} title={rowTitle(r) || r.detectedText || '?'} />
                </div>
                <div className="pi-tcell">
                  {r.matches.length > 0 && (
                    <>
                      <label className="sr-only" htmlFor={`${p}-t`}>
                        Title
                      </label>
                      <select
                        id={`${p}-t`}
                        className="select"
                        value={String(r.pick)}
                        onChange={(e) => patch(r.id, { pick: e.target.value === TYPED ? TYPED : Number(e.target.value) })}
                      >
                        {r.matches.map((mm, i) => (
                          <option key={mm.rawgId} value={i}>
                            {mm.title}
                            {mm.releaseDate ? ` (${mm.releaseDate.slice(0, 4)})` : ''}
                          </option>
                        ))}
                        <option value={TYPED}>Type a title…</option>
                      </select>
                    </>
                  )}
                  {r.pick === TYPED && (
                    <>
                      <label className="sr-only" htmlFor={`${p}-typed`}>
                        Type the title
                      </label>
                      <input
                        id={`${p}-typed`}
                        className="input"
                        type="text"
                        value={r.typedTitle}
                        placeholder={r.matches.length > 0 ? 'Type the title' : 'No match. Type the title'}
                        maxLength={200}
                        aria-invalid={noTitle || undefined}
                        onChange={(e) => patch(r.id, { typedTitle: e.target.value })}
                      />
                    </>
                  )}
                  <span className="pi-read" id={`${p}-read`}>
                    {r.visualMatch ? (
                      <>
                        {r.originalText && <>Read: <q>{r.originalText}</q> · </>}
                        Visual suggestion <q>{r.detectedText}</q>
                      </>
                    ) : (
                      <>
                        Read: <q>{r.originalText ?? r.detectedText}</q>
                        {r.originalText && r.originalText.toLowerCase() !== r.detectedText.toLowerCase() &&
                          <> · Catalogue suggestion <q>{r.detectedText}</q></>}
                      </>
                    )}
                  </span>
                  {metadataEnabled && (
                    <button type="button" className="pi-research" onClick={() => onSearchRow(r.id)}>
                      <Icon name="search" />
                      Search something else<span className="sr-only"> for “{r.detectedText}”</span>
                    </button>
                  )}
                  <div className="pi-tags">
                    {r.picked && (
                      <span className="pi-mini picked">
                        <Icon name="check" />
                        Picked by you
                      </span>
                    )}
                    {r.unsure && !r.picked && (
                      <span className="pi-mini">
                        <Icon name="info" />
                        Unsure match
                      </span>
                    )}
                    {dup && (
                      <span className="pi-mini dup">
                        <Icon name="alert" />
                        Already in your collection ({r.platform})
                      </span>
                    )}
                    {r.checked && !r.platform && (
                      <span className="pi-mini err">
                        <Icon name="alert" />
                        Choose a platform
                      </span>
                    )}
                  </div>
                </div>
                <div className="pi-ps">
                  <div className="pi-pcell">
                    <label className="sr-only" htmlFor={`${p}-p`}>
                      Platform
                    </label>
                    <select
                      id={`${p}-p`}
                      className="select"
                      value={r.platform}
                      aria-invalid={noPlat || undefined}
                      onChange={(e) => patch(r.id, { platform: e.target.value, fromHint: false })}
                    >
                      <option value="">Choose…</option>
                      <PlatformOptions />
                    </select>
                    {r.fromHint && <span className="pi-hint">Read on the spine</span>}
                  </div>
                  <div className="pi-scell">
                    <label className="sr-only" htmlFor={`${p}-s`}>
                      Collection
                    </label>
                    <select
                      id={`${p}-s`}
                      className="select"
                      value={r.status}
                      onChange={(e) => patch(r.id, { status: e.target.value as ImportRow['status'] })}
                    >
                      {OWNERSHIP.map((s) => (
                        <option key={s} value={s}>
                          {STATUS_LABELS[s]}
                        </option>
                      ))}
                    </select>
                    {r.status === 'owned' && (
                      <label className="pi-progress">
                        Status
                        <select className="select" aria-label="Status" value={r.progress ?? ''}
                          onChange={(e) => patch(r.id, { progress: (e.target.value || null) as ImportRow['progress'] })}>
                          <option value="">Not set</option>
                          {PROGRESS.map(s => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
                        </select>
                      </label>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
      <div className="pi-foot">
        <button type="button" className="btn" onClick={onAnother}>
          Try another photo
        </button>
        <button type="button" className="btn btn-primary" aria-disabled={n === 0} onClick={() => n > 0 && onConfirm()}>
          <Icon name="plus" className="icon-sm" />
          Add {n} {n === 1 ? 'game' : 'games'}
        </button>
      </div>
    </>
  );
}

function PlatformOptions() {
  return (
    <>
      {PLATFORM_GROUPS.map((g) => (
        <optgroup key={g.label} label={g.label}>
          {g.platforms.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </optgroup>
      ))}
    </>
  );
}

const STATE_LABEL: Record<AddState, string> = {
  waiting: 'Waiting',
  adding: 'Adding…',
  added: 'Added',
  failed: 'Failed',
  stopped: 'Not added',
};

function AddingStep({
  items,
  running,
  done,
  sum,
  onStop,
  onRetry,
  onClose,
  onView,
}: {
  items: Item[];
  running: boolean;
  done: number;
  sum: { added: number; failed: number; stopped: number };
  onStop: () => void;
  onRetry: (i: number) => void;
  onClose: () => void;
  onView: () => void;
}) {
  const unfinished = sum.failed + sum.stopped;
  return (
    <>
      {running ? (
        <>
          <p className="pi-count" role="status" aria-live="polite">
            Adding {Math.min(done + 1, items.length)} of {items.length}…
          </p>
          <div className="pi-bar" aria-hidden="true" />
        </>
      ) : (
        <div className="pi-summary" role="status">
          <Icon name={sum.added > 0 ? 'check' : 'alert'} />
          <div>
            <h3>
              {sum.added} {sum.added === 1 ? 'game' : 'games'} added to your collection
            </h3>
            {unfinished > 0 && (
              <p className="pi-sub">
                {unfinished} {unfinished === 1 ? 'game was' : 'games were'} not added. Retry {unfinished === 1 ? 'it' : 'them'}, or add{' '}
                {unfinished === 1 ? 'it' : 'them'} later with “Add game”.
              </p>
            )}
          </div>
        </div>
      )}
      <ul className="pi-add" aria-label="Games">
        {items.map((it, i) => {
          const m = rowMatch(it.row);
          const t = rowTitle(it.row);
          return (
            <li key={it.row.id} className={it.state === 'failed' ? 'failed' : ''}>
              <span className="pi-ico">
                {it.state === 'added' && <Icon name="check" />}
                {(it.state === 'failed' || it.state === 'stopped') && <Icon name="alert" />}
                {it.state === 'adding' && <Icon name="progress" className="spinner-sm" />}
                {it.state === 'waiting' && <span className="pi-dot" aria-hidden="true" />}
                <span className="sr-only">{STATE_LABEL[it.state]}</span>
              </span>
              <div className="pi-cover sm" aria-hidden="true">
                <Cover src={m?.coverUrl ?? null} title={t || '?'} />
              </div>
              <span className="pi-t">
                {t}
                <small>{it.state === 'failed' && it.error ? it.error : it.row.platform}</small>
              </span>
              {(it.state === 'failed' || it.state === 'stopped') && (
                <button type="button" className="btn btn-sm" onClick={() => onRetry(i)}>
                  <Icon name="refresh" className="icon-sm" />
                  {it.state === 'failed' ? 'Retry' : 'Add'}
                </button>
              )}
              {it.state !== 'failed' && it.state !== 'stopped' && <span className="pi-st">{STATE_LABEL[it.state]}</span>}
            </li>
          );
        })}
      </ul>
      <div className="pi-foot">
        {running ? (
          <>
            <span className="pi-note">Games already added stay in your collection.</span>
            <button type="button" className="btn" onClick={onStop}>
              Stop
            </button>
          </>
        ) : (
          <>
            <button type="button" className="btn" onClick={onClose}>
              Close
            </button>
            {sum.added > 0 && (
              <button type="button" className="btn btn-primary" onClick={onView}>
                <Icon name="library" className="icon-sm" />
                View collection
              </button>
            )}
          </>
        )}
      </div>
    </>
  );
}

/** "Discard these suggestions?" Same pattern as ConfirmDelete: alertdialog, focus on the safe button, Tab trapped, Esc cancels. */
export function DiscardConfirm({ count, onCancel, onDiscard }: { count: number; onCancel: () => void; onDiscard: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const keep = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    keep.current?.focus();
    const restore = isolateDialog(box.current);
    return () => {
      restore();
      if (opener?.isConnected) opener.focus();
    };
  }, []);
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      onCancel();
      return;
    }
    if (e.key !== 'Tab') return;
    const items = Array.from(box.current?.querySelectorAll<HTMLElement>('button') ?? []);
    const first = items[0];
    const last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };
  return (
    <div className="legacy">
      <div className="modal-backdrop pi-discard-bd" onMouseDown={(e) => e.target === e.currentTarget && onCancel()}>
        <div ref={box} className="dialog confirm-dialog" role="alertdialog" aria-modal="true" aria-labelledby="pi-d-h" aria-describedby="pi-d-d" onKeyDown={onKeyDown}>
          <h2 id="pi-d-h">{`Discard ${count} ${count === 1 ? 'suggestion' : 'suggestions'}?`}</h2>
          <p id="pi-d-d">The photo is not kept anywhere, so you would have to analyse it again. Nothing has been added yet.</p>
          <div className="form-actions">
            <button ref={keep} type="button" className="btn" onClick={onCancel}>
              Keep checking
            </button>
            <button type="button" className="btn btn-danger" onClick={onDiscard}>
              Discard
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
