import { isolateDialog } from '../dialogFocus';
import { useScrollLock } from '../useScrollLock';
import { useEffect, useRef, type ReactNode } from 'react';
import { Icon } from '../icons';
import { useExit } from '../useMotion';

/** Open modals, bottom = oldest. Only the top one reacts to Esc and Tab (a dialog stacked over another one). */
const stack: symbol[] = [];
const FOCUSABLE = 'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])';

export function EditHeading({ label, name, children }: { label: string; name: string; children: ReactNode }) {
  return (
    <div className="edit-heading">
      {children}
      <div>
        <span><Icon name="edit" className="icon-sm" />{label}</span>
        <h2 title={name}>{name}</h2>
      </div>
    </div>
  );
}

export function Modal({
  title,
  heading,
  onClose,
  children,
  wide = false,
  className = '',
  exitOnClose = true,
  onBack,
  backLabel = 'Back',
  hideClose = false,
}: {
  title: string;
  /** Custom heading with its own h2. The plain title still names the dialog. */
  heading?: ReactNode;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
  /** Extra class on the dialog surface (e.g. a wider max-width for one dialog). */
  className?: string;
  /** Play the exit animation before calling onClose. Off for a caller whose onClose may refuse to close. */
  exitOnClose?: boolean;
  /** Adds a back arrow before the title (step 2 of a dialog). */
  onBack?: () => void;
  backLabel?: string;
  /** Hides the × while something must finish first (games being added). */
  hideClose?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const { closing, close } = useExit(onClose, exitOnClose);
  const closeRef = useRef(close);
  closeRef.current = close;

  useScrollLock();
  useEffect(() => {
    const me = Symbol('modal');
    stack.push(me);
    const onKey = (e: KeyboardEvent) => {
      if (stack[stack.length - 1] !== me || document.querySelector('[aria-modal=true][role=alertdialog]')) return;
      if (e.key === 'Escape') closeRef.current();
      else if (e.key === 'Tab' && ref.current) {
        // Keep Tab inside the top dialog.
        const items = Array.from(ref.current.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => el.tabIndex >= 0 && el.getClientRects().length > 0 && !el.closest('[inert]'));
        if (items.length === 0) {
          e.preventDefault();
          ref.current.focus({ preventScroll: true });
          return;
        }
        const first = items[0];
        const last = items[items.length - 1];
        const active = document.activeElement;
        if (e.shiftKey && (active === first || active === ref.current)) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && active === last) {
          e.preventDefault();
          first.focus();
        } else if (!ref.current.contains(active)) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    document.addEventListener('keydown', onKey);
    ref.current?.focus({ preventScroll: true });
    const restore = isolateDialog(ref.current);
    return () => {
      restore();
      document.removeEventListener('keydown', onKey);
      const at = stack.indexOf(me);
      if (at >= 0) stack.splice(at, 1);
      // Focus goes back to whatever opened the dialog (unless the caller already moved it elsewhere).
      if (opener?.isConnected && (document.activeElement === document.body || !document.activeElement?.isConnected)) opener.focus();
    };
  }, []);

  // The `legacy` wrapper scopes the dialog and form styles in legacy.css. A Modal rendered outside
  // App's own `.legacy` container (the Edit dialog on the detail page) would otherwise be unstyled.
  return (
    <div className="legacy">
      <div
        className={`modal-backdrop${closing ? ' is-closing' : ''}`}
        onMouseDown={(e) => {
          if (e.target !== e.currentTarget) return;
          // The press would move focus to <body> after close() has already handed it back to the opener
          // (with Animations Off the dialog is gone before the browser's default action runs).
          e.preventDefault();
          close();
        }}
      >
        <div
          className={`modal ${wide ? 'modal-wide' : ''} ${className}`.trim()}
          role="dialog"
          aria-modal="true"
          aria-label={title}
          tabIndex={-1}
          ref={ref}
        >
          <div className="modal-header">
            {onBack && (
              <button type="button" className="icon-btn modal-back" onClick={onBack} aria-label={backLabel}>
                <Icon name="chevron-left" />
              </button>
            )}
            {heading ?? <h2>{title}</h2>}
            {!hideClose && (
              <button type="button" className="icon-btn" onClick={close} aria-label="Close">
                <Icon name="x" className="icon-sm" />
              </button>
            )}
          </div>
          <div className="modal-body">{children}</div>
        </div>
      </div>
    </div>
  );
}
