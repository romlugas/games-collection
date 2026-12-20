import { useEffect } from 'react';

// A confirmation and the editor under it can unmount in either order.
let locks = 0;
let previous = '';

export function useScrollLock() {
  useEffect(() => {
    if (locks++ === 0) {
      previous = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    }
    return () => {
      if (--locks === 0) document.body.style.overflow = previous;
    };
  }, []);
}
