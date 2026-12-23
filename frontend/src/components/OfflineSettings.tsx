import { useState } from 'react';
import { Icon } from '../icons';
import { useDevice } from '../offline/device';
import { ConfirmDelete } from './ConfirmDelete';

const date = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short' });

export function OfflineStatus({ onOpen }: { onOpen: () => void }) {
  const device = useDevice();
  if (!device?.enabled) return null;
  const { local, busy, error, info } = device;
  const label = local ? 'Offline · Read only' : busy ? 'Syncing' : error || !info ? 'Sync failed' : 'Saved offline';
  const detail = info ? label + ' · Last sync ' + date.format(info.at) : label;
  return (
    <button className="offline-status" aria-label={detail + '. Open settings'} title={detail}
      data-state={local ? 'offline' : busy ? 'syncing' : error ? 'error' : 'ready'} onClick={onOpen}>
      <span className="offline-dot" />
      {local ? <>Offline<span className="sync-label">&nbsp;· Read only</span></> : <span className="sync-label">{label}</span>}
    </button>
  );
}

export function OfflineSettings() {
  const device = useDevice();
  const [confirm, setConfirm] = useState(false);
  if (!device) return null;
  const { ready, enabled, local, busy, info, error, sync, clear } = device;
  const standalone = window.matchMedia?.('(display-mode: standalone)').matches;
  const supported = window.isSecureContext && 'serviceWorker' in navigator && 'indexedDB' in window;
  return (
    <section className="set-card offline-settings" aria-labelledby="offline-heading">
      <h2 id="offline-heading" tabIndex={-1}><Icon name="monitor" />Offline &amp; sync</h2>
      {!enabled ? <>
        <p className="set-text">Save a read-only copy of your games, consoles, wishlist and cover thumbnails on this device.</p>
        {supported && !standalone && <p className="set-note">On iPhone or iPad, use Share → Add to Home Screen in Safari. Open Atlas from its icon before saving your offline copy.</p>}
        <p className="set-note">Use a trusted device. Anyone with access to this browser can read your notes, prices and serial numbers offline. Personal photos stay on the server.</p>
        {ready ? <div className="set-actions">
          <button type="button" className="btn btn-primary" onClick={sync}>Make available offline</button>
        </div> : <p className="set-status" role="status">
          {!supported ? 'Offline access requires HTTPS and a browser with local storage enabled.'
            : import.meta.env.DEV ? 'Offline access is available in the production build.' : 'Waiting for the app to finish installing. Check your connection if this continues.'}
        </p>}
      </> : <>
        <p className="set-status" role="status" data-active={!!info && !local && !error && !busy}>
          {local ? 'Offline · Read only. Reconnect to make changes.' : busy ? 'Saving your offline copy…' :
            info ? 'Last sync · ' + date.format(info.at) : 'No offline copy saved yet.'}
        </p>
        {info && <>
          {local && <p className="set-text">Last sync · {date.format(info.at)}</p>}
          <dl className="offline-counts">
            <div><dt>Physical games</dt><dd>{info.games}</dd></div>
            <div><dt>Consoles</dt><dd>{info.consoles}</dd></div>
            <div><dt>Wishlist</dt><dd>{info.wanted}</dd></div>
            <div><dt>Digital games</dt><dd>{info.digital}</dd></div>
            <div><dt>Thumbnails</dt><dd>{info.images} / {info.total}</dd></div>
            <div><dt>Saved data</dt><dd>{info.bytes < 1e6 ? Math.ceil(info.bytes / 1000) + ' KB' : (info.bytes / 1e6).toFixed(1) + ' MB'}</dd></div>
          </dl>
          {!busy && info.total > info.images && <p className="set-note">Some images are missing. Atlas will retry on the next sync.</p>}
        </>}
        <div className="set-actions">
          <button className="btn btn-primary" disabled={busy} onClick={sync}>{local ? 'Reconnect' : 'Sync now'}</button>
          <button className="btn btn-danger-outline" onClick={() => setConfirm(true)}>Clear offline data</button>
        </div>
      </>}
      {error && <p role="alert" className="form-error">{error}</p>}
      {confirm && <ConfirmDelete title="Offline data" heading="Clear offline data?" confirmLabel="Clear offline data"
        body="This removes the saved collection and thumbnails from this device and turns off offline access. Your server collection stays intact."
        busy={false} error={null} onCancel={() => setConfirm(false)} onConfirm={() => { setConfirm(false); clear(); }} />}
    </section>
  );
}
