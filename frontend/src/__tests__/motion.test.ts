import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { applyMotion, exitDelay, flip, flipItems, newFlipMemory, level, play, readMotion, storeMotion, MOTION_KEY } from '../motion';
import boot from '../../public/theme-init.js?raw';

// The suite runs in Node: stub the few browser globals motion.ts touches.
function stubBrowser(stored: Record<string, string> = {}, osReduces = true) {
  const store = new Map(Object.entries(stored));
  const attrs = new Map<string, string>();
  const root = {
    getAttribute: (k: string) => attrs.get(k) ?? null,
    setAttribute: (k: string, v: string) => void attrs.set(k, v),
    removeAttribute: (k: string) => void attrs.delete(k),
  };
  vi.stubGlobal('document', { documentElement: root, querySelector: () => null });
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  });
  // The OS asks for reduced motion; the setting must ignore it.
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: osReduces && q.includes('reduce') }));
  return { store, attrs };
}

const animated = () => {
  const animate = vi.fn(() => ({ finished: Promise.resolve(), id: '' }));
  return { animate, el: { animate } as unknown as Element };
};

afterEach(() => vi.unstubAllGlobals());

describe('motion level (ROM-81)', () => {
  it('defaults to Full when nothing is stored, even if the OS asks for reduced motion', () => {
    stubBrowser({}, true);
    expect(readMotion()).toBe('full');
    applyMotion(readMotion());
    expect(level()).toBe('full');
  });

  it('reads the stored value and ignores garbage', () => {
    stubBrowser({ [MOTION_KEY]: 'reduced' });
    expect(readMotion()).toBe('reduced');
    stubBrowser({ [MOTION_KEY]: 'sideways' });
    expect(readMotion()).toBe('full');
  });

  it('persists the choice and applies it at once as <html data-motion>', () => {
    const { store, attrs } = stubBrowser();
    storeMotion('off');
    applyMotion('off');
    expect(store.get(MOTION_KEY)).toBe('off');
    expect(attrs.get('data-motion')).toBe('off');
    expect(level()).toBe('off');
    applyMotion('full');
    expect(attrs.has('data-motion')).toBe(false);
    expect(level()).toBe('full');
  });

  it('exit animations are skipped in Off', () => {
    stubBrowser();
    expect(exitDelay()).toBe(150);
    applyMotion('off');
    expect(exitDelay()).toBe(0);
  });
});

describe('play', () => {
  beforeEach(() => stubBrowser());

  it('animates in Full', () => {
    const { animate, el } = animated();
    void play(el, [{ opacity: 0, transform: 'scale(.9)' }, { opacity: 1 }], 200);
    expect(animate).toHaveBeenCalledTimes(1);
  });

  it('keeps only opacity in Reduced', () => {
    applyMotion('reduced');
    const { animate, el } = animated();
    void play(el, [{ opacity: 0, transform: 'scale(.9)' }, { opacity: 1, transform: 'none' }], 400);
    const [frames, opts] = animate.mock.calls[0] as unknown as [Keyframe[], KeyframeAnimationOptions];
    expect(frames.every((f) => !('transform' in f))).toBe(true);
    expect(opts.duration).toBe(200);
  });

  it('does nothing in Off, and nothing in Reduced when there is no opacity to play', async () => {
    const { animate, el } = animated();
    applyMotion('off');
    await play(el, [{ opacity: 0 }, { opacity: 1 }], 200);
    applyMotion('reduced');
    await play(el, [{ transform: 'none' }, { transform: 'scale(2)' }], 200);
    expect(animate).not.toHaveBeenCalled();
  });
});

describe('flip', () => {
  it('runs the change but animates nothing in Off', () => {
    stubBrowser();
    applyMotion('off');
    const child = { animate: vi.fn(), getBoundingClientRect: () => ({ left: 0, top: 0, width: 10, height: 10 }) };
    const container = { children: [child], animate: vi.fn(), getAnimations: () => [] } as unknown as HTMLElement;
    const mutate = vi.fn();
    flip(container, mutate);
    expect(mutate).toHaveBeenCalledTimes(1);
    expect(child.animate).not.toHaveBeenCalled();
  });

  it('glides a moved child in Full', () => {
    stubBrowser();
    let left = 0;
    const child = { animate: vi.fn(() => ({ id: '' })), getBoundingClientRect: () => ({ left, top: 0, width: 10, height: 10 }) };
    const container = { children: [child], animate: vi.fn(), getAnimations: () => [] } as unknown as HTMLElement;
    flip(container, () => {
      left = 100;
    });
    expect(child.animate).toHaveBeenCalledTimes(1);
  });
});

describe('flipItems ghosts', () => {
  const card = () => {
    const ghostAnimate = vi.fn(() => ({ finished: Promise.resolve() }));
    const ghost = { style: {} as Record<string, string>, setAttribute: vi.fn(), removeAttribute: vi.fn(), querySelectorAll: () => [], remove: vi.fn(), animate: ghostAnimate };
    // Like a node React detached: offsetWidth/offsetHeight are 0, the rect is only valid while attached.
    const node = { offsetWidth: 0, offsetHeight: 0, animate: vi.fn(() => ({ id: '' })), cloneNode: () => ghost, getBoundingClientRect: () => ({ left: 0, top: 0, right: 100, bottom: 130, width: 100, height: 130 }) };
    return { node: node as unknown as HTMLElement, ghost, ghostAnimate };
  };
  const setup = () => {
    stubBrowser();
    const append = vi.fn();
    vi.stubGlobal('document', { documentElement: (document as unknown as { documentElement: unknown }).documentElement, body: { appendChild: append } });
    vi.stubGlobal('window', { innerHeight: 800 });
    const container = { animate: vi.fn(), getAnimations: () => [], scrollLeft: 0, scrollTop: 0, getBoundingClientRect: () => ({ left: 0, top: 0, width: 400, height: 600 }) } as unknown as HTMLElement;
    return { append, container };
  };

  it('draws and animates a ghost for a removed card in Full', () => {
    const { append, container } = setup();
    const a = card();
    const b = card();
    const mem = newFlipMemory();
    flipItems(container, new Map([['a', a.node], ['b', b.node]]), mem);
    flipItems(container, new Map([['a', a.node]]), mem);
    expect(append).toHaveBeenCalledWith(b.ghost);
    expect(b.ghostAnimate).toHaveBeenCalledTimes(1);
    expect(b.ghost.style).toMatchObject({ width: '100px', height: '130px' });
  });

  it('draws no ghost in Off', () => {
    const { append, container } = setup();
    applyMotion('off');
    const a = card();
    const b = card();
    const mem = newFlipMemory();
    flipItems(container, new Map([['a', a.node], ['b', b.node]]), mem);
    flipItems(container, new Map([['a', a.node]]), mem);
    expect(append).not.toHaveBeenCalled();
    expect(b.ghostAnimate).not.toHaveBeenCalled();
  });
});

describe('boot script and stylesheets', () => {
  const run = (stored: Record<string, string>, osReduces: boolean) => {
    const { attrs } = stubBrowser(stored, osReduces);
    new Function(boot)();
    return attrs.get('data-motion') ?? null;
  };

  it('applies a stored Reduced or Off level before first paint', () => {
    expect(run({ [MOTION_KEY]: 'reduced' }, false)).toBe('reduced');
    expect(run({ [MOTION_KEY]: 'off' }, false)).toBe('off');
  });

  it('leaves Full alone and does not follow the OS preference', () => {
    expect(run({}, true)).toBeNull();
    expect(run({ [MOTION_KEY]: 'full' }, true)).toBeNull();
  });

  it('no stylesheet reacts to the OS reduced-motion preference any more', async () => {
    // Vite returns an empty string for raw CSS imports under Vitest, so read the files with Node (no @types/node here).
    const nodeFs = 'node:fs';
    const { readdirSync, readFileSync } = (await import(/* @vite-ignore */ nodeFs)) as {
      readdirSync: (d: string) => string[];
      readFileSync: (p: string, enc: string) => string;
    };
    const dir = 'src';
    const sheets = readdirSync(dir).filter((f) => f.endsWith('.css'));
    expect(sheets).toContain('theme.css');
    for (const f of sheets) expect(readFileSync(`${dir}/${f}`, 'utf8'), f).not.toContain('prefers-reduced-motion');
    expect(readFileSync(`${dir}/theme.css`, 'utf8')).toContain(':root[data-motion="off"]');
  });
});
