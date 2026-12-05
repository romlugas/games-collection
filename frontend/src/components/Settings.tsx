import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { ApiError, getRawgKey, removeRawgKey, saveRawgKey } from '../api';
import { Icon } from '../icons';
import type { MotionLevel } from '../motion';
import type { ThemeMode } from '../theme';
import type { RawgKeyStatus } from '../types';
import { ConfirmDelete } from './ConfirmDelete';
import { IgdbSettingsCard, type ImageLibrary } from './IgdbSettingsCard';
import { ServerBanner } from './States';
import { useToast } from './Toast';

const THEMES: { value: ThemeMode; label: string }[] = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];
const MOTIONS: { value: MotionLevel; label: string }[] = [
  { value: 'full', label: 'Full' },
  { value: 'reduced', label: 'Reduced' },
  { value: 'off', label: 'Off' },
];
const THEME_TEXT: Record<ThemeMode, string> = {
  system: 'Follows your device’s light or dark setting.',
  light: 'Always light.',
  dark: 'Always dark.',
};
const MOTION_TEXT: Record<MotionLevel, string> = {
  full: 'Fades, slides and movement.',
  reduced: 'Fades only. Nothing slides, scales or moves.',
  off: 'No animations. Changes happen at once.',
};

function Group<T extends string>({ legend, name, options, value, onChange, text }: {
  legend: string;
  name: string;
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  text: string;
}) {
  const desc = useId();
  return (
    <fieldset className="disp-group">
      <legend>{legend}</legend>
      <div className="segmented disp-seg">
        {options.map((o) => {
          const id = `${name}-${o.value}`;
          return (
            <span key={o.value} className="disp-opt">
              <input
                type="radio"
                id={id}
                name={name}
                value={o.value}
                checked={value === o.value}
                aria-describedby={desc}
                onChange={() => onChange(o.value)}
              />
              <label htmlFor={id}>{o.label}</label>
            </span>
          );
        })}
      </div>
      <p className="disp-desc" id={desc}>{text}</p>
    </fieldset>
  );
}

export function rawgStatusText(s: RawgKeyStatus): string {
  const end = s.hint ? `, ends with ${s.hint}` : '';
  if (s.source === 'saved') return `Saved in the app${end}.`;
  if (s.source === 'env') return `From RAWG_API_KEY${end}.`;
  return 'Not configured. RAWG search is off; you can still add games by hand.';
}

const message = (e: unknown) => (e instanceof Error ? e.message : 'Request failed');

/** ADR-18: the key is write-only. It lives in this component's state until saved, and nowhere else. */
function RawgKeyCard({ onChange }: { onChange: (configured: boolean) => void }) {
  const showToast = useToast();
  const [status, setStatus] = useState<RawgKeyStatus | null>(null);
  const [loadError, setLoadError] = useState<{ message: string; offline: boolean } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [key, setKey] = useState('');
  const [shown, setShown] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [removeError, setRemoveError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const focusHeading = useRef(false);
  // A save or removal answers with the newest status: a slower first read must not overwrite it.
  const changes = useRef(0);

  useEffect(() => {
    let live = true;
    const seen = changes.current;
    const current = () => live && seen === changes.current;
    setLoadError(null);
    getRawgKey()
      .then((s) => current() && setStatus(s))
      .catch((e: unknown) => current() && setLoadError({ message: message(e), offline: e instanceof ApiError && e.status === 0 }));
    return () => {
      live = false;
    };
  }, [attempt]);

  // The "Remove saved key" button is gone after a removal: keep keyboard focus on this card.
  useEffect(() => {
    if (!focusHeading.current || confirming) return;
    focusHeading.current = false;
    heading.current?.focus();
  }, [confirming, status]);

  const apply = (next: RawgKeyStatus) => {
    changes.current++;
    setStatus(next);
    setLoadError(null);
    onChange(next.configured);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;
    const value = key.trim();
    if (!value) {
      setSaveError('Paste a key first.');
      input.current?.focus();
      return;
    }
    setSaving(true);
    setSaveError(null);
    try {
      apply(await saveRawgKey(value));
      setKey('');
      setShown(false);
      showToast('RAWG key saved');
    } catch (err) {
      setSaveError(message(err));
      input.current?.focus();
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    setRemoving(true);
    setRemoveError(null);
    try {
      const next = await removeRawgKey();
      apply(next);
      focusHeading.current = true;
      setConfirming(false);
      showToast('Saved RAWG key removed');
    } catch (err) {
      setRemoveError(message(err));
    } finally {
      setRemoving(false);
    }
  };

  const closeConfirm = useCallback(() => setConfirming(false), []);

  return (
    <section className="set-card" aria-labelledby="set-rawg">
      <h2 id="set-rawg" ref={heading} tabIndex={-1}>RAWG API key</h2>
      <p className="set-text">
        Used to fetch covers and game details. Get a free key on{' '}
        <a href="https://rawg.io/apidocs" target="_blank" rel="noopener noreferrer">
          rawg.io/apidocs<span className="sr-only"> (opens in a new tab)</span>
        </a>
        .
      </p>
      <p className="set-status" role="status">
        {status ? rawgStatusText(status) : loadError ? 'Key status unknown.' : 'Reading the key status…'}
      </p>
      {loadError &&
        (loadError.offline ? (
          <ServerBanner onRetry={() => setAttempt((n) => n + 1)} />
        ) : (
          <div className="set-load-error" role="alert">
            <p className="field-error">Couldn’t read the key status: {loadError.message}</p>
            <button type="button" className="btn btn-sm" onClick={() => setAttempt((n) => n + 1)}>
              Try again
            </button>
          </div>
        ))}
      <form className="set-form" onSubmit={(e) => void submit(e)} noValidate>
        <div className="field">
          <label htmlFor="rawg-key">{status?.configured ? 'New key' : 'Key'}</label>
          <div className="set-key">
            {/* No `name`: a native submit could never put the key in the address. "new-password" stops autofill of the app password. */}
            <input
              ref={input}
              id="rawg-key"
              className="input"
              type={shown ? 'text' : 'password'}
              value={key}
              readOnly={saving}
              autoComplete="new-password"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              maxLength={256}
              aria-invalid={saveError ? true : undefined}
              aria-describedby={saveError ? 'rawg-key-error rawg-key-hint' : 'rawg-key-hint'}
              onChange={(e) => {
                setKey(e.target.value);
                setSaveError(null);
              }}
            />
            <button type="button" className="icon-btn" aria-label="Show key" aria-pressed={shown} onClick={() => setShown((s) => !s)}>
              <Icon name={shown ? 'eye-off' : 'eye'} />
            </button>
          </div>
          {saveError && (
            <p className="field-error" id="rawg-key-error" role="alert">
              <Icon name="alert" className="icon-sm" />
              <span>{saveError}</span>
            </p>
          )}
          <p className="hint" id="rawg-key-hint">
            The key is checked with RAWG, then stored on your server for all devices. It is never shown again.
          </p>
        </div>
        <p className="set-pending" role="status">
          {saving ? 'Checking the key with RAWG. This can take a few seconds…' : ''}
        </p>
        <div className="set-actions">
          <button type="submit" className="btn btn-primary" aria-disabled={saving}>
            {saving && <span className="spinner-sm" aria-hidden="true" />}
            {saving ? 'Checking…' : 'Save key'}
          </button>
          {status?.source === 'saved' && (
            <button
              type="button"
              className="btn btn-danger-outline"
              aria-describedby="rawg-remove-note"
              aria-disabled={saving}
              onClick={() => {
                if (saving) return;
                setRemoveError(null);
                setConfirming(true);
              }}
            >
              Remove saved key
            </button>
          )}
        </div>
        {status?.source === 'saved' && (
          <p className="set-note" id="rawg-remove-note">
            Removing it falls back to the RAWG_API_KEY environment variable, if the server has one.
          </p>
        )}
      </form>
      {confirming && (
        <ConfirmDelete
          title="RAWG key"
          heading="Remove the saved key?"
          body="The server falls back to the RAWG_API_KEY environment variable. Without one, RAWG search is off until you save a new key."
          confirmLabel="Remove key"
          busyLabel="Removing…"
          busy={removing}
          error={removeError}
          onCancel={closeConfirm}
          onConfirm={() => void remove()}
        />
      )}
    </section>
  );
}

export interface SettingsProps {
  theme: ThemeMode;
  onTheme: (m: ThemeMode) => void;
  motion: MotionLevel;
  onMotion: (m: MotionLevel) => void;
  /** The RAWG key changed: whatever reads `metadataEnabled` must be refreshed. */
  onRawgChange: (configured: boolean) => void;
  /** ADR-19: `igdbEnabled` from /api/health. */
  igdbEnabled: boolean;
  onIgdbChange: (configured: boolean) => void;
  library: ImageLibrary;
}

export function SettingsPage({ theme, onTheme, motion, onMotion, onRawgChange, igdbEnabled, onIgdbChange, library }: SettingsProps) {
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Settings</h1>
        </div>
      </div>
      <div className="settings">
        <section className="set-card" aria-labelledby="set-display">
          <h2 id="set-display">Appearance</h2>
          {/* Native radio groups: arrow keys move, changes apply at once. */}
          <Group legend="Theme" name="set-theme" options={THEMES} value={theme} onChange={onTheme} text={THEME_TEXT[theme]} />
          <Group legend="Animations" name="set-motion" options={MOTIONS} value={motion} onChange={onMotion} text={MOTION_TEXT[motion]} />
          <p className="set-note">Saved on this device only.</p>
        </section>
        <RawgKeyCard onChange={onRawgChange} />
        <IgdbSettingsCard enabled={igdbEnabled} onChange={onIgdbChange} library={library} />
      </div>
    </>
  );
}
