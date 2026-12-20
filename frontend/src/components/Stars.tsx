import { PrismeIcon } from '@shradsoft/ui';
import { useState } from 'react';
import { ratingFillPercent, ratingToStars } from '../ratingModel';

// Five equal-width cells keep the ten half-star hit areas aligned with the fill.
export function StarRow() {
  return (
    <span className="star-row" aria-hidden="true">
      {[1, 2, 3, 4, 5].map(i => <PrismeIcon key={i} name="rating" />)}
    </span>
  );
}

/** Read-only 5-star display of a 1–10 rating (each point = half a star). */
export function Stars({ rating, size = 'md' }: { rating: number | null; size?: 'sm' | 'md' }) {
  if (rating == null) return <span className="stars-none">Not rated</span>;
  return (
    <span className={`stars stars-${size}`} role="img" aria-label={`Rated ${ratingToStars(rating)} out of 5`}>
      <span className="stars-bg"><StarRow /></span>
      <span className="stars-fg" style={{ width: `${ratingFillPercent(rating)}%` }}>
        <StarRow />
      </span>
    </span>
  );
}

/** Interactive star picker: 5 stars, each split into two clickable halves (values 1–10). */
export function StarInput({
  value,
  onChange,
  allowClear = true,
}: {
  value: number | null;
  onChange: (v: number | null) => void;
  allowClear?: boolean;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const shown = hover ?? value ?? 0;
  return (
    <div className="star-input">
      <div className="star-input-stars" onMouseLeave={() => setHover(null)}>
        {Array.from({ length: 5 }, (_, i) => {
          const full = (i + 1) * 2;
          const fill = shown >= full ? 'full' : shown === full - 1 ? 'half' : 'empty';
          return (
            <span key={i} className={`star-input-star ${fill}`}>
              <PrismeIcon name="rating" />
              {fill === 'half' && <span className="star-half"><PrismeIcon name="rating" /></span>}
              <button
                type="button"
                className="half left"
                aria-label={`${ratingToStars(full - 1)} stars`}
                onMouseEnter={() => setHover(full - 1)}
                onClick={() => onChange(full - 1)}
              />
              <button
                type="button"
                className="half right"
                aria-label={`${ratingToStars(full)} stars`}
                onMouseEnter={() => setHover(full)}
                onClick={() => onChange(full)}
              />
            </span>
          );
        })}
      </div>
      <span className="star-input-label">{value == null ? 'Not rated' : `${value}/10`}</span>
      {allowClear && value != null && (
        <button type="button" className="link-btn" onClick={() => onChange(null)}>
          Clear
        </button>
      )}
    </div>
  );
}
