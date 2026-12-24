import { Button } from '@shradsoft/ui';
import { AppMark, AtlasWordmark } from './Brand';
import { Publisher } from './Publisher';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ApiError, login, request } from '../api';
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
  const [mode, setMode] = useState<'login' | 'invite' | 'recover'>('login');
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [backup, setBackup] = useState('');
  const [issued, setIssued] = useState('');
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
      if (mode !== 'login') {
        const result = await request<{ backup: string }>(
          mode === 'invite' ? '/api/invitations/accept' : '/api/recovery/complete',
          {
            method: 'POST',
            body: JSON.stringify({ login: name, code: code.trim(), backup: backup.trim(), password }),
          },
        );
        setIssued(result.backup);
        setPassword('');
        setCode('');
        setBackup('');
        setBusy(false);
        return;
      }
      await login(name, password);
      onSignedIn();
      return;
    } catch (err) {
      const status = err instanceof ApiError ? err.status : -1;
      if (status === 401) {
        setProblem('wrong');
        setDetail('Invalid username or password.');
      } else if (status === 429) {
        setProblem('limited');
        const seconds = err instanceof ApiError && err.retryAfter ? err.retryAfter : DEFAULT_WAIT;
        deadline.current = Date.now() + seconds * 1000;
        setWait(seconds);
      } else if (status === 0) {
        setProblem('offline');
      } else {
        setProblem('failed');
        setDetail(err instanceof ApiError ? err.message : 'Please try again.');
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
    problem === 'limited'
      ? 'Too many attempts. Try again shortly.'
      : problem === 'offline'
        ? 'Can’t reach the server. Check that the container is running on the NAS, then try again.'
        : '';
  const note = notice && !problem && !busy ? NOTICES[notice] : null;
  const announce = busy
    ? 'Signing in…'
    : problem === 'failed'
      ? detail
      : fieldError || bannerText || note?.text || '';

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
              {issued
                ? 'Save your backup code'
                : mode === 'login'
                  ? 'Sign in'
                  : mode === 'invite'
                    ? 'Join Atlas'
                    : 'Reset password'}
            </h1>
            <p className="login-sub">
              {issued
                ? 'Keep this code somewhere private. You’ll need it to recover your account.'
                : mode === 'login'
                  ? 'Open your personal collection.'
                  : mode === 'invite'
                    ? 'Enter your invitation and choose a username.'
                    : 'Use the recovery code from your administrator and your backup code.'}
            </p>
          </div>
          {problem === 'failed' && (
            <Banner icon="alert" warn className="login-banner">
              {detail}
            </Banner>
          )}
          {problem === 'limited' && (
            <Banner icon="clock" warn className="login-banner">
              <b>Too many attempts.</b> Try again in{' '}
              <span className="tnum">{wait > 0 ? `${wait} s` : 'a moment'}</span>.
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
          {issued ? (
            <div className="account-stack">
              <code className="account-code">{issued}</code>
              <Button
                onClick={() => {
                  setIssued('');
                  setMode('login');
                }}
              >
                I saved my code
              </Button>
            </div>
          ) : (
            <>
              <form className="login-form" onSubmit={(e) => void submit(e)} aria-busy={busy} noValidate>
                {mode !== 'login' && (
                  <label className="field">
                    {mode === 'invite' ? 'Invitation code' : 'Recovery code'}
                    <input
                      className="input"
                      autoComplete="off"
                      value={code}
                      onChange={(e) => setCode(e.target.value)}
                      required
                    />
                  </label>
                )}
                {mode === 'recover' ? (
                  <label className="field">
                    Backup code
                    <input
                      className="input"
                      autoComplete="off"
                      value={backup}
                      onChange={(e) => setBackup(e.target.value)}
                      required
                    />
                  </label>
                ) : (
                  <label className="field">
                    Username
                    <input
                      className="input"
                      autoFocus
                      autoComplete="username"
                      name="username"
                      readOnly={busy}
                      autoCapitalize="off"
                      spellCheck={false}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      required
                    />
                  </label>
                )}
                <div className="field">
                  <label htmlFor="login-pw">{mode === 'login' ? 'Password' : 'New password'}</label>
                  <div className="pw">
                    <Icon name="lock" />
                    <input
                      ref={input}
                      className="input"
                      id="login-pw"
                      name="password"
                      type={show ? 'text' : 'password'}
                      autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                      required
                      spellCheck={false}
                      autoCapitalize="off"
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
                <Button
                  type="submit"
                  loading={busy}
                  aria-disabled={locked}
                  className="login-submit"
                  icon={problem === 'offline' || problem === 'failed' ? 'refresh' : undefined}
                >
                  {busy ? (
                    'Please wait…'
                  ) : locked ? (
                    <span>
                      Try again in <span className="tnum">{mmss(wait)}</span>
                    </span>
                  ) : problem === 'offline' || problem === 'failed' ? (
                    'Try again'
                  ) : (
                    <>
                      {mode === 'login' ? 'Sign in' : mode === 'invite' ? 'Create account' : 'Reset password'}{' '}
                      <Icon name="arrow-right" />
                    </>
                  )}
                </Button>
              </form>
              <div className="login-options">
                {(['login', 'invite', 'recover'] as const)
                  .filter((m) => m !== mode)
                  .map((m) => (
                    <button
                      type="button"
                      disabled={busy}
                      key={m}
                      onClick={() => {
                        setMode(m);
                        setPassword('');
                        setShow(false);
                        setProblem(null);
                        setCode('');
                        setBackup('');
                      }}
                    >
                      {m === 'login'
                        ? 'Back to sign in'
                        : m === 'invite'
                          ? 'Use invitation'
                          : 'Recover account'}
                    </button>
                  ))}
              </div>
            </>
          )}
        </section>
      </main>
      <Publisher />
    </div>
  );
}

/** Session check only. Never delay a ready collection for branding. */
export function BootScreen({
  failed,
  onRetry,
  reason,
}: {
  reason?: 'blocked' | 'upgrade';
  failed: boolean;
  onRetry: () => void;
}) {
  return (
    <div className="login boot">
      <main className="boot-main">
        <div className="boot-emblem">
          <AppMark size={84} />
        </div>
        <h1>
          <AtlasWordmark height={28} />
        </h1>
        {failed ? (
          <section className="boot-error">
            <div role="alert">
              <h2>
                {reason === 'blocked'
                  ? 'Device storage locked'
                  : reason === 'upgrade'
                    ? 'Update Atlas'
                    : 'Can’t reach the server'}
              </h2>
              <p>
                {reason === 'blocked'
                  ? 'Close older tabs, allow site storage and retry. If needed, clear Atlas site data.'
                  : reason === 'upgrade'
                    ? 'Reload Atlas to use the current server version.'
                    : 'Check your connection and make sure the container is running on the NAS.'}
              </p>
            </div>
            <Button
              icon="refresh"
              onClick={reason === 'upgrade' ? () => location.reload() : onRetry}
              autoFocus
            >
              Try again
            </Button>
          </section>
        ) : (
          <p role="status" className="boot-status">
            Checking your session…
          </p>
        )}
      </main>
      <Publisher />
    </div>
  );
}
