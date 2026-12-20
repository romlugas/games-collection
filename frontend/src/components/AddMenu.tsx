import { useEffect, useRef, useState } from 'react';
import { Icon, type IconName } from '../icons';
import { useExit } from '../useMotion';

export type AddKind = 'game' | 'console';

interface Choice {
  kind: AddKind;
  label: string;
  icon: IconName;
}

/** In focus order: the first choice is drawn at the bottom, next to the button (fab.css reverses the column). */
export function addChoices(wishlist: boolean): Choice[] {
  const to = wishlist ? ' to wishlist' : '';
  return [
    { kind: 'game', label: `Add game${to}`, icon: 'gamepad' },
    { kind: 'console', label: `Add console${to}`, icon: 'console' },
  ];
}

/**
 * The + button, bottom right and above the phone dock. It opens the two add choices above itself and turns
 * into a close button. A disclosure, like the "More" menu: Esc, a click outside or tabbing away closes it.
 */
export function AddMenu({ wishlist, onAdd }: { wishlist: boolean; onAdd: (kind: AddKind) => void }) {
  const [open, setOpen] = useState(false);
  const { closing, close } = useExit(() => setOpen(false));
  const wrap = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const expanded = open && !closing;

  useEffect(() => {
    if (open) wrap.current?.querySelector<HTMLElement>('.fab-item')?.focus();
  }, [open]);

  const dismiss = () => {
    trigger.current?.focus();
    close();
  };

  return (
    <>
      {open && <div className={`fab-scrim${closing ? ' is-closing' : ''}`} aria-hidden="true" onClick={dismiss} />}
      <div
        className="fab-wrap"
        ref={wrap}
        onKeyDown={(e) => {
          if (!expanded) return;
          if (e.key === 'Escape') {
            e.stopPropagation();
            dismiss();
          } else if (e.key === 'Tab' && !e.shiftKey && e.target === wrap.current?.querySelector('.fab-item:last-child')) {
            // The menu ends the page, so Tab may leave for the browser chrome with no element for onBlur to see.
            close();
          }
        }}
        onBlur={(e) => {
          if (expanded && e.relatedTarget && !wrap.current?.contains(e.relatedTarget as Node)) close();
        }}
      >
        <button
          ref={trigger}
          type="button"
          className="fab"
          aria-label={wishlist ? 'Add to wishlist' : 'Add'}
          aria-expanded={expanded}
          aria-controls="add-menu"
          onClick={() => (open ? dismiss() : setOpen(true))}
        >
          <Icon name="plus" />
        </button>
        {/* After the button in the DOM so Tab goes from it into the choices; CSS draws them above. */}
        {open && (
          <div className={`fab-menu${closing ? ' is-closing' : ''}`} id="add-menu" role="region" aria-label={wishlist ? 'Add to wishlist' : 'Add'}>
            {addChoices(wishlist).map((c) => (
              <button
                key={c.kind}
                type="button"
                className={`fab-item fab-item-${c.kind}`}
                onClick={() => {
                  // Focus first: the dialog that opens hands focus back to the + button when it closes.
                  trigger.current?.focus();
                  setOpen(false);
                  onAdd(c.kind);
                }}
              >
                <span className="fab-ico">
                  <Icon name={c.icon} />
                </span>
                {c.label}
              </button>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
