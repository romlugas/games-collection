/** Ratings are stored 1-10; each point is half a star. */
export const clampRating = (v: number): number => Math.min(10, Math.max(1, Math.round(v)));

export const ratingToStars = (rating: number): number => rating / 2;

/** Width of the filled star overlay, as a percentage of five stars. */
export const ratingFillPercent = (rating: number | null): number => (rating == null ? 0 : clampRating(rating) * 10);

/** Rating picked by clicking at `fraction` (0..1) of the star row; each half star is one point. */
export function ratingFromFraction(fraction: number): number {
  return clampRating(Math.ceil(fraction * 10));
}
