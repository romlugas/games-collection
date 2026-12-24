import { currentIdentity } from '../identity';
import { Accounts } from './Accounts';
import { OfflineSettings } from './OfflineSettings';
import { useReadOnly } from '../offline/device';
import { Input, Radio } from '@shradsoft/ui';
import { useSecretVisibility } from '../useSecretVisibility';
import { Publisher } from './Publisher';
import { SteamSettings } from './SteamSettings';
import { useCallback, useContext, useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { NavigationContext, type NavigationMode } from '../navigation';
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
const MENUS: { value: NavigationMode; label: string }[] = [
  { value: 'halo', label: 'Halo' },
  { value: 'compact', label: 'Compact bar' },
];
const SIDEBAR_MENUS = [...MENUS, { value: 'expanded', label: 'Classic' } as const];
const MENU_TEXT: Record<NavigationMode, string> = {
  halo: 'A ring marks the current page.',
  compact: 'A line marks the current page.',
  expanded: 'Icons and labels stay visible.',
};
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
      <div className="disp-seg" data-choice={name}>
        {options.map(o => (
          <Radio key={o.value} label={o.label} id={`${name}-${o.value}`} name={name}
            value={o.value} checked={value === o.value} aria-describedby={desc}
            onChange={() => onChange(o.value)} />
        ))}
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
  const [shown, setShown] = useSecretVisibility();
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
    setShown(false);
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
    <section className="set-card service" aria-labelledby="set-rawg">
      <h2 id="set-rawg" ref={heading} tabIndex={-1}><Icon name="search" />RAWG API key</h2>
      <p className="set-text">
        Search for games, covers and details. Get your key on{' '}
        <a href="https://rawg.io/apidocs" target="_blank" rel="noopener noreferrer">
          rawg.io/apidocs<span className="sr-only"> (opens in a new tab)</span>
        </a>
        .
      </p>
      <p className="set-status" role="status" data-active={status?.configured}>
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
          <div className="set-key">
            {/* No `name`: a native submit could never put the key in the address. "new-password" stops autofill of the app password. */}
            <Input
              label={status?.configured ? 'New key' : 'Key'}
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
            <button type="button" className="icon-btn" aria-label="Show key" aria-controls="rawg-key" disabled={saving} aria-pressed={shown} onClick={() => setShown((s) => !s)}>
              <Icon name={shown ? 'eye-off' : 'eye'} />
            </button>
          </div>
          {saveError && (
            <p className="field-error" id="rawg-key-error" role="alert">
              <Icon name="alert" className="icon-sm" />
              <span>{saveError}</span>
            </p>
          )}
        </div>
        <p className="hint" id="rawg-key-hint">
          Your server checks the key with RAWG and stores it for all devices. You won’t see the full key again.
        </p>
        <p className="set-pending" role="status">
          {saving ? 'Checking the key with RAWG. This can take a few seconds…' : ''}
        </p>
        <div className="set-actions">
          <button type="submit" className="btn btn-primary" aria-disabled={saving}>
            {saving && <Icon name="progress" className="spinner-sm" />}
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
  onSignOut?: () => void;
  leaving?: boolean;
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

export function SettingsPage({ onSignOut, leaving, theme, onTheme, motion, onMotion, onRawgChange, igdbEnabled, onIgdbChange, library }: SettingsProps) {
  const navigation = useContext(NavigationContext);
  const readOnly = useReadOnly();
  return (
    <>
      <div className="page-head">
        <h1>Settings</h1>
        {onSignOut && (
          <button type="button" className="btn set-signout" disabled={leaving} onClick={onSignOut}>
            <Icon name="logout" />{leaving ? 'Signing out…' : 'Sign out'}
          </button>
        )}
      </div>
      <div className="settings">
        {currentIdentity() && <Accounts readOnly={readOnly || !!currentIdentity()?.validation} onSwitch={onSignOut}/>}
        <section className="set-card appearance" aria-labelledby="set-display">
          <h2 id="set-display"><Icon name="sliders" />Appearance</h2>
          {/* Native radio groups: arrow keys move, changes apply at once. */}
          <Group legend="Theme" name="set-theme" options={THEMES} value={theme} onChange={onTheme} text={THEME_TEXT[theme]} />
          <Group legend="Animations" name="set-motion" options={MOTIONS} value={motion} onChange={onMotion} text={MOTION_TEXT[motion]} />
          <Group legend="Navigation" name="set-navigation" options={navigation.hasSidebar ? SIDEBAR_MENUS : MENUS} value={navigation.mode} onChange={navigation.set}
            text={MENU_TEXT[navigation.mode]} />
          <p className="set-note"><Icon name="monitor" className="icon-sm" />Saved on this device only.</p>
        </section>
        {!currentIdentity()?.validation && <OfflineSettings />}
        {!readOnly && !currentIdentity()?.validation && <>
          <SteamSettings />
          {currentIdentity()?.user.role==='admin' && <>
          <h2 className="services-h">Server services</h2>
          <RawgKeyCard onChange={onRawgChange} />
          <IgdbSettingsCard enabled={igdbEnabled} onChange={onIgdbChange} library={library} />
          </>}
        </>}
        <Publisher />
      </div>
    </>
  );
}
