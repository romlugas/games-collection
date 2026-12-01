import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OCR_HEALTH_TTL_MS, OCR_UNHEALTHY_TTL_MS, OcrClient } from '../src/ocr.js';

describe('OcrClient health cache', () => {
  let up: boolean;
  let calls: number;
  const fetchFn = (async () => {
    calls++;
    if (!up) throw new Error('down');
    return new Response('{}', { status: 200 });
  }) as unknown as typeof fetch;

  beforeEach(() => {
    vi.useFakeTimers();
    up = false;
    calls = 0;
  });
  afterEach(() => vi.useRealTimers());

  it('re-probes a negative result after the short TTL', async () => {
    const c = new OcrClient({ url: 'http://ocr', fetchFn });
    expect(await c.isHealthy()).toBe(false);
    up = true;
    vi.advanceTimersByTime(OCR_UNHEALTHY_TTL_MS - 1);
    expect(await c.isHealthy()).toBe(false);
    expect(calls).toBe(1);
    vi.advanceTimersByTime(1);
    expect(await c.isHealthy()).toBe(true);
    expect(calls).toBe(2);
  });

  it('still caches a positive result for the long TTL', async () => {
    up = true;
    const c = new OcrClient({ url: 'http://ocr', fetchFn });
    expect(await c.isHealthy()).toBe(true);
    vi.advanceTimersByTime(OCR_HEALTH_TTL_MS - 1);
    expect(await c.isHealthy()).toBe(true);
    expect(calls).toBe(1);
    vi.advanceTimersByTime(1);
    await c.isHealthy();
    expect(calls).toBe(2);
  });

  it('shares one probe between concurrent callers', async () => {
    const c = new OcrClient({ url: 'http://ocr', fetchFn });
    await Promise.all([c.isHealthy(), c.isHealthy(), c.isHealthy()]);
    expect(calls).toBe(1);
  });
});
