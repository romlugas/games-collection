import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { exitDelay } from '../motion';

/**
 * The behaviour shared by the popover menus above the results (Status, Platform, Genre, Sort): a trigger button
 * and a listbox that takes focus, moves with aria-activedescendant and closes on Esc (focus back to the
 * trigger), on an outside click and when focus leaves.
 *
 * The menu stays in the DOM (`hidden`) so `aria-controls` always points at something. While it fades out it
 * keeps `.is-closing`; in Off it is hidden at once.
 */
export function useListbox({
  count,
  initial,
  onPick,
  tabLeaves = true,
}: {
  count: number;
  /** Option that is active when the menu opens. */
  initial: () => number;
  /** Space / Enter or a click on the active option. */
  onPick: (index: number) => void;
  /** False when the popover holds more controls after the list: Tab then moves on to them. */
  tabLeaves?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [closing, setClosing] = useState(false);
  const [active, setActive] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const timer = useRef<number | undefined>(undefined);
  const openRef = useRef(false);
  openRef.current = open;
  const id = useId();
  const menuId = `${id}-menu`;
  const optionId = (i: number) => `${id}-o${i}`;

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const close = useCallback((refocus: boolean) => {
    if (refocus) trigger.current?.focus();
    if (!openRef.current) return;
    openRef.current = false;
    setOpen(false);
    window.clearTimeout(timer.current);
    const ms = exitDelay();
    if (!ms) return;
    setClosing(true);
    timer.current = window.setTimeout(() => setClosing(false), ms);
  }, []);

  const openMenu = (index = initial()) => {
    window.clearTimeout(timer.current);
    setClosing(false);
    setActive(Math.max(0, index));
    setOpen(true);
  };

  useEffect(() => {
    if (!open) return;
    list.current?.focus({ preventScroll: true });
    // A long menu always starts where the active option is.
    if (list.current) list.current.scrollTop = 0;
    const onDown = (e: MouseEvent) => {
      if (!root.current?.contains(e.target as Node)) close(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open, close]);

  const move = (next: number) => {
    setActive(next);
    document.getElementById(optionId(next))?.scrollIntoView?.({ block: 'nearest' });
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    const last = count - 1;
    if (e.key === 'Tab') {
      // Start from the trigger, so the browser moves to the control before or after this menu.
      if (tabLeaves || e.shiftKey) close(true);
      return;
    }
    if (e.key === 'Escape') {
      e.stopPropagation();
      close(true);
    } else if (count === 0) return;
    else if (e.key === 'ArrowDown') move(active >= last ? 0 : active + 1);
    else if (e.key === 'ArrowUp') move(active <= 0 ? last : active - 1);
    else if (e.key === 'Home') move(0);
    else if (e.key === 'End') move(last);
    else if (e.key === 'Enter' || e.key === ' ') onPick(active);
    else return;
    e.preventDefault();
  };

  return {
    open,
    active,
    setActive,
    close,
    optionId,
    rootProps: {
      ref: root,
      onBlur: (e: React.FocusEvent) => {
        if (e.relatedTarget && !root.current?.contains(e.relatedTarget as Node)) close(false);
      },
    },
    triggerProps: {
      ref: trigger,
      type: 'button' as const,
      'aria-haspopup': 'listbox' as const,
      'aria-expanded': open,
      'aria-controls': menuId,
      onClick: () => (open ? close(false) : openMenu()),
      onKeyDown: (e: React.KeyboardEvent) => {
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          e.preventDefault();
          openMenu();
        } else if (e.key === 'Escape' && open) {
          e.preventDefault();
          close(true);
        }
      },
    },
    menuId,
    menuState: { hidden: !open && !closing, className: closing ? ' is-closing' : '' },
    listProps: {
      ref: list,
      role: 'listbox' as const,
      tabIndex: -1,
      'aria-activedescendant': open && count ? optionId(active) : undefined,
      onKeyDown,
    },
  };
}
