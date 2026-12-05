import { describe, expect, it } from 'vitest';
import { analyseLogoPixels, cropBox } from '../logoModel';

/** A transparent w×h image with one opaque rectangle of the given colour. */
function image(w: number, h: number, rect: { x: number; y: number; w: number; h: number } | null, rgb: [number, number, number], alpha = 255) {
  const data = new Uint8ClampedArray(w * h * 4);
  if (rect)
    for (let y = rect.y; y < rect.y + rect.h; y++)
      for (let x = rect.x; x < rect.x + rect.w; x++) data.set([...rgb, alpha], (y * w + x) * 4);
  return data;
}

describe('console logo pixels (ADR-19)', () => {
  it('finds the box of the visible pixels inside wide transparent margins', () => {
    expect(analyseLogoPixels(image(100, 100, { x: 10, y: 40, w: 80, h: 20 }, [0, 0, 0]), 100, 100).box).toEqual({ x: 10, y: 40, width: 80, height: 20 });
  });

  it('puts dark and coloured ink on the light plate, white ink on the dark plate', () => {
    const plate = (rgb: [number, number, number]) => analyseLogoPixels(image(10, 10, { x: 2, y: 2, w: 4, h: 4 }, rgb), 10, 10).plate;
    expect(plate([17, 18, 22])).toBe('light');
    expect(plate([228, 0, 43])).toBe('light');
    expect(plate([45, 42, 143])).toBe('light');
    expect(plate([255, 255, 255])).toBe('dark');
    expect(plate([220, 224, 230])).toBe('dark');
  });

  it('ignores almost transparent pixels and falls back when nothing is visible', () => {
    expect(analyseLogoPixels(image(10, 10, null, [0, 0, 0]), 10, 10)).toEqual({ plate: 'light', box: null });
    expect(analyseLogoPixels(image(10, 10, { x: 0, y: 0, w: 10, h: 10 }, [255, 255, 255], 8), 10, 10).box).toBeNull();
  });

  it('maps the box back to the natural size with one pixel of slack, clamped to the image', () => {
    const sample = { width: 180, height: 180 };
    const natural = { width: 720, height: 720 };
    expect(cropBox({ x: 20, y: 70, width: 140, height: 40 }, sample, natural)).toEqual({ x: 76, y: 276, width: 568, height: 168 });
    expect(cropBox({ x: 0, y: 0, width: 180, height: 180 }, sample, natural)).toEqual({ x: 0, y: 0, width: 720, height: 720 });
  });
});
