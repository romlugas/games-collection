import { Button } from '@shradsoft/ui';
import { AppMark, AtlasWordmark } from './Brand';
import { Publisher } from './Publisher';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ApiError, login } from '../api';
import { Icon } from '../icons';
import type { ThemeMode } from '../theme';
import { Banner } from './States';

const THEME_LABEL: Record<ThemeMode, string> = { system: 'System', light: 'Light', dark: 'Dark' };
const THEME_ICON = { system: 'monitor', light: 'sun', dark: 'moon' } as const;

export type LoginNotice = 'signedOut' | 'expired' | null;

const NOTICES = {
  signedOut: { icon: 'check', text: 'You’re signed out on this device.' },
  expired: { icon: 'info', text: 'Your session has ended. Sign in again.' },
} as const;

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

/** Fallback when the 429 has no Retry-After header. */
const DEFAULT_WAIT = 60;

type Problem = 'wrong' | 'limited' | 'offline' | 'failed' | null;

/** Sign-in screen (ADR-5): one password, no user name. */
export function Login({
  notice,
  theme,
  onCycleTheme,
  onSignedIn,
}: {
  notice: LoginNotice;
  theme: ThemeMode;
  onCycleTheme: () => void;
  onSignedIn: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem>(null);
  const [detail, setDetail] = useState('');
  const [wait, setWait] = useState(0);

  // A backgrounded tab may miss timer ticks. Measure the remaining server delay by elapsed time.
  const deadline = useRef(0);
  useEffect(() => {
    if (wait <= 0) return;
    const update = () => setWait(Math.max(0, Math.ceil((deadline.current - Date.now()) / 1000)));
    const t = window.setInterval(update, 1000);
    document.addEventListener('visibilitychange', update);
    return () => {
      window.clearInterval(t);
      document.removeEventListener('visibilitychange', update);
    };
  }, [wait]);
  useEffect(() => {
    if (wait === 0 && problem === 'limited') setProblem(null);
  }, [wait, problem]);

  const locked = wait > 0;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy || locked) return;
    if (!password) {
      setProblem('wrong');
      setDetail('Enter the password.');
      input.current?.focus();
      return;
    }
    setShow(false);
    setBusy(true);
    setProblem(null);
    try {
      await login(password);
      onSignedIn();
      return;
    } catch (err) {
      const status = err instanceof ApiError ? err.status : -1;
      if (status === 401) {
        setProblem('wrong');
        setDetail('Wrong password. Try again.');
      } else if (status === 429) {
        setProblem('limited');
        const seconds = err instanceof ApiError && err.retryAfter ? err.retryAfter : DEFAULT_WAIT;
        deadline.current = Date.now() + seconds * 1000;
        setWait(seconds);
      } else if (status === 0) {
        setProblem('offline');
      } else {
        setProblem('failed');
        setDetail('Sign-in failed. Please try again.');
      }
    }
    setBusy(false);
    // Select the text so the next keystroke replaces a wrong password.
    requestAnimationFrame(() => {
      input.current?.focus();
      input.current?.select();
    });
  };

  const fieldError = problem === 'wrong' ? detail : '';
  const bannerText =
    problem === 'limited' ? 'Too many attempts. Try again shortly.' : problem === 'offline' ? 'Can’t reach the server. Check that the container is running on the NAS, then try again.' : '';
  const note = notice && !problem && !busy ? NOTICES[notice] : null;
  const announce = busy ? 'Signing in…' : problem === 'failed' ? detail : fieldError || bannerText || note?.text || '';

  return (
    <div className="login">
      <button
        type="button"
        className="icon-btn login-theme"
        onClick={onCycleTheme}
        aria-label={`Theme: ${THEME_LABEL[theme]}. Activate to change.`}
        title={`${THEME_LABEL[theme]} theme`}
      >
        <Icon name={THEME_ICON[theme]} />
      </button>
      <main className="login-main">
        <div className="login-cover">
          <div className="login-brand">
            <AppMark size={78} />
            <AtlasWordmark height={26} />
          </div>
        </div>
        <section className="login-card" aria-labelledby="login-h">
          <div>
            <h1 className="login-h" id="login-h">
              Sign in
            </h1>
            <p className="login-sub">Enter the password for this collection.</p>
          </div>
          {problem === 'failed' && <Banner icon="alert" warn className="login-banner">{detail}</Banner>}
          {problem === 'limited' && (
            <Banner icon="clock" warn className="login-banner">
              <b>Too many attempts.</b> Try again in <span className="tnum">{wait > 0 ? `${wait} s` : 'a moment'}</span>.
            </Banner>
          )}
          {problem === 'offline' && (
            <Banner icon="cloud-off" warn className="login-banner">
              <b>Can’t reach the server.</b> Check that the container is running on the NAS, then try again.
            </Banner>
          )}
          {note && (
            <Banner icon={note.icon} className="login-banner">
              {note.text}
            </Banner>
          )}
          {/* One live region for everything, so each change is read out once. */}
          <div className="sr-only" role="alert">
            {announce}
          </div>
          <form className="login-form" onSubmit={(e) => void submit(e)} aria-busy={busy} noValidate>
            <div className="field">
              <label htmlFor="login-pw">Password</label>
              <div className="pw">
                <Icon name="lock" />
                <input
                  ref={input}
                  className="input"
                  id="login-pw"
                  name="password"
                  type={show ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  spellCheck={false}
                  autoCapitalize="off"
                  autoFocus
                  value={password}
                  readOnly={busy}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (problem === 'wrong' || problem === 'failed') setProblem(null);
                  }}
                  aria-invalid={fieldError ? true : undefined}
                  aria-describedby={fieldError ? 'login-err' : undefined}
                />
                <button
                  type="button"
                  className="icon-btn pw-toggle"
                  disabled={busy}
                  aria-controls="login-pw"
                  aria-label={show ? 'Hide password' : 'Show password'}
                  onClick={() => setShow((s) => !s)}
                >
                  <Icon name={show ? 'eye-off' : 'eye'} />
                </button>
              </div>
              <p className="field-error" id="login-err">
                {fieldError && (
                  <>
                    <Icon name="alert" className="icon-sm" />
                    <span>{fieldError}</span>
                  </>
                )}
              </p>
            </div>
            <Button type="submit" loading={busy} aria-disabled={locked} className="login-submit"
              icon={problem === 'offline' || problem === 'failed' ? 'refresh' : undefined}>
              {busy ? 'Signing in…' : locked ? (
                <span>Try again in <span className="tnum">{mmss(wait)}</span></span>
              ) : problem === 'offline' || problem === 'failed' ? 'Try again' : (
                <>Sign in <Icon name="arrow-right" /></>
              )}
            </Button>
          </form>
          <details className="login-hint">
            <summary><Icon name="info" className="icon-sm" />Forgot the password?<Icon name="chevron-down" className="icon-sm" /></summary>
            <p>Ask the NAS owner to check <code>APP_PASSWORD</code> in the container settings. You can’t reset it here.</p>
          </details>
        </section>
      </main>
      <Publisher />
    </div>
  );
}

/** Session check only. Never delay a ready collection for branding. */
export function BootScreen({ failed, onRetry }: { failed: boolean; onRetry: () => void }) {
  return (
    <div className="login boot">
      <main className="boot-main">
        <div className="boot-emblem"><AppMark size={84} /></div>
        <h1><AtlasWordmark height={28} /></h1>
        {failed ? (
          <section className="boot-error">
            <div role="alert">
              <h2>Can’t reach the server</h2>
              <p>Check your connection and make sure the container is running on the NAS.</p>
            </div>
            <Button icon="refresh" onClick={onRetry} autoFocus>Try again</Button>
          </section>
        ) : (
          <p role="status" className="boot-status">Checking your session…</p>
        )}
      </main>
      <Publisher />
    </div>
  );
}
