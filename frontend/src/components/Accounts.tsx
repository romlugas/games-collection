import { useEffect, useState } from 'react';
import { currentIdentity } from '../identity';
import { request } from '../api';

interface Directory {
  users: { id: string; name: string; role: string; status: string }[];
  invitations: { id: number; expires: number }[];
}

export function Accounts({ readOnly, onSwitch }: { readOnly: boolean; onSwitch?: () => void }) {
  const identity = currentIdentity()!;
  const admin = identity.user.role === 'admin';
  const [directory, setDirectory] = useState<Directory>();
  const [busy, setBusy] = useState(false);
  const [secret, setSecret] = useState('');
  const [label, setLabel] = useState('');
  const [error, setError] = useState('');
  const [changed, setChanged] = useState(false);
  const [current, setCurrent] = useState('');
  const [password, setPassword] = useState('');
  useEffect(() => {
    if (!admin || readOnly) return;
    const c = new AbortController();
    void request<Directory>('/api/admin/users', { signal: c.signal })
      .then(setDirectory)
      .catch((e) => {
        if (!c.signal.aborted) setError(e.message);
      });
    return () => c.abort();
  }, [admin, readOnly]);
  async function submit(path: string, body?: object, title = '', method = 'POST') {
    if (busy) return;
    setError('');
    setSecret('');
    setBusy(true);
    try {
      const result = await request<{ code?: string; backup?: string } | undefined>('/api/' + path, {
        method,
        body: JSON.stringify(body),
      });
      setSecret(result?.backup ?? result?.code ?? '');
      setLabel(title);
      if (path.startsWith('me/')) {
        setCurrent('');
        setPassword('');
        if (path === 'me/password') setChanged(true);
      } else setDirectory(await request<Directory>('/api/admin/users'));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="set-card account-stack" aria-labelledby="account-title">
      <h2 id="account-title">My account</h2>
      <div className="account-row">
        <div>
          <strong>{identity.user.name}</strong>
          <p className="set-text">
            {admin ? 'Administrator' : 'Member'}
            {readOnly ? ' · Read only' : ''}
          </p>
        </div>
        <button type="button" className="btn" onClick={onSwitch}>
          Switch account
        </button>
      </div>
      {!readOnly && !changed && (
        <>
          <details>
            <summary>Password and backup code</summary>
            <form
              className="account-stack"
              onSubmit={(e) => {
                e.preventDefault();
                void submit('me/password', { current, password }, 'Your new backup code');
              }}
            >
              <label className="field">
                Current password
                <input
                  className="input"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={current}
                  onChange={(e) => setCurrent(e.target.value)}
                />
              </label>
              <label className="field">
                New password
                <input
                  className="input"
                  type="password"
                  autoComplete="new-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </label>
              <p className="set-text">
                Changing your password signs you out on all devices. A new backup code replaces the previous
                one.
              </p>
              <div className="account-actions">
                <button className="btn btn-primary" disabled={busy}>
                  Change password
                </button>
                <button
                  type="button"
                  className="btn"
                  disabled={busy || !current}
                  onClick={() => void submit('me/backup', { current }, 'Your new backup code')}
                >
                  Replace backup code
                </button>
              </div>
            </form>
          </details>
          {admin && (
            <details>
              <summary>Manage users</summary>
              <div className="account-stack">
                <div className="account-row">
                  <span>Personal collections stay private.</span>
                  <button
                    className="btn btn-primary"
                    disabled={busy}
                    onClick={() => void submit('admin/invitations', {}, 'Invitation · valid for 24 hours')}
                  >
                    Create invitation
                  </button>
                </div>
                {directory?.invitations.map((i) => (
                  <div key={i.id} className="account-row">
                    <span>Invitation expires {new Date(i.expires).toLocaleString()}</span>
                    <button
                      className="btn"
                      disabled={busy}
                      onClick={() => void submit('admin/invitations/' + i.id, undefined, '', 'DELETE')}
                    >
                      Revoke
                    </button>
                  </div>
                ))}
                {directory?.users.filter((u) => u.role === 'member').length === 0 && (
                  <p className="set-text">No members yet. Share an invitation privately.</p>
                )}
                {directory?.users
                  .filter((u) => u.role === 'member')
                  .map((u) => (
                    <div className="account-row" key={u.id}>
                      <span>
                        <strong>{u.name}</strong> · {u.status}
                      </span>
                      <div className="account-actions">
                        {u.status === 'active' && (
                          <button
                            className="btn"
                            disabled={busy}
                            onClick={() =>
                              void submit(
                                'admin/users/' + u.id + '/recovery',
                                {},
                                'Recovery for ' + u.name + ' · valid for 30 minutes',
                              )
                            }
                          >
                            Issue recovery code
                          </button>
                        )}
                        <button
                          className="btn"
                          disabled={busy}
                          onClick={() =>
                            void submit(
                              'admin/users/' + u.id,
                              { status: u.status === 'active' ? 'suspended' : 'active' },
                              '',
                              'PATCH',
                            )
                          }
                        >
                          {u.status === 'active' ? 'Suspend' : 'Reactivate'}
                        </button>
                      </div>
                    </div>
                  ))}
              </div>
            </details>
          )}
        </>
      )}
      {error && <p role="alert">{error}</p>}
      {secret && (
        <div role="status" className="account-stack">
          <strong>{label}</strong>
          <code className="account-code">{secret}</code>
          <p className="set-text">Save this single-use code privately. It won’t be shown again.</p>
          <button className="btn" onClick={() => (changed ? onSwitch?.() : setSecret(''))}>
            {changed ? 'Return to sign in' : 'Done'}
          </button>
        </div>
      )}
    </section>
  );
}
