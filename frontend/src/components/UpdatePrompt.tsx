import { useRegisterSW } from 'virtual:pwa-register/react';

export function UpdatePrompt() {
  const { needRefresh: [available, setAvailable], updateServiceWorker } = useRegisterSW({
    onRegisteredSW: (_, registration) => {
      if (!registration) return;
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden && navigator.onLine) void registration.update().catch(() => {});
      });
    },
  });
  if (!available) return null;
  return <aside className="pwa-update" role="status">
    <strong>Atlas update ready</strong>
    <button className="btn btn-primary btn-sm" onClick={() => void updateServiceWorker()}>Reload</button>
    <button className="btn btn-ghost btn-sm" onClick={() => setAvailable(false)}>Later</button>
  </aside>;
}
