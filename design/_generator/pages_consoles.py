"""Consoles (ROM-82): Consoles section, console sheet, add/edit dialog, wishlist, stats link, phone layouts."""
from common import *  # noqa: F401,F403
from common import e
from pages_b import app
from pages_motion import TOKENS_CSS
import pages_login

SORTS = ["Platform (A–Z)", "Recently added", "Most games", "Estimated value (high to low)", "Purchase date (newest)"]

# Motion for consoles: same rules as ROM-75 (motion.html). Only transform and opacity, nothing waits.
MOTION_CSS = TOKENS_CSS + '''
.ccard .ctile, .ccard .lift-shadow { transition: transform var(--dur-fast) var(--ease-out), opacity var(--dur-fast) var(--ease-out); }
.ccard .lift-shadow { position: absolute; inset: 0 0 auto 0; aspect-ratio: 16 / 10; border-radius: var(--cover-radius); box-shadow: var(--pop-shadow); opacity: 0; pointer-events: none; }
.ccard:hover .ctile, .ccard:focus-within .ctile, .ccard:hover .lift-shadow, .ccard:focus-within .lift-shadow { transform: translateY(calc(-3px * var(--m-move))); }
.ccard:hover .lift-shadow, .ccard:focus-within .lift-shadow { opacity: 1; }
.ccard .quick { transition: opacity var(--dur-fast) var(--ease-out); }
.preview-bar { display: flex; flex-wrap: wrap; gap: 10px 16px; align-items: center; padding: 10px 14px; border-radius: 12px; border: 1px dashed var(--border-strong); background: var(--surface-2); font-size: 14px; }
.preview-bar b { font-size: 13px; letter-spacing: .06em; text-transform: uppercase; color: var(--muted); }
'''

MOTION_JS = r'''<script>
/* Mockup only: preview the Display > Animations level and replay the console grid motion (ROM-75 rules). */
(function () {
  var root = document.documentElement;
  function lvl() { return root.getAttribute('data-motion') || 'full'; }
  function play(el, kf, dur, ease, delay) {
    if (lvl() === 'off' || !el.animate) return;
    if (lvl() === 'reduced') kf = kf.map(function (k) { return { opacity: k.opacity }; });
    el.animate(kf, { duration: dur, easing: ease, delay: delay || 0, fill: 'backwards' });
  }
  function appear(grid) {
    Array.prototype.slice.call(grid.children, 0, 10).forEach(function (c, i) {
      play(c, [{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], 240, 'cubic-bezier(.2,.8,.2,1)', i * 30);
    });
  }
  function flip(grid, mutate) {
    var cards = Array.prototype.slice.call(grid.children), first = new Map();
    cards.forEach(function (c) { first.set(c, c.getBoundingClientRect()); });
    mutate();
    cards.forEach(function (c) {
      var a = first.get(c), b = c.getBoundingClientRect(), dx = a.left - b.left, dy = a.top - b.top;
      if (!dx && !dy) return;
      if (lvl() === 'full') play(c, [{ transform: 'translate(' + dx + 'px,' + dy + 'px)' }, { transform: 'none' }], 280, 'cubic-bezier(.4,0,.2,1)');
      else play(c, [{ opacity: 0 }, { opacity: 1 }], 200, 'cubic-bezier(.2,.8,.2,1)');
    });
  }
  document.addEventListener('change', function (ev) {
    var r = ev.target.closest('[data-motion-radio]');
    if (r) { if (r.value === 'full') root.removeAttribute('data-motion'); else root.setAttribute('data-motion', r.value); return; }
    var s = ev.target.closest('[data-sort]');
    if (s) {
      var grid = document.getElementById(s.getAttribute('data-sort')), key = s.value;
      flip(grid, function () {
        var cs = Array.prototype.slice.call(grid.children);
        cs.sort(function (a, b) {
          if (/games/i.test(key)) return b.dataset.games - a.dataset.games;
          if (/value/i.test(key)) return b.dataset.value - a.dataset.value;
          if (/Purchase/i.test(key)) return (b.dataset.bought > a.dataset.bought) ? 1 : -1;
          if (/Recently/i.test(key)) return b.dataset.id - a.dataset.id;
          return a.dataset.name.localeCompare(b.dataset.name);
        });
        cs.forEach(function (c) { grid.appendChild(c); });
      });
    }
  });
  document.addEventListener('click', function (ev) {
    var b = ev.target.closest('[data-replay]');
    if (b) appear(document.getElementById(b.getAttribute('data-replay')));
  });
  window.addEventListener('load', function () { var g = document.getElementById('cg'); if (g) appear(g); });
})();
</script>'''


def card_with_data(c):
    html = console_card(c)
    attrs = f' data-games="{c["games"]}" data-value="{c["value"] or 0}" data-bought="{c["bought"] or ""}" data-name="{e(console_name(c))}"'
    return html.replace(f'<article class="ccard" data-id="{c["id"]}">',
                        f'<article class="ccard" data-id="{c["id"]}"{attrs}><span class="lift-shadow" aria-hidden="true"></span>', 1)


def sort_select(grid_id=None, sort=SORTS[0]):
    opts = "".join(f"<option{' selected' if o == sort else ''}>{o}</option>" for o in SORTS)
    ds = f' data-sort="{grid_id}"' if grid_id else ""
    return f'<label class="sort"><span class="desktop-only">Sort</span><select class="select" aria-label="Sort consoles by"{ds}>{opts}</select></label>'


def summary_strip():
    diff = CONSOLE_VALUE - CONSOLE_PAID
    sign = "−" if diff < 0 else "+"
    arrow = "arrow-down" if diff < 0 else "arrow-up"
    return f'''<dl class="csum" aria-label="Console totals">
  <div><dt>Consoles</dt><dd>{len(OWNED_CONSOLES)}</dd></div>
  <div><dt>Total paid</dt><dd>{eur(CONSOLE_PAID)}</dd></div>
  <div><dt>Estimated value</dt><dd>{eur(CONSOLE_VALUE)} <span class="delta">{icon(arrow, "icon-sm")}{sign}{eur(abs(diff))} vs paid</span></dd></div>
  <div><dt>Games for them</dt><dd>{sum(c["games"] for c in OWNED_CONSOLES)}</dd></div>
</dl>'''


PAGE_CSS = '''
.csum { display: flex; flex-wrap: wrap; gap: 10px 36px; margin: 0; padding: 14px 18px; border-radius: 12px; background: var(--surface); border: 1px solid var(--border); }
.csum dt { font-size: 13px; color: var(--muted); font-weight: 600; }
.csum dd { margin: 0; font-size: 22px; font-weight: 700; font-variant-numeric: tabular-nums; }
.csum .delta { display: inline-flex; align-items: center; gap: 3px; font-size: 13px; font-weight: 600; color: var(--text-2); vertical-align: 3px; }
.hint-line { display: flex; gap: 6px; align-items: flex-start; font-size: 14px; color: var(--muted); }
.hint-line .icon { flex: none; margin-top: 2px; }
@media (max-width: 760px) { .csum { gap: 8px 20px; padding: 12px 14px; } .csum dd { font-size: 18px; } }
'''


# ------------------------------------------------------------------ Consoles grid
def consoles():
    cards = "\n".join(card_with_data(c) for c in sorted(OWNED_CONSOLES, key=console_name))
    levels = "".join(
        f'<label class="check" style="display:inline-flex;gap:6px;align-items:center"><input type="radio" name="pm" value="{v}" data-motion-radio{" checked" if v == "full" else ""}>{l}</label>'
        for v, l in (("full", "Full"), ("reduced", "Reduced"), ("off", "Off")))
    main = f'''<div class="page-head">
  <div><h1>Consoles</h1><p class="sub">{plural(len(OWNED_CONSOLES), "console")} you own · {plural(len(WISH_CONSOLES), "console")} on the <a href="wishlist.html#consoles">wishlist</a></p></div>
  <div class="tools">{sort_select("cg")}<a class="btn btn-primary mobile-only" href="console-edit.html">{icon("plus", "icon-sm")}Add</a></div>
</div>
{summary_strip()}
<div class="preview-bar" role="group" aria-label="Mockup only: motion preview"><b>Mockup only</b><span>Animations (Display setting):</span>{levels}
  <button class="btn btn-sm" type="button" data-replay="cg">{icon("refresh", "icon-sm")}Replay appear</button><span class="muted">Change the sort to see the cards glide (FLIP).</span></div>
<h2 class="sr-only">Your consoles</h2>
<section class="cgrid" id="cg" aria-label="Consoles">{cards}</section>
<p class="hint-line">{icon("info", "icon-sm")} Games are linked by platform: a console shows every game in your collection with the same platform. 7 Xbox Series X games have no console here.</p>'''
    side = app("consoles", main, filters=False)
    side = side.replace('placeholder="Search your games…"', 'placeholder="Search your consoles…"').replace(
        '<label class="sr-only" for="q">Search games</label>', '<label class="sr-only" for="q">Search consoles</label>').replace(
        'href="add-game.html">' + icon("plus") + 'Add game</a>', 'href="console-edit.html">' + icon("plus") + 'Add console</a>')
    body = side + spec(
        "Consoles — grid (new section)",
        ["New <b>Consoles</b> section between Collection and Wishlist (sidebar on desktop, 4th tab of the phone bar). The count is the number of owned consoles.",
         "No photo (board decision): each console gets a <b>generated tile</b>, 16:10, with the platform label in large type and the edition under it, on a colour band per family (PlayStation blue, Nintendo red, Super Nintendo violet, Game Boy green). No logos, no artwork.",
         "Under the tile: platform + edition, condition badge (dot + word), purchase year, estimated value, and <b>“31 games”</b> as a link to the Collection filtered on that platform. “No games yet” when nothing matches.",
         "A totals strip: consoles owned, total paid, estimated value with the difference to what was paid (arrow + sign + words, never colour only), and the number of games that match.",
         "Sort: platform (default), recently added, most games, estimated value, purchase date. Search in the top bar filters on platform, edition, serial number and notes (client-side). No filter sidebar: a collection has 5–20 consoles.",
         "Card quick actions (⋯): Edit, Move to wishlist, Delete. Same hover and focus behaviour as game cards."],
        ["<code>GET /api/consoles</code> → <code>[{ id, platform, edition, status, condition, purchaseDate, purchasePrice, estimatedValue, serialNumber, notes, accessories, createdAt, updatedAt }]</code>. Owned only on this page (<code>status = owned</code>).",
         "Game counts: computed client-side from the games list (<code>platform</code> exact match, the same string as stored on the game), or returned as <code>gameCount</code> by the API. CTO to choose.",
         "Totals: client-side sums. Empty money fields are left out of the sums and the strip says “3 of 6 consoles have a price” when some are missing."],
        [f"{FLAG} New table <code>consoles</code> and CRUD routes <code>GET/POST /api/consoles</code>, <code>GET/PATCH/DELETE /api/consoles/:id</code> (ADR and migration by the CTO).",
         f"{FLAG} <code>accessories</code>: JSON array <code>[{{ name, quantity }}]</code> on the console row (like <code>genres</code> on games). No separate table.",
         "Money as integer cents plus one currency for the whole app. The mockup shows euros; see the open question in README.",
         "No cover, no RAWG, no upload for consoles."],
        ("Motion (ROM-75)", ["Same rules as the game grid: tile lifts 3 px on hover/focus with a pre-drawn shadow layer (opacity), cards fade in + rise 8 px with a 30 ms stagger (first 10), sort change glides with FLIP (280 ms).",
                             "Reduced: fades only. Off: instant. Respect <code>data-motion</code> from the Display setting; try the mockup-only preview bar above the grid.",
                             "Accessibility: whole card is one link (name includes edition and game count); the “N games” link and ⋯ button sit above it with their own focus rings. Tile text is white on ≤ 30 % lightness bands: ≥ 5.8:1 (Game Boy green, the lightest) and ≥ 8:1 for the others, in both themes."]))
    return doc("consoles.html", "Consoles — grid", body, head_extra="<style>" + CONSOLE_CSS + MOTION_CSS + PAGE_CSS + "</style>" + MOTION_JS)


# ------------------------------------------------------------------ Console sheet
DETAIL_CSS = '''
.cdetail { position: relative; background: var(--surface); border: 1px solid var(--border); border-radius: 16px; overflow: hidden; }
.cdetail-hero { height: 150px; background: radial-gradient(80% 140% at 20% 0%, hsl(var(--h) 80% 55% / .5), transparent 60%), linear-gradient(120deg, hsl(var(--h) 50% 30%), hsl(calc(var(--h) + 30) 45% 16%)); }
.cdetail-grid { display: grid; grid-template-columns: 340px 1fr; gap: 36px; padding: 0 36px 36px; margin-top: -96px; position: relative; }
.cdetail-side { display: grid; gap: 14px; align-content: start; }
.cdetail-side .ctile { box-shadow: var(--pop-shadow); }
.cdetail-actions { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.cdetail-info { display: grid; gap: 20px; align-content: start; padding-top: 112px; }
.cdetail-title { font-size: 34px; font-weight: 800; letter-spacing: -.02em; line-height: 1.1; }
.cdetail-title span { display: block; font-size: 20px; font-weight: 600; color: var(--text-2); letter-spacing: 0; margin-top: 4px; }
.block-h { display: flex; align-items: center; gap: 8px; font-size: 13px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; color: var(--muted); }
.cblock { display: grid; gap: 10px; }
.facts { display: grid; grid-template-columns: repeat(auto-fill, minmax(170px, 1fr)); gap: 14px 24px; margin: 0; }
.facts dt { font-size: 13px; color: var(--muted); }
.facts dd { margin: 0; font-weight: 700; font-size: 16px; font-variant-numeric: tabular-nums; }
.facts dd small { display: block; font-weight: 500; font-size: 13px; color: var(--text-2); }
.serial { display: inline-flex; align-items: center; gap: 6px; font-family: ui-monospace, "SF Mono", Consolas, monospace; font-size: 15px; }
.acc { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 6px 16px; }
.acc li { display: flex; align-items: center; gap: 8px; padding: 6px 0; border-bottom: 1px solid var(--border); font-size: 15px; }
.acc li .icon { color: var(--success); }
.acc li .qty { margin-left: auto; font-weight: 700; font-variant-numeric: tabular-nums; color: var(--text-2); }
.notes { font-size: 16px; padding: 12px 14px; background: var(--surface-2); border-radius: var(--radius-sm); }
.cgames-row { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)) auto; gap: 12px; align-items: start; }
.cgames-row .card-title { font-size: 13px; }
.see-all { display: grid; place-items: center; align-self: stretch; padding: 0 16px; border-radius: var(--cover-radius); border: 1px dashed var(--border-strong); font-weight: 700; color: var(--accent-text); text-decoration: none; text-align: center; min-width: 110px; }
.see-all:hover { background: var(--accent-soft); }
.cmeta { display: flex; flex-wrap: wrap; gap: 12px 40px; margin: 0; padding-top: 16px; border-top: 1px solid var(--border); }
.cmeta dt { font-size: 13px; color: var(--muted); } .cmeta dd { margin: 0; font-weight: 600; }
@media (max-width: 900px) {
  .cdetail-grid { grid-template-columns: 1fr; padding: 0 16px 24px; gap: 18px; margin-top: -90px; }
  .cdetail-info { padding-top: 0; } .cdetail-title { font-size: 28px; }
  .cgames-row { grid-template-columns: repeat(3, minmax(0, 1fr)); } .cgames-row .card:nth-child(n+4) { display: none; } .see-all { grid-column: 1 / -1; min-height: 48px; }
}
'''


def facts(c):
    diff = c["value"] - c["price"]
    d = f'{"−" if diff < 0 else "+"}{eur(abs(diff))} vs paid'
    return f'''<dl class="facts">
  <div><dt>Condition</dt><dd>{cond_badge(c)}</dd></div>
  <div><dt>Purchased</dt><dd>{nice_date(c["bought"])}</dd></div>
  <div><dt>Paid</dt><dd>{eur(c["price"])}</dd></div>
  <div><dt>Estimated value</dt><dd>{eur(c["value"])}<small>{d}</small></dd></div>
  <div><dt>Serial number</dt><dd><span class="serial">{e(c["serial"])}<button class="icon-btn" type="button" aria-label="Copy serial number" title="Copy">{icon("copy", "icon-sm")}</button></span></dd></div>
</dl>'''


def acc_list(c):
    return '<ul class="acc">' + "".join(f'<li>{icon("check", "icon-sm")}{e(n)}<span class="qty">× {q}</span></li>' for n, q in c["acc"]) + "</ul>"


def console_games_row(platform, total):
    games = [g for g in COLLECTION if g[1] == platform][:5]
    cards = "".join(card(g) for g in games)
    return f'''<div class="cgames-row">{cards}<a class="see-all" href="b-collection-grid.html?platform={e(platform)}">See all {total}<br>{e(platform)} games {icon("arrow-right", "icon-sm")}</a></div>'''


def console_detail():
    c = CONSOLES[0]
    seg = "".join(f'<button type="button" aria-pressed="{"true" if k == c["status"] else "false"}"><span class="status {k}" style="border:0;background:none;padding:0">{STATUS_LABEL[k]}</span></button>'
                  for k in ("owned", "wishlist"))
    main = f'''<a class="btn btn-ghost btn-sm" href="consoles.html" style="justify-self:start">{icon("chevron-left", "icon-sm")}Back to consoles</a>
<article class="cdetail">
  <div class="cdetail-hero" style="--h:{console_hue(c["platform"])}" aria-hidden="true"></div>
  <div class="cdetail-grid">
    <div class="cdetail-side">{console_tile(c, "lg")}
      <div class="cdetail-actions"><a class="btn" href="console-edit.html">{icon("edit", "icon-sm")}Edit</a><a class="btn btn-danger-outline" href="console-edit.html#delete">{icon("trash", "icon-sm")}Delete</a></div>
    </div>
    <div class="cdetail-info">
      <div class="chips"><span class="chip chip-static">{icon("console", "icon-sm")}{e(c["platform"])}</span><span class="chip chip-static">Home console</span></div>
      <h1 class="cdetail-title">{e(c["platform"])}<span>{e(c["edition"])}</span></h1>
      <section class="cblock" aria-labelledby="cs-h"><h2 id="cs-h" class="block-h">Status</h2>
        <div class="segmented" role="group" aria-label="Status" style="justify-self:start">{seg}</div></section>
      <section class="cblock" aria-labelledby="cf-h"><h2 id="cf-h" class="block-h">Details</h2>{facts(c)}</section>
      <section class="cblock" aria-labelledby="ca-h"><h2 id="ca-h" class="block-h">Accessories <span style="font-weight:500;text-transform:none;letter-spacing:0">· what you own</span></h2>{acc_list(c)}</section>
      <section class="cblock" aria-labelledby="cn-h"><h2 id="cn-h" class="block-h">Notes <button class="btn btn-ghost btn-sm">{icon("edit", "icon-sm")}Edit</button></h2><p class="notes">{e(c["notes"])}</p></section>
      <section class="cblock" aria-labelledby="cg-h"><h2 id="cg-h" class="block-h">{icon("library", "icon-sm")}Your games for this console <span class="count" style="font-weight:700;color:var(--text)">{c["games"]}</span></h2>
        {console_games_row(c["platform"], c["games"])}
        <p class="hint-line">Every game in your collection with the platform “{e(c["platform"])}”. Nothing to enter: the link follows the platform.</p></section>
      <dl class="cmeta"><div><dt>Added</dt><dd>Nov 18, 2026</dd></div><div><dt>Last updated</dt><dd>Nov 27, 2026</dd></div></dl>
    </div>
  </div>
</article>'''
    body = app("consoles", main, filters=False).replace('href="add-game.html">' + icon("plus") + 'Add game</a>', 'href="console-edit.html">' + icon("plus") + 'Add console</a>') + spec(
        "Console sheet",
        ["Same structure as the game sheet: colour band, the large generated tile, Edit and Delete under it.",
         "Title = platform, edition on the second line. Status Owned / Wishlist as a one-tap control (moving to the wishlist keeps all fields).",
         "Details: condition, purchase date, price paid, estimated value with the difference to the price (sign + words), serial number in monospace with a Copy button.",
         "Accessories: what the user owns, with quantities (“Controller (DualSense) × 2”, “Original box × 1”). An accessory that is not listed is simply not owned.",
         "<b>Your games for this console:</b> count + the first 5 covers (most recently updated) + “See all 31 PS5 games”, which opens the Collection filtered on the platform (existing filter, URL <code>?platform=PS5</code>).",
         "Empty fields are hidden, not shown as “—” (except Paid / Estimated value, which show “—” to invite filling them in). A console with no games shows “No PS5 games in your collection yet” and an “Add game” link."],
        ["<code>GET /api/consoles/:id</code>.",
         "Games: <code>GET /api/games?platform=PS5&amp;sort=updatedAt&amp;order=desc</code> (existing filter), or the list already in memory.",
         "Status / notes inline: <code>PATCH /api/consoles/:id</code>. Delete: <code>DELETE /api/consoles/:id</code> (games are never touched)."],
        [f"{FLAG} Same routes as the grid. Nothing else.",
         "Serial number is stored in clear text (self-hosted, behind the optional login). It is not shown on cards or in search results, only here and in the edit form."],
        ("Motion (ROM-75)", ["No page transition (rule). Status change: the pressed segment cross-fades (180 ms, as game status). Delete uses the existing confirmation animation, then returns to the grid where the card is already gone, with an Undo toast.",
                             "Accessibility: headings for every block; Copy button named “Copy serial number”, announces “Copied” in the polite live region; the game covers are normal game cards (keyboard and screen reader as in the Collection)."]))
    return doc("console-detail.html", "Console sheet", body, head_extra="<style>" + CONSOLE_CSS + DETAIL_CSS + PAGE_CSS + "</style>")


# ------------------------------------------------------------------ Add / Edit dialog
EDIT_CSS = '''
.form-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
.form-grid .full { grid-column: 1 / -1; }
.fsec { display: grid; gap: 14px; padding-top: 4px; }
.fsec + .fsec { border-top: 1px solid var(--border); padding-top: 18px; }
.fsec > h2 { font-size: 13px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; color: var(--muted); }
.money { position: relative; }
.money > span { position: absolute; left: 12px; top: 50%; translate: 0 -50%; color: var(--muted); font-weight: 600; pointer-events: none; }
.money .input { padding-left: 28px; font-variant-numeric: tabular-nums; }
.acc-rows { display: grid; gap: 8px; }
.acc-row { display: grid; grid-template-columns: 1fr auto auto; gap: 8px; align-items: center; }
.stepper { display: inline-flex; align-items: center; border: 1px solid var(--border-strong); border-radius: 8px; overflow: hidden; }
.stepper button { width: 40px; height: 40px; border: 0; background: var(--surface); color: var(--text); cursor: pointer; font-size: 18px; }
.stepper output { min-width: 32px; text-align: center; font-weight: 700; font-variant-numeric: tabular-nums; }
.quick-add { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.quick-add > span { font-size: 14px; color: var(--muted); }
.link-note { display: flex; gap: 8px; align-items: center; padding: 10px 12px; border-radius: 10px; background: var(--accent-soft); color: var(--text); font-size: 14px; }
.link-note .icon { color: var(--accent-text); flex: none; }
.preview-row { display: grid; grid-template-columns: 200px 1fr; gap: 20px; align-items: center; }
.state-cap { max-width: 920px; margin: 0 auto 10px; font-size: 13px; font-weight: 700; letter-spacing: .04em; text-transform: uppercase; color: #e6e8ee; }
.scrim + .scrim { border-top: 1px solid var(--border); }
.confirm { max-width: 460px; }
.wish-dlg { max-width: 640px; }
@media (max-width: 760px) { .form-grid, .preview-row { grid-template-columns: 1fr; } .preview-row .ctile { max-width: 220px; } }
'''


def platform_select(sel="PS5", fid="cp"):
    groups = "".join(f'<optgroup label="{g}">' + "".join(f"<option{' selected' if p == sel else ''}>{p}</option>" for p in ps) + "</optgroup>"
                     for g, ps in CONSOLE_PLATFORM_GROUPS)
    return f'<select class="select" id="{fid}" required><option value="">Choose a platform…</option>{groups}</select>'


def status_seg(name, checked):
    return "".join(f'<input type="radio" name="{name}" id="{name}-{k}"{" checked" if k == checked else ""}><label for="{name}-{k}">{STATUS_LABEL[k]}</label>'
                   for k in ("owned", "wishlist"))


def cond_seg(name, checked):
    return "".join(f'<input type="radio" name="{name}" id="{name}-{k}"{" checked" if k == checked else ""}><label for="{name}-{k}">{l}</label>'
                   for k, l in CONDITIONS)


def acc_editor(c, key):
    rows = "".join(f'''<div class="acc-row"><label class="sr-only" for="{key}-a{i}">Accessory {i + 1}</label><input class="input" id="{key}-a{i}" value="{e(n)}" list="acc-sugg">
  <span class="stepper" role="group" aria-label="Quantity of {e(n)}"><button type="button" aria-label="Fewer">−</button><output aria-live="polite">{q}</output><button type="button" aria-label="More">+</button></span>
  <button class="icon-btn" type="button" aria-label="Remove {e(n)}">{icon("x", "icon-sm")}</button></div>''' for i, (n, q) in enumerate(c["acc"]))
    have = {n for n, _ in c["acc"]}
    chips = "".join(f'<button class="chip" type="button">{icon("plus", "icon-sm")}{n}</button>'
                    for n in ("Controller", "Original box", "Manual", "Power cable", "HDMI cable", "Charger", "Dock", "Memory card") if n not in have)
    return f'''<div class="acc-rows">{rows}</div>
  <div class="quick-add"><span>Quick add:</span>{chips}<button class="btn btn-ghost btn-sm" type="button">{icon("plus", "icon-sm")}Other accessory</button></div>
  <datalist id="acc-sugg"><option>Controller</option><option>Original box</option><option>Manual</option><option>Power cable</option><option>HDMI cable</option><option>AV cable</option><option>Dock</option><option>Charger</option><option>Memory card</option><option>Stylus</option></datalist>'''


def console_form(c, key, mode="edit"):
    owned = c["status"] == "owned"
    games = c["games"]
    link = (f'<p class="link-note">{icon("library", "icon-sm")}<span><b>{games} {e(c["platform"])} games</b> in your collection will show on this console. Nothing to link by hand.</span></p>'
            if games else f'<p class="link-note">{icon("library", "icon-sm")}<span>No {e(c["platform"])} games in your collection yet. Games you add with this platform will show here.</span></p>')
    purchase = f'''<section class="fsec" aria-labelledby="{key}-ph"><h2 id="{key}-ph">Condition and purchase</h2>
      <div class="form-grid">
        <div class="field full"><span class="label" id="{key}-cl">Condition</span><div class="segmented" role="radiogroup" aria-labelledby="{key}-cl">{cond_seg(key + "-c", c["condition"])}</div></div>
        <div class="field"><label for="{key}-d">Purchase date</label><input class="input" id="{key}-d" type="date" value="{c["bought"] or ""}"></div>
        <div class="field"><label for="{key}-p">Price paid</label><div class="money"><span aria-hidden="true">€</span><input class="input" id="{key}-p" inputmode="decimal" value="{c["price"] or ""}"></div></div>
        <div class="field"><label for="{key}-v">Estimated value</label><div class="money"><span aria-hidden="true">€</span><input class="input" id="{key}-v" inputmode="decimal" value="{c["value"] or ""}" aria-describedby="{key}-vh"></div>
          <span class="hint" id="{key}-vh">What it would sell for today. Your own estimate.</span></div>
        <div class="field"><label for="{key}-s">Serial number</label><input class="input" id="{key}-s" value="{e(c["serial"])}" style="font-family:ui-monospace,Consolas,monospace" autocomplete="off" spellcheck="false"></div>
      </div></section>
    <section class="fsec" aria-labelledby="{key}-ah"><h2 id="{key}-ah">Accessories you own</h2>{acc_editor(c, key)}</section>''' if owned else f'''
    <section class="fsec" aria-labelledby="{key}-ph"><h2 id="{key}-ph">Price</h2>
      <div class="form-grid"><div class="field"><label for="{key}-v">Expected price</label><div class="money"><span aria-hidden="true">€</span><input class="input" id="{key}-v" inputmode="decimal" value="{c["value"] or ""}" aria-describedby="{key}-vh"></div>
        <span class="hint" id="{key}-vh">Stored as the estimated value. Condition, purchase and accessories appear when you mark it as owned.</span></div></div></section>'''
    return f'''<div class="dialog-body">
    <div class="preview-row">{console_tile(c)}
      <div class="form-grid">
        <div class="field"><label for="{key}-pl">Platform <span class="req" aria-hidden="true">*</span></label>{platform_select(c["platform"], key + "-pl")}
          <span class="hint">Same list as for games.</span></div>
        <div class="field"><label for="{key}-ed">Edition / model</label><input class="input" id="{key}-ed" value="{e(c["edition"])}" list="ed-sugg" placeholder="Slim, OLED, Pro, Collector…">
          <datalist id="ed-sugg"><option>Slim</option><option>Pro</option><option>Digital edition</option><option>OLED</option><option>Lite</option><option>Collector</option></datalist></div>
        <div class="field full"><span class="label" id="{key}-stl">Status <span class="req" aria-hidden="true">*</span></span><div class="segmented" role="radiogroup" aria-labelledby="{key}-stl">{status_seg(key + "-st", c["status"])}</div></div>
      </div>
    </div>
    {link}
    {purchase}
    <section class="fsec" aria-labelledby="{key}-nh"><h2 id="{key}-nh">Notes</h2><label class="sr-only" for="{key}-n">Notes</label><textarea class="textarea" id="{key}-n" placeholder="Where you bought it, repairs, who borrowed it…">{e(c["notes"] or "")}</textarea></section>
  </div>'''


def console_edit():
    new = dict(CONSOLES[0], edition="Slim · Disc edition", notes=None, serial="S01-F4321 9874B", acc=[("Controller (DualSense)", 1), ("HDMI cable", 1)])
    add = f'''<div class="dialog" role="dialog" aria-modal="true" aria-labelledby="add-h">
  <div class="dialog-head"><h1 id="add-h">Add a console</h1><a class="icon-btn" href="consoles.html" aria-label="Close">{icon("x")}</a></div>
  {console_form(new, "ad")}
  <div class="dialog-foot"><a class="btn" href="consoles.html">Cancel</a><button class="btn btn-primary">{icon("plus", "icon-sm")}Add console</button></div>
</div>'''
    c = CONSOLES[0]
    edit = f'''<div class="dialog" role="dialog" aria-modal="true" aria-labelledby="ed-h">
  <div class="dialog-head"><h2 id="ed-h">Edit console</h2><a class="icon-btn" href="console-detail.html" aria-label="Close">{icon("x")}</a></div>
  {console_form(c, "ed")}
  <div class="dialog-foot"><button class="btn btn-danger-outline left">{icon("trash", "icon-sm")}Delete</button><a class="btn" href="console-detail.html">Cancel</a><button class="btn btn-primary">Save</button></div>
</div>'''
    w = CONSOLES[6]
    wish = f'''<div class="dialog wish-dlg" role="dialog" aria-modal="true" aria-labelledby="wi-h">
  <div class="dialog-head"><h2 id="wi-h">Add a console to the wishlist</h2><a class="icon-btn" href="wishlist.html" aria-label="Close">{icon("x")}</a></div>
  {console_form(w, "wi")}
  <div class="dialog-foot"><a class="btn" href="wishlist.html">Cancel</a><button class="btn btn-primary">{icon("heart", "icon-sm")}Add to wishlist</button></div>
</div>'''
    confirm = f'''<div class="dialog confirm" role="alertdialog" aria-modal="true" aria-labelledby="del-h" aria-describedby="del-d" id="delete">
  <div class="dialog-body"><h2 id="del-h" style="font-size:20px">Delete “PS5 Slim · Disc edition”?</h2>
    <p id="del-d">The console, its accessories and notes are removed. <b>Your 31 PS5 games stay in your collection.</b></p></div>
  <div class="dialog-foot"><button class="btn">Cancel</button><button class="btn btn-danger">{icon("trash", "icon-sm")}Delete console</button></div>
</div>'''
    main = (f'<div class="scrim"><p class="state-cap">1 · Add (from the Consoles page or the phone + button)</p>{add}</div>'
            f'<div class="scrim"><p class="state-cap">2 · Edit (from the sheet or the card ⋯ menu)</p>{edit}</div>'
            f'<div class="scrim"><p class="state-cap">3 · Add from the Wishlist “Consoles” tab: status pre-set to Wishlist, short form</p>{wish}</div>'
            f'<div class="scrim" style="min-height:0"><p class="state-cap" style="max-width:460px">4 · Delete confirmation</p>{confirm}</div>')
    body = main + spec(
        "Add / edit a console",
        ["Reuses the game dialog (same header, footer, fields, focus handling and phone full-screen layout). No RAWG tab: consoles have no metadata or cover.",
         "Top: a live preview of the generated tile, <b>Platform</b> (required, the ADR-12 list without the PC group: Home consoles, Handheld consoles), <b>Edition / model</b> (free text with suggestions) and <b>Status</b> Owned / Wishlist.",
         "A blue note says how many games will be linked (“31 PS5 games in your collection will show on this console”), updated when the platform changes, so the automatic link is clear before saving.",
         "<b>Owned:</b> condition (New (sealed), Like new, Good, Worn, Faulty), purchase date, price paid, estimated value, serial number, then the accessories editor: one row per accessory with a quantity stepper and remove, plus quick-add chips for common items and “Other accessory”.",
         "<b>Wishlist:</b> only platform, edition, expected price (stored as estimated value) and notes. The other fields appear when the console is marked as owned (from the dialog, the sheet or “I got it”).",
         "Only the platform is required. Money fields accept “449”, “449.99” and “449,99”. Duplicates are allowed (two Switch consoles are normal).",
         "Delete confirmation says the games are not affected."],
        ["Create: <code>POST /api/consoles { platform, edition?, status, condition?, purchaseDate?, purchasePrice?, estimatedValue?, serialNumber?, notes?, accessories? }</code>.",
         "Edit: <code>PATCH /api/consoles/:id</code> (partial). Delete: <code>DELETE /api/consoles/:id</code>.",
         "Link note: game count for the selected platform, from the games list already loaded."],
        [f"{FLAG} Validation: <code>platform</code> non-empty string (not checked against the list, as for games, ADR-4/ADR-12). <code>status</code> ∈ owned | wishlist. <code>condition</code> ∈ new | like-new | good | worn | faulty | null. Prices: integer cents ≥ 0 or null. <code>purchaseDate</code>: real calendar date or null. <code>accessories</code>: ≤ 30 items, <code>name</code> 1–60 chars, <code>quantity</code> 1–99. <code>serialNumber</code> ≤ 60, <code>notes</code> ≤ 2000.",
         "Switching Owned → Wishlist keeps the stored condition/purchase/accessories (hidden, not deleted), so an accidental switch loses nothing."],
        ("Motion (ROM-75)", ["Dialog open 220 ms (fade + rise 8 px from 98 %), close 150 ms; phone full-screen rises 24 px. Delete confirmation 160 / 150 ms. Exactly the existing Modal and ConfirmDelete animations, no new ones.",
                             "When Status switches to Wishlist, the hidden sections collapse at once (layout is never animated); new fields fade in 120 ms in Full and Reduced, instant in Off.",
                             "After Add: the new card fades/scales in at its sorted place with the accent ring, neighbours glide (same as “game added”), toast “PS5 added to Consoles”.",
                             "Accessibility: every field has a visible label; quantity steppers are labelled per accessory (“Quantity of HDMI cable”); the € sign is decorative and the label says “Price paid”; 16 px inputs; Delete is an <code>alertdialog</code> with focus on Cancel."]))
    return doc("console-edit.html", "Add / edit console", body, head_extra="<style>" + CONSOLE_CSS + EDIT_CSS + "</style>")


# ------------------------------------------------------------------ Phone gallery (390 px), light and dark
PHONE_EXTRA = '''
.phone .bottom-nav a { font-size: 11.5px; }
.phone .cgrid { grid-template-columns: repeat(2, 1fr); gap: 16px 12px; }
.phone .ccard .quick { display: none; }
.phone .csum { gap: 6px 18px; padding: 10px 12px; } .phone .csum dd { font-size: 17px; } .phone .csum .delta { display: none; }
.phone .ctile { padding: 8px 10px; } .phone .ctile-name { font-size: 22px; } .phone .ctile-ico { width: 24px; height: 24px; top: 8px; right: 8px; } .phone .ctile-ed { font-size: 12px; }
.phone .ctile.lg .ctile-name { font-size: 34px; } .phone .ctile.lg .ctile-ed { font-size: 14px; }
.m-sheet .band { height: 120px; }
.m-sheet .head { padding: 0 16px; margin-top: -72px; display: grid; grid-template-columns: 170px 1fr; gap: 14px; align-items: end; }
.m-sheet .head .ctile .ctile-name { font-size: 26px; } .m-sheet .head .ctile .ctile-ed { display: none; }
.m-sheet .body { display: grid; gap: 18px; padding: 16px; }
.m-sheet h1 { font-size: 24px; font-weight: 800; line-height: 1.15; } .m-sheet h1 span { display: block; font-size: 16px; font-weight: 600; color: var(--text-2); }
.m-sheet .facts { grid-template-columns: 1fr 1fr; gap: 12px 16px; }
.m-sheet .acc { grid-template-columns: 1fr; }
.m-sheet .mini-covers { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; }
.m-sheet .mini-covers .cover { border-radius: 6px; } .m-sheet .mini-covers .cover-title { font-size: 10px; }
.m-sheet .actions { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.m-back { position: absolute; top: 52px; left: 12px; z-index: 5; background: rgb(0 0 0 / .45); color: #fff; }
.m-dlg { position: absolute; inset: 0; padding-top: 44px; background: var(--surface); display: grid; grid-template-rows: auto 1fr auto; z-index: 50; }
.m-dlg .dialog-head { padding: 10px 16px; } .m-dlg .dialog-head h2 { font-size: 18px; }
.m-dlg .dialog-body { overflow: hidden; padding: 14px 16px; gap: 14px; }
.m-dlg .preview-row { grid-template-columns: 1fr; } .m-dlg .preview-row .ctile { display: none; }
.m-dlg .form-grid { grid-template-columns: 1fr; gap: 12px; }
.m-dlg .segmented { display: grid; grid-template-columns: 1fr 1fr; } .m-dlg .segmented label { justify-content: center; }
.m-dlg .cond-wrap .segmented { grid-template-columns: repeat(3, 1fr); } .m-dlg .cond-wrap label { font-size: 13px; padding: 8px 4px; }
.m-dlg .foot { display: grid; grid-template-columns: 1fr 2fr; gap: 10px; padding: 12px 16px 30px; border-top: 1px solid var(--border); background: var(--surface); }
.m-dlg .foot .btn { min-height: 50px; }
.m-tabs { display: grid; grid-template-columns: 1fr 1fr; }
.m-wl { display: grid; gap: 12px; }
.m-wl .wc { position: relative; display: grid; grid-template-columns: 120px 1fr; gap: 12px; padding: 10px; border: 1px solid var(--border); border-radius: 14px; background: var(--surface); }
.m-wl .wc b { font-size: 15px; display: block; } .m-wl .wc small { color: var(--muted); font-size: 13px; display: block; }
.m-wl .wc .btn { min-height: 40px; margin-top: 6px; }
.m-detail .band { height: 140px; background: radial-gradient(80% 140% at 20% 0%, hsl(var(--h) 80% 55% / .55), transparent 60%), linear-gradient(120deg, hsl(var(--h) 55% 32%), hsl(calc(var(--h) + 40) 50% 18%)); }
.m-detail .head { display: grid; grid-template-columns: 120px 1fr; gap: 14px; align-items: end; padding: 0 16px; margin-top: -84px; }
.m-detail .head h1 { font-size: 21px; font-weight: 800; line-height: 1.2; }
.m-detail .body { display: grid; gap: 16px; padding: 16px; }
.m-detail .segmented { display: grid; grid-template-columns: repeat(4, 1fr); } .m-detail .segmented button { justify-content: center; padding: 6px 2px; font-size: 13px; }
.m-detail .runs-on a.rc { grid-template-columns: 56px 1fr; width: 100%; }
.m-detail .runs-on ul { display: grid; }
.blk-h { font-size: 12px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; color: var(--muted); }
.m-stats { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.m-stats .panel { padding: 12px; } .m-stats .lbl { font-size: 13px; color: var(--muted); font-weight: 600; display: block; } .m-stats .val { font-size: 22px; font-weight: 700; }
.m-stats .wide { grid-column: 1 / -1; }
.hb-row { display: grid; grid-template-columns: 88px 1fr; gap: 8px; align-items: center; font-size: 13px; }
.hb-label { color: var(--text-2); text-align: right; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.hb-track { display: flex; align-items: center; gap: 6px; } .hb-bar { height: 16px; background: var(--accent); border-radius: 0 4px 4px 0; min-width: 2px; } .hb-val { font-size: 12px; color: var(--text-2); }
.hbars { display: grid; gap: 8px; margin-top: 8px; }
.toast { position: absolute; left: 12px; right: 12px; bottom: 100px; z-index: 46; display: flex; align-items: center; gap: 8px; padding: 10px 10px 10px 14px; border-radius: 12px; background: var(--text); color: var(--bg); font-size: 14px; font-weight: 600; box-shadow: var(--pop-shadow); }
.toast .btn { min-height: 36px; background: transparent; color: var(--bg); border-color: color-mix(in srgb, var(--bg) 40%, transparent); }
.toast .grow { flex: 1; }
'''


def ph_top(placeholder="Search your consoles…"):
    return f'''<header class="topbar"><div class="search" role="search">{icon("search")}<input class="input" type="search" placeholder="{placeholder}" aria-label="Search"></div>
    <div class="more-wrap"><button class="icon-btn more-btn" type="button" aria-label="More" aria-expanded="false">{icon("more")}</button></div></header>'''


def p_grid():
    cards = "".join(console_card(c) for c in OWNED_CONSOLES)
    return f'''<div class="scroll">{ph_top()}<div class="content">
  <div class="page-head" style="align-items:center"><div><h1>Consoles</h1><p class="sub">6 consoles · 2 wished</p></div></div>
  {summary_strip()}
  <section class="cgrid">{cards}</section></div></div>'''


def p_sheet(c):
    covers = "".join(cover(g) for g in [g for g in COLLECTION if g[1] == c["platform"]][:4])
    return f'''<div class="scroll m-sheet" style="padding-top:0"><button class="icon-btn m-back" aria-label="Back to consoles">{icon("chevron-left")}</button>
  <div class="band" style="--h:{console_hue(c["platform"])};background:radial-gradient(80% 140% at 20% 0%, hsl(var(--h) 80% 55% / .5), transparent 60%), linear-gradient(120deg, hsl(var(--h) 50% 30%), hsl(calc(var(--h) + 30) 45% 16%))"></div>
  <div class="head">{console_tile(c, "lg")}<h1>{e(c["platform"])}<span>{e(c["edition"])}</span></h1></div>
  <div class="body">
    <div class="segmented" style="display:grid;grid-template-columns:1fr 1fr" role="group" aria-label="Status"><button aria-pressed="true">Owned</button><button aria-pressed="false">Wishlist</button></div>
    <section style="display:grid;gap:8px"><h2 class="blk-h">Your games · {c["games"]}</h2><div class="mini-covers">{covers}</div>
      <a class="btn" href="b-collection-grid.html">See all {c["games"]} {e(c["platform"])} games{icon("arrow-right", "icon-sm")}</a></section>
    <section style="display:grid;gap:8px"><h2 class="blk-h">Details</h2>{facts(c)}</section>
    <section style="display:grid;gap:8px"><h2 class="blk-h">Accessories</h2>{acc_list(c)}</section>
    <p style="padding:12px;background:var(--surface-2);border-radius:8px">{e(c["notes"])}</p>
    <div class="actions"><button class="btn">{icon("edit", "icon-sm")}Edit</button><button class="btn btn-danger-outline">{icon("trash", "icon-sm")}Delete</button></div>
  </div></div>'''


def p_add():
    c = dict(CONSOLES[1], acc=[])
    return f'''<div class="m-dlg" role="dialog" aria-modal="true" aria-label="Add a console">
  <div class="dialog-head"><h2>Add a console</h2><button class="icon-btn" aria-label="Close">{icon("x")}</button></div>
  <div class="dialog-body">
    <div class="field"><label for="m-pl">Platform <span class="req" aria-hidden="true">*</span></label>{platform_select("Switch", "m-pl")}</div>
    <div class="field"><label for="m-ed">Edition / model</label><input class="input" id="m-ed" value="OLED · White"></div>
    <div class="field"><span class="label">Status</span><div class="segmented">{status_seg("m-st", "owned")}</div></div>
    <p class="link-note">{icon("library", "icon-sm")}<span><b>38 Switch games</b> will show on this console.</span></p>
    <div class="field cond-wrap"><span class="label">Condition</span><div class="segmented">{cond_seg("m-c", "like-new")}</div></div>
    <div class="form-grid" style="grid-template-columns:1fr 1fr"><div class="field"><label for="m-p">Price paid</label><div class="money"><span aria-hidden="true">€</span><input class="input" id="m-p" value="349"></div></div>
      <div class="field"><label for="m-v">Est. value</label><div class="money"><span aria-hidden="true">€</span><input class="input" id="m-v" value="260"></div></div></div>
    <div class="field"><label for="m-d">Purchase date</label><input class="input" id="m-d" type="date" value="2022-10-02"></div>
  </div>
  <div class="foot"><button class="btn">Cancel</button><button class="btn btn-primary">Add console</button></div>
</div>'''


def p_wishlist(toast=False):
    rows = "".join(f'''<article class="wc">{console_tile(c)}<div><b>{e(c["platform"])} {e(c["edition"])}</b><small>Expected {eur(c["value"])} · {plural(c["games"])} ready</small>
      <small style="font-style:italic">“{e(c["notes"])}”</small><button class="btn btn-sm">{icon("box", "icon-sm")}I got it</button></div></article>''' for c in WISH_CONSOLES[(1 if toast else 0):])
    t = (f'<div class="toast" role="status"><span class="grow">PS5 Pro moved to Consoles</span><button class="btn btn-sm">Add details</button><button class="btn btn-sm">Undo</button></div>'
         if toast else "")
    return f'''<div class="scroll">{ph_top("Search your wishlist…")}<div class="content">
  <div class="page-head"><div><h1>Wishlist</h1><p class="sub">22 games · 2 consoles</p></div></div>
  <div class="segmented m-tabs" role="tablist" aria-label="Wishlist type"><button role="tab" aria-selected="false" aria-pressed="false">Games 22</button><button role="tab" aria-selected="true" aria-pressed="true">Consoles {len(WISH_CONSOLES) - (1 if toast else 0)}</button></div>
  <section class="m-wl">{rows}</section></div></div>{t}'''


def p_game():
    g = COLLECTION[1]  # Elden Ring, PS5
    seg = "".join(f'<button aria-pressed="{"true" if k == g[2] else "false"}">{STATUS_LABEL[k]}</button>' for k in ("owned", "playing", "completed", "wishlist"))
    return f'''<div class="scroll m-detail" style="padding-top:0"><button class="icon-btn m-back" aria-label="Back">{icon("chevron-left")}</button>
  <div class="band" style="--h:{g[6]}"></div>
  <div class="head">{cover(g)}<div><h1>{e(g[0])}</h1><p class="muted" style="font-size:14px">PS5 · Feb 25, 2022</p></div></div>
  <div class="body">
    <div class="segmented" role="group" aria-label="Status">{seg}</div>
    <div>{stars(10)}</div>
    <section style="display:grid;gap:8px"><h2 class="blk-h">Plays on your console</h2>{runs_on("PS5")}</section>
    <p style="padding:12px;background:var(--surface-2);border-radius:8px">{e(g[8])}</p>
  </div></div>'''


def p_stats():
    per = [(c["platform"], c["games"]) for c in sorted(OWNED_CONSOLES, key=lambda c: -c["games"])]
    mx = max(v for _, v in per)
    bars = "".join(f'<div class="hb-row"><span class="hb-label">{e(k)}</span><span class="hb-track"><span class="hb-bar" style="width:{max(v / mx * 100, 1):.0f}%"></span><span class="hb-val">{v}</span></span></div>' for k, v in per)
    return f'''<div class="scroll">{ph_top("Search your games…")}<div class="content">
  <div class="page-head"><div><h1>Statistics</h1><p class="sub">Scrolled to “Consoles”</p></div></div>
  <h2 style="font-size:19px;font-weight:800;display:flex;gap:8px;align-items:center">{icon("console")}Consoles</h2>
  <div class="m-stats">
    <section class="panel"><span class="lbl">Consoles</span><span class="val">6</span><small class="muted">+ 2 wished</small></section>
    <section class="panel"><span class="lbl">Total paid</span><span class="val">{eur(CONSOLE_PAID)}</span></section>
    <section class="panel wide"><span class="lbl">Estimated value</span><span class="val">{eur(CONSOLE_VALUE)}</span> <small class="muted">↓ −{eur(CONSOLE_PAID - CONSOLE_VALUE)} vs paid</small></section>
    <section class="panel wide"><span class="lbl">Games per console</span><div class="hbars">{bars}</div>
      <p class="muted" style="font-size:13px;margin-top:8px">No console: Xbox Series X (7), PC (29)</p></section>
  </div></div></div>'''


def consoles_phone():
    css = "<style>" + PHONE_CSS + pages_login.MENU_CSS + CONSOLE_CSS + PAGE_CSS + DETAIL_CSS + EDIT_CSS + PHONE_EXTRA + '''
.ph-row { display: grid; gap: 6px; } .ph-row > h2 { font-size: 22px; font-weight: 800; padding: 0 20px; } .ph-row > p { color: var(--text-2); padding: 0 20px; max-width: 90ch; }
</style>'''
    pf = phone_frame
    light = "".join([
        pf("1 · Consoles grid (bottom bar: 4 tabs)", p_grid(), nav="consoles", theme="light"),
        pf("2 · Console sheet", p_sheet(CONSOLES[0]), nav="consoles", fab=False, theme="light"),
        pf("3 · Add a console (full screen)", p_add(), nav=None, theme="light"),
        pf("4 · Wishlist › Consoles tab", p_wishlist(), nav="wishlist", theme="light"),
        pf("5 · Game sheet: “Plays on your console”", p_game(), nav="collection", fab=False, theme="light"),
        pf("6 · Statistics: Consoles section", p_stats(), nav="stats", fab=False, theme="light"),
    ])
    dark = "".join([
        pf("1 · Consoles grid, dark", p_grid(), nav="consoles", theme="dark"),
        pf("2 · Console sheet, dark", p_sheet(CONSOLES[1]), nav="consoles", fab=False, theme="dark"),
        pf("3 · Add a console, dark", p_add(), nav=None, theme="dark"),
        pf("4 · “I got it”: toast with Add details / Undo, dark", p_wishlist(toast=True), nav="wishlist", theme="dark"),
        pf("5 · Game sheet, dark", p_game(), nav="collection", fab=False, theme="dark"),
        pf("6 · Statistics, dark", p_stats(), nav="stats", fab=False, theme="dark"),
    ])
    main = f'''<div class="content" style="max-width:1500px;margin:0 auto;width:100%">
  <div class="page-head"><div><h1>Consoles on the phone (390 × 844)</h1>
    <p class="sub">The bottom bar gets a 4th tab, <b>Consoles</b>, between Collection and Wishlist (each tab stays ≥ 90 px wide and 52 px tall). The + button adds a console on the Consoles tab and a game everywhere else. The “More” (⋯) menu does not change: it keeps Display, Sign out and the version. Desktop dark theme: use the theme button on any page or add <code>?theme=dark</code>.</p></div></div>
  <section class="ph-row"><h2>Light theme</h2><div class="phones">{light}</div></section>
  <section class="ph-row"><h2>Dark theme</h2><div class="phones">{dark}</div></section>
</div>'''
    body = main + spec(
        "Consoles — phone layout",
        ["Grid: 2 tiles per row, totals strip on 2 lines (the “vs paid” difference is dropped to save space; it is on the sheet).",
         "Sheet: games first (covers + “See all”), then details, accessories, notes, Edit / Delete at the bottom within thumb reach.",
         "Add / Edit: full-screen dialog like Add game, buttons pinned at the bottom. Condition as a 3 + 2 segmented grid (no select, to keep one tap).",
         "Wishlist: a <b>Games | Consoles</b> switch at the top (desktop: same switch, see wishlist.html). “I got it” moves the console to Consoles at once; the toast offers <b>Add details</b> (opens Edit on the purchase section) and <b>Undo</b>.",
         "Game sheet: “Plays on your console” lists your consoles with the same platform; if none, a muted line with an “Add a console” link. Hidden for platforms of the PC group (Steam, Emulation, Hack)."],
        ["Same data as the desktop screens. No phone-specific API."],
        ["None beyond the console routes."],
        ("Accessibility and motion", ["Bottom bar labels are 11.5 px bold with a 24 px icon; the active tab has <code>aria-current=\"page\"</code> and a thicker icon, not only colour.",
                                      "Wishlist switch: <code>role=\"tablist\"</code> with two tabs, the count is part of the name (“Consoles, 2”).",
                                      "Motion: full-screen dialog rises 24 px / 260 ms; toast rises 12 px; the “I got it” card leaves like a deleted card (fade + 96 %, neighbours glide). Reduced = fades only, Off = instant; toast and Undo always shown."]))
    return doc("consoles-phone.html", "Consoles — phone, light and dark", body, head_extra=css)
