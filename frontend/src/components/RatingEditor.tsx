import { StarRow } from './Stars';
import { Icon } from '../icons';
import { useRef } from 'react';
import { usePlayOnChange } from '../useMotion';
import { clampRating, ratingFillPercent, ratingFromFraction } from '../ratingModel';

/**
 * Inline rating editor. The rating is stored 1-10 and shown as 5 stars with halves.
 * Mouse: click a star half. Keyboard: arrow keys change it by one half star (focus the stars).
 * The − / + stepper and "Clear" give the same control without a pointer or fine motor precision.
 */
export function RatingEditor({
  value,
  onChange,
  disabled = false,
}: {
  value: number | null;
  onChange: (v: number | null) => void;
  disabled?: boolean;
}) {
  const stars = useRef<HTMLSpanElement>(null);
  const fg = useRef<HTMLSpanElement>(null);
  usePlayOnChange(fg, value, [{ opacity: 0, transform: 'scale(.8)' }, { opacity: 1, transform: 'none' }], 180);
  const set = (v: number) => onChange(clampRating(v));

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (disabled) return;
    const cur = value ?? 0;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') set(cur + 1);
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') set(cur - 1);
    else if (e.key === 'Home') set(1);
    else if (e.key === 'End') set(10);
    else if (e.key === 'Delete' || e.key === 'Backspace') onChange(null);
    else return;
    e.preventDefault();
  };

  const onClick = (e: React.MouseEvent) => {
    if (disabled || !stars.current) return;
    const box = stars.current.getBoundingClientRect();
    if (box.width === 0) return;
    set(ratingFromFraction((e.clientX - box.left) / box.width));
  };

  return (
    <div className="rating-edit">
      <span
        ref={stars}
        className="rstars rstars-lg rating-stars"
        role="slider"
        tabIndex={disabled ? -1 : 0}
        aria-label="Your rating"
        aria-valuemin={1}
        aria-valuemax={10}
        aria-valuenow={value ?? undefined}
        aria-valuetext={value == null ? 'Not rated' : `${value} out of 10`}
        aria-disabled={disabled || undefined}
        onKeyDown={onKeyDown}
        onClick={onClick}
      >
        <span className="rstars-bg" aria-hidden="true"><StarRow /></span>
        <span ref={fg} className="rstars-fg" aria-hidden="true" style={{ width: `${ratingFillPercent(value)}%` }}><StarRow /></span>
      </span>
      <span className="rating-num rating-value">{value == null ? 'Not rated' : `${value}/10`}</span>
      <span className="stepper" role="group" aria-label="Adjust rating">
        <button
          type="button"
          className="icon-btn"
          aria-label="Lower rating by half a star"
          disabled={disabled || value == null || value <= 1}
          onClick={() => set((value ?? 1) - 1)}
        >
          <Icon name="minus" className="icon-sm" />
        </button>
        <button
          type="button"
          className="icon-btn"
          aria-label="Raise rating by half a star"
          disabled={disabled || (value ?? 0) >= 10}
          onClick={() => set((value ?? 0) + 1)}
        >
          <Icon name="plus" className="icon-sm" />
        </button>
      </span>
      {value != null && (
        <button type="button" className="btn btn-ghost btn-sm" disabled={disabled} onClick={() => onChange(null)}>
          Clear
        </button>
      )}
    </div>
  );
}
