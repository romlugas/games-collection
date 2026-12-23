import { useEffect, useRef, useState } from 'react';
import { ApiError, createGame, searchMetadata, uploadCover } from '../api';
import { useDebounced } from '../hooks';
import { pickListedPlatform } from '../platformList';
import { shortPlatforms } from '../platformNames';
import type { Game, GameInput, IgdbGameResult, MetadataResult, Ownership } from '../types';
import { Icon } from '../icons';
import { DiscardChanges } from './ConfirmDelete';
import { Cover } from './Cover';
import { GameForm, type GameFormValues } from './GameForm';
import { IgdbCoverPicker } from './IgdbPickers';
import { Modal } from './Modal';
import { DiscardConfirm, PhotoImport, type PhotoStatus } from './PhotoImport';
import { backgroundStatus, firstTab, photoTabLabel, tabDirection, visibleTabs, type AddTab } from '../addTabs';
import { Banner, EmptyState } from './States';

const EMPTY: GameFormValues = { title: '', platform: '', status: 'owned', rating: null, notes: '' };

type Tab = AddTab;

function coverError(e: unknown): string {
  if (e instanceof ApiError) {
    if (e.status === 413) return 'the image is larger than 5 MiB';
    if (e.status === 415) return 'the file is not a JPG, PNG or WebP image';
    return e.message;
  }
  return e instanceof Error ? e.message : 'upload failed';
}

export function AddGame({
  metadataEnabled,
  igdbEnabled = false,
  importEnabled = false,
  initialTab,
  initialQuery = '',
  games,
  initialStatus = 'owned',
  onClose,
  onCreated,
  onImported,
  onViewCollection = () => {},
}: {
  metadataEnabled: boolean;
  igdbEnabled?: boolean;
  /** GET /api/import/status said enabled when the dialog opened. Fixed for the life of the dialog. */
  importEnabled?: boolean;
  /** Tab to open on. Default: From photo when the import is on, else Search RAWG, else Manual entry. */
  initialTab?: Tab;
  /** Pre-filled title, e.g. the search text that found nothing. */
  initialQuery?: string;
  games: Game[];
  /** Status the form starts with; the Wishlist page opens the dialog with 'wishlist'. */
  initialStatus?: Ownership;
  onClose: () => void;
  onCreated: (g: Game) => void;
  /** Photo import finished with at least one game added. */
  onImported?: (added: number) => void;
  onViewCollection?: () => void;
}) {
  // The tab set is decided once: it must not change under the user's hands.
  const [hasPhoto] = useState(importEnabled);
  const tabs = visibleTabs(hasPhoto);
  const [tab, setTabState] = useState<Tab>(() => firstTab({ importEnabled: hasPhoto, metadataEnabled, initialTab }));
  const [dir, setDir] = useState<'fwd' | 'back'>('fwd');
  const [photo, setPhoto] = useState<PhotoStatus>({ step: 'upload', suggestions: 0, ticked: 0, running: false, added: 0 });
  const [discard, setDiscard] = useState(false);
  const [picked, setPicked] = useState<(MetadataResult & { igdbCover?: IgdbGameResult }) | null>(null);
  const [coverSearch, setCoverSearch] = useState<{ title: string; platform: string } | null>(null);
  const [query, setQuery] = useState(initialQuery);
  const [manualDirty, setManualDirty] = useState(false);
  const [searchDirty, setSearchDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [discardForm, setDiscardForm] = useState<'close' | 'pick' | null>(null);
  const hasDraft = manualDirty || searchDirty;
  // Set once the game exists but its cover upload failed: retries must not create a duplicate.
  const created = useRef<Game | null>(null);
  // Mirrors created.current so the other tab can be disabled: a pick there would be ignored.
  const [locked, setLocked] = useState(false);
  const tabRefs = useRef<Partial<Record<Tab, HTMLButtonElement | null>>>({});
  // Games are being added from the photo: nothing else may be started, and the dialog stays open.
  const photoBusy = hasPhoto && photo.step === 'adding' && photo.running;
  const photoAdding = hasPhoto && photo.step === 'adding';
  const frozen = locked || photoAdding || saving;

  // True only when the tab was chosen by a click: arrow keys must keep focus on the tablist.
  const [focusSearch, setFocusSearch] = useState(false);

  // On open, focus the selected tab (ARIA tabs pattern), not the dialog itself. Runs after Modal's own focus effect.
  useEffect(() => {
    tabRefs.current[tab]?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setTab = (t: Tab) => {
    setDir(tabDirection(tab, t));
    setTabState(t);
  };

  const close = () => (created.current ? onCreated(created.current) : onClose());

  // × / Esc / backdrop. Closing unmounts the photo panel, which aborts a running analysis.
  const requestClose = () => {
    if (photoBusy || discard || saving || discardForm) return;
    if (hasDraft && !locked && !photoAdding) {
      setDiscardForm('close');
      return;
    }
    finishClose();
  };

  const finishClose = () => {
    if (hasPhoto && photo.step === 'check' && photo.ticked > 0) setDiscard(true);
    else if (hasPhoto && photo.step === 'adding' && photo.added > 0) (onImported ?? close)(photo.added);
    else close();
  };

  const save = async (values: GameInput & { igdbImageId?: string }, cover: File | null) => {
    if (!created.current) {
      try {
        created.current = await createGame(values);
      } catch (e) {
        if (values.igdbImageId && e instanceof ApiError && [502, 503, 504].includes(e.status)) {
          throw new Error('Couldn’t load the IGDB cover. Try again, choose another cover or switch back to RAWG.');
        }
        throw e;
      }
      setLocked(true);
    }
    if (cover) {
      try {
        created.current = await uploadCover(created.current.id, cover);
      } catch (e) {
        throw new Error(
          `“${created.current.title}” was added, but the cover was rejected: ${coverError(e)}. Choose another image, or remove it and save to finish.`,
        );
      }
    }
    onCreated(created.current);
  };

  const tabDef: Record<Tab, { label: string; icon: 'camera' | 'search' | 'edit'; off: boolean }> = {
    photo: { label: photoTabLabel(photo.step, photo.suggestions), icon: 'camera', off: false },
    search: { label: 'Search RAWG', icon: 'search', off: !metadataEnabled },
    manual: { label: 'Manual entry', icon: 'edit', off: false },
  };

  const onTabKey = (e: React.KeyboardEvent) => {
    const enabled = tabs.filter((t) => !tabDef[t].off && (!frozen || t === tab));
    const at = enabled.indexOf(tab);
    let next: Tab | undefined;
    if (e.key === 'ArrowRight') next = enabled[(at + 1) % enabled.length];
    else if (e.key === 'ArrowLeft') next = enabled[(at - 1 + enabled.length) % enabled.length];
    else if (e.key === 'Home') next = enabled[0];
    else if (e.key === 'End') next = enabled[enabled.length - 1];
    if (!next) return;
    e.preventDefault();
    setFocusSearch(false);
    setTab(next);
    tabRefs.current[next]?.focus();
  };

  const tabButton = (t: Tab) => {
    const d = tabDef[t];
    const disabled = d.off || (frozen && tab !== t);
    return (
      <button
        key={t}
        ref={(el) => {
          tabRefs.current[t] = el;
        }}
        type="button"
        role="tab"
        id={`tab-${t}`}
        aria-selected={tab === t}
        aria-controls={`panel-${t}`}
        aria-disabled={disabled || undefined}
        tabIndex={tab === t ? 0 : -1}
        className="tab"
        onClick={() => {
          if (disabled) return;
          setFocusSearch(true);
          setTab(t);
        }}
      >
        <Icon name={d.icon} className="icon-sm" />
        {t === 'photo' ? (
          <>
            <span className="sr-only">{d.label}</span>
            <span aria-hidden="true">From photo</span>
            {photo.step === 'analysing' && <Icon name="progress" className="spinner-sm tab-spin" />}
            {photo.step === 'check' && photo.suggestions > 0 && tab !== 'photo' && (
              <span className="tab-badge" aria-hidden="true">{photo.suggestions}</span>
            )}
          </>
        ) : (
          d.label
        )}
      </button>
    );
  };

  const ready = tab !== 'photo' ? backgroundStatus(photo.step, photo.suggestions) : null;
  // Every tab shares one frame (width, tab bar, spacing); only the photo check list widens it.
  const wide = tab === 'photo' && (photo.step === 'check' || photo.step === 'adding');

  return (
    <>
      <Modal
        title="Add a game"
        onClose={requestClose}
        className={wide ? 'add-wide' : 'add-narrow'}
        exitOnClose={!saving && !hasDraft && !photoBusy && !(hasPhoto && photo.step === 'check' && photo.ticked > 0)}
        hideClose={photoBusy || saving}
      >
        <div className="tabs" role="tablist" aria-label="How to add the game" onKeyDown={onTabKey}>
          {tabs.map(tabButton)}
        </div>
        <div className="tab-host" data-dir={dir}>
          <div role="status" aria-live="polite">
            {ready && (
              <p className="pi-ready">
                <Icon name="check" className="icon-sm" />
                <span>{ready}</span>{' '}
                <button type="button" className="link-btn" onClick={() => setTab('photo')}>
                  Check them
                </button>
              </p>
            )}
          </div>
          {!metadataEnabled && !hasPhoto && (
            <Banner icon="cloud-off" warn role="status" className="rawg-off">
              <b>Game search is turned off.</b>
              <br />
              The server has no RAWG API key, so covers and details can’t be fetched. You can still add games by hand. To enable search, add a key in Settings.
            </Banner>
          )}
          {hasPhoto && (
            <div role="tabpanel" id="panel-photo" aria-labelledby="tab-photo" className="tp" hidden={tab !== 'photo'}>
              <PhotoImport
                games={games}
                metadataEnabled={metadataEnabled}
                onClose={requestClose}
                onFinished={(n) => (onImported ? onImported(n) : onClose())}
                onViewCollection={onViewCollection}
                onStatus={setPhoto}
              />
            </div>
          )}
          {(tab === 'search' || picked) && (
            <div role="tabpanel" id="panel-search" hidden={tab !== 'search'} aria-labelledby="tab-search" className="tp">
              {picked ? (
                <GameForm
                  initial={{
                    ...EMPTY,
                    status: initialStatus,
                    title: picked.title,
                    platform: pickListedPlatform(shortPlatforms(picked.platforms)),
                  }}
                  renderSummary={({ title, platform }) => (
                    <div className="picked">
                      <Cover key={picked.igdbCover?.imageId ?? 'rawg'} src={picked.igdbCover?.previewUrl ?? picked.coverUrl} title={picked.title} className="cover-thumb" />
                      <div>
                        <strong>{picked.title}</strong>
                        <div className="muted">
                          {picked.releaseDate?.slice(0, 4) ?? 'Unknown year'}
                          {picked.platforms.length > 0 && ` · ${picked.platforms.join(', ')}`}
                        </div>
                        <div className="picked-actions">
                          <button type="button" className="link-btn" disabled={saving} onClick={() => searchDirty ? setDiscardForm('pick') : setPicked(null)}>
                            <Icon name="arrow-left" className="icon-sm" /> Pick a different game
                          </button>
                          {igdbEnabled && (
                            <button type="button" className="btn btn-sm" disabled={saving} onClick={() => setCoverSearch({ title: title.trim() || picked.title, platform })}>
                              <Icon name="image" className="icon-sm" />
                              {picked.igdbCover ? 'Change cover (IGDB)' : 'Choose cover (IGDB)'}
                            </button>
                          )}
                          {picked.igdbCover && (
                            <button type="button" className="link-btn" disabled={saving} onClick={() => setPicked({ ...picked, igdbCover: undefined })}>
                              Use RAWG cover
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                  draftCoverId={picked.igdbCover?.imageId}
                  onDirtyChange={setSearchDirty}
                  onSavingChange={setSaving}
                  onSubmit={(v) => save({ ...v, rawgId: picked.rawgId, igdbImageId: picked.igdbCover?.imageId }, null)}
                  onCancel={requestClose}
                />
              ) : (
                <MetadataSearch
                  autoFocus={focusSearch}
                  query={query}
                  setQuery={setQuery}
                  owned={new Set(games.map((g) => g.rawgId).filter((x): x is number => x != null))}
                  onPick={setPicked}
                  onManual={() => setTab('manual')}
                />
              )}
            </div>
          )}
          {(tab === 'manual' || manualDirty) && (
            <div role="tabpanel" id="panel-manual" hidden={tab !== 'manual'} aria-labelledby="tab-manual" className="tp">
              <GameForm
                manual
                initial={{ ...EMPTY, status: initialStatus, title: query, releaseDate: '', genres: [] }}
                prefill={tab === 'manual' ? query : undefined}
                onDirtyChange={setManualDirty}
                onSavingChange={setSaving}
                onSubmit={(v, cover) => save(v, cover)}
                onCancel={requestClose}
              />
            </div>
          )}
        </div>
      </Modal>
      {coverSearch && picked && (
        <IgdbCoverPicker
          {...coverSearch}
          draft
          onClose={() => setCoverSearch(null)}
          onApply={(igdbCover) => {
            setPicked({ ...picked, igdbCover });
            setCoverSearch(null);
          }}
        />
      )}
      {discardForm && (
        <DiscardChanges
          onKeep={() => setDiscardForm(null)}
          onDiscard={() => {
            setDiscardForm(null);
            if (discardForm === 'pick') {
              setSearchDirty(false);
              setPicked(null);
            } else finishClose();
          }}
        />
      )}
      {discard && (
        <DiscardConfirm
          count={photo.ticked}
          onCancel={() => setDiscard(false)}
          onDiscard={() => {
            setDiscard(false);
            close();
          }}
        />
      )}
    </>
  );
}

function MetadataSearch({
  autoFocus,
  query,
  setQuery,
  owned,
  onPick,
  onManual,
}: {
  autoFocus: boolean;
  query: string;
  setQuery: (q: string) => void;
  owned: Set<number>;
  onPick: (r: MetadataResult) => void;
  onManual: () => void;
}) {
  const debounced = useDebounced(query.trim(), 400);
  const [results, setResults] = useState<MetadataResult[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    if (debounced.length < 2) {
      setResults(null);
      setError(null);
      setLoading(false);
      return;
    }
    const ctl = new AbortController();
    setLoading(true);
    setError(null);
    searchMetadata(debounced, ctl.signal)
      .then((r) => setResults(r.results))
      .catch((e: unknown) => {
        if (ctl.signal.aborted) return;
        setResults(null);
        setError(
          e instanceof ApiError && e.status === 429
            ? 'Too many searches. Wait a moment and try again'
            : e instanceof ApiError && e.status === 0
              ? 'Couldn’t reach the server'
              : e instanceof Error
                ? e.message
                : 'Search failed',
        );
      })
      .finally(() => {
        if (!ctl.signal.aborted) setLoading(false);
      });
    return () => ctl.abort();
  }, [debounced, retry]);

  return (
    <div className="meta-search">
      <input
        className="search-input"
        type="search"
        autoFocus={autoFocus}
        placeholder="Search for a game title…"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        aria-label="Search game database"
      />
      <div className="meta-results" aria-live="polite">
        {loading && <p className="muted center">Searching…</p>}
        {!loading && error && (
          <EmptyState
            art="alert"
            title={error.startsWith('Too many') ? 'Too many searches' : 'Couldn’t reach RAWG, try again'}
            actions={
              <>
                <button type="button" className="btn" onClick={() => setRetry((n) => n + 1)}>
                  <Icon name="refresh" className="icon-sm" />
                  Try again
                </button>
                <button type="button" className="btn btn-primary" onClick={onManual}>
                  Add manually
                </button>
              </>
            }
          >
            {error.startsWith('Too many') ? 'Wait a moment and try again' : error}. You can still add the game by hand.
          </EmptyState>
        )}
        {!loading && !error && results && results.length === 0 && (
          <EmptyState
            art="alert"
            title={`No match on RAWG for “${debounced}”`}
            actions={
              <button type="button" className="btn btn-primary" onClick={onManual}>
                Add manually
              </button>
            }
          >
            Check the spelling, or add it manually.
          </EmptyState>
        )}
        {!loading && !error && results === null && (
          <p className="muted center">Type at least 2 characters to search.</p>
        )}
        {!loading &&
          results?.map((r) => (
            <button type="button" key={r.rawgId} className="meta-result" onClick={() => onPick(r)}>
              <Cover src={r.coverUrl} title={r.title} className="cover-thumb" />
              <span className="meta-result-text">
                <strong>{r.title}</strong>
                <span className="muted">
                  {r.releaseDate?.slice(0, 4) ?? 'Unknown year'}
                  {r.platforms.length > 0 && ` · ${r.platforms.slice(0, 4).join(', ')}`}
                  {r.platforms.length > 4 && ` +${r.platforms.length - 4}`}
                </span>
              </span>
              {owned.has(r.rawgId) && <span className="in-collection">In collection</span>}
            </button>
          ))}
      </div>
    </div>
  );
}
