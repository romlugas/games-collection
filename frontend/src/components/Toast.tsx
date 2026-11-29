import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

export interface ToastAction {
  label: string;
  onClick: () => void;
}

interface ToastItem {
  id: number;
  message: string;
  action?: ToastAction;
  tone: 'info' | 'error';
}

interface ShowOptions {
  action?: ToastAction;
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

  const dismiss = useCallback((id: number) => setItems((all) => all.filter((t) => t.id !== id)), []);

  const show = useCallback<Show>((message, options = {}) => {
    const id = nextId.current++;
    const item: ToastItem = { id, message, action: options.action, tone: options.tone ?? 'info' };
    // Keep at most three on screen; the oldest goes first.
    setItems((all) => [...all, item].slice(-3));
    const ms = options.duration ?? (options.action ? 8000 : 4000);
    window.setTimeout(() => dismiss(id), ms);
  }, [dismiss]);

  const value = useMemo(() => show, [show]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="toasts" role="region" aria-label="Notifications">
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
    <div className={`toast toast-${item.tone}`} role={item.tone === 'error' ? 'alert' : 'status'}>
      <span className="toast-msg">{shown ? item.message : ''}</span>
      {item.action && (
        <button
          type="button"
          className="toast-action"
          onClick={() => {
            onDismiss(item.id);
            item.action?.onClick();
          }}
        >
          {item.action.label}
        </button>
      )}
      <button type="button" className="toast-close" aria-label="Dismiss notification" onClick={() => onDismiss(item.id)}>
        ×
      </button>
    </div>
  );
}
