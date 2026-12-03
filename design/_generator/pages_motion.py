"""Motion design (ROM-75): subtle animations for the grid, dialogs and action feedback,
plus the per-device "Animations: Full / Reduced / Off" setting. Animated, interactive mockup."""
from common import *  # noqa: F401,F403
from common import e
from pages_login import MENU_CSS

# ------------------------------------------------------------------ motion tokens (the proposed production CSS)
TOKENS_CSS = '''
/* ==== Motion tokens (proposed for frontend/src/theme.css) ==== */
:root {
  --dur-fast: 120ms;   /* hover, press, small fades, exits of small things */
  --dur-base: 200ms;   /* toasts, dialogs, badges, cover fade-in */
  --dur-slow: 280ms;   /* side panel, bottom sheet, grid reordering */
  --ease-out: cubic-bezier(.2, .8, .2, 1);   /* things that enter */
  --ease-in: cubic-bezier(.4, 0, 1, 1);      /* things that leave */
  --ease-move: cubic-bezier(.4, 0, .2, 1);   /* things that move on screen */
  --m-move: 1;          /* multiplies every translate / scale distance */
}
:root[data-motion="reduced"] { --m-move: 0; }                 /* fades only: no slide, no scale */
:root[data-motion="off"] { --dur-fast: 0ms; --dur-base: 0ms; --dur-slow: 0ms; --m-move: 0; }
:root[data-motion="off"] *, :root[data-motion="off"] *::before, :root[data-motion="off"] *::after { transition: none !important; animation: none !important; }
'''

PAGE_CSS = '''
[hidden] { display: none !important; }
.sec { display: grid; gap: 14px; }
.sec-h { font-size: 22px; font-weight: 800; display: flex; align-items: center; gap: 10px; }
.sec-h .num { display: inline-grid; place-items: center; width: 30px; height: 30px; border-radius: 50%; background: var(--accent-soft); color: var(--accent-text); font-size: 15px; }
.sec-sub { color: var(--text-2); margin-top: 2px; max-width: 90ch; }
.try { font-size: 14px; color: var(--muted); }
.try b { color: var(--text-2); }

/* ---- Preview bar (sticky): the motion level, preview width, slow-motion review aid ---- */
.pv { position: sticky; top: 0; z-index: 70; display: flex; flex-wrap: wrap; gap: 10px 22px; align-items: center; padding: 10px 28px;
  background: color-mix(in srgb, var(--surface) 94%, transparent); border-bottom: 1px solid var(--border); backdrop-filter: blur(8px); }
.pv-group { display: flex; align-items: center; gap: 10px; border: 0; margin: 0; padding: 0; min-width: 0; }
.pv-group > legend, .pv-group > .lbl { float: left; font-size: 13px; font-weight: 700; color: var(--muted); text-transform: uppercase; letter-spacing: .05em; margin-right: 8px; padding: 0; }
.pv .hint { font-size: 14px; color: var(--text-2); min-width: 0; }
.pv .spacer { flex: 1; }
.pv .check { padding: 6px 8px; }
.segmented label { position: relative; }
.os-note { font-size: 13px; color: var(--muted); }

/* ---- Stages: bounded frames the demos play in; "Phone" narrows them to 390 px ---- */
.stage { position: relative; container-type: inline-size; overflow: hidden; border: 1px solid var(--border); border-radius: 16px; background: var(--bg); margin: 0 auto; width: 100%; }
body.pv-phone .stage { max-width: 390px; border-radius: 28px; border: 10px solid #0c0d10; }
.stage-top { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; padding: 12px 16px; background: var(--surface); border-bottom: 1px solid var(--border); }
.stage-top h3 { font-size: 17px; font-weight: 800; margin-right: 6px; }
.stage-top .spacer { flex: 1; }
.stage-body { padding: 18px 18px 24px; }
.stage.tall { height: 560px; display: grid; grid-template-rows: auto 1fr; }
.stage.tall > .stage-body { overflow: auto; min-height: 0; }
@container (max-width: 480px) {
  .stage-top { padding: 10px 12px; }
  .stage-top h3 { width: 100%; }
  .stage-body { padding: 14px 12px 20px; }
  .mo-grid { grid-template-columns: repeat(2, 1fr) !important; gap: 18px 12px !important; }
  .card .quick { display: none; }
  .btn-text-wide { display: none; }
}

/* ---- Grid demo ---- */
.mo-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: 24px 18px; }
.mo-grid .card { will-change: auto; }
.empty-msg { padding: 30px 0; text-align: center; color: var(--muted); }
/* Hover: transform only. The bigger shadow is a pre-painted layer whose opacity changes (no box-shadow animation). */
.lift { position: relative; border-radius: var(--cover-radius); transition: transform var(--dur-fast) var(--ease-out); }
.lift::before { content: ""; position: absolute; inset: 0; border-radius: inherit; box-shadow: var(--pop-shadow); opacity: 0; transition: opacity var(--dur-fast) var(--ease-out); }
.lift .cover { transition: none; }
.card:hover .lift { transform: translateY(calc(-3px * var(--m-move))); }
.card:hover .lift::before { opacity: 1; }
.card:hover .cover, .np-card:hover .cover { transform: none; box-shadow: var(--cover-shadow); }
.card .quick { transition: opacity var(--dur-fast) var(--ease-out); }
/* Press feedback on buttons: a 2% shrink, gone in 120 ms */
.btn, .icon-btn, .chip { transition: transform var(--dur-fast) var(--ease-out), background-color var(--dur-fast); }
.btn:active, .icon-btn:active, .chip:active { transform: scale(calc(1 - .03 * var(--m-move))); }
.cover-skel { background: var(--surface-2) !important; }
.cover-skel > * { visibility: hidden; }

/* New-card highlight ring: a pre-drawn outline that fades out */
.ring { position: absolute; inset: -4px; border-radius: 14px; outline: 3px solid var(--accent); pointer-events: none; opacity: 0; z-index: 4; }

/* ---- Dialog demo ---- */
.dlg-launch { display: flex; flex-wrap: wrap; gap: 10px; }
.backdrop { position: absolute; inset: 0; z-index: 50; background: rgb(5 7 12 / .55); }
.m-dialog { position: absolute; z-index: 51; left: 50%; top: 50%; width: min(560px, calc(100% - 40px)); translate: -50% -50%; background: var(--surface); border: 1px solid var(--border); border-radius: 16px; box-shadow: var(--pop-shadow); overflow: hidden; }
.m-dialog.small { width: min(400px, calc(100% - 40px)); }
.m-dialog .dialog-head { padding: 14px 18px; }
.m-dialog .dialog-head h2 { font-size: 18px; }
.m-dialog .dialog-body { padding: 16px 18px; gap: 14px; }
.m-dialog .dialog-foot { padding: 12px 18px; }
.m-dialog .steps { display: flex; gap: 6px; font-size: 13px; color: var(--muted); font-weight: 600; }
.m-dialog .steps span[aria-current] { color: var(--accent-text); }
.m-tabs { display: flex; padding: 0 12px; border-bottom: 1px solid var(--border); }
.m-tabs [role=tab] { all: unset; box-sizing: border-box; display: inline-flex; align-items: center; gap: 6px; padding: 10px 10px; min-height: 44px; font-weight: 700; font-size: 14.5px; color: var(--muted); border-bottom: 3px solid transparent; margin-bottom: -1px; cursor: pointer; white-space: nowrap; }
.m-tabs [role=tab][aria-selected=true] { color: var(--accent-text); border-bottom-color: var(--accent); }
.m-tabs [role=tab]:focus-visible { outline: 2px solid var(--accent); outline-offset: -4px; border-radius: 6px; }
.tab-ind:empty { display: none; }
.tab-ind { display: inline-grid; place-items: center; min-width: 20px; height: 20px; padding: 0 6px; border-radius: 99px; background: var(--accent); color: var(--on-accent); font-size: 12px; font-weight: 800; }
.tab-ind.busy { min-width: 0; width: 14px; height: 14px; padding: 0; background: none; border-radius: 50%; border: 2px solid var(--surface-3); border-top-color: var(--accent); animation: tspin .9s linear infinite; }
@keyframes tspin { to { transform: rotate(360deg); } }
:root[data-motion="off"] .tab-ind.busy { animation: none; }
.step-pane { display: grid; gap: 12px; min-height: 150px; align-content: start; }
.res { display: grid; grid-template-columns: 46px 1fr auto; gap: 12px; align-items: center; padding: 8px; border-radius: 10px; border: 1px solid var(--border); }
.res .cover { width: 46px; }
.res .cover .cover-title { display: none; }
.res b { display: block; font-size: 15px; }
.res small { color: var(--muted); font-size: 13px; }
.fake-photo { height: 120px; border-radius: 10px; background: repeating-linear-gradient(90deg, hsl(210 40% 45%) 0 14px, hsl(25 60% 50%) 14px 26px, hsl(150 35% 40%) 26px 44px, hsl(350 45% 45%) 44px 58px); }
.bar { height: 6px; border-radius: 3px; background: var(--surface-3); overflow: hidden; }
.bar i { display: block; width: 35%; height: 100%; border-radius: 3px; background: var(--accent); animation: bar-move 1.4s var(--ease-move) infinite; }
@keyframes bar-move { from { transform: translateX(-100%); } to { transform: translateX(300%); } }
:root[data-motion="reduced"] .bar i { animation: bar-pulse 1.6s ease-in-out infinite; width: 100%; }
@keyframes bar-pulse { 50% { opacity: .35; } }
:root[data-motion="off"] .bar i { width: 100%; background: repeating-linear-gradient(135deg, var(--accent) 0 8px, color-mix(in srgb, var(--accent) 55%, transparent) 8px 16px); }
.side { position: absolute; z-index: 51; top: 0; right: 0; bottom: 0; width: min(340px, 86%); background: var(--surface); border-left: 1px solid var(--border); box-shadow: var(--pop-shadow); display: grid; grid-template-rows: auto 1fr auto; }
.side .dialog-head { padding: 14px 18px; }
.side .dialog-body { padding: 14px 18px; overflow: auto; gap: 14px; }
.side .dialog-foot { padding: 12px 18px; }
@container (max-width: 480px) {
  /* Phone: dialogs are full screen and rise 24 px; the filter panel is a bottom sheet */
  .m-dialog:not(.small) { inset: 0; width: auto; translate: none; border-radius: 0; border: 0; display: grid; grid-template-rows: auto 1fr auto; }
  .m-dialog:has(.m-tabs) { grid-template-rows: auto auto 1fr; }
  .m-dialog .tab-pane { display: grid; grid-template-rows: 1fr auto; min-height: 0; }
  .m-tabs { padding: 0 4px; } .m-tabs [role=tab] { flex: 1; justify-content: center; } .m-tabs [role=tab] > .icon { display: none; }
  .side { top: auto; left: 0; width: auto; max-height: 82%; border-left: 0; border-top: 1px solid var(--border); border-radius: 18px 18px 0 0; }
  .side::before { content: ""; justify-self: center; width: 40px; height: 4px; border-radius: 2px; background: var(--border-strong); margin-top: 8px; position: absolute; left: 50%; translate: -50% 0; }
  .dlg-launch .btn { flex: 1 1 140px; }
}

/* ---- Feedback demo ---- */
.fb { display: grid; grid-template-columns: 1fr 300px; gap: 18px; align-items: start; }
.fb-detail { display: grid; gap: 14px; padding: 16px; border: 1px solid var(--border); border-radius: 14px; background: var(--surface); }
.fb-detail h4 { font-size: 16px; font-weight: 800; }
.fb-detail .row { display: grid; gap: 6px; }
.fb-detail .lbl { font-size: 13px; font-weight: 700; color: var(--muted); text-transform: uppercase; letter-spacing: .05em; }
.fb-badge { display: inline-block; min-height: 26px; }
.status-pick { display: flex; flex-wrap: wrap; gap: 6px; }
.status-pick .chip { min-height: 36px; }
.rate { display: flex; align-items: center; gap: 10px; }
.rate-stars { display: inline-flex; gap: 0; }
.rate-stars button { display: inline-grid; place-items: center; width: 40px; height: 40px; padding: 0; border: 0; background: transparent; color: var(--star); cursor: pointer; border-radius: 8px; }
.rate-stars button:hover { background: var(--surface-2); }
.rate-stars .icon { width: 26px; height: 26px; stroke-width: 1.5; fill: none; stroke: var(--star-empty); }
.rate-stars .on .icon { fill: var(--star); stroke: var(--star); }
.rate-num { font-weight: 800; font-variant-numeric: tabular-nums; min-width: 44px; display: inline-block; }
.fb-actions { display: flex; flex-wrap: wrap; gap: 8px; }
@container (max-width: 700px) { .fb { grid-template-columns: 1fr; } }

/* ---- Toasts (scoped to a stage) ---- */
.m-toasts { position: absolute; z-index: 60; left: 50%; bottom: 16px; translate: -50% 0; display: grid; gap: 8px; justify-items: center; width: max-content; max-width: calc(100% - 24px); pointer-events: none; }
.m-toast { pointer-events: auto; display: flex; align-items: center; gap: 12px; padding: 8px 8px 8px 18px; min-height: 48px; background: var(--text); color: var(--bg); border-radius: 999px; box-shadow: var(--pop-shadow); font-size: 15px; }
.m-toast .icon { color: inherit; }
.m-toast button { min-height: 36px; padding: 0 14px; border: 0; border-radius: 999px; background: transparent; color: inherit; font: inherit; font-weight: 700; text-decoration: underline; cursor: pointer; }
.m-toast button:hover { background: color-mix(in srgb, var(--bg) 18%, transparent); }
.m-toast button:focus-visible { outline: 2px solid var(--bg); outline-offset: 1px; }
@container (max-width: 480px) { .m-toasts { bottom: 12px; } .m-toast { font-size: 14px; } }

/* ---- Settings placement frames ---- */
.duo { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; }
.frame-cap { margin-bottom: 8px; font-size: 13px; font-weight: 700; color: var(--muted); letter-spacing: .04em; text-transform: uppercase; }
.set-frame { position: relative; height: 470px; border: 1px solid var(--border); border-radius: 16px; overflow: hidden; background: var(--bg); color: var(--text); }
.set-frame .topbar { position: relative; }
.set-frame .content { padding: 18px; }
.set-frame .grid { grid-template-columns: repeat(4, 1fr); gap: 18px 14px; }
.disp-btn[aria-expanded="true"] { background: var(--surface-2); color: var(--text); }
.pop { position: absolute; z-index: 45; right: 128px; top: 62px; width: 320px; padding: 14px; display: grid; gap: 14px; background: var(--surface); border: 1px solid var(--border); border-radius: 12px; box-shadow: var(--pop-shadow); }
.pop h3 { font-size: 15px; font-weight: 800; }
.setting { display: grid; gap: 8px; border: 0; margin: 0; padding: 0; min-width: 0; }
.setting > legend { font-size: 14px; font-weight: 700; padding: 0; margin-bottom: 8px; }
.setting .segmented { display: grid; grid-template-columns: repeat(3, 1fr); }
.setting .segmented label { justify-content: center; min-height: 36px; padding: 6px 8px; font-size: 14px; }
.setting .desc { font-size: 13px; color: var(--muted); }
.more-panel .setting { padding: 6px 10px 8px; }
.more-panel .setting .segmented label { min-height: 40px; }
.more-menu.more-panel { width: 290px; gap: 2px; }
.app-version { padding: 8px 12px 6px; font-size: 13px; color: var(--muted); }
.focus-demo { outline: 2px solid var(--accent); outline-offset: 1px; }

/* ---- Spec table ---- */
table.spec-t { width: 100%; border-collapse: collapse; font-size: 14px; background: var(--surface); border: 1px solid var(--border); border-radius: 12px; overflow: hidden; }
table.spec-t th, table.spec-t td { text-align: left; padding: 9px 12px; border-bottom: 1px solid var(--border); vertical-align: top; }
table.spec-t th { font-size: 13px; text-transform: uppercase; letter-spacing: .05em; color: var(--text-2); background: var(--surface-2); }
table.spec-t td:nth-child(2), table.spec-t td:nth-child(3) { white-space: nowrap; font-variant-numeric: tabular-nums; }
table.spec-t code { font-size: 13px; }
.tbl-wrap { overflow-x: auto; }
@media (max-width: 1100px) { .duo { grid-template-columns: 1fr; } }
@media (max-width: 760px) { .pv { padding: 10px 14px; } .set-frame.desk { display: none; } }
'''

DEMO_JS = r'''<script>
/* ============================================================================
   Motion mockup engine. Plain JS + the Web Animations API, no library.
   It mirrors what a small frontend helper (e.g. src/motion.ts) would do:
   - level(): 'full' | 'reduced' | 'off' (localStorage, else the OS setting)
   - play(el, keyframes, dur, ease): skips transforms in Reduced, everything in Off
   - flip(container, mutate): FLIP reordering (Full only; Reduced fades instead)
   ========================================================================== */
(function () {
  var KEY = 'gc-mockup-motion';           /* the app would use gc.motion */
  var root = document.documentElement;
  var BASE = { fast: 120, base: 200, slow: 280 };
  var EASE = { out: 'cubic-bezier(.2,.8,.2,1)', in: 'cubic-bezier(.4,0,1,1)', move: 'cubic-bezier(.4,0,.2,1)' };
  var speed = 1;
  var osReduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  function saved() { try { return localStorage.getItem(KEY); } catch (e) { return null; } }
  function level() { return root.getAttribute('data-motion') || 'full'; }
  function D(k) { return BASE[k] * speed; }
  function applyLevel(v, store) {
    if (v === 'full') root.removeAttribute('data-motion'); else root.setAttribute('data-motion', v);
    if (store) { try { localStorage.setItem(KEY, v); } catch (e) {} }
    document.querySelectorAll('input[data-motion-radio]').forEach(function (r) { r.checked = r.value === v; });
    var txt = { full: 'Fades, slides and movement.', reduced: 'Fades only. Nothing slides, scales or moves.', off: 'No animations. Changes happen at once.' }[v];
    document.querySelectorAll('[data-motion-desc]').forEach(function (d) { d.textContent = txt; });
    var os = document.getElementById('os-note');
    if (os) os.hidden = !(osReduce && !saved());
  }
  function applySpeed() {
    var s = root.style;
    s.setProperty('--dur-fast', D('fast') + 'ms'); s.setProperty('--dur-base', D('base') + 'ms'); s.setProperty('--dur-slow', D('slow') + 'ms');
    if (speed === 1) { s.removeProperty('--dur-fast'); s.removeProperty('--dur-base'); s.removeProperty('--dur-slow'); }
  }

  /* play(): opacity always survives in Reduced; transforms are dropped. Off: no animation. */
  function play(el, frames, dur, ease, delay, fill) {
    var lv = level();
    if (!el || lv === 'off' || !el.animate) return Promise.resolve();
    if (lv === 'reduced') {
      frames = frames.map(function (f) { var o = {}; if ('opacity' in f) o.opacity = f.opacity; return o; });
      if (!frames.some(function (f) { return 'opacity' in f; })) return Promise.resolve();
      dur = Math.min(dur, D('base'));
    }
    var a = el.animate(frames, { duration: dur, easing: ease || EASE.out, delay: delay || 0, fill: fill || 'backwards' });
    return a.finished.catch(function () {});
  }
  /* Cancel = jump to the resting state. Called before every new change, so animations never pile up or block. */
  function finishAll(scope) { scope.getAnimations({ subtree: true }).forEach(function (a) { a.cancel(); }); }

  /* FLIP: record positions, change the DOM, then animate each item from its old place. Interruptible. */
  function flip(container, mutate) {
    finishAll(container);
    var items = Array.prototype.slice.call(container.children);
    var first = new Map(items.map(function (el) { return [el, el.getBoundingClientRect()]; }));
    mutate();
    var lv = level();
    Array.prototype.forEach.call(container.children, function (el) {
      if (el.hidden) return;
      var f = first.get(el); if (!f || f.width === 0) return;
      var l = el.getBoundingClientRect();
      var dx = f.left - l.left, dy = f.top - l.top;
      if (!dx && !dy) return;
      if (lv === 'full') el.animate([{ transform: 'translate(' + dx + 'px,' + dy + 'px)' }, { transform: 'none' }], { duration: D('slow'), easing: EASE.move });
      else if (lv === 'reduced') el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: D('base'), easing: EASE.out });
    });
  }
  var enter = { opacity: 0, transform: 'translateY(8px) scale(.98)' };
  function appear(el, delay) { return play(el, [enter, { opacity: 1, transform: 'none' }], D('base') + 40, EASE.out, delay); }
  function leave(el) { return play(el, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.96)' }], D('fast') + 30, EASE.in, 0, 'forwards'); }

  /* ------------------------------------------------------------------ toasts */
  function toast(stage, msg, undo) {
    var box = stage.querySelector('.m-toasts');
    var t = document.createElement('div');
    t.className = 'm-toast'; t.setAttribute('role', 'status');
    t.innerHTML = '<span>' + msg + '</span>' + (undo ? '<button type="button">Undo</button>' : '');
    var close = function () {
      if (!t.isConnected || t.dataset.closing) return; t.dataset.closing = '1';
      play(t, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(8px)' }], D('fast') + 30, EASE.in, 0, 'forwards')
        .then(function () { flip(box, function () { t.remove(); }); });
    };
    if (undo) t.querySelector('button').addEventListener('click', function () { close(); undo(); });
    flip(box, function () { box.appendChild(t); while (box.children.length > 3) box.firstElementChild.remove(); });
    play(t, [{ opacity: 0, transform: 'translateY(12px)' }, { opacity: 1, transform: 'none' }], D('base'), EASE.out);
    setTimeout(close, undo ? 8000 : 4000);
  }

  /* ------------------------------------------------------------------ 1. grid */
  function initGrid() {
    var grid = document.getElementById('g1'); if (!grid) return;
    var cards = Array.prototype.slice.call(grid.children);
    var filterBtns = document.querySelectorAll('[data-g1-filter]');
    var sortSel = document.getElementById('g1-sort');
    var empty = document.getElementById('g1-empty');
    var current = 'all';
    function order() {
      var k = sortSel.value;
      var sorted = cards.slice().sort(function (a, b) {
        if (k === 'rating') return (+b.dataset.rating || 0) - (+a.dataset.rating || 0) || a.dataset.title.localeCompare(b.dataset.title);
        if (k === 'added') return b.dataset.added.localeCompare(a.dataset.added);
        return a.dataset.title.localeCompare(b.dataset.title);
      });
      return sorted;
    }
    function render(filter) {
      var match = function (c) { return filter === 'all' || c.dataset.status === filter; };
      var leaving = cards.filter(function (c) { return !c.hidden && !match(c); });
      var coming = cards.filter(function (c) { return c.hidden && match(c); });
      finishAll(grid);
      /* 1) leaving cards fade out where they are (150 ms), 2) the rest glide into place, 3) newcomers fade in */
      Promise.all(leaving.map(leave)).then(function () {
        flip(grid, function () {
          cards.forEach(function (c) { c.hidden = !match(c); });
          order().forEach(function (c) { grid.appendChild(c); });
        });
        coming.forEach(function (c, i) { appear(c, Math.min(i, 6) * 25); });
        empty.hidden = cards.some(function (c) { return !c.hidden; });
      });
    }
    filterBtns.forEach(function (b) {
      b.addEventListener('click', function () {
        filterBtns.forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
        current = b.getAttribute('data-g1-filter'); render(current);
      });
    });
    sortSel.addEventListener('change', function () { render(current); });
    document.getElementById('g1-reload').addEventListener('click', function () {
      /* Cover appearance: the space is reserved (no layout shift); each cover fades in and rises 8 px when its image is ready.
         Stagger 30 ms, capped at the first 10 visible covers (max 300 ms). */
      finishAll(grid);
      var vis = cards.filter(function (c) { return !c.hidden; });
      vis.forEach(function (c) { c.querySelector('.cover').classList.add('cover-skel'); c.querySelector('.card-body').style.opacity = '0'; });
      setTimeout(function () {
        vis.forEach(function (c, i) {
          var cov = c.querySelector('.cover'), body = c.querySelector('.card-body');
          cov.classList.remove('cover-skel'); body.style.opacity = '';
          var d = Math.min(i, 10) * 30;
          play(cov, [{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], D('base') + 40, EASE.out, d);
          play(body, [{ opacity: 0 }, { opacity: 1 }], D('base'), EASE.out, d + 40);
        });
      }, 500 * Math.min(speed, 2));
    });
  }

  /* ------------------------------------------------------------------ 2. dialogs */
  function initDialogs() {
    var stage = document.getElementById('s2'); if (!stage) return;
    var opener = null, open = null;
    function show(id) {
      var tpl = document.getElementById(id);
      var bd = document.createElement('div'); bd.className = 'backdrop';
      var node = tpl.content.firstElementChild.cloneNode(true);
      stage.appendChild(bd); stage.appendChild(node);
      open = { bd: bd, node: node };
      var narrow = stage.clientWidth <= 480;
      play(bd, [{ opacity: 0 }, { opacity: 1 }], D('base'), EASE.out);
      if (node.classList.contains('side')) {
        play(node, narrow ? [{ transform: 'translateY(100%)' , opacity: 1 }, { transform: 'none', opacity: 1 }] : [{ opacity: 0, transform: 'translateX(32px)' }, { opacity: 1, transform: 'none' }], D('slow'), EASE.out);
        if (narrow && level() === 'reduced') play(node, [{ opacity: 0 }, { opacity: 1 }], D('base'));
      } else if (node.classList.contains('small')) {
        play(node, [{ opacity: 0, transform: 'scale(.96)' }, { opacity: 1, transform: 'none' }], D('base') - 40, EASE.out);
      } else {
        play(node, [{ opacity: 0, transform: narrow ? 'translateY(24px)' : 'translateY(8px) scale(.98)' }, { opacity: 1, transform: 'none' }], narrow ? D('slow') - 20 : D('base') + 20, EASE.out);
      }
      /* Focus moves in at once: the animation never delays typing or keyboard use. */
      var f = node.querySelector('[role=tab][aria-selected=true], [autofocus], input, button.btn-primary, .btn'); if (f) f.focus({ preventScroll: true });
      node.addEventListener('click', function (ev) {
        if (ev.target.closest('[data-close]')) close();
        var nx = ev.target.closest('[data-step]'); if (nx) step(node, +nx.getAttribute('data-step'));
        var tb = ev.target.closest('[data-tab]'); if (tb) tab(node, +tb.getAttribute('data-tab'), true);
        var del = ev.target.closest('[data-confirm-delete]'); if (del) { close(); setTimeout(function () { toast(stage, 'Cyberpunk 2077 deleted.', function () { toast(stage, 'Cyberpunk 2077 restored.'); }); }, 60); }
        var add = ev.target.closest('[data-add]'); if (add) { close(); setTimeout(function () { toast(stage, '<b>' + add.getAttribute('data-add') + '</b> added to your collection.'); }, 60); }
      });
      bd.addEventListener('click', close);
    }
    function close() {
      if (!open) return;
      var o = open; open = null;
      var narrow = stage.clientWidth <= 480;
      var out = o.node.classList.contains('side')
        ? (narrow ? [{ transform: 'none' }, { transform: 'translateY(100%)' }] : [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateX(24px)' }])
        : [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: narrow && !o.node.classList.contains('small') ? 'translateY(16px)' : 'scale(.98)' }];
      if (level() === 'reduced' && narrow && o.node.classList.contains('side')) out = [{ opacity: 1 }, { opacity: 0 }];
      o.node.style.pointerEvents = 'none'; o.bd.style.pointerEvents = 'none';   /* the page behind is usable at once */
      play(o.bd, [{ opacity: 1 }, { opacity: 0 }], D('fast') + 30, EASE.in, 0, 'forwards');
      play(o.node, out, o.node.classList.contains('side') ? D('base') : D('fast') + 30, EASE.in, 0, 'forwards').then(function () { o.node.remove(); o.bd.remove(); });
      if (opener) opener.focus({ preventScroll: true });
    }
    /* ROM-104: tab switch = the step-change token, direction by tab order. The photo pane is only hidden, so its steps go on. */
    function tab(node, n, focusTab) {
      var tabs = node.querySelectorAll('[role=tab]'), panes = node.querySelectorAll('.tab-pane');
      var cur = Array.prototype.findIndex.call(tabs, function (t) { return t.getAttribute('aria-selected') === 'true'; });
      if (n === cur || !tabs[n]) return;
      tabs.forEach(function (t, i) { t.setAttribute('aria-selected', i === n ? 'true' : 'false'); t.tabIndex = i === n ? 0 : -1; });
      panes[cur].hidden = true; panes[n].hidden = false;
      play(panes[n], [{ opacity: 0, transform: 'translateX(' + (n > cur ? 12 : -12) + 'px)' }, { opacity: 1, transform: 'none' }], D('base'), EASE.out);
      if (focusTab) tabs[n].focus({ preventScroll: true });
      ind(node);
    }
    function ind(node) {
      var t0 = node.querySelector('[data-tab="0"]'); if (!t0) return;
      var i = t0.querySelector('.tab-ind'), on = t0.getAttribute('aria-selected') === 'true';
      var cur = node.querySelector('#ta-p0 .step-pane:not([hidden])'), n = Array.prototype.indexOf.call(node.querySelectorAll('#ta-p0 .step-pane'), cur);
      i.className = 'tab-ind' + (!on && n === 1 ? ' busy' : ''); i.textContent = !on && n === 2 ? '3' : '';
    }
    function step(node, n) {
      var panes = node.querySelectorAll('.step-pane'), cur = node.querySelector('.step-pane:not([hidden])');
      var next = panes[n]; if (!next || next === cur) return;
      var fwd = Array.prototype.indexOf.call(panes, next) > Array.prototype.indexOf.call(panes, cur);
      node.querySelectorAll('.steps span').forEach(function (s, i) { if (i === n) s.setAttribute('aria-current', 'step'); else s.removeAttribute('aria-current'); });
      node.querySelectorAll('[data-foot]').forEach(function (f) { f.hidden = +f.getAttribute('data-foot') !== n; });
      cur.hidden = true; next.hidden = false;
      play(next, [{ opacity: 0, transform: 'translateX(' + (fwd ? 12 : -12) + 'px)' }, { opacity: 1, transform: 'none' }], D('base'), EASE.out);
      var h = next.querySelector('h3, p'); if (h && !(next.closest('.tab-pane') || {}).hidden) { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); }
      ind(node);
      if (n === 1) setTimeout(function () { if (node.isConnected && !next.hidden) step(node, 2); }, 1800 * speed);
    }
    stage.querySelectorAll('[data-open]').forEach(function (b) {
      b.addEventListener('click', function () { if (open) return; opener = b; show(b.getAttribute('data-open')); });
    });
    stage.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape') close();
      var t = ev.target.closest && ev.target.closest('[role=tab]'); if (!t || !open) return;
      var all = open.node.querySelectorAll('[role=tab]'), i = Array.prototype.indexOf.call(all, t), k = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: all.length - 1 }[ev.key];
      if (k === undefined) return; ev.preventDefault(); tab(open.node, (k + all.length) % all.length, true);
    });
  }

  /* ------------------------------------------------------------------ 3. action feedback */
  function initFeedback() {
    var stage = document.getElementById('s3'); if (!stage) return;
    var grid = document.getElementById('g3');
    var addBtn = document.getElementById('fb-add'), delBtn = document.getElementById('fb-del');
    var newCard = document.getElementById('g3-new'); newCard.remove(); newCard.hidden = false;
    var delCard = grid.querySelector('[data-title="Celeste"]');
    function sortedInsert(card) {
      var after = Array.prototype.find.call(grid.children, function (c) { return c.dataset.title.localeCompare(card.dataset.title) > 0; });
      grid.insertBefore(card, after || null);
    }
    function addGame() {
      addBtn.disabled = true;
      flip(grid, function () { sortedInsert(newCard); });
      appear(newCard, 60);
      var ring = newCard.querySelector('.ring');
      if (level() !== 'off') ring.animate([{ opacity: 0 }, { opacity: 1, offset: .15 }, { opacity: 1, offset: .6 }, { opacity: 0 }], { duration: 1600 * speed, easing: 'linear' });
      toast(stage, '<b>Hades</b> added to your collection.', function () { removeCard(newCard, function () { addBtn.disabled = false; }); });
    }
    function removeCard(card, done) {
      leave(card).then(function () { flip(grid, function () { card.remove(); }); if (done) done(); });
    }
    function delGame() {
      delBtn.disabled = true;
      removeCard(delCard);
      toast(stage, '<b>Celeste</b> deleted.', function () { flip(grid, function () { sortedInsert(delCard); }); appear(delCard); delBtn.disabled = false; });
    }
    addBtn.addEventListener('click', addGame);
    delBtn.addEventListener('click', delGame);

    /* Status: the badge cross-fades and settles from 92 % (no overshoot) on the detail and on the card. */
    var LABEL = { owned: 'Owned', playing: 'Playing', completed: 'Completed', wishlist: 'Wishlist' };
    var picks = stage.querySelectorAll('[data-set-status]');
    var badges = [document.getElementById('fb-badge'), grid.querySelector('[data-title="Baldur\'s Gate 3"] .status')];
    picks.forEach(function (b) {
      b.addEventListener('click', function () {
        if (b.getAttribute('aria-pressed') === 'true') return;
        picks.forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
        var s = b.getAttribute('data-set-status');
        badges.forEach(function (el) {
          if (!el) return;
          el.className = 'status ' + s; el.textContent = LABEL[s];
          play(el, [{ opacity: 0, transform: 'scale(.92)' }, { opacity: 1, transform: 'none' }], D('base') - 20, EASE.out);
        });
        toast(stage, 'Status changed to <b>' + LABEL[s] + '</b>.');
      });
    });

    /* Rating: stars that become filled scale in from 80 %, 25 ms apart; the number cross-fades. */
    var starBtns = stage.querySelectorAll('.rate-stars button'), num = document.getElementById('fb-num');
    var cur = 3;
    function setRate(n) {
      var prev = cur; cur = n;
      starBtns.forEach(function (sb, i) {
        var on = i < n; sb.classList.toggle('on', on); sb.setAttribute('aria-checked', i + 1 === n ? 'true' : 'false'); sb.tabIndex = i + 1 === n ? 0 : -1;
        if (on && i >= prev) play(sb.querySelector('.icon'), [{ opacity: .4, transform: 'scale(.8)' }, { opacity: 1, transform: 'none' }], D('base') - 20, EASE.out, (i - prev) * 25);
      });
      num.textContent = (n * 2) + '/10';
      play(num, [{ opacity: 0 }, { opacity: 1 }], D('fast'));
    }
    starBtns.forEach(function (sb, i) { sb.addEventListener('click', function () { setRate(i + 1); }); });
    stage.querySelector('.rate-stars').addEventListener('keydown', function (ev) {
      if (ev.key === 'ArrowRight' || ev.key === 'ArrowUp') { ev.preventDefault(); setRate(Math.min(5, cur + 1)); starBtns[cur - 1].focus(); }
      if (ev.key === 'ArrowLeft' || ev.key === 'ArrowDown') { ev.preventDefault(); setRate(Math.max(1, cur - 1)); starBtns[cur - 1].focus(); }
    });
    document.getElementById('fb-toast').addEventListener('click', function () { toast(stage, 'Changes saved.'); });
    document.getElementById('fb-error').addEventListener('click', function () { toast(stage, 'Could not reach the server. Try again.'); });
  }

  function init() {
    var start = saved() || (osReduce ? 'reduced' : 'full');
    applyLevel(start, false);
    document.querySelectorAll('input[data-motion-radio]').forEach(function (r) {
      r.addEventListener('change', function () { if (r.checked) applyLevel(r.value, true); });
    });
    var slow = document.getElementById('pv-slow');
    if (slow) slow.addEventListener('change', function () { speed = slow.checked ? 4 : 1; applySpeed(); });
    document.querySelectorAll('input[name="pv-width"]').forEach(function (r) {
      r.addEventListener('change', function () { document.body.classList.toggle('pv-phone', r.value === 'phone' && r.checked); });
    });
    initGrid(); initDialogs(); initFeedback();
  }
  /* Apply the level before first paint, like the app would (no flash of animation). */
  var s0 = saved(); if (s0 && s0 !== 'full') root.setAttribute('data-motion', s0); else if (!s0 && osReduce) root.setAttribute('data-motion', 'reduced');
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
</script>'''


# ------------------------------------------------------------------ building blocks
def m_card(g, extra=""):
    title, platform, st, rating, rel, _, _, added = g[:8]
    html = card(g)
    html = html.replace('<article class="card">',
                        f'<article class="card" data-title="{e(title)}" data-rating="{rating or 0}" data-added="{added}" data-status="{st}"{extra}>', 1)
    # wrap the cover in a "lift" layer: hover moves this layer (transform) and fades its shadow (opacity)
    i = html.index('<div class="cover')
    j = html.index('<div class="card-body">')
    return html[:i] + '<div class="lift">' + html[i:j].rstrip() + '<span class="ring" aria-hidden="true"></span></div>\n  ' + html[j:]


def motion_seg(name, theme_scope=""):
    opts = "".join(
        f'<input type="radio" name="{name}" id="{name}-{v}" value="{v}" data-motion-radio{" checked" if v == "full" else ""}><label for="{name}-{v}">{lbl}</label>'
        for v, lbl in (("full", "Full"), ("reduced", "Reduced"), ("off", "Off")))
    return f'<div class="segmented">{opts}</div>'


def static_seg(name, options, checked, focus=None):
    out = ""
    for v, lbl in options:
        c = " checked" if v == checked else ""
        f = ' class="focus-demo"' if v == focus else ""
        out += f'<input type="radio" name="{name}" id="{name}-{v}" value="{v}"{c}><label for="{name}-{v}"{f}>{lbl}</label>'
    return f'<div class="segmented">{out}</div>'


THEMES = (("system", "System"), ("light", "Light"), ("dark", "Dark"))
LEVELS = (("full", "Full"), ("reduced", "Reduced"), ("off", "Off"))
LEVEL_DESC = {"full": "Fades, slides and movement.", "reduced": "Fades only. Nothing slides, scales or moves.", "off": "No animations. Changes happen at once."}


def display_settings(key, level="full", theme="system", focus=None, live=False):
    """The 'Display' settings group: Theme + Animations. Used in the desktop popover and the phone More panel."""
    anim = motion_seg(f"mo-{key}") if live else static_seg(f"mo-{key}", LEVELS, level, focus)
    desc = f'<p class="desc" id="mo-{key}-d"{" data-motion-desc" if live else ""}>{LEVEL_DESC[level]}</p>'
    return f'''<fieldset class="setting"><legend>Theme</legend>{static_seg(f"th-{key}", THEMES, theme)}</fieldset>
      <fieldset class="setting" aria-describedby="mo-{key}-d"><legend>Animations</legend>{anim}{desc}</fieldset>'''


def desk_frame(theme, level, key, live=False, focus=None):
    cards = "".join(card(g) for g in COLLECTION[:8])
    top = f'''<header class="topbar">
  <div class="search" role="search">{icon("search")}<input class="input" type="search" placeholder="Search your games…" aria-label="Search games"><kbd aria-hidden="true">/</kbd></div>
  <span class="spacer"></span>
  <button class="icon-btn disp-btn" type="button" aria-label="Display settings" aria-expanded="true" aria-controls="pop-{key}" title="Display settings">{icon("sliders")}</button>
  <a class="btn btn-primary" href="add-game.html">{icon("plus")}Add game</a>
</header>'''
    pop = f'''<div class="pop" id="pop-{key}" role="group" aria-label="Display settings"><h3>Display</h3>{display_settings(key, level, focus=focus, live=live)}
    <p class="desc" style="font-size:13px;color:var(--muted)">Saved on this device only.</p></div>'''
    return f'''<div class="set-frame desk theme-{theme}" role="group" aria-label="Desktop, {theme} theme, Display settings open">{top}{pop}
  <div class="content"><div class="page-head"><div><h1>Collection</h1><p class="sub">126 games</p></div></div><section class="grid">{cards}</section></div></div>'''


def phone_settings(caption, theme, level, key, signout=True):
    so = f'<button type="button">{icon("logout")}Sign out</button>' if signout else ""
    panel = f'''<div class="more-menu more-panel" id="more-{key}" style="top:calc(100% + 6px)">
      {display_settings(key, level)}
      {so}<hr><p class="app-version">Games Collection v0.4.0</p></div>'''
    cards = "".join(card(g) for g in COLLECTION[:6])
    inner = f'''<div class="scroll"><header class="topbar"><div class="search" role="search">{icon("search")}<input class="input" type="search" placeholder="Search your games…" aria-label="Search games"></div>
    <div class="more-wrap"><button class="icon-btn more-btn" type="button" aria-label="More" aria-expanded="true" aria-controls="more-{key}">{icon("more")}</button>{panel}</div></header>
    <div class="content"><div class="page-head"><div><h1>Collection</h1><p class="sub">126 games</p></div></div><section class="grid">{cards}</section></div></div>'''
    return phone_frame(caption, inner, theme=theme)


SPEC_ROWS = [
    # (what, duration, easing, Full, Reduced, Off)
    ("Card hover (desktop)", "120 ms", "out", "Cover lifts 3 px; a pre-drawn shadow layer fades in; quick-action button fades in", "Shadow and button fade, no lift", "Instant"),
    ("Button / chip press", "120 ms", "out", "Scale to 97 % while pressed", "None", "None"),
    ("Cover appears (image ready)", "240 ms", "out", "Fade in + rise 8 px; space is reserved, no layout shift. Stagger 30 ms, first 10 visible covers only (≤ 300 ms)", "Fade only", "Instant"),
    ("Filter / sort / search change", "150 + 280 ms", "in, move", "Leaving cards fade + shrink to 96 % (150 ms), the others glide to their new place (FLIP, 280 ms), new ones fade in", "Leaving cards fade; moved and new cards fade in (200 ms)", "Instant"),
    ("Filter bar menus (Status / Platform / Genre) and sort menu, desktop (ROM-112)", "120 ms / 120 ms", "out / in", "Menu fades in and rises 4 px under its trigger; closes with a fade; the trigger chevron turns 180°. Same token for the sort menu", "Fade only", "Instant"),
    ("Dialog open (Add a game, Edit)", "220 ms", "out", "Backdrop fades; dialog fades in, rises 8 px from 98 %. Phone (full screen): rises 24 px, 260 ms", "Fade only", "Instant"),
    ("Dialog close", "150 ms", "in", "Fade + 98 % (phone: drop 16 px). The page behind is usable at once", "Fade only", "Instant"),
    ("Confirmation (Delete)", "160 ms / 150 ms", "out / in", "Fade + scale from 96 %", "Fade only", "Instant"),
    ("Side panel (desktop) / filter sheet (phone)", "280 ms / 200 ms", "out / in", "Panel slides 32 px from the right + fades. Phone: sheet slides up from the bottom edge", "Fade only", "Instant"),
    ("Step change inside a dialog (photo import) and tab switch in “Add a game” (ROM-104)", "200 ms", "out", "New step / panel fades in, slides 12 px (forward or to a tab on the right: from the right; back or to a tab on the left: from the left)", "Fade only", "Instant"),
    ("Toast in / out", "200 ms / 150 ms", "out / in", "Rises 12 px + fades in; leaves by fading and dropping 8 px; other toasts glide (FLIP)", "Fade only", "Instant"),
    ("Game added", "240 ms + ring 1.6 s", "out", "New card fades/scales in at its sorted place, neighbours glide; accent ring fades out; toast", "Card and ring fade", "Card appears, no ring; toast still shown"),
    ("Game deleted / Done (Now playing)", "150 + 280 ms", "in, move", "Card fades + shrinks to 96 %, neighbours close the gap (FLIP); Undo toast", "Card fades; neighbours fade in place", "Instant; Undo toast still shown"),
    ("Status change", "180 ms", "out", "Badge cross-fades and settles from 92 % (no overshoot), on the detail and the card", "Fade only", "Instant"),
    ("Rating stars", "180 ms", "out", "Newly filled stars scale in from 80 %, 25 ms apart; number fades", "Fade only", "Instant"),
    ("Loading: skeleton / spinner / photo progress", "1.4 s loop", "linear", "Shimmer, spinner, sliding bar (unchanged)", "No shimmer; spinner slowed to 2.4 s; bar pulses", "Static: plain skeleton, static ring + “Loading…”, striped bar + elapsed time"),
]


def spec_table():
    rows = "".join(f"<tr><td><b>{w}</b></td><td>{d}</td><td><code>{ez}</code></td><td>{f}</td><td>{r}</td><td>{o}</td></tr>" for w, d, ez, f, r, o in SPEC_ROWS)
    return f'''<div class="tbl-wrap"><table class="spec-t"><thead><tr><th>What</th><th>Duration</th><th>Easing</th><th>Full (default)</th><th>Reduced</th><th>Off</th></tr></thead>
  <tbody>{rows}</tbody></table></div>'''


# ------------------------------------------------------------------ page
def motion():
    css = "<style>" + TOKENS_CSS + PHONE_CSS + MENU_CSS + PAGE_CSS + "</style>" + DEMO_JS
    grid_games = [g for g in COLLECTION if g[0] != "Celeste Classic"][:12]
    g1 = "".join(m_card(g) for g in grid_games)

    fb_titles = ["Baldur's Gate 3", "Celeste", "Elden Ring", "Hollow Knight", "Metroid Dread", "Outer Wilds"]
    fb_games = sorted([g for g in COLLECTION if g[0] in fb_titles], key=lambda g: g[0])
    hades = next(g for g in COLLECTION if g[0] == "Hades")
    g3 = "".join(m_card(g) for g in fb_games)
    g3_new = m_card(hades, extra=' id="g3-new" hidden')

    star_btns = "".join(
        f'<button type="button" role="radio" aria-checked="{"true" if i == 3 else "false"}" aria-label="{i * 2} out of 10"{" class=on" if i <= 3 else ""} tabindex="{0 if i == 3 else -1}">'
        f'<svg class="icon" aria-hidden="true"><use href="#i-star"/></svg></button>' for i in range(1, 6))

    results = "".join(f'''<div class="res">{cover(g)}<div><b>{e(g[0])}</b><small>{year(g[4])} · {e(g[1])}</small></div>
      <button class="btn btn-sm" type="button" data-add="{e(g[0])}">Add</button></div>''' for g in [hades, COLLECTION[11]])

    templates = f'''
<template id="t-add"><div class="m-dialog" role="dialog" aria-modal="true" aria-labelledby="ta-h">
  <div class="dialog-head"><h2 id="ta-h">Add a game</h2><button class="icon-btn" type="button" data-close aria-label="Close">{icon("x")}</button></div>
  <div class="m-tabs" role="tablist" aria-label="How to add the game">
    <button type="button" role="tab" id="ta-t0" aria-controls="ta-p0" aria-selected="true" data-tab="0">{icon("camera", "icon-sm")}From photo<span class="tab-ind" aria-hidden="true"></span></button>
    <button type="button" role="tab" id="ta-t1" aria-controls="ta-p1" aria-selected="false" tabindex="-1" data-tab="1">{icon("search", "icon-sm")}Search RAWG</button>
    <button type="button" role="tab" id="ta-t2" aria-controls="ta-p2" aria-selected="false" tabindex="-1" data-tab="2">{icon("edit", "icon-sm")}Manual entry</button></div>
  <div class="tab-pane" role="tabpanel" id="ta-p0" aria-labelledby="ta-t0">
    <div class="dialog-body">
      <div class="steps"><span aria-current="step">1 Photo</span>·<span>2 Analysing</span>·<span>3 Check</span></div>
      <div class="step-pane"><p>Photograph a shelf of game spines. Box fronts are not supported.</p><div class="fake-photo" role="img" aria-label="Sample photo of game spines"></div></div>
      <div class="step-pane" hidden><p><b>Reading the spines…</b> This can take up to a minute. You can switch tabs meanwhile.</p><div class="bar" role="progressbar" aria-label="Analysing photo"><i></i></div><p class="try">Elapsed: 0:04</p></div>
      <div class="step-pane" hidden><h3 style="font-size:16px">3 games found</h3><p class="try">These are suggestions. Check every row before adding.</p>{results}</div>
    </div>
    <div class="dialog-foot"><button class="btn" type="button" data-close>Cancel</button><span data-foot="0"><button class="btn btn-primary" type="button" data-step="1">Analyse photo</button></span>
      <span data-foot="1" hidden><button class="btn" type="button" data-step="0">Back</button></span><span data-foot="2" hidden><button class="btn" type="button" data-step="0">Start again</button></span></div></div>
  <div class="tab-pane" role="tabpanel" id="ta-p1" aria-labelledby="ta-t1" hidden>
    <div class="dialog-body"><label class="sr-only" for="ta-q">Search RAWG</label><input class="input" id="ta-q" type="search" value="Hades">{results}</div>
    <div class="dialog-foot"><button class="btn" type="button" data-close>Cancel</button></div></div>
  <div class="tab-pane" role="tabpanel" id="ta-p2" aria-labelledby="ta-t2" hidden>
    <div class="dialog-body"><div class="field"><label for="ta-mt">Title</label><input class="input" id="ta-mt" value="Celeste Classic"></div><div class="field"><label for="ta-mp">Platform</label><input class="input" id="ta-mp" value="PC"></div></div>
    <div class="dialog-foot"><button class="btn" type="button" data-close>Cancel</button><button class="btn btn-primary" type="button" data-add="Celeste Classic">Add to collection</button></div></div>
</div></template>
<template id="t-confirm"><div class="m-dialog small" role="alertdialog" aria-modal="true" aria-labelledby="tc-h" aria-describedby="tc-d">
  <div class="dialog-body"><h2 id="tc-h" style="font-size:18px">Delete Cyberpunk 2077?</h2><p id="tc-d" style="color:var(--text-2)">It is removed from your collection. You can undo this for a few seconds.</p></div>
  <div class="dialog-foot"><button class="btn" type="button" data-close autofocus>Cancel</button><button class="btn btn-danger" type="button" data-confirm-delete>Delete</button></div></div></template>
<template id="t-side"><div class="side" role="dialog" aria-modal="true" aria-labelledby="ts-h">
  <div class="dialog-head"><h2 id="ts-h">Filters</h2><button class="icon-btn" type="button" data-close aria-label="Close">{icon("x")}</button></div>
  <div class="dialog-body"><fieldset class="filter-group"><legend>Status</legend><div class="filter-list">
    <label class="check"><input type="checkbox" checked><span class="dot" style="--dot:var(--owned)" aria-hidden="true"></span>Owned<span class="n">71</span></label>
    <label class="check"><input type="checkbox"><span class="dot" style="--dot:var(--playing)" aria-hidden="true"></span>Playing<span class="n">6</span></label>
    <label class="check"><input type="checkbox"><span class="dot" style="--dot:var(--completed)" aria-hidden="true"></span>Completed<span class="n">49</span></label></div></fieldset>
    <fieldset class="filter-group"><legend>Platform</legend><div class="filter-list">{"".join(f'<label class="check"><input type="radio" name="tsp"{" checked" if i == 0 else ""}>{p}<span class="n">{n}</span></label>' for i, (p, n) in enumerate(PLATFORM_COUNTS[:4]))}</div></fieldset></div>
  <div class="dialog-foot"><button class="btn" type="button" data-close>Clear</button><button class="btn btn-primary" type="button" data-close>Show 71 games</button></div></div></template>'''

    preview = f'''<div class="pv" role="region" aria-label="Preview controls">
  <fieldset class="pv-group"><legend>Animations</legend>{motion_seg("pv")}</fieldset>
  <span class="hint" data-motion-desc>Fades, slides and movement.</span>
  <span class="os-note" id="os-note" hidden>(Your device asks for less motion, so Reduced was picked for you.)</span>
  <span class="spacer"></span>
  <fieldset class="pv-group"><legend>Width</legend><div class="segmented">
    <input type="radio" name="pv-width" id="pvw-d" value="desktop" checked><label for="pvw-d">Desktop</label>
    <input type="radio" name="pv-width" id="pvw-p" value="phone"><label for="pvw-p">Phone 390</label></div></fieldset>
  <label class="check"><input type="checkbox" id="pv-slow">Slow motion ×4 <span class="sr-only">(review aid, not in the app)</span></label>
  {theme_btn()}
</div>'''

    phones = "".join([
        phone_settings("Phone, light: “More” panel, Full", "light", "full", "p1"),
        phone_settings("Phone, dark: “More” panel, Reduced", "dark", "reduced", "p2"),
    ])

    main = f'''{preview}
<div class="content" style="max-width:1280px;margin:0 auto;width:100%">
  <div class="page-head"><div><h1>Motion: subtle, fluid, optional</h1>
    <p class="sub">ROM-75. Short fades and light slides (120–280 ms) on the grid, dialogs and action feedback. Only <code>transform</code> and <code>opacity</code> are animated, nothing waits for an animation to finish, and no page-to-page transitions. Use the bar above to switch <b>Full / Reduced / Off</b> (it is the same control as the app setting in section 4), the width (<b>Desktop / Phone 390</b>) and the theme. “Slow motion” only helps review the details.</p></div></div>

  <section class="sec" aria-labelledby="h1s"><div><h2 class="sec-h" id="h1s"><span class="num">1</span>Games grid and cards</h2>
    <p class="sec-sub">Hover a card (desktop): the cover lifts 3 px. Change the status filter or the sort: leaving cards fade out, the others glide to their new place, new ones fade in. “Reload covers” replays how covers appear when their images arrive.</p></div>
    <div class="stage" id="s1">
      <div class="stage-top"><h3>Collection</h3>
        <div class="chips" role="group" aria-label="Status">
          <button class="chip" type="button" aria-pressed="true" data-g1-filter="all">All</button>
          <button class="chip" type="button" aria-pressed="false" data-g1-filter="playing">Playing</button>
          <button class="chip" type="button" aria-pressed="false" data-g1-filter="completed">Completed</button>
          <button class="chip" type="button" aria-pressed="false" data-g1-filter="owned">Owned</button></div>
        <span class="spacer"></span>
        <label class="sort"><span class="sr-only">Sort by</span><select class="select" id="g1-sort" style="min-height:36px;padding:6px 10px">
          <option value="title">Title (A–Z)</option><option value="rating">Rating (high to low)</option><option value="added">Recently added</option></select></label>
        <button class="btn btn-sm" type="button" id="g1-reload">{icon("refresh", "icon-sm")}<span class="btn-text-wide">Reload covers</span><span class="sr-only">Reload covers</span></button>
      </div>
      <div class="stage-body"><section class="mo-grid" id="g1" aria-label="Games">{g1}</section><p class="empty-msg" id="g1-empty" hidden>No games match.</p></div>
    </div></section>

  <section class="sec" aria-labelledby="h2s"><div><h2 class="sec-h" id="h2s"><span class="num">2</span>Dialogs and panels</h2>
    <p class="sec-sub">Open each one, then close it with ×, Cancel, Esc or a click on the backdrop. Focus moves into the dialog at once and goes back to the button on close. In “Add game”, press “Analyse photo” to see the step change, then switch tabs: the panel slides from the side of the tab you picked, and the analysis goes on in the background (spinner, then a count on “From photo”). Switch the width to “Phone 390”: dialogs become full screen and the filter panel a bottom sheet.</p></div>
    <div class="stage tall" id="s2">
      <div class="stage-top"><h3>Open a dialog</h3></div>
      <div class="stage-body"><div class="dlg-launch">
        <button class="btn btn-primary" type="button" data-open="t-add">{icon("plus")}Add game</button>
        <button class="btn" type="button" data-open="t-side">{icon("filter")}Filters panel</button>
        <button class="btn btn-danger-outline" type="button" data-open="t-confirm">{icon("trash")}Delete…</button></div>
        <section class="mo-grid" style="margin-top:20px" aria-hidden="true">{"".join(card(g) for g in COLLECTION[6:12])}</section></div>
      <div class="m-toasts" role="region" aria-label="Notifications"></div>
      {templates}
    </div></section>

  <section class="sec" aria-labelledby="h3s"><div><h2 class="sec-h" id="h3s"><span class="num">3</span>Action feedback</h2>
    <p class="sec-sub">Add or delete a game (try Undo in the toast), change the status of Baldur's Gate 3 (its card badge changes too), set a rating with the stars or the arrow keys, and show a toast. Toasts stack up to three and slide out of each other's way.</p></div>
    <div class="stage" id="s3">
      <div class="stage-top"><h3>Collection</h3><div class="fb-actions">
        <button class="btn btn-sm btn-primary" type="button" id="fb-add">{icon("plus", "icon-sm")}Add “Hades”</button>
        <button class="btn btn-sm btn-danger-outline" type="button" id="fb-del">{icon("trash", "icon-sm")}Delete “Celeste”</button>
        <button class="btn btn-sm" type="button" id="fb-toast">Show a toast</button>
        <button class="btn btn-sm" type="button" id="fb-error">Error toast</button></div></div>
      <div class="stage-body" style="padding-bottom:90px"><div class="fb">
        <section class="mo-grid" id="g3" aria-label="Games">{g3}</section>
        <aside class="fb-detail" aria-label="Baldur's Gate 3 details">
          <h4>Baldur's Gate 3</h4>
          <div class="row"><span class="lbl">Status</span><span class="fb-badge"><span class="status playing" id="fb-badge">Playing</span></span>
            <div class="status-pick" role="group" aria-label="Change status">
              <button class="chip" type="button" data-set-status="owned" aria-pressed="false">Owned</button>
              <button class="chip" type="button" data-set-status="playing" aria-pressed="true">Playing</button>
              <button class="chip" type="button" data-set-status="completed" aria-pressed="false">Completed</button>
              <button class="chip" type="button" data-set-status="wishlist" aria-pressed="false">Wishlist</button></div></div>
          <div class="row"><span class="lbl" id="fb-rl">Your rating</span>
            <div class="rate"><div class="rate-stars" role="radiogroup" aria-labelledby="fb-rl">{star_btns}</div><span class="rate-num" id="fb-num">6/10</span></div></div>
        </aside></div>
        {g3_new}
      </div>
      <div class="m-toasts" role="region" aria-label="Notifications"></div>
    </div></section>

  <section class="sec" aria-labelledby="h4s"><div><h2 class="sec-h" id="h4s"><span class="num">4</span>Where the setting lives</h2>
    <p class="sec-sub">A new <b>“Display”</b> settings group holds <b>Theme</b> and <b>Animations</b>, the two per-device display preferences. <b>Desktop:</b> the theme button in the top bar becomes a “Display settings” button (sliders icon) that opens a small popover. <b>Phone:</b> the same two controls replace the “Theme” row of the “More” (⋯) panel. Both are plain radio groups (arrow keys move between options) and apply at once; the choice is saved in <code>localStorage</code> on this device. The interactive light frame below is wired to the preview.</p></div>
    <div class="duo">
      <div><div class="frame-cap">Desktop · light · live</div>{desk_frame("light", "full", "d1", live=True)}</div>
      <div><div class="frame-cap">Desktop · dark · keyboard focus on “Off”</div>{desk_frame("dark", "off", "d2", focus="off")}</div>
    </div>
    <div class="phones" style="padding-top:8px">{phones}</div>
  </section>

  <section class="sec" aria-labelledby="h5s"><div><h2 class="sec-h" id="h5s"><span class="num">5</span>Motion spec</h2>
    <p class="sec-sub">Tokens: <code>--dur-fast 120ms</code>, <code>--dur-base 200ms</code>, <code>--dur-slow 280ms</code>; <code>--ease-out cubic-bezier(.2,.8,.2,1)</code> for things that enter, <code>--ease-in cubic-bezier(.4,0,1,1)</code> for things that leave, <code>--ease-move cubic-bezier(.4,0,.2,1)</code> for things that move. Exits are shorter than entrances. No spring, no overshoot, no bounce. Same table in <code>design/README.md</code>.</p></div>
    {spec_table()}
  </section>
</div>'''

    body = main + spec(
        "Motion design and the Animations setting (ROM-75)",
        ["<b>Grid:</b> cover fade-in when the image is ready (stagger ≤ 300 ms), hover lift, FLIP reordering on filter / sort / search, card enter and exit.",
         "<b>Dialogs:</b> Add a game (three tabs, incl. the photo step changes and the tab switch, ROM-104), Edit, Delete confirmation, side panel (desktop) and bottom sheet (phone). Backdrop fades; dialog fades and rises; full screen on the phone.",
         "<b>Feedback:</b> toast in/out and stacking, game added (ring), game deleted / Done (gap closes, Undo), status badge change, rating stars.",
         "<b>Setting:</b> “Display” popover (desktop) and “More” panel (phone) with Theme and Animations: Full / Reduced / Off. Full is the default; Reduced = fades only; Off = nothing moves.",
         "Not animated on purpose: page-to-page navigation, focus rings, text, colours, layout size (width/height), scrolling."],
        ["<b>None.</b> The setting is stored per device in <code>localStorage</code> <code>gc.motion</code> = <code>full | reduced | off</code>, like the theme (<code>gc-theme</code>) and the view (<code>gc.view</code>).",
         "<b>Default:</b> no stored value → Full, unless the OS asks for reduced motion (<code>prefers-reduced-motion: reduce</code>) → Reduced. A stored choice always wins, also Full. The current <code>theme.css</code> rule that kills every transition under <code>prefers-reduced-motion</code> is replaced by this.",
         "<b>Apply at once:</b> set <code>&lt;html data-motion=\"reduced|off\"&gt;</code> before first paint (same place the theme is applied), and update it when the setting changes. CSS reads the tokens; JS animations read the attribute."],
        ["<b>Backend:</b> none.",
         "<b>Frontend (flag for estimate, after 0.4.0):</b> (1) motion tokens + <code>data-motion</code> in <code>theme.css</code>; (2) a ~60-line <code>motion.ts</code> helper: <code>level()</code>, <code>play()</code> and <code>flip()</code> on the Web Animations API, no library; (3) <b>exit animations</b>: <code>Modal</code>, <code>FilterSheet</code>, <code>ConfirmDelete</code>, <code>Toast</code> and removed cards unmount at once today, so they need a short “closing” state (keep mounted ~150 ms, then unmount; skipped in Off); (4) FLIP on the grid keyed by game id; (5) the Display popover (desktop) replacing the theme button, and the two radio groups in the phone “More” panel.",
         "<b>Performance:</b> only <code>transform</code> and <code>opacity</code>. The bigger hover shadow is a pre-drawn layer whose opacity changes (today <code>box-shadow</code> itself is transitioned). No <code>will-change</code> left on permanently. FLIP only for cards inside or near the viewport; skip it above ~150 visible cards. Animations are cancelled when a new change comes in.",
         "<b>Never blocks:</b> no input waits for an animation. Focus moves into a dialog immediately and back on close; a closing dialog stops catching clicks at once."],
        ("Accessibility", ["Respects <code>prefers-reduced-motion</code> by default (→ Reduced) and offers Off for anyone who wants nothing to move.",
                           "No flashing, nothing loops except loading indicators; in Off they become static (striped bar, “Loading…” text, elapsed time).",
                           "Settings are native radio groups with a <code>legend</code>, visible 2 px focus ring, 40–44 px targets on the phone; the description under Animations is linked with <code>aria-describedby</code>.",
                           "Toasts keep the existing live-region behaviour; animation does not change what is announced or when. Undo stays reachable by keyboard for the toast's full 8 s."]))
    return doc("motion.html", "Motion", body, title="Motion design", head_extra=css)
