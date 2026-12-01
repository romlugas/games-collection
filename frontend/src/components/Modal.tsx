import { useEffect, useRef, type ReactNode } from 'react';
import { useExit } from '../useMotion';

export function Modal({
  title,
  onClose,
  children,
  wide = false,
  className = '',
  exitOnClose = true,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
  /** Extra class on the dialog surface (e.g. a wider max-width for one dialog). */
  className?: string;
  /** Play the exit animation before calling onClose. Off for a caller whose onClose may refuse to close. */
  exitOnClose?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const { closing, close } = useExit(onClose, exitOnClose);
  const closeRef = useRef(close);
  closeRef.current = close;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeRef.current();
    };
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    document.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    ref.current?.focus();
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
      // Focus goes back to whatever opened the dialog (unless the caller already moved it elsewhere).
      if (opener?.isConnected && (document.activeElement === document.body || !document.activeElement?.isConnected)) opener.focus();
    };
  }, []);

  // The `legacy` wrapper scopes the dialog and form styles in legacy.css. A Modal rendered outside
  // App's own `.legacy` container (the Edit dialog on the detail page) would otherwise be unstyled.
  return (
    <div className="legacy">
      <div className={`modal-backdrop${closing ? ' is-closing' : ''}`} onMouseDown={(e) => e.target === e.currentTarget && close()}>
        <div
          className={`modal ${wide ? 'modal-wide' : ''} ${className}`.trim()}
          role="dialog"
          aria-modal="true"
          aria-label={title}
          tabIndex={-1}
          ref={ref}
        >
          <header className="modal-header">
            <h2>{title}</h2>
            <button type="button" className="icon-btn" onClick={close} aria-label="Close">
              ✕
            </button>
          </header>
          <div className="modal-body">{children}</div>
        </div>
      </div>
    </div>
  );
}
