import { useEffect, useState } from 'react';

/** A revealed draft must not stay visible when returning from another tab. */
export function useSecretVisibility() {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const hide = () => { if (document.hidden) setShown(false); };
    document.addEventListener('visibilitychange', hide);
    return () => document.removeEventListener('visibilitychange', hide);
  }, []);
  return [shown, setShown] as const;
}
