import { useEffect, useState } from 'react';
import { Icon } from '../icons';
import { steam, type Settings } from '../steam';

export function SteamSettings() {
  const [settings, set] = useState<Settings>();
  const [message, tell] = useState('');
  const [busy, wait] = useState(false);
  useEffect(() => {
    if (window.location.hash === '#steam-heading') document.getElementById('steam-heading')?.scrollIntoView?.();
    steam<Settings>('settings')
      .then(set)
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
        const { count } = await steam<{ count: number }>('settings', { steamId, free: !!free, hours }, 'PUT');
        tell(`Connected · ${count} games available. Settings saved.`);
      }
    } catch (e) {
      tell((e as Error).message);
    } finally {
      wait(false);
    }
  }
  return (
    <section className="set-card virtual" aria-labelledby="steam-heading">
      <h2 id="steam-heading">
        <Icon name="monitor" />
        Steam
      </h2>
      <p className="set-text">
        Steam games appear only in <a href="/virtual">Virtual collection</a>. Their status, notes and playtime are
        independent of physical copies.
      </p>
      {settings && (
        <>
          {!settings.configured && <p className="set-status">Set STEAM_API_KEY on the server to connect.</p>}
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
                placeholder="17-digit Steam ID"
                value={settings.steamId}
                onChange={(e) => set({ ...settings, steamId: e.target.value.trim() })}
              />
            </label>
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
              <select value={settings.hours} onChange={(e) => set({ ...settings, hours: Number(e.target.value) })}>
                <option value="0">Off</option>
                <option value="6">Every 6 hours</option>
                <option value="24">Daily</option>
                <option value="168">Weekly</option>
              </select>
            </label>
            {!!settings.hours && <p>Scheduled sync imports every non-excluded game and refreshes Steam playtime.</p>}
            <div className="v-row">
              <button className="btn btn-primary" disabled={busy || !settings.configured}>
                {busy ? 'Checking…' : 'Test and save'}
              </button>
              <button type="button" className="btn" disabled={busy} onClick={() => save(true)}>
                Pause automatic sync
              </button>
            </div>
          </form>
        </>
      )}
      {message && <p role="status">{message}</p>}
    </section>
  );
}
