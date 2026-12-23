// ADR-19: "Choose cover (IGDB)" and "Choose logo (IGDB)" (design/igdb-cover.html, igdb-logos.html). One shell:
// desktop dialog, phone bottom sheet. A click selects; "Use this …" applies. Searches run on open and on Search.
import { useCallback, useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { steamCovers } from '../steam';
import { searchIgdbGames, searchIgdbLogos } from '../api';
import { consoleName } from '../consoleModel';
import { Icon } from '../icons';
import { coverDetail, describeIgdbProblem, hasIgdbPlatform, IGDB_PLATFORM_OPTIONS, logoDetail, MAX_IGDB_QUERY, type IgdbProblem } from '../igdbModel';
import type { PlateTone } from '../logoModel';
import type { Console, IgdbGameResult, IgdbLogoResult } from '../types';
import { Cover } from './Cover';
import { Modal } from './Modal';
import { Banner } from './States';

export function IgdbProblemBanner({ p, onRetry }: { p: IgdbProblem; onRetry?: () => void }) {
  return (
    <Banner icon={p.kind === 'down' ? 'cloud-off' : p.kind === 'busy' ? 'clock' : 'info'} warn={p.kind !== 'down'} role="alert" className={`rs-problem${p.kind === 'down' ? ' ig-err' : ''}`}>
      <b>{p.title}</b>
      <p>{p.detail}</p>
      {onRetry && p.kind !== 'off' && (
        <button type="button" className="btn btn-sm ig-retry" onClick={onRetry}>
          <Icon name="refresh" className="icon-sm" />
          Try again
        </button>
      )}
    </Banner>
  );
}

/** The last started search wins; a new one aborts the previous. */
function useSearch<T>(call: (signal: AbortSignal) => Promise<{ results: T[] }>) {
  const [results, setResults] = useState<T[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [problem, setProblem] = useState<IgdbProblem | null>(null);
  const ctl = useRef<AbortController | null>(null);
  const run = useCallback((request: typeof call) => {
    ctl.current?.abort();
    const c = new AbortController();
    ctl.current = c;
    setLoading(true);
    setResults(null);
    setProblem(null);
    request(c.signal)
      .then((r) => {
        if (c.signal.aborted) return;
        setResults(r.results);
        setLoading(false);
      })
      .catch((e: unknown) => {
        if (c.signal.aborted) return;
        setLoading(false);
        setProblem(describeIgdbProblem(e));
      });
  }, []);
  useEffect(() => {
    run(call);
    return () => ctl.current?.abort();
    // Opened pre-filled and searched once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return { results, loading, problem, run };
}

/** Saves the pick. While it runs the dialog cannot be closed; a failure keeps it open and changes nothing. */
function useApply<T>(onApply: (r: T) => void | Promise<void>) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<IgdbProblem | null>(null);
  const running = useRef(false);
  const apply = async (r: T) => {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setProblem(null);
    try {
      await onApply(r);
    } catch (e) {
      setProblem(describeIgdbProblem(e, 'pick'));
    } finally {
      running.current = false;
      setBusy(false);
    }
  };
  return { busy, problem, apply, clear: () => setProblem(null) };
}

function Footer({ note, useLabel, enabled, busy, onCancel, onUse }: { note: string; useLabel: string; enabled: boolean; busy: boolean; onCancel: () => void; onUse: () => void }) {
  return (
    <div className="pi-foot ig-foot">
      <span className="ig-selnote" aria-live="polite">{note}</span>
      <button type="button" className="btn" aria-disabled={busy || undefined} onClick={() => !busy && onCancel()}>
        Cancel
      </button>
      <button type="button" className="btn btn-primary" aria-disabled={!enabled || busy} onClick={() => enabled && !busy && onUse()}>
        {busy ? <Icon name="progress" className="spinner-sm" /> : <Icon name="check" className="icon-sm" />}
        {busy ? 'Saving…' : useLabel}
      </button>
    </div>
  );
}

function Note({ children }: { children: ReactNode }) {
  return (
    <p className="ig-note">
      <Icon name="info" className="icon-sm" />
      <span>{children}</span>
    </p>
  );
}

function Skeletons({ n, logos = false }: { n: number; logos?: boolean }) {
  return (
    <div className={`ig-grid${logos ? ' logos' : ''}`} aria-hidden="true">
      {Array.from({ length: n }, (_, i) => (
        <div className={`ig-sk${logos ? ' lg' : ''}`} key={i}>
          <i />
          <i />
          <i />
        </div>
      ))}
    </div>
  );
}

function Option({ name, checked, label, title, detail, badge, onChange, children }: { name: string; checked: boolean; label: string; title: string; detail: string; badge?: string; onChange: () => void; children: ReactNode }) {
  return (
    <label className="ig-opt">
      <input type="radio" name={name} checked={checked} aria-label={label} onChange={onChange} />
      {children}
      <span className="ig-tick" aria-hidden="true">
        <Icon name="check" />
      </span>
      <b>{title}</b>
      <small>{detail}</small>
      {badge && (
        <span className="match">
          <Icon name="check" className="icon-sm" />
          {badge}
        </span>
      )}
    </label>
  );
}

export function IgdbCoverPicker({
  steamId,
  title,
  platform,
  draft = false,
  uploadedCover,
  onApply,
  onClose,
}: {
  title: string;
  platform: string;
  draft?: boolean;
  /** The current cover when the user uploaded it: a second step asks before it is replaced (ADR-19). */
  uploadedCover?: string | null;
  steamId?: number;
  onApply: (r: IgdbGameResult, query?: string) => void | Promise<void>;
  onClose: () => void;
}) {
  const id = useId();
  const initial = title.trim().slice(0, MAX_IGDB_QUERY);
  const [query, setQuery] = useState(initial);
  const [plat, setPlat] = useState(platform);
  const [searched, setSearched] = useState({ q: initial, platform });
  const [selected, setSelected] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const lookup = (q: string, p: string, s: AbortSignal) =>
    steamId ? steamCovers(steamId, q) : searchIgdbGames(q, p, s);
  const { results, loading, problem, run } = useSearch<IgdbGameResult>((s) => lookup(initial, platform, s));
  const saving = useApply<IgdbGameResult>(r => steamId ? onApply(r, searched.q) : onApply(r));

  // After the Modal has taken focus (parents' effects run later).
  useEffect(() => {
    const f = requestAnimationFrame(() => input.current?.focus());
    return () => cancelAnimationFrame(f);
  }, []);
  useEffect(() => {
    if (confirming) cancel.current?.focus();
  }, [confirming]);

  const search = (q: string, p: string) => {
    const text = q.trim();
    if (!text) return;
    setSelected(null);
    saving.clear();
    setSearched({ q: text, platform: p });
    run((s) => lookup(text, p, s));
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!saving.busy) search(query, plat);
  };
  const close = () => {
    if (!saving.busy) onClose();
  };

  const pick = results?.find((r) => r.imageId === selected) ?? null;

  if (confirming && pick && uploadedCover) {
    return (
      <Modal
        title="Replace your uploaded cover?"
        className="rs-dialog ig-dialog"
        exitOnClose={!saving.busy}
        hideClose={saving.busy}
        onClose={close}
        onBack={() => {
          if (saving.busy) return;
          saving.clear();
          setConfirming(false);
          requestAnimationFrame(() => input.current?.focus());
        }}
        backLabel="Back to the covers"
      >
        <div className="ig">
          <div className="ig-swap">
            <figure>
              <Cover src={uploadedCover} title={title} className="ig-cov" />
              <figcaption>Now · uploaded by you</figcaption>
            </figure>
            <Icon name="arrow-right" className="icon-lg" />
            <figure>
              <Cover src={pick.previewUrl} title={pick.title} className="ig-cov" />
              <figcaption>After · from IGDB</figcaption>
            </figure>
          </div>
          <p className="ig-warn">
            <Icon name="alert" />
            <span>
              <b>The photo you uploaded is deleted from the server.</b> To use it again later, upload it from Edit.
            </span>
          </p>
          <p className="ig-note">
            <Icon name="lock" className="icon-sm" />
            <span>Only the cover changes. Title, platform, status, rating, notes and the RAWG link stay as they are.</span>
          </p>
          {saving.problem && <IgdbProblemBanner p={saving.problem} />}
          <div className="pi-foot ig-foot">
            <button ref={cancel} type="button" className="btn" aria-disabled={saving.busy || undefined} onClick={close}>
              Cancel
            </button>
            <button type="button" className="btn btn-danger" aria-disabled={saving.busy} onClick={() => void saving.apply(pick)}>
              {saving.busy ? <Icon name="progress" className="spinner-sm" /> : <Icon name="image" className="icon-sm" />}
              {saving.busy ? 'Replacing…' : 'Replace cover'}
            </button>
          </div>
        </div>
      </Modal>
    );
  }

  const unmapped = searched.platform !== '' && !hasIgdbPlatform(searched.platform);
  return (
    <Modal title="Choose cover (IGDB)" className="rs-dialog ig-dialog" exitOnClose={!saving.busy} hideClose={saving.busy} onClose={close}>
      <div className="ig">
        <Note>
          Covers for <b>{title}</b>. {steamId ? 'Updates the Steam cover, release year and genres.' : draft
            ? 'Your choice is saved when you add the game. The game details come from RAWG.'
            : 'Only the cover changes when you choose “Use this cover”.'}
        </Note>
        <form className="ig-form" role="search" onSubmit={submit}>
          <div className="ig-fld">
            <label htmlFor={`${id}-q`}>Title</label>
            <div className="search">
              <Icon name="search" />
              <input ref={input} id={`${id}-q`} className="input" type="search" value={query} maxLength={MAX_IGDB_QUERY} autoComplete="off" onChange={(e) => setQuery(e.target.value)} />
            </div>
          </div>
          <div className="ig-fld pl">
            <label htmlFor={`${id}-p`}>Platform</label>
            <select disabled={!!steamId} id={`${id}-p`} className="select" value={plat} onChange={(e) => setPlat(e.target.value)}>
              <option value="">Any platform</option>
              {IGDB_PLATFORM_OPTIONS.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
              {platform && !hasIgdbPlatform(platform) && <option value={platform}>{platform}{!steamId && ' (no IGDB platform)'}</option>}
            </select>
          </div>
          <button type="submit" className="btn" aria-label="Search IGDB" aria-disabled={loading || !query.trim()}>
            <Icon name="search" className="icon-sm" />
            <span className="rs-wide">Search</span>
          </button>
        </form>
        <p className="ig-count" role="status">
          {loading ? 'Searching IGDB…' : results?.length ? `${results.length} ${results.length === 1 ? 'cover' : 'covers'} from IGDB` : ''}
        </p>
        {loading && <Skeletons n={6} />}
        {!loading && problem && <IgdbProblemBanner p={problem} onRetry={() => search(query, plat)} />}
        {!loading && results && results.length === 0 && (
          <div className="empty ig-empty" role="status">
            <Icon name="image" className="icon-lg" />
            <h3>No cover found for “{searched.q}”</h3>
            <p>
              {steamId ? 'Try the original PC title or fewer words.' : unmapped
                ? `“${searched.platform}” has no IGDB platform, so every platform was searched. Try the original title, or fewer words.`
                : 'Try fewer words, the original title, or “Any platform”.'}
            </p>
          </div>
        )}
        {!loading && results && results.length > 0 && (
          <div className="ig-grid" role="radiogroup" aria-label="Covers from IGDB">
            {results.map((r) => (
              <Option
                key={r.imageId}
                name={`${id}-c`}
                checked={selected === r.imageId}
                label={`${r.title}, ${coverDetail(r)}`}
                title={r.title}
                detail={coverDetail(r)}
                onChange={() => {
                  setSelected(r.imageId);
                  saving.clear();
                }}
              >
                <Cover src={r.previewUrl} title={r.title} className="ig-cov" />
              </Option>
            ))}
          </div>
        )}
        {saving.problem && <IgdbProblemBanner p={saving.problem} />}
        <Footer
          note={pick ? `Selected: ${pick.title}${pick.year ? ` (${pick.year})` : ''}` : 'Pick a cover'}
          useLabel="Use this cover"
          enabled={pick !== null}
          busy={saving.busy}
          onCancel={close}
          onUse={() => {
            if (!pick) return;
            if (uploadedCover) {
              saving.clear();
              setConfirming(true);
            } else void saving.apply(pick);
          }}
        />
      </div>
    </Modal>
  );
}

export function IgdbLogoPicker({ console: c, onApply, onClose }: { console: Pick<Console, 'platform' | 'edition'> & Partial<Pick<Console, 'model' | 'modelLabel'>>; onApply: (r: IgdbLogoResult) => void | Promise<void>; onClose: () => void }) {
  const id = useId();
  const [query, setQuery] = useState('');
  const [searched, setSearched] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  // Remote previews cannot be measured, so the user checks white or dark ink with this switch.
  const [preview, setPreview] = useState<PlateTone>('light');
  const grid = useRef<HTMLDivElement>(null);
  const focused = useRef(false);
  const { results, loading, problem, run } = useSearch<IgdbLogoResult>((s) => searchIgdbLogos(c.platform, '', s, c.model));
  const saving = useApply(onApply);

  // Focus starts on the first logo, unless the user already moved somewhere else in the dialog.
  useEffect(() => {
    if (focused.current || !results?.length) return;
    focused.current = true;
    const active = document.activeElement;
    if (!active || active === document.body || active.getAttribute('role') === 'dialog') grid.current?.querySelector('input')?.focus();
  }, [results]);

  const search = (q: string) => {
    const text = q.trim();
    setSelected(null);
    saving.clear();
    setSearched(text);
    run((s) => searchIgdbLogos(c.platform, text, s, c.model));
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!saving.busy) search(query);
  };
  const close = () => {
    if (!saving.busy) onClose();
  };
  const pick = results?.find((r) => r.imageId === selected) ?? null;

  return (
    <Modal title="Choose logo (IGDB)" className="rs-dialog ig-dialog" exitOnClose={!saving.busy} hideClose={saving.busy} onClose={close}>
      <div className="ig">
        <Note>
          Logos for your <b>{consoleName(c)}</b>: the IGDB platform and its versions. Only the image changes.
        </Note>
        <div className="ig-bar">
          <p className="ig-count" role="status">
            {loading ? 'Loading logos from IGDB…' : results?.length ? `${results.length} ${results.length === 1 ? 'logo' : 'logos'} from IGDB` : ''}
          </p>
          {!!results?.length && <PreviewToggle value={preview} onChange={setPreview} />}
        </div>
        {loading && <Skeletons n={3} logos />}
        {!loading && problem && <IgdbProblemBanner p={problem} onRetry={() => search(searched)} />}
        {!loading && results && results.length === 0 && (
          <div className="empty ig-empty" role="status">
            <Icon name="image" className="icon-lg" />
            <h3>No logo on IGDB for “{searched || c.platform}” yet</h3>
            <p>Your console keeps its current picture. Search another IGDB platform by name below, or try again later.</p>
          </div>
        )}
        {!loading && results && results.length > 0 && (
          <div className="ig-grid logos" role="radiogroup" aria-label="Logos from IGDB" ref={grid}>
            {results.map((r) => (
              <Option
                key={r.imageId}
                name={`${id}-l`}
                checked={selected === r.imageId}
                label={`${r.name}, ${logoDetail(r)}${r.matchesModel ? ', matches your model' : ''}`}
                title={r.name}
                detail={logoDetail(r)}
                badge={r.matchesModel ? 'Matches your model' : undefined}
                onChange={() => {
                  setSelected(r.imageId);
                  saving.clear();
                }}
              >
                <PreviewPlate url={r.previewUrl} tone={preview} />
              </Option>
            ))}
          </div>
        )}
        <form className="ig-form logos" role="search" onSubmit={submit}>
          <div className="ig-fld">
            <label htmlFor={`${id}-q`}>Another IGDB platform</label>
            <div className="search">
              <Icon name="search" />
              <input id={`${id}-q`} className="input" type="search" value={query} maxLength={MAX_IGDB_QUERY} autoComplete="off" placeholder="Search by name, for example “Game Boy”" onChange={(e) => setQuery(e.target.value)} />
            </div>
          </div>
          <button type="submit" className="btn" aria-label="Search IGDB platforms" aria-disabled={loading}>
            <Icon name="search" className="icon-sm" />
            <span className="rs-wide">Search</span>
          </button>
        </form>
        {saving.problem && <IgdbProblemBanner p={saving.problem} />}
        <Footer
          note={pick ? `Selected: ${pick.name}${pick.version ? ` · ${pick.version}` : ''}` : 'Pick a logo'}
          useLabel="Use this logo"
          enabled={pick !== null}
          busy={saving.busy}
          onCancel={close}
          onUse={() => pick && void saving.apply(pick)}
        />
      </div>
    </Modal>
  );
}

export function PreviewToggle({ value, onChange }: { value: PlateTone; onChange: (v: PlateTone) => void }) {
  const id = useId();
  return (
    <div className="ig-bg">
      <span id={id}>Preview background</span>
      <div className="segmented" role="group" aria-labelledby={id}>
        {(['light', 'dark'] as const).map((v) => (
          <button key={v} type="button" aria-pressed={value === v} onClick={() => onChange(v)}>
            {v === 'light' ? 'Light' : 'Dark'}
          </button>
        ))}
      </div>
    </div>
  );
}

/** A remote logo preview on a plate: shown whole, IGDB's own margins give it room. */
export function PreviewPlate({ url, tone }: { url: string; tone: PlateTone }) {
  return (
    <div className={`cplate preview ${tone}`} aria-hidden="true">
      <div className="cplate-fit">
        <img src={url} alt="" loading="lazy" />
      </div>
    </div>
  );
}
