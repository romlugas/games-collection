// ADR-19 "Batch fill" (design/igdb-batch.html): Choose → Find → Review → Save → Summary in one dialog.
// Nothing is written before Save, and Save never replaces an image (onlyIfEmpty). Closing or leaving stops the run.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { pickConsoleLogo, pickGameCover, suggestConsoleLogo, suggestGameCover } from '../api';
import { Icon, type IconName } from '../icons';
import {
  coverCandidate, findOne, foundCounts, logoCandidate, missingImages, pickRow, runPool, saveEntries, saveOne, searchedEverywhere,
  selectAllSure, selectNone, summarise, tickRow, toSave,
  type BatchItem, type Found, type Row, type SaveEntry, type SaveState,
} from '../igdbBatch';
import type { PlateTone } from '../logoModel';
import type { Console, Game } from '../types';
import { ConfirmDelete } from './ConfirmDelete';
import { ConsoleMedia } from './ConsoleMedia';
import { Cover } from './Cover';
import { IgdbCoverPicker, IgdbLogoPicker, PreviewPlate, PreviewToggle } from './IgdbPickers';
import { Modal } from './Modal';
import { Banner } from './States';

const SUGGEST = { game: suggestGameCover, console: suggestConsoleLogo };
const PICK = { game: pickGameCover, console: pickConsoleLogo };
const STEPS = ['Choose', 'Find', 'Review', 'Save', 'Summary'] as const;
type Phase = 'choose' | 'find' | 'review' | 'save' | 'summary';
const STEP_OF: Record<Phase, number> = { choose: 0, find: 1, review: 2, save: 3, summary: 4 };

const plural = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;

interface Run {
  abort: AbortController;
  stopped: boolean;
}
const newRun = (): Run => ({ abort: new AbortController(), stopped: false });

export function IgdbBatch({
  games,
  consoles,
  onGame,
  onConsole,
  onClose,
}: {
  games: Game[];
  consoles: Console[];
  onGame: (g: Game) => void;
  onConsole: (c: Console) => void;
  /** `saved`: how many images this dialog stored. */
  onClose: (saved: number) => void;
}) {
  const missing = useMemo(() => missingImages(games, consoles), [games, consoles]);
  const [phase, setPhase] = useState<Phase>('choose');
  const [scope, setScope] = useState({ games: true, consoles: true });
  // Find
  const [items, setItems] = useState<BatchItem[]>([]);
  const [found, setFound] = useState<(Row | undefined)[]>([]);
  const [looking, setLooking] = useState<BatchItem[]>([]);
  // Review
  const [rows, setRows] = useState<Row[]>([]);
  const [filter, setFilter] = useState<'all' | Found>('all');
  const [preview, setPreview] = useState<PlateTone>('light');
  const [picking, setPicking] = useState<string | null>(null);
  const [retrying, setRetrying] = useState<ReadonlySet<string>>(new Set());
  // Save
  const [entries, setEntries] = useState<SaveEntry[]>([]);
  const [images, setImages] = useState<Record<string, { game?: Game; console?: Console }>>({});
  const [stopAsked, setStopAsked] = useState(false);
  const [stopping, setStopping] = useState(false);
  const run = useRef<Run>(newRun());
  const savedTotal = useRef(0);
  const body = useRef<HTMLDivElement>(null);
  const first = useRef(true);

  const stop = () => {
    run.current.stopped = true;
    run.current.abort.abort();
  };
  // Leaving the screen stops the run. Each image is either saved completely by the server or not at all.
  useEffect(() => () => stop(), []);

  const busy = phase === 'find' || phase === 'save';
  useEffect(() => {
    if (!busy) return;
    const guard = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', guard);
    return () => window.removeEventListener('beforeunload', guard);
  }, [busy]);

  // Each step moves focus to the top of its content.
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const el = body.current;
    el?.focus({ preventScroll: true });
    const scroller = el?.closest('.modal-body');
    if (scroller) scroller.scrollTop = 0;
  }, [phase]);

  const chosen = [...(scope.games ? missing.games : []), ...(scope.consoles ? missing.consoles : [])];

  const find = async () => {
    if (!chosen.length) return;
    const list = chosen;
    const r = newRun();
    run.current = r;
    const results: (Row | undefined)[] = new Array(list.length).fill(undefined);
    setItems(list);
    setFound(results.slice());
    setLooking([]);
    setPhase('find');
    await runPool(
      list,
      async (item, i) => {
        setLooking((l) => [...l, item]);
        try {
          results[i] = await findOne(item, SUGGEST, r.abort.signal);
        } finally {
          if (!r.stopped) {
            setLooking((l) => l.filter((x) => x.key !== item.key));
            setFound(results.slice());
          }
        }
      },
      () => r.stopped,
    );
    if (!r.stopped) review(results);
  };

  const review = (results: (Row | undefined)[]) => {
    setRows(results.filter((x): x is Row => x !== undefined));
    setFilter('all');
    run.current = newRun();
    setPhase('review');
  };

  const stopAndReview = () => {
    stop();
    review(found);
  };

  const patchRow = (key: string, change: (r: Row) => Row) => setRows((all) => all.map((r) => (r.item.key === key ? change(r) : r)));

  const tryAgain = async (row: Row) => {
    const key = row.item.key;
    const r = run.current;
    setRetrying((s) => new Set(s).add(key));
    try {
      const next = await findOne(row.item, SUGGEST, r.abort.signal);
      if (!r.stopped) patchRow(key, (old) => (old.pickedByUser ? old : next));
    } catch {
      // Aborted: the dialog moved on.
    } finally {
      setRetrying((s) => {
        const n = new Set(s);
        n.delete(key);
        return n;
      });
    }
  };

  /** Saves the entries at `indices` (all of them, or the retried ones). Others keep their state. */
  const save = async (all: SaveEntry[], indices: number[] = all.map((_, i) => i)) => {
    const queue = indices.map((i) => ({ e: all[i], i }));
    if (!queue.length) return;
    // Find retries still running belong to the review that is being left.
    stop();
    const r = newRun();
    run.current = r;
    const now = all.slice();
    for (const { i } of queue) now[i] = { row: now[i].row, state: 'waiting' };
    const set = (i: number, state: SaveState, error?: string) => {
      now[i] = { ...now[i], state, error };
      setEntries(now.slice());
    };
    setEntries(now.slice());
    setStopping(false);
    setPhase('save');
    await runPool(
      queue,
      async ({ e, i }) => {
        set(i, 'saving');
        const res = await saveOne(e.row, PICK, r.abort.signal);
        if (res.state === 'saved') {
          savedTotal.current++;
          setImages((m) => ({ ...m, [e.row.item.key]: { game: res.game, console: res.console } }));
          if (res.game) onGame(res.game);
          if (res.console) onConsole(res.console);
        }
        set(i, res.state, res.state === 'failed' ? res.error : undefined);
      },
      () => r.stopped,
    );
    setStopAsked(false);
    setPhase('summary');
  };

  const retry = (keys: string[]) =>
    void save(entries, entries.flatMap((e, i) => (e.state === 'failed' && keys.includes(e.row.item.key) ? [i] : [])));

  const finish = () => {
    stop();
    onClose(savedTotal.current);
  };
  const requestClose = () => {
    if (phase !== 'save') finish();
    else if (!stopping) setStopAsked(true);
  };

  const done = found.filter(Boolean).length;
  const foundNow = foundCounts(found.filter((x): x is Row => x !== undefined));
  const ticked = toSave(rows).length;
  const saveDone = entries.filter((e) => e.state === 'saved' || e.state === 'skipped' || e.state === 'failed').length;
  const pickingRow = rows.find((r) => r.item.key === picking);
  const count = (scope.games ? missing.games.length : 0) + (scope.consoles ? missing.consoles.length : 0);

  return (
    <>
      <Modal title="Find missing images" className="bf-dialog" wide exitOnClose={phase !== 'save'} onClose={requestClose}>
        <ol className="bf-steps" aria-label="Steps">
          {STEPS.map((name, i) => (
            <li key={name} aria-current={i === STEP_OF[phase] ? 'step' : undefined} className={i < STEP_OF[phase] ? 'done' : undefined}>
              <span className="n" aria-hidden="true">{i < STEP_OF[phase] ? <Icon name="check" className="icon-sm" /> : i + 1}</span>
              <span className="lbl">{name}</span>
            </li>
          ))}
        </ol>
        <div className="bf" ref={body} tabIndex={-1} role="group" aria-label={STEPS[STEP_OF[phase]]} key={phase}>
          {phase === 'choose' && (
            <>
              <p className="ig-note">
                <Icon name="info" className="icon-sm" />
                <span>
                  The app looks on IGDB for each item, then shows you every match. <b>Nothing is saved before you check them</b> and press Save.
                </span>
              </p>
              <fieldset className="bf-scope">
                <legend className="sr-only">What to look for</legend>
                <ScopeOption
                  icon="library"
                  title="Games without a cover"
                  n={missing.games.length}
                  checked={scope.games}
                  onChange={(v) => setScope((s) => ({ ...s, games: v }))}
                  text="Collection and wishlist. Games with any cover, including the ones you uploaded, are never in the list."
                  none="Every game already has a cover."
                />
                <ScopeOption
                  icon="console"
                  title="Consoles without a logo"
                  n={missing.consoles.length}
                  checked={scope.consoles}
                  onChange={(v) => setScope((s) => ({ ...s, consoles: v }))}
                  text="Owned and wished. A console that has a logo is never in the list."
                  none="Every console already has a logo."
                />
              </fieldset>
              <p className="set-note">It takes about a second for every 4 items. Keep this screen open: leaving it stops the search.</p>
              <div className="pi-foot">
                <button type="button" className="btn" onClick={finish}>Cancel</button>
                <button type="button" className="btn btn-primary" aria-disabled={count === 0} onClick={() => void find()}>
                  <Icon name="search" className="icon-sm" />
                  Find images for {plural(count, 'item')}
                </button>
              </div>
            </>
          )}

          {phase === 'find' && (
            <>
              <Progress label="Searching IGDB" done={done} total={items.length} />
              <ul className="bf-tally" aria-label="Found so far">
                <li className="k-ok"><Icon name="check" />{foundNow.sure} sure</li>
                <li className="k-check"><Icon name="info" />{foundNow.check} to check</li>
                <li className="k-none"><Icon name="search" />{foundNow.none} no match</li>
                <li className="k-fail"><Icon name="alert" />{foundNow.fail} failed</li>
              </ul>
              {looking.map((item) => (
                <div className="bf-now" key={item.key}>
                  <Icon name={item.kind === 'game' ? 'library' : 'console'} />
                  <span>
                    Looking for <b>{item.name}</b>
                    {item.kind === 'game' && ` · ${item.game.platform}`}
                  </span>
                  <span className="bf-spin" aria-hidden="true" />
                </div>
              ))}
              <p className="set-note">Two items at a time. A failure does not stop the others: you can try it again from the review.</p>
              <div className="pi-foot">
                <button type="button" className="btn bf-left" onClick={finish}>Cancel</button>
                <button type="button" className="btn" aria-disabled={done === 0} onClick={() => done > 0 && stopAndReview()}>
                  <Icon name="arrow-right" className="icon-sm" />
                  Stop and review the {done} found
                </button>
              </div>
            </>
          )}

          {phase === 'review' && (
            <Review
              rows={rows}
              filter={filter}
              onFilter={setFilter}
              preview={preview}
              onPreview={setPreview}
              retrying={retrying}
              onTick={(key, v) => patchRow(key, (r) => tickRow(r, v))}
              onChoose={(key, i) => patchRow(key, (r) => pickRow(r, r.candidates[i]))}
              onSearch={setPicking}
              onTryAgain={(r) => void tryAgain(r)}
              onAll={() => setRows(selectAllSure)}
              onNone={() => setRows(selectNone)}
              footer={
                <div className="pi-foot">
                  <button type="button" className="btn" onClick={finish}>Cancel</button>
                  <button type="button" className="btn btn-primary" aria-disabled={ticked === 0} onClick={() => ticked > 0 && void save(saveEntries(rows))}>
                    <Icon name="check" className="icon-sm" />
                    Save {plural(ticked, 'image')}
                  </button>
                </div>
              }
            />
          )}

          {phase === 'save' && (
            <>
              <Progress label="Saving images" done={saveDone} total={entries.length} />
              <ul className="bf-list" aria-label="Images">
                {entries.map((e) => (
                  <SaveRow key={e.row.item.key} entry={e} image={images[e.row.item.key]} preview={preview} />
                ))}
              </ul>
              <p className="set-note">Each image is either saved completely or not at all. Stop keeps the ones already saved; the rest stay as they are.</p>
              <div className="pi-foot">
                <button type="button" className="btn bf-left" aria-disabled={stopping} onClick={() => !stopping && setStopAsked(true)}>
                  <Icon name="x" className="icon-sm" />
                  {stopping ? 'Stopping…' : 'Stop'}
                </button>
                <button type="button" className="btn btn-primary" aria-disabled="true">Saving…</button>
              </div>
            </>
          )}

          {phase === 'summary' && <Summary rows={rows} entries={entries} images={images} preview={preview} onRetry={retry} onDone={finish} />}
        </div>
      </Modal>

      {stopAsked && phase === 'save' && (
        // The key handlers keep Tab and Esc inside the question: the dialog under it must not see them.
        <div onKeyDown={(e) => e.stopPropagation()}>
          <ConfirmDelete
            title="saving"
            heading="Stop saving?"
            body={stopText(entries)}
            cancelLabel="Keep saving"
            confirmLabel="Stop"
            busy={false}
            error={null}
            onCancel={() => setStopAsked(false)}
            onConfirm={() => {
              setStopping(true);
              setStopAsked(false);
              stop();
              body.current?.focus();
            }}
          />
        </div>
      )}

      {pickingRow?.item.kind === 'game' && (
        <IgdbCoverPicker
          title={pickingRow.item.game.title}
          platform={pickingRow.item.game.platform}
          onClose={() => setPicking(null)}
          onApply={(r) => {
            patchRow(pickingRow.item.key, (row) => pickRow(row, coverCandidate(r)));
            setPicking(null);
          }}
        />
      )}
      {pickingRow?.item.kind === 'console' && (
        <IgdbLogoPicker
          console={pickingRow.item.console}
          onClose={() => setPicking(null)}
          onApply={(r) => {
            patchRow(pickingRow.item.key, (row) => pickRow(row, logoCandidate(r)));
            setPicking(null);
          }}
        />
      )}
    </>
  );
}

export function stopText(entries: SaveEntry[]): string {
  const n = (s: SaveState) => entries.filter((e) => e.state === s).length;
  const saved = n('saved');
  const now = n('saving');
  const waiting = n('waiting');
  return [
    saved ? `${plural(saved, 'image')} ${saved === 1 ? 'is' : 'are'} already saved and ${saved === 1 ? 'stays' : 'stay'}.` : 'Nothing is saved yet.',
    now ? `${plural(now, 'image')} being saved now will still finish.` : '',
    waiting ? `The ${waiting} still waiting ${waiting === 1 ? 'is' : 'are'} not touched: ${waiting === 1 ? 'it stays as it is' : 'they stay as they are'}.` : '',
  ].filter(Boolean).join(' ');
}

function ScopeOption({ icon, title, n, checked, onChange, text, none }: { icon: IconName; title: string; n: number; checked: boolean; onChange: (v: boolean) => void; text: string; none: string }) {
  const off = n === 0;
  return (
    <label className={`bf-opt${off ? ' off' : ''}`}>
      <input type="checkbox" checked={checked && !off} disabled={off} onChange={(e) => onChange(e.target.checked)} />
      <span className="bf-opt-ic" aria-hidden="true"><Icon name={icon} className="icon-lg" /></span>
      <span>
        <b>{title} ({n})</b>
        <small>{off ? none : text}</small>
      </span>
    </label>
  );
}

function Progress({ label, done, total }: { label: string; done: number; total: number }) {
  // Screen readers hear every fifth item and the end, not every step.
  const spoken = done === total ? done : done - (done % 5);
  return (
    <div className="bf-prog">
      <p className="bf-prog-top" aria-hidden="true">
        {label}… <span>{done} of {total}</span>
      </p>
      <p className="sr-only" role="status" aria-live="polite">{label}… {spoken} of {total}</p>
      <div className="bf-bar" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={total} aria-valuenow={done}>
        <i style={{ transform: `scaleX(${total ? done / total : 0})` }} />
      </div>
    </div>
  );
}

const TAG: Record<Found, { cls: string; icon: IconName; label: string }> = {
  sure: { cls: 'ok', icon: 'check', label: 'Sure match' },
  check: { cls: 'check', icon: 'info', label: 'Check: pick one' },
  none: { cls: '', icon: 'search', label: 'No match on IGDB' },
  fail: { cls: 'fail', icon: 'alert', label: 'IGDB did not answer' },
};
const CHIPS: ['all' | Found, string][] = [['all', 'All'], ['sure', 'Sure'], ['check', 'To check'], ['none', 'No match'], ['fail', 'Failed']];

interface ReviewProps {
  rows: Row[];
  filter: 'all' | Found;
  onFilter: (f: 'all' | Found) => void;
  preview: PlateTone;
  onPreview: (v: PlateTone) => void;
  retrying: ReadonlySet<string>;
  onTick: (key: string, ticked: boolean) => void;
  onChoose: (key: string, candidate: number) => void;
  onSearch: (key: string) => void;
  onTryAgain: (r: Row) => void;
  onAll: () => void;
  onNone: () => void;
  footer: ReactNode;
}

export function Review(p: ReviewProps) {
  const n = foundCounts(p.rows);
  const shown = p.rows.filter((r) => p.filter === 'all' || r.found === p.filter);
  const groups = (['game', 'console'] as const).map((kind) => ({ kind, rows: shown.filter((r) => r.item.kind === kind) })).filter((g) => g.rows.length);
  return (
    <>
      <Banner icon="info" warn>
        <b>Check the matches.</b> Sure matches are ticked. Rows to check stay unticked until you pick an image.
      </Banner>
      <div className="bf-vbar">
        <span className="bf-selected" aria-live="polite">{toSave(p.rows).length} of {p.rows.length} selected</span>
        <span className="bf-vbtns">
          <button type="button" className="btn btn-sm" onClick={p.onAll}>Select all sure</button>
          <button type="button" className="btn btn-sm" onClick={p.onNone}>Select none</button>
        </span>
      </div>
      <div className="bf-filt" role="group" aria-label="Show">
        {CHIPS.map(([key, label]) => (
          <button key={key} type="button" className="chip" aria-pressed={p.filter === key} onClick={() => p.onFilter(key)}>
            {label}
            <span className="chip-n"> {n[key]}</span>
          </button>
        ))}
      </div>
      {p.rows.some((r) => r.item.kind === 'console' && r.candidates.length + (r.choice ? 1 : 0) > 0) && <PreviewToggle value={p.preview} onChange={p.onPreview} />}
      {groups.length === 0 && <p className="set-note">Nothing in this list.</p>}
      {groups.map((g) => (
        <section className="bf-group" key={g.kind}>
          <h3>
            <Icon name={g.kind === 'game' ? 'library' : 'console'} className="icon-sm" />
            {g.kind === 'game' ? 'Games' : 'Consoles'} · {g.rows.length}
          </h3>
          <ul aria-label={g.kind === 'game' ? 'Games' : 'Consoles'}>
            {g.rows.map((r) => (
              <ReviewRow key={r.item.key} row={r} {...p} />
            ))}
          </ul>
        </section>
      ))}
      {p.footer}
    </>
  );
}

function subLine({ item, found, candidates, choice, pickedByUser }: Row): string {
  const game = item.kind === 'game';
  const wished = !game && item.console.status === 'wishlist' ? 'Wishlist · ' : '';
  const head = game ? `${item.game.platform} · ` : wished;
  if (choice && (found === 'sure' || pickedByUser)) return `${head}IGDB: ${choice.title} (${choice.detail})`;
  if (found === 'check') return `${head}${candidates.length} possible ${game ? 'cover' : 'logo'}${candidates.length === 1 ? '' : 's'}`;
  if (found === 'fail') return `${head}the search failed`;
  if (!game) return `${head}No logo on IGDB yet. The current tile stays.`;
  return `${head}${searchedEverywhere(item) ? 'no IGDB platform, every platform searched' : 'nothing found'}`;
}

/** Now → after: the empty cover and the chosen one, or the plate the logo would sit on. */
function Media({ row, preview }: { row: Row; preview: PlateTone }) {
  const placeholder = <span className="bf-q" aria-hidden="true"><Icon name={row.found === 'check' ? 'info' : 'x'} className="icon-sm" /></span>;
  if (row.item.kind === 'console') return <div className="bf-pair logo">{row.choice ? <PreviewPlate url={row.choice.previewUrl} tone={preview} /> : placeholder}</div>;
  return (
    <div className="bf-pair" aria-hidden="true">
      <span className="bf-q"><Icon name="image" className="icon-sm" /></span>
      <Icon name="arrow-right" className="icon-sm" />
      {row.choice ? <Cover key={row.choice.imageId} src={row.choice.previewUrl} title={row.choice.title} className="ig-cov" /> : placeholder}
    </div>
  );
}

function ReviewRow({ row, preview, retrying, onTick, onChoose, onSearch, onTryAgain }: ReviewProps & { row: Row }) {
  const { item, found, candidates, choice, pickedByUser, ticked } = row;
  const id = `bf-${item.key}`;
  const game = item.kind === 'game';
  const noun = game ? 'cover' : 'logo';
  const tag = TAG[found];
  const radios = useRef<HTMLDivElement>(null);
  const trying = retrying.has(item.key);
  return (
    <li className={`bf-row${ticked ? ' on' : ''}`}>
      <input
        type="checkbox"
        checked={ticked}
        disabled={!choice && found !== 'check'}
        aria-label={`Save a ${noun} for ${item.name}`}
        aria-describedby={`${id}-s`}
        // Ticking a row without a choice leads to the choices instead of guessing one.
        onChange={(e) => (choice ? onTick(item.key, e.target.checked) : radios.current?.querySelector('input')?.focus())}
      />
      <Media row={row} preview={preview} />
      <div className="bf-t">
        <b>{item.name}</b>
        <span className="sub" id={`${id}-s`}>{subLine(row)}</span>
        <div className="bf-tags">
          {pickedByUser ? (
            <span className="bf-mini picked"><Icon name="check" />Picked by you</span>
          ) : (
            <span className={`bf-mini ${tag.cls}`}><Icon name={tag.icon} />{tag.label}</span>
          )}
          {found === 'fail' && !pickedByUser ? (
            <button type="button" className="bf-link" aria-disabled={trying} onClick={() => !trying && onTryAgain(row)}>
              <Icon name="refresh" />
              {trying ? 'Searching…' : 'Try again'}<span className="sr-only"> for {item.name}</span>
            </button>
          ) : (
            <button type="button" className="bf-link" onClick={() => onSearch(item.key)}>
              <Icon name={found === 'sure' ? 'image' : 'search'} />
              {found === 'sure' ? `Other ${noun}…` : 'Search IGDB…'}<span className="sr-only"> for {item.name}</span>
            </button>
          )}
        </div>
      </div>
      {found === 'check' && (
        <div className={`bf-alts${game ? '' : ' logos'}`} role="radiogroup" aria-label={`${game ? 'Covers' : 'Logos'} for ${item.name}`} ref={radios}>
          {candidates.map((c, i) => (
            <label className="bf-alt" key={c.imageId}>
              <input type="radio" name={id} checked={choice?.imageId === c.imageId} aria-label={`${c.title}, ${c.detail}`} onChange={() => onChoose(item.key, i)} />
              {game ? <Cover src={c.previewUrl} title={c.title} className="ig-cov" /> : <PreviewPlate url={c.previewUrl} tone={preview} />}
              <span>
                <b>{c.title}</b>
                <small>{c.detail}</small>
              </span>
            </label>
          ))}
        </div>
      )}
    </li>
  );
}

function Thumb({ row, image, preview }: { row: Row; image?: { game?: Game; console?: Console }; preview: PlateTone }) {
  if (row.item.kind === 'console') {
    if (image?.console) return <ConsoleMedia console={image.console} size="sm" />;
    return row.choice ? <PreviewPlate url={row.choice.previewUrl} tone={preview} /> : null;
  }
  const src = image?.game?.coverUrl ?? row.choice?.previewUrl ?? null;
  return <span aria-hidden="true"><Cover key={src} src={src} title={row.item.name} className="ig-cov" /></span>;
}

const MARK: Partial<Record<SaveState, IconName>> = { saved: 'check', failed: 'alert', skipped: 'info' };

function SaveRow({ entry, image, preview }: { entry: SaveEntry; image?: { game?: Game; console?: Console }; preview: PlateTone }) {
  const { row, state } = entry;
  const noun = row.item.kind === 'game' ? 'cover' : 'logo';
  const text: Record<SaveState, string> = { waiting: 'Waiting', saving: 'Saving…', saved: 'Saved', skipped: `Skipped: it got a ${noun} meanwhile`, failed: 'Failed' };
  const mark = MARK[state];
  return (
    <li className={state}>
      <span className="bf-mark" aria-hidden="true">{mark && <Icon name={mark} className="icon-sm" />}</span>
      <span className="bf-thumb"><Thumb row={row} image={image} preview={preview} /></span>
      <span className="bf-name">
        {row.item.name}
        {entry.error && <small>{entry.error}</small>}
      </span>
      <span className="bf-st">
        {state === 'saving' && <span className="bf-spin" aria-hidden="true" />}
        {text[state]}
      </span>
    </li>
  );
}

export function Summary({
  rows,
  entries,
  images,
  preview,
  onRetry,
  onDone,
}: {
  rows: Row[];
  entries: SaveEntry[];
  images: Record<string, { game?: Game; console?: Console }>;
  preview: PlateTone;
  onRetry: (keys: string[]) => void;
  onDone: () => void;
}) {
  const s = summarise(rows, entries);
  const failed = entries.filter((e) => e.state === 'failed');
  const tiles: [string, IconName, number, string][] = [
    ['k-ok', 'check', s.saved, 'Saved'],
    ['k-none', 'info', s.skipped, 'Skipped'],
    ['k-fail', 'alert', s.failed, 'Failed'],
    ['k-none', 'search', s.notChanged, 'Not changed'],
  ];
  return (
    <>
      <div className="bf-summary" role="status">
        <Icon name={s.saved > 0 ? 'check' : 'info'} />
        <div>
          <h3>{plural(s.saved, 'image')} saved</h3>
          <p>
            {s.saved > 0 ? 'They are on your games and consoles now.' : 'Nothing was changed.'}
            {s.failed > 0 && ` ${s.failed === 1 ? 'One image failed; you can retry it.' : `${s.failed} images failed; you can retry them.`}`}
          </p>
        </div>
      </div>
      <ul className="bf-tiles">
        {tiles.map(([cls, icon, value, label]) => (
          <li key={label} className={cls}>
            <b><Icon name={icon} />{value}</b>
            <span>{label}</span>
          </li>
        ))}
      </ul>
      {failed.length > 0 && (
        <div>
          <h3 className="bf-h">Failed</h3>
          <ul className="bf-list failures" aria-label="Failed">
            {failed.map((e) => (
              <li className="failed" key={e.row.item.key}>
                <span className="bf-mark" aria-hidden="true"><Icon name="alert" className="icon-sm" /></span>
                <span className="bf-thumb"><Thumb row={e.row} image={images[e.row.item.key]} preview={preview} /></span>
                <span className="bf-name">
                  {e.row.item.name}
                  <small>{e.error}</small>
                </span>
                <button type="button" className="btn btn-sm" onClick={() => onRetry([e.row.item.key])}>
                  <Icon name="refresh" className="icon-sm" />
                  Retry<span className="sr-only"> {e.row.item.name}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {s.notChanged > 0 && (
        <details className="bf-left-over">
          <summary>Not changed ({s.notChanged}){s.reasons && `: ${s.reasons}`}</summary>
          <p className="set-note">
            {s.names.join(', ')}. Open a sheet and use “Choose cover (IGDB)” or “Choose logo (IGDB)”, or run this again later: only items still without an image are listed.
          </p>
        </details>
      )}
      <div className="pi-foot">
        {failed.length > 0 && (
          <button type="button" className="btn" onClick={() => onRetry(failed.map((e) => e.row.item.key))}>
            <Icon name="refresh" className="icon-sm" />
            Retry {failed.length} failed
          </button>
        )}
        <button type="button" className="btn btn-primary" onClick={onDone}>Done</button>
      </div>
    </>
  );
}
