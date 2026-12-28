import { useEffect, useState } from 'react';
import { Icon } from '../icons';
import { steam, type Settings } from '../steam';

export function SteamSettings() {
  const [settings, set] = useState<Settings>();
  const [apiKey, setApiKey] = useState('');
  const [remove, setRemove] = useState(false);
  const [message, tell] = useState('');
  const [busy, wait] = useState(false);
  useEffect(() => {
    if (window.location.hash === '#steam-heading')
      document.getElementById('steam-heading')?.scrollIntoView?.();
    const token = /^#steam=([\w-]+)$/.exec(window.location.hash)?.[1];
    if (token) window.history.replaceState(null, '', '/settings#steam-heading');
    steam<Settings>('settings')
      .then(async (current) => {
        set(current);
        if (!token) return;
        const proof = await steam<{ steamId: string }>('link/confirm', { token });
        set({
          ...current,
          steamId: proof.steamId,
          configured: current.configured && current.steamId === proof.steamId,
        });
        tell('Steam verified. Enter your own Web API key and save.');
        document.getElementById('steam-heading')?.scrollIntoView?.();
      })
      .catch((e) => tell(e.message));
  }, []);
  async function save(pause: boolean) {
    if (!settings) return;
    wait(true);
    tell('');
    try {
      if (pause) {
        await steam('pause', {});
        set({ ...settings, hours: 0 });
        tell('Automatic sync paused.');
      } else {
        const { steamId, free, hours } = settings;
        const { count } = await steam<{ count: number }>(
          'settings',
          { steamId, free: !!free, hours, apiKey: apiKey.trim() || undefined },
          'PUT',
        );
        set({ ...settings, configured: true });
        tell(`Connected · ${count} games available. Settings saved.`);
      }
    } catch (e) {
      tell((e as Error).message);
    } finally {
      setApiKey('');
      wait(false);
    }
  }
  async function forgetKey() {
    if (!settings) return;
    wait(true);
    try {
      await steam('key', undefined, 'DELETE');
      set({ ...settings, configured: false, hours: 0 });
      tell('Personal key removed. Automatic sync is off. Your games are unchanged.');
    } catch (e) {
      tell((e as Error).message);
    } finally {
      setApiKey('');
      wait(false);
      setRemove(false);
    }
  }
  return (
    <section className="set-card virtual" aria-labelledby="steam-heading">
      <h2 id="steam-heading">
        <Icon name="monitor" />
        My Steam library
      </h2>
      <p className="set-text">
        Steam games appear only in <a href="/virtual">Virtual collection</a>. Their status, notes and playtime
        are independent of physical copies.
      </p>
      {settings && (
        <>
          <p className="set-status">
            {settings.configured
              ? 'Personal key saved.'
              : 'Sync is paused until you provide your own Steam Web API key.'}
          </p>
          {settings.linkEnabled && (
            <button
              className="btn"
              type="button"
              disabled={busy}
              onClick={() => {
                wait(true);
                void steam<{ url: string }>('link/start', {})
                  .then((r) => window.location.assign(r.url))
                  .catch((e) => {
                    tell(e.message);
                    wait(false);
                  });
              }}
            >
              Verify with Steam
            </button>
          )}
          {!settings.linkEnabled && !settings.steamId && (
            <p className="set-status">
              Ask the administrator to configure the public HTTPS address for Steam.
            </p>
          )}
          <form
            className="set-form"
            onSubmit={(e) => {
              e.preventDefault();
              void save(false);
            }}
          >
            <label>
              SteamID64
              <input
                disabled={busy}
                required
                inputMode="numeric"
                pattern="[0-9]{17}"
                maxLength={17}
                readOnly
                placeholder="No account linked"
                value={settings.steamId}
              />
            </label>
            <label>
              Personal Steam Web API key
              <input
                type="password"
                autoComplete="off"
                autoCapitalize="off"
                spellCheck={false}
                disabled={busy || !settings.steamId}
                required={!settings.configured}
                placeholder={
                  settings.configured ? 'Leave empty to keep your saved key' : '32 hexadecimal characters'
                }
                pattern="[0-9A-Fa-f]{32}"
                maxLength={32}
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value.trim())}
              />
            </label>
            <p className="set-text">
              Get your key from{' '}
              <a href="https://steamcommunity.com/dev/apikey" target="_blank" rel="noreferrer">
                Steam
              </a>
              . It is used only for your collection.
            </p>
            <label className="v-check">
              <input
                type="checkbox"
                checked={!!settings.free}
                onChange={(e) => set({ ...settings, free: Number(e.target.checked) })}
              />{' '}
              Include free games you’ve played
            </label>
            <label>
              Automatic sync
              <select
                value={settings.hours}
                onChange={(e) => set({ ...settings, hours: Number(e.target.value) })}
              >
                <option value="0">Off</option>
                <option value="6">Every 6 hours</option>
                <option value="24">Daily</option>
                <option value="168">Weekly</option>
              </select>
            </label>
            {!!settings.hours && (
              <p>Scheduled sync imports every non-excluded game and refreshes Steam playtime.</p>
            )}
            <div className="v-row">
              <button
                className="btn btn-primary"
                disabled={busy || !settings.steamId || (!settings.configured && !apiKey)}
              >
                {busy ? 'Checking…' : 'Test and save'}
              </button>
              <button type="button" className="btn" disabled={busy} onClick={() => save(true)}>
                Pause automatic sync
              </button>
            </div>
          </form>
          {settings.configured &&
            (remove ? (
              <div className="account-stack">
                <p className="set-text">
                  Remove your key and stop automatic sync? Your library stays in Atlas.
                </p>
                <div className="account-actions">
                  <button className="btn btn-danger-outline" disabled={busy} onClick={() => void forgetKey()}>
                    Confirm removal
                  </button>
                  <button className="btn" disabled={busy} onClick={() => setRemove(false)}>
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <button className="btn" disabled={busy} onClick={() => setRemove(true)}>
                Remove personal key
              </button>
            ))}
        </>
      )}
      {message && <p role="status">{message}</p>}
    </section>
  );
}
