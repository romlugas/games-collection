// Measures a stored logo once per URL on a canvas (same origin: /covers/…). Every pick gets a new file name,
// so a URL's result never goes stale.
import { useEffect, useState } from 'react';
import { analyseLogoPixels, cropBox, type Box, type PlateTone } from './logoModel';

export interface LogoInfo {
  plate: PlateTone;
  /** Crop to the visible pixels, in natural image pixels. Null: draw the whole image (plain contain). */
  crop: Box | null;
  width: number;
  height: number;
}

/** `failed`: the image itself could not be loaded. */
export type LogoState = LogoInfo | 'failed' | undefined;

const SAMPLE = 180;
const known = new Map<string, LogoInfo>();
const running = new Map<string, Promise<LogoInfo | 'failed'>>();

function measure(img: HTMLImageElement): LogoInfo {
  const width = img.naturalWidth;
  const height = img.naturalHeight;
  const plain: LogoInfo = { plate: 'light', crop: null, width, height };
  try {
    const scale = Math.min(1, SAMPLE / Math.max(width, height, 1));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx || !width || !height) return plain;
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const { plate, box } = analyseLogoPixels(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height);
    return { plate, crop: box ? cropBox(box, canvas, { width, height }) : null, width, height };
  } catch {
    return plain; // light plate, uncropped
  }
}

function load(url: string): Promise<LogoInfo | 'failed'> {
  let p = running.get(url);
  if (!p) {
    p = new Promise<LogoInfo | 'failed'>((resolve) => {
      const img = new Image();
      img.onload = () => {
        const info = measure(img);
        known.set(url, info);
        resolve(info);
      };
      img.onerror = () => resolve('failed');
      img.src = url;
    }).finally(() => running.delete(url)); // a failed load is tried again the next time
    running.set(url, p);
  }
  return p;
}

export function useLogoInfo(url: string): LogoState {
  const [state, setState] = useState<{ url: string; info: LogoState }>(() => ({ url, info: known.get(url) }));
  useEffect(() => {
    const cached = known.get(url);
    if (cached) {
      setState({ url, info: cached });
      return;
    }
    let live = true;
    void load(url).then((info) => live && setState({ url, info }));
    return () => {
      live = false;
    };
  }, [url]);
  return state.url === url ? state.info : known.get(url);
}
