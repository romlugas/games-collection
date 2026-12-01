import { useEffect, useId, useRef, useState } from 'react';
import { Icon } from '../icons';
import type { ThemeMode } from '../theme';
import type { MotionLevel } from '../motion';

const THEMES: { value: ThemeMode; label: string }[] = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];
const MOTIONS: { value: MotionLevel; label: string }[] = [
  { value: 'full', label: 'Full' },
  { value: 'reduced', label: 'Reduced' },
  { value: 'off', label: 'Off' },
];
const THEME_TEXT: Record<ThemeMode, string> = {
  system: 'Follows your device’s light or dark setting.',
  light: 'Always light.',
  dark: 'Always dark.',
};
const MOTION_TEXT: Record<MotionLevel, string> = {
  full: 'Fades, slides and movement.',
  reduced: 'Fades only. Nothing slides, scales or moves.',
  off: 'No animations. Changes happen at once.',
};

export interface DisplayValues {
  theme: ThemeMode;
  onTheme: (m: ThemeMode) => void;
  motion: MotionLevel;
  onMotion: (m: MotionLevel) => void;
}

function Group<T extends string>({ legend, name, options, value, onChange, text }: {
  legend: string;
  name: string;
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  text: string;
}) {
  const desc = useId();
  return (
    <fieldset className="disp-group">
      <legend>{legend}</legend>
      <div className="segmented disp-seg" aria-describedby={desc}>
        {options.map((o) => {
          const id = `${name}-${o.value}`;
          return (
            <span key={o.value} className="disp-opt">
              <input
                type="radio"
                id={id}
                name={name}
                value={o.value}
                checked={value === o.value}
                aria-describedby={desc}
                onChange={() => onChange(o.value)}
              />
              <label htmlFor={id}>{o.label}</label>
            </span>
          );
        })}
      </div>
      <p className="disp-desc" id={desc}>{text}</p>
    </fieldset>
  );
}

/** The two per-device display preferences, as native radio groups (arrow keys move, changes apply at once). */
export function DisplayGroups({ theme, onTheme, motion, onMotion, prefix }: DisplayValues & { prefix: string }) {
  return (
    <>
      <Group legend="Theme" name={`${prefix}-theme`} options={THEMES} value={theme} onChange={onTheme} text={THEME_TEXT[theme]} />
      <Group legend="Animations" name={`${prefix}-motion`} options={MOTIONS} value={motion} onChange={onMotion} text={MOTION_TEXT[motion]} />
    </>
  );
}

/** Desktop: the "Display settings" button and its popover (a disclosure; Esc and an outside click close it). */
export function DisplayPopover(props: DisplayValues) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    wrap.current?.querySelector<HTMLElement>('input:checked')?.focus();
    const onDown = (e: MouseEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  return (
    <div
      className="disp-wrap desktop-only"
      ref={wrap}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && open) {
          e.stopPropagation();
          setOpen(false);
          trigger.current?.focus();
        }
      }}
      onBlur={(e) => {
        if (open && e.relatedTarget && !wrap.current?.contains(e.relatedTarget as Node)) setOpen(false);
      }}
    >
      <button
        ref={trigger}
        type="button"
        className="icon-btn"
        aria-label="Display settings"
        aria-expanded={open}
        aria-controls="display-popover"
        title="Display settings"
        onClick={() => setOpen((o) => !o)}
      >
        <Icon name="sliders" />
      </button>
      {open && (
        <div className="disp-pop" id="display-popover" role="group" aria-label="Display settings">
          <DisplayGroups {...props} prefix="dp" />
          <p className="disp-note">Saved on this device only.</p>
        </div>
      )}
    </div>
  );
}
