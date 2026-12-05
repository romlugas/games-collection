// ADR-19 console logos. IGDB logos are square PNGs with wide transparent margins, in dark, coloured or white ink.
// One pass over the pixels gives both the neutral plate to put the logo on and the box to crop it to.

export type PlateTone = 'light' | 'dark';

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PixelAnalysis {
  plate: PlateTone;
  /** Bounding box of the visible pixels, in the analysed pixels. Null when nothing is visible. */
  box: Box | null;
}

/** Pixels with less alpha than this (of 255) count as transparent. */
export const ALPHA_VISIBLE = 16;
/** Above this average lightness the logo is white or very light and needs the dark plate (design README). */
export const LIGHT_INK = 0.6;

/** `data` is RGBA, row by row, as in ImageData. Lightness is perceived (luma), weighted by alpha. */
export function analyseLogoPixels(data: ArrayLike<number>, width: number, height: number): PixelAnalysis {
  let minX = width, minY = height, maxX = -1, maxY = -1, light = 0, weight = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const alpha = data[i + 3];
      if (alpha < ALPHA_VISIBLE) continue;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      light += ((0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]) / 255) * alpha;
      weight += alpha;
    }
  }
  if (weight === 0) return { plate: 'light', box: null };
  return {
    plate: light / weight > LIGHT_INK ? 'dark' : 'light',
    box: { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 },
  };
}

/**
 * The box found on a scaled-down copy, in the image's own pixels, with one analysed pixel of slack on each
 * side so that scaling never clips an edge. Clamped to the image.
 */
export function cropBox(box: Box, analysed: { width: number; height: number }, natural: { width: number; height: number }): Box {
  const sx = natural.width / analysed.width;
  const sy = natural.height / analysed.height;
  const x = Math.max(0, (box.x - 1) * sx);
  const y = Math.max(0, (box.y - 1) * sy);
  const right = Math.min(natural.width, (box.x + box.width + 1) * sx);
  const bottom = Math.min(natural.height, (box.y + box.height + 1) * sy);
  return { x, y, width: right - x, height: bottom - y };
}
