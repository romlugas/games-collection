import { isolateDialog } from '../dialogFocus';
import { useScrollLock } from '../useScrollLock';
import { useEffect, useRef, type ReactNode } from 'react';
import { useExit } from '../useMotion';

/** Delete confirmation. `alertdialog`, focus starts on Cancel, Tab stays inside, Esc cancels. */
export function ConfirmDelete({
  title,
  busy,
  error,
  onCancel: cancelNow,
  onConfirm,
  heading,
  body,
  confirmLabel,
  busyLabel,
  cancelLabel,
}: {
  title: string;
  busy: boolean;
  error: string | null;
  onCancel: () => void;
  onConfirm: () => void;
  /** Defaults to the game wording; the console dialog (ADR-16) passes its own. */
  heading?: string;
  body?: ReactNode;
  confirmLabel?: string;
  busyLabel?: string;
  cancelLabel?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const { closing, close: onCancel } = useExit(cancelNow);
  const cancelRef = useRef(onCancel);
  cancelRef.current = onCancel;

  useScrollLock();
  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    cancel.current?.focus();
    const restore = isolateDialog(box.current);
    return () => {
      restore();
      // The opener may be gone (e.g. after a delete); the caller then moves focus itself.
      if (opener?.isConnected) opener.focus();
    };
  }, []);

  useEffect(() => {
    if (busy) box.current?.focus({ preventScroll: true });
    else if (document.activeElement === box.current) cancel.current?.focus();
  }, [busy]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      if (!busy) cancelRef.current();
      return;
    }
    if (e.key !== 'Tab') return;
    e.stopPropagation();
    const items = Array.from(box.current?.querySelectorAll<HTMLElement>('button:not(:disabled)') ?? []);
    if (items.length === 0) { e.preventDefault(); return; }
    const first = items[0];
    const last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };

  return (
    // `.legacy` scopes the backdrop and button styles (same as Modal); without it the dialog renders inline.
    <div className="legacy">
    <div className={`modal-backdrop${closing ? ' is-closing' : ''}`} onMouseDown={(e) => e.target === e.currentTarget && !busy && onCancel()}>
      <div
        ref={box}
        tabIndex={-1}
        className="dialog confirm-dialog"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="cd-h"
        aria-describedby="cd-d"
        onKeyDown={onKeyDown}
      >
        <h2 id="cd-h">{heading ?? `Delete “${title}”?`}</h2>
        <p id="cd-d">
          {body ?? (
            <>
              This removes the game, its personal details, notes, rating, cover and photos from your collection. It can’t be undone.
            </>
          )}
        </p>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="form-actions">
          <button ref={cancel} type="button" className="btn" onClick={onCancel} disabled={busy}>
            {cancelLabel ?? 'Cancel'}
          </button>
          <button type="button" className="btn btn-danger" onClick={onConfirm} disabled={busy}>
            {busy ? (busyLabel ?? 'Deleting…') : (confirmLabel ?? 'Delete game')}
          </button>
        </div>
      </div>
    </div>
    </div>
  );
}

/** Keep the least destructive option focused, also when layered over an editor. */
export function DiscardChanges({ onKeep, onDiscard }: { onKeep: () => void; onDiscard: () => void }) {
  return (
    <ConfirmDelete
      title=""
      heading="Discard changes?"
      body="Your unsaved changes will be lost."
      cancelLabel="Keep editing"
      confirmLabel="Discard changes"
      busy={false}
      error={null}
      onCancel={onKeep}
      onConfirm={onDiscard}
    />
  );
}
