import type { CollectionView, DetailView } from './useDetailTransition';

const clamp = (x: number) => Math.min(1, Math.max(0, x));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (t: number, k = 0) => 1 - (1 - t) ** 3 * (1 + k * t);
function fade(t: number, start: number, end: number) {
  const u = clamp((t - start) / (end - start));
  return u * u * (3 - 2 * u);
}
const transform = (x: number, y: number, sx = 1, sy = sx) =>
  `translate3d(${x}px,${y}px,0) scale(${sx},${sy})`;

// Keep the outgoing view as an inert backdrop only after React has detached it.
// No copy of the collection, second render, or delay to history and focus changes.
function pin({ node, rect }: CollectionView['list'], layer: HTMLElement) {
  // HardwareArt references its unique gradient IDs from SVG fills.
  node.querySelectorAll('[id]').forEach(el => { if (!el.closest('svg')) el.removeAttribute('id'); });
  Object.assign(node.style, {
    position: 'absolute', top: rect.top + 'px', left: rect.left + 'px', width: rect.width + 'px', margin: '0',
  });
  layer.append(node);
}

export function unfoldDetail(
  { kind, list, source, art, playing }: CollectionView, { panel, bar, poster }: DetailView, opening: boolean, onFinish: () => void,
) {
  const outgoing = opening ? [list] : [panel, bar];
  if (outgoing.some(view => view.node.isConnected)) return;
  const hardware = kind === 'console';
  const desktop = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  const original = art?.node ?? source.node;
  const hero = panel.node.querySelector<HTMLElement>(hardware ? '.console-hero' : '.game-hero');
  if (!hero) return;
  const layer = document.createElement('div');
  layer.className = 'game-transition';
  layer.inert = true;
  layer.setAttribute('aria-hidden', 'true');
  layer.style.zIndex = opening ? '1' : '3';
  outgoing.forEach(view => pin(view, layer));
  const from = source.rect, to = poster.rect, box = panel.rect;
  const main = document.getElementById('main')!;
  main.dataset.unfold = opening ? 'open' : 'back';
  document.body.append(layer);
  const banner = hero.getBoundingClientRect();
  const heading = hero.querySelector(hardware ? ':scope > div:last-child' : '.game-heading');
  const content = panel.node.querySelector(hardware ? '.cdetail-grid' : '.game-content');
  const landscape = hero.querySelector<HTMLElement>('.game-landscape');
  const artWidth = landscape?.getBoundingClientRect().width || banner.width;
  const duration = opening ? 450 : 333;
  let artwork: HTMLElement | SVGSVGElement | undefined;
  const animations: Animation[] = [];
  const scrollY = window.scrollY;
  let done = false;
  function finish() {
    if (done) return;
    done = true;
    window.removeEventListener('resize', finish);
    window.removeEventListener('scroll', onScroll);
    animations.forEach(a => a.cancel());
    layer.remove();
    artwork?.remove();
    original.classList.remove('unfold-hidden');
    poster.node.classList.remove('unfold-hidden');
    delete main.dataset.unfold;
    onFinish();
  }
  function onScroll() {
    if (window.scrollY !== scrollY) finish();
  }

  // Sample the overlapping curves once. No layout reads or JS work per displayed frame.
  const steps = Array.from({ length: 31 }, (_, i) => {
    const p = i / 30;
    const open = clamp((p - .025) / .92);
    const w = ease(open, 2.25), h = ease(open, 1.7);
    const sx = mix(from.width / box.width, 1, w);
    const sy = mix(from.height / box.height, 1, h);
    const settle = hardware ? fade(p, .22, .76) : fade(p, .23, .74);
    const height = mix(from.height, Math.min(innerHeight - box.top, box.height), h);
    const bannerScale = mix(height / banner.height, 1, settle);
    return { p, w, h, sx, sy, bannerScale, settle };
  });
  function animate(node: Element | null, frame: (step: typeof steps[number]) => Keyframe) {
    if (!node) return;
    const animation = node.animate(steps.map(frame), {
      duration, direction: opening ? 'normal' : 'reverse', fill: 'both',
    });
    animation.id = 'gc-' + kind;
    animations.push(animation);
  }
  function sharedPoster() {
    artwork = poster.node.cloneNode(true) as typeof poster.node;
    artwork.classList.remove('cover-in');
    artwork.classList.add(hardware ? 'console-flying-art' : 'game-flying-cover');
    artwork.setAttribute('aria-hidden', 'true');
    if (artwork instanceof HTMLImageElement) artwork.loading = 'eager';
    if (hardware) {
      artwork.style.setProperty('--h', getComputedStyle(poster.node).getPropertyValue('--h'));
      artwork.classList.remove('hardware-art');
      // Reuse the gradients in the still-mounted original.
      artwork.querySelector('defs')?.remove();
    }
    Object.assign(artwork.style, { width: to.width + 'px', height: to.height + 'px' });
    document.body.append(artwork);
    const start = art?.rect ?? from;
    const viewBox = art?.node instanceof SVGSVGElement ? art.node.viewBox.baseVal : undefined;
    const fit = (rect: DOMRect) => viewBox ? Math.min(rect.width / viewBox.width, rect.height / viewBox.height) : rect.width;
    const scale = fit(start) / fit(to);
    animate(artwork, ({ p }) => {
      const u = ease(p, 1.85), v = ease(p, 1.05);
      if (hardware) {
        return { transform: transform(
          mix(start.left + (start.width - to.width) / 2, to.left, u),
          mix(start.top + (start.height - to.height) / 2, to.top, v),
          mix(scale, 1, u) + .085 * Math.sin(Math.PI * u),
        ) };
      }
      return {
        transform: transform(mix(from.left, to.left, u), mix(from.top, to.top, v),
          mix(scale, 1, u) + .05 * Math.sin(Math.PI * u)),
      };
    });
    // Both originals stay invisible for the whole flight. No animation layers needed.
    poster.node.classList.add('unfold-hidden');
    original.classList.add('unfold-hidden');
    if (!hardware) animate(source.node.parentElement?.querySelector(':scope > .status') ?? null, ({ p }) => ({ opacity: 1 - fade(p, 0, .1) }));
  }

  function unfoldTouchConsole() {
    animate(panel.node, ({ p, w, h }) => {
      const inset = [(from.top - box.top) * (1 - h), (box.right - from.right) * (1 - w),
        (box.bottom - from.bottom) * (1 - h), (from.left - box.left) * (1 - w)];
      return { opacity: fade(p, 0, .12), clipPath: 'inset(' + inset.join('px ') + 'px round 18px)' };
    });
    animate(hero, ({ h, settle, bannerScale }) => ({
      transform: transform(0, (from.top - box.top) * (1 - h) * (1 - settle), 1, bannerScale),
    }));
    animate(heading, ({ p, bannerScale }) => ({
      opacity: fade(p, .44, .87),
      transform: transform(0, (banner.height * (1 - bannerScale) / 2 + 18 * (1 - ease(clamp((p - .43) / .5)))) / bannerScale, 1, 1 / bannerScale),
    }));
    animate(content, ({ p, bannerScale }) => ({
      opacity: fade(p, .52, 1),
      transform: transform(0, banner.height * (bannerScale - 1) + 24 * (1 - ease(clamp((p - .52) / .48)))),
    }));
  }

  // Use the panel's own overflow and radius as the clip. Animating clip-path
  // on a large desktop panel forces Chrome to repaint it on every frame.
  function unfoldPanel() {
    animate(panel.node, ({ p, w, h, sx, sy }) => {
      const move = transform((from.left - box.left) * (1 - w), (from.top - box.top) * (1 - h), sx, sy);
      // The flying artwork covers the start of the reveal. Avoid blending the
      // entire desktop panel every frame just for its first 45 ms.
      if (desktop && !playing) return { transform: move };
      return { transform: move, opacity: fade(p, 0, .1) };
    });
    animate(hero, ({ w, sx, sy, bannerScale }) => ({
      // Keep the diagonal console pattern anchored as the panel widens.
      transform: hardware
        ? transform((box.left - from.left) * (1 - w) / sx, 0, 1 / sx, bannerScale / sy)
        : transform(0, 0, 1, bannerScale / sy),
    }));
    // Counter-scale the artwork and text so the changing panel never stretches them.
    animate(landscape, ({ sx, bannerScale, settle }) => {
      // Keep object-fit on its final box. Cancel both parent scales around the
      // image's focal point, ending at identity before the animations are removed.
      const zoom = Math.max(sx * mix(banner.width / artWidth, 1, settle), bannerScale)
        * (1 + .24 * (1 - settle));
      return { transform: transform(0, 0, zoom / sx, zoom / bannerScale) };
    });
    animate(heading, ({ p, sx, bannerScale }) => {
      const scaleX = hardware ? 1 : 1 / sx;
      return {
        opacity: fade(p, .44, .87),
        transform: transform((scaleX - 1) * (to.right - box.left), 18 * (1 - ease(clamp((p - .43) / .5))), scaleX, 1 / bannerScale),
      };
    });
    animate(content, ({ p, sx, sy, bannerScale }) => ({
      opacity: fade(p, .52, 1),
      transform: transform(0, banner.height * (bannerScale / sy - 1) + 22 * (1 - ease(clamp((p - .52) / .48))), 1 / sx, 1 / sy),
    }));
  }

  try {
    if (hardware && !desktop) unfoldTouchConsole();
    else unfoldPanel();
    animate(list.node, ({ p }) => {
      const opacity = 1 - fade(p, 0, .64);
      if (desktop) return { opacity };
      const u = ease(p, hardware ? 1.85 : 0);
      return { transform: transform(0, 4 * u, 1 - .029 * u), opacity };
    });
    animate(bar.node, ({ p }) => ({ opacity: fade(p, .42, .88) }));
    if (playing) {
      // Now Playing has no separate poster to carry over. Reveal it in place in the last 90 ms.
      animate(poster.node, ({ p }) => ({ opacity: fade(p, .8, 1) }));
    } else {
      sharedPoster();
    }
    window.addEventListener('resize', finish);
    window.addEventListener('scroll', onScroll, { passive: true });
    animations[0].finished.then(finish, finish);
  } catch {
    // A browser without full Web Animations support still gets the destination immediately.
    finish();
  }
  return finish;
}
