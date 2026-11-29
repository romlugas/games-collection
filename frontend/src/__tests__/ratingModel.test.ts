import { describe, expect, it } from 'vitest';
import { clampRating, ratingFillPercent, ratingFromFraction, ratingToStars } from '../ratingModel';

describe('rating <-> half stars', () => {
  it('maps 1-10 to half stars', () => {
    expect(ratingToStars(1)).toBe(0.5);
    expect(ratingToStars(7)).toBe(3.5);
    expect(ratingToStars(10)).toBe(5);
  });

  it('fills 10 percent per point', () => {
    expect(ratingFillPercent(null)).toBe(0);
    expect(ratingFillPercent(5)).toBe(50);
    expect(ratingFillPercent(10)).toBe(100);
  });

  it('clamps to 1-10', () => {
    expect(clampRating(0)).toBe(1);
    expect(clampRating(11)).toBe(10);
    expect(clampRating(6.4)).toBe(6);
  });

  it('picks a half star from a click position', () => {
    expect(ratingFromFraction(0)).toBe(1);
    expect(ratingFromFraction(0.05)).toBe(1);
    expect(ratingFromFraction(0.11)).toBe(2);
    expect(ratingFromFraction(0.5)).toBe(5);
    expect(ratingFromFraction(1)).toBe(10);
    expect(ratingFromFraction(1.4)).toBe(10);
  });
});
