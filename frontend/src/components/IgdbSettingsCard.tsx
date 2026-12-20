import { Input } from '@shradsoft/ui';
import { useSecretVisibility } from '../useSecretVisibility';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { ApiError, getIgdbSettings, removeIgdbSettings, saveIgdbSettings } from '../api';
import { Icon } from '../icons';
import { missingImages } from '../igdbBatch';
import { checkCredential, IGDB_README, igdbStatusText, saveFailure } from '../igdbModel';
import type { Console, Game, IgdbStatus } from '../types';
import { ConfirmDelete } from './ConfirmDelete';
import { IgdbBatch } from './IgdbBatch';
import { ServerBanner } from './States';
import { useToast } from './Toast';

/** The lists the "Fill missing images" block counts and the batch dialog works on. */
export interface ImageLibrary {
  /** Both lists have been loaded. */
  ready: boolean;
  games: Game[];
  consoles: Console[];
  onGame: (g: Game) => void;
  onConsole: (c: Console) => void;
  /** The batch dialog closed: read the lists again. */
  onDone: () => void;
}

const NewTab = () => <span className="sr-only"> (opens in a new tab)</span>;
const message = (e: unknown) => (e instanceof Error ? e.message : 'Request failed');

/**
 * ADR-19: like the RAWG key (ADR-18) the credentials are write-only. The secret lives in this component's
 * state until it is saved, and nowhere else; no field is ever prefilled.
 */
export function IgdbSettingsCard({ enabled, library, onChange }: { enabled: boolean; library: ImageLibrary; onChange: (configured: boolean) => void }) {
  const showToast = useToast();
  const [status, setStatus] = useState<IgdbStatus | null>(null);
  const [loadError, setLoadError] = useState<{ message: string; offline: boolean } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [clientId, setClientId] = useState('');
  const [secret, setSecret] = useState('');
  const [shown, setShown] = useSecretVisibility();
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<{ id?: string | null; secret?: string | null }>({});
  const [failure, setFailure] = useState<{ title: string; detail: string } | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [removeError, setRemoveError] = useState<string | null>(null);
  const [filling, setFilling] = useState(false);
  const idInput = useRef<HTMLInputElement>(null);
  const secretInput = useRef<HTMLInputElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const focusHeading = useRef(false);
  // A save or removal answers with the newest status: a slower first read must not overwrite it.
  const changes = useRef(0);

  useEffect(() => {
    let live = true;
    const seen = changes.current;
    const current = () => live && seen === changes.current;
    setLoadError(null);
    getIgdbSettings()
      .then((s) => current() && setStatus(s))
      .catch((e: unknown) => current() && setLoadError({ message: message(e), offline: e instanceof ApiError && e.status === 0 }));
    return () => {
      live = false;
    };
  }, [attempt]);

  useEffect(() => {
    if (!focusHeading.current || confirming) return;
    focusHeading.current = false;
    heading.current?.focus();
  }, [confirming, status]);

  const apply = (next: IgdbStatus) => {
    changes.current++;
    setStatus(next);
    setLoadError(null);
    onChange(next.configured);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;
    const found = { id: checkCredential(clientId, 'Client ID'), secret: checkCredential(secret, 'Client Secret') };
    setErrors(found);
    setFailure(null);
    if (found.id || found.secret) {
      (found.id ? idInput : secretInput).current?.focus();
      return;
    }
    setShown(false);
    setSaving(true);
    try {
      apply(await saveIgdbSettings(clientId.trim(), secret.trim()));
      setClientId('');
      setSecret('');
      setShown(false);
      showToast('IGDB credentials saved');
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) return;
      setFailure(saveFailure(err));
      idInput.current?.focus();
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    setRemoving(true);
    setRemoveError(null);
    try {
      const next = await removeIgdbSettings();
      apply(next);
      focusHeading.current = true;
      setConfirming(false);
      showToast('Saved IGDB credentials removed');
    } catch (err) {
      setRemoveError(message(err));
    } finally {
      setRemoving(false);
    }
  };

  const closeConfirm = useCallback(() => setConfirming(false), []);
  const missing = missingImages(library.games, library.consoles);
  const configured = status?.configured === true;
  const nothing = missing.games.length + missing.consoles.length === 0;

  const field = (key: 'id' | 'secret') => {
    const isSecret = key === 'secret';
    const label = isSecret ? 'Client Secret' : 'Client ID';
    const error = errors[key];
    return (
      <div className="field">
        <div className="set-key">
          {/* No `name`: a native submit could never put a value in the address. "new-password" stops autofill of the app password. */}
          <Input
            label={configured ? `New ${label}` : label}
            ref={isSecret ? secretInput : idInput}
            id={`igdb-${key}`}
            className="input mono"
            type={isSecret && !shown ? 'password' : 'text'}
            value={isSecret ? secret : clientId}
            readOnly={saving}
            autoComplete={isSecret ? 'new-password' : 'off'}
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            maxLength={64}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `igdb-${key}-error igdb-hint` : 'igdb-hint'}
            onChange={(e) => {
              (isSecret ? setSecret : setClientId)(e.target.value);
              setErrors((x) => ({ ...x, [key]: null }));
              setFailure(null);
            }}
          />
          {isSecret && (
            <button type="button" className="icon-btn" aria-label="Show secret" disabled={saving} aria-pressed={shown} aria-controls="igdb-secret" onClick={() => setShown((s) => !s)}>
              <Icon name={shown ? 'eye-off' : 'eye'} />
            </button>
          )}
        </div>
        {error && (
          <p className="field-error" id={`igdb-${key}-error`} role="alert">
            <Icon name="alert" className="icon-sm" />
            <span>{error}</span>
          </p>
        )}
      </div>
    );
  };

  return (
    <>
      <section className="set-card service" aria-labelledby="set-igdb">
        <h2 id="set-igdb" ref={heading} tabIndex={-1}><Icon name="image" />IGDB images</h2>
        <p className="set-text">
          Find game covers and console logos. Learn{' '}
          <a href={IGDB_README} target="_blank" rel="noopener noreferrer">
            how to get a Twitch Client ID and Secret<NewTab />
          </a>
          .
        </p>
        <p className="set-status" role="status" data-active={status?.configured}>
          {status ? igdbStatusText(status) : loadError ? 'IGDB status unknown.' : 'Reading the IGDB status…'}
        </p>
        {loadError &&
          (loadError.offline ? (
            <ServerBanner onRetry={() => setAttempt((n) => n + 1)} />
          ) : (
            <div className="set-load-error" role="alert">
              <p className="field-error">Couldn’t read the IGDB status: {loadError.message}</p>
              <button type="button" className="btn btn-sm" onClick={() => setAttempt((n) => n + 1)}>
                Try again
              </button>
            </div>
          ))}
        <form className="set-form" onSubmit={(e) => void submit(e)} noValidate>
          {field('id')}
          {field('secret')}
          <p className="hint" id="igdb-hint">Both are checked with Twitch, then stored on your server for all devices. The secret is never shown again.</p>
          {failure && (
            <div className="ig-formerr" role="alert">
              <Icon name="alert" />
              <span>
                <b>{failure.title}</b>
                <span>{failure.detail}</span>
              </span>
            </div>
          )}
          <p className="set-pending" role="status">{saving ? 'Checking with Twitch. This can take a few seconds…' : ''}</p>
          <div className="set-actions">
            <button type="submit" className="btn btn-primary" aria-disabled={saving}>
              {saving && <Icon name="progress" className="spinner-sm" />}
              {saving ? 'Checking…' : 'Save'}
            </button>
            {status?.source === 'saved' && (
              <button
                type="button"
                className="btn btn-danger-outline"
                aria-describedby="igdb-remove-note"
                aria-disabled={saving}
                onClick={() => {
                  if (saving) return;
                  setRemoveError(null);
                  setConfirming(true);
                }}
              >
                Remove saved credentials
              </button>
            )}
          </div>
          {status?.source === 'saved' && (
            <p className="set-note" id="igdb-remove-note">
              Removing them falls back to IGDB_CLIENT_ID and IGDB_CLIENT_SECRET, if the server has both.
            </p>
          )}
        </form>
      </section>
      {enabled && (
        <section className="set-card image-batch" aria-labelledby="set-fill">
          <h2 id="set-fill"><Icon name="sparkles" />Fill missing images</h2>
          <p className="set-text">
            Review suggested covers and logos before saving. Existing images stay unchanged.
          </p>
          {!library.ready ? (
            <p className="set-note">The counts appear once your games and consoles have loaded.</p>
          ) : nothing ? (
            <p className="ig-note">
              <Icon name="check" className="icon-sm" />
              <span>Every game has a cover and every console has a logo.</span>
            </p>
          ) : (
            <>
              <ul className="ig-counts">
                <li>
                  <Icon name="library" className="icon-sm" />
                  <span><b>{missing.games.length}</b> {missing.games.length === 1 ? 'game' : 'games'} without a cover</span>
                </li>
                <li>
                  <Icon name="console" className="icon-sm" />
                  <span><b>{missing.consoles.length}</b> {missing.consoles.length === 1 ? 'console' : 'consoles'} without a logo</span>
                </li>
              </ul>
              <div className="set-actions">
                <button type="button" className="btn" onClick={() => setFilling(true)}>
                  <Icon name="image" className="icon-sm" />
                  Find missing images…
                </button>
              </div>
            </>
          )}
        </section>
      )}
      <p className="ig-attrib">
        <Icon name="image" className="icon-sm" />
        <span>
          Images from{' '}
          <a href="https://www.igdb.com" target="_blank" rel="noopener noreferrer">
            IGDB.com<NewTab />
          </a>
        </span>
      </p>
      {confirming && (
        <ConfirmDelete
          title="IGDB credentials"
          heading="Remove the saved IGDB credentials?"
          body="The server falls back to IGDB_CLIENT_ID and IGDB_CLIENT_SECRET. Without them IGDB images are off. Covers and logos you already have stay."
          confirmLabel="Remove"
          busyLabel="Removing…"
          busy={removing}
          error={removeError}
          onCancel={closeConfirm}
          onConfirm={() => void remove()}
        />
      )}
      {filling && (
        <IgdbBatch
          games={library.games}
          consoles={library.consoles}
          onGame={library.onGame}
          onConsole={library.onConsole}
          onClose={(saved) => {
            setFilling(false);
            if (saved > 0) showToast(`${saved} ${saved === 1 ? 'image' : 'images'} saved from IGDB`);
            library.onDone();
            // The button is gone when nothing is left to fill.
            requestAnimationFrame(() => {
              if (document.activeElement === document.body) heading.current?.focus();
            });
          }}
        />
      )}
    </>
  );
}
