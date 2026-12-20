import { Icon } from '../icons';
import { exitDelay } from '../motion';
import { useFlipList } from '../useMotion';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

export interface ToastAction {
  label: string;
  onClick: () => void;
}

interface ToastItem {
  id: number;
  message: string;
  actions: ToastAction[];
  tone: 'info' | 'error';
  /** Leaving: plays the exit animation, then is removed. */
  closing?: boolean;
}

interface ShowOptions {
  action?: ToastAction;
  /** Several buttons (e.g. "Add details" and "Undo"). Takes precedence over `action`. */
  actions?: ToastAction[];
  tone?: 'info' | 'error';
  /** Milliseconds before the toast closes itself. Defaults to 8000 with an action, 4000 without. */
  duration?: number;
}

type Show = (message: string, options?: ShowOptions) => void;

const ToastContext = createContext<Show>(() => {});

export const useToast = () => useContext(ToastContext);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const nextId = useRef(1);

  const box = useRef<HTMLDivElement>(null);
  const remove = useCallback((id: number) => setItems((all) => all.filter((t) => t.id !== id)), []);
  const dismiss = useCallback(
    (id: number) => {
      const ms = exitDelay();
      if (!ms) return remove(id);
      setItems((all) => all.map((t) => (t.id === id ? { ...t, closing: true } : t)));
      window.setTimeout(() => remove(id), ms);
    },
    [remove],
  );

  const show = useCallback<Show>((message, options = {}) => {
    const id = nextId.current++;
    const actions = options.actions ?? (options.action ? [options.action] : []);
    const item: ToastItem = { id, message, actions, tone: options.tone ?? 'info' };
    // Keep at most three on screen; the oldest goes first.
    setItems((all) => [...all, item].slice(-3));
    const ms = options.duration ?? (actions.length ? 8000 : 4000);
    window.setTimeout(() => dismiss(id), ms);
  }, [dismiss]);

  const value = useMemo(() => show, [show]);
  // The other toasts glide into the freed place.
  useFlipList(box, items.map((t) => t.id).join(','), { enter: false, ghosts: false });

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="toasts" role="region" aria-label="Notifications" ref={box}>
        {items.map((t) => (
          <ToastView key={t.id} item={t} onDismiss={dismiss} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

function ToastView({ item, onDismiss }: { item: ToastItem; onDismiss: (id: number) => void }) {
  // Each toast is announced once, when it appears; errors interrupt, the rest wait their turn.
  const [shown, setShown] = useState(false);
  useEffect(() => setShown(true), []);
  return (
    <div data-flip={item.id} className={`toast toast-${item.tone}${item.closing ? ' is-closing' : ''}`} role={item.tone === 'error' ? 'alert' : 'status'}>
      <span className="toast-msg">{shown ? item.message : ''}</span>
      {item.actions.map((a) => (
        <button
          key={a.label}
          type="button"
          className="toast-action"
          onClick={() => {
            onDismiss(item.id);
            a.onClick();
          }}
        >
          {a.label}
        </button>
      ))}
      <button type="button" className="toast-close" aria-label="Dismiss notification" onClick={() => onDismiss(item.id)}>
        <Icon name="x" className="icon-sm" />
      </button>
    </div>
  );
}
