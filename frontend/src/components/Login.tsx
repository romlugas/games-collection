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

/** Sign-in screen (ADR-5): one password, no user name. Mirrors design/login.html. */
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

  // Counts the 429 lock-out down; the button comes back by itself.
  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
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
        setWait(err instanceof ApiError && err.retryAfter ? err.retryAfter : DEFAULT_WAIT);
      } else if (status === 0) {
        setProblem('offline');
      } else {
        setProblem('failed');
        setDetail(err instanceof Error ? err.message : 'Sign-in failed.');
      }
    }
    setBusy(false);
    // Select the text so the next keystroke replaces a wrong password.
    requestAnimationFrame(() => {
      input.current?.focus();
      input.current?.select();
    });
  };

  const fieldError = problem === 'wrong' || problem === 'failed' ? detail : '';
  const bannerText =
    problem === 'limited' ? 'Too many attempts. Try again shortly.' : problem === 'offline' ? 'Can’t reach the server. Check that the container is running on the NAS, then try again.' : '';
  const note = notice && !problem ? NOTICES[notice] : null;
  const announce = busy ? 'Signing in…' : fieldError || bannerText || note?.text || '';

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
        <div className="login-art" aria-hidden="true">
          <span style={{ '--h': 25 } as React.CSSProperties} />
          <span style={{ '--h': 222 } as React.CSSProperties} />
          <span style={{ '--h': 150 } as React.CSSProperties} />
        </div>
        <section className="login-card" aria-labelledby="login-h">
          <div className="brand">
            <span className="logo">
              <Icon name="gamepad" />
            </span>
            Games Collection
          </div>
          <div>
            <h1 className="login-h" id="login-h">
              Sign in
            </h1>
            <p className="login-sub">Enter the password for this collection.</p>
          </div>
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
                  onChange={(e) => setPassword(e.target.value)}
                  aria-invalid={problem === 'wrong' || problem === 'failed' ? true : undefined}
                  aria-describedby={`${fieldError ? 'login-err ' : ''}login-hint`}
                />
                <button
                  type="button"
                  className="icon-btn pw-toggle"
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
            <button type="submit" className="btn btn-primary btn-block" aria-disabled={busy || locked || undefined}>
              {busy ? (
                <>
                  <span className="spinner-sm" aria-hidden="true" />
                  Signing in…
                </>
              ) : locked ? (
                <>
                  Try again in <span className="tnum">{mmss(wait)}</span>
                </>
              ) : problem === 'offline' ? (
                <>
                  <Icon name="refresh" className="icon-sm" />
                  Try again
                </>
              ) : (
                'Sign in'
              )}
            </button>
          </form>
          <p className="login-hint" id="login-hint">
            <Icon name="info" className="icon-sm" />
            <span>
              Forgot it? The password is set by the NAS owner in the container settings (<code>APP_PASSWORD</code>). It can’t be reset
              from here.
            </span>
          </p>
        </section>
      </main>
    </div>
  );
}

/** Full-page state while the first /api/session call is in flight or failed. */
export function BootScreen({ failed, onRetry }: { failed: boolean; onRetry: () => void }) {
  return (
    <div className="login">
      <main className="login-main">
        <section className="login-card" aria-labelledby="boot-h">
          <div className="brand">
            <span className="logo">
              <Icon name="gamepad" />
            </span>
            Games Collection
          </div>
          {failed ? (
            <>
              <h1 className="login-h" id="boot-h">
                Can’t reach the server
              </h1>
              <Banner icon="cloud-off" warn role="alert" className="login-banner">
                Check that the container is running on the NAS, then try again.
              </Banner>
              <button type="button" className="btn btn-primary btn-block" onClick={onRetry}>
                <Icon name="refresh" className="icon-sm" />
                Try again
              </button>
            </>
          ) : (
            <p className="login-sub" id="boot-h" role="status">
              Loading…
            </p>
          )}
        </section>
      </main>
    </div>
  );
}
