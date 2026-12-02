"""Direction A main screen, statistics, empty states, mobile, overview."""
from common import *  # noqa: F401,F403
from common import e
import pages_photo as P
import pages_login
from pages_b import app


# ================================================================== Direction A
def direction_a():
    playing = [g for g in COLLECTION if g[2] == "playing"]
    hero = COLLECTION[0]

    def tile(g):
        t, p, s, r, rel = g[:5]
        st_icon = {"playing": "▶", "completed": "✓", "owned": "", "wishlist": "♥"}[s]
        return f'''<article class="a-tile">
  <a class="card-link" href="game-detail.html" aria-label="{e(t)}, {e(p)}, {STATUS_LABEL[s]}"></a>
  <div class="cover wide" style="--h:{g[6]}" aria-hidden="true"></div>
  <div class="a-scrim" aria-hidden="true"></div>
  <span class="a-status {s}">{st_icon} {STATUS_LABEL[s]}</span>
  <div class="a-info"><h3>{e(t)}</h3><p><span class="a-plat">{e(p)}</span>{year(rel)}<span class="a-stars">{stars(r, show_num=False) if r else ""}</span></p></div>
</article>'''

    def chip(lbl, on=False):
        return f'<button class="a-chip" aria-pressed="{"true" if on else "false"}" data-toggle>{lbl}</button>'

    tiles = "\n".join(tile(g) for g in COLLECTION if g[0] != "Celeste Classic")
    row = "\n".join(tile(g) for g in playing)
    css = '''<style>
/* Direction A "Showcase": dark-first, cinematic, landscape art, text over imagery */
:root { --bg:#f3f1f8; --surface:#ffffff; --surface-2:#ebe7f3; --border:#dcd6e8; --border-strong:#8b84a0; --text:#16121f; --text-2:#433c52; --muted:#5c5470;
  --accent:#7c3aed; --accent-hover:#6d28d9; --on-accent:#fff; --accent-soft:#efe7fe; --accent-text:#6d28d9; }
:root[data-theme="dark"] { --bg:#09080d; --surface:#14121b; --surface-2:#1d1a27; --border:#2a2636; --border-strong:#6f6886; --text:#f3f0fa; --text-2:#cfc8dd; --muted:#a59db6;
  --accent:#c4a1ff; --accent-hover:#d5bbff; --on-accent:#1a0b33; --accent-soft:#2a1f45; --accent-text:#d2b8ff; }
@media (prefers-color-scheme: dark) { :root:where(:not([data-theme="light"])) { --bg:#09080d; --surface:#14121b; --surface-2:#1d1a27; --border:#2a2636; --border-strong:#6f6886; --text:#f3f0fa; --text-2:#cfc8dd; --muted:#a59db6;
  --accent:#c4a1ff; --accent-hover:#d5bbff; --on-accent:#1a0b33; --accent-soft:#2a1f45; --accent-text:#d2b8ff; } }
.a-head { position: sticky; top: 0; z-index: 20; display: flex; align-items: center; gap: 24px; padding: 14px 40px; background: color-mix(in srgb, var(--bg) 80%, transparent); backdrop-filter: blur(14px); }
.a-logo { font-weight: 900; letter-spacing: .14em; font-size: 15px; text-transform: uppercase; display: flex; align-items: center; gap: 10px; color: var(--text); text-decoration: none; }
.a-logo span { color: var(--accent-text); }
.a-tabs { display: flex; gap: 4px; }
.a-tabs a { padding: 8px 14px; border-radius: 999px; color: var(--text-2); text-decoration: none; font-weight: 700; font-size: 15px; }
.a-tabs a[aria-current="page"] { background: var(--text); color: var(--bg); }
.a-head .spacer { flex: 1; }
.a-hero { position: relative; margin: 8px 40px 0; min-height: 360px; border-radius: 22px; overflow: hidden; display: flex; align-items: flex-end; }
.a-hero .cover { position: absolute; inset: 0; aspect-ratio: auto; border-radius: 0; }
.a-hero::after { content: ""; position: absolute; inset: 0; background: linear-gradient(90deg, rgb(5 3 10 / .88) 0%, rgb(5 3 10 / .55) 45%, transparent 75%); }
.a-hero-body { position: relative; z-index: 1; padding: 40px; max-width: 620px; color: #fff; display: grid; gap: 12px; }
.a-eyebrow { font-size: 13px; font-weight: 800; letter-spacing: .14em; text-transform: uppercase; color: #e0ccff; }
.a-hero h1 { font-size: 48px; font-weight: 900; letter-spacing: -.03em; line-height: 1.05; }
.a-hero p { color: #e9e4f3; font-size: 16px; }
.a-hero .stars .empty { stroke: rgb(255 255 255 / .5); }
.a-hero .rating-num { color: #e9e4f3; }
.a-hero .btn { border-color: rgb(255 255 255 / .6); background: rgb(255 255 255 / .1); color: #fff; }
.a-hero .btn-primary { background: #fff; color: #16121f; border-color: #fff; }
.a-section { padding: 28px 40px 0; display: grid; gap: 14px; }
.a-section h2 { font-size: 22px; font-weight: 800; letter-spacing: -.01em; display: flex; align-items: baseline; gap: 12px; }
.a-section h2 small { font-size: 15px; font-weight: 600; color: var(--muted); }
.a-row { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(300px, 1fr); gap: 16px; overflow-x: auto; padding-bottom: 6px; scroll-snap-type: x mandatory; }
.a-row .a-tile { scroll-snap-align: start; }
.a-bar { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
.a-chip { min-height: 38px; padding: 6px 16px; border-radius: 999px; border: 1px solid var(--border-strong); background: transparent; color: var(--text-2); font-weight: 700; font-size: 14px; cursor: pointer; }
.a-chip[aria-pressed="true"] { background: var(--accent); border-color: var(--accent); color: var(--on-accent); }
.a-bar .sep { width: 1px; height: 24px; background: var(--border); margin: 0 6px; }
.a-bar .right { margin-left: auto; display: flex; gap: 8px; }
.a-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 18px; padding-bottom: 48px; }
.a-tile { position: relative; border-radius: 14px; overflow: hidden; isolation: isolate; }
.a-tile .cover { border-radius: 0; box-shadow: none; transition: transform .25s ease; }
.a-tile:hover .cover { transform: scale(1.04); }
.a-scrim { position: absolute; inset: 0; background: linear-gradient(0deg, rgb(5 3 10 / .92) 0%, rgb(5 3 10 / .45) 45%, transparent 70%); }
.a-status { position: absolute; top: 10px; left: 10px; z-index: 1; padding: 3px 10px; border-radius: 999px; font-size: 12px; font-weight: 800; color: #fff; background: rgb(10 6 18 / .72); backdrop-filter: blur(6px); }
.a-info { position: absolute; left: 14px; right: 14px; bottom: 12px; color: #fff; }
.a-info h3 { font-size: 17px; font-weight: 800; line-height: 1.2; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.a-info p { display: flex; align-items: center; gap: 8px; font-size: 13px; color: #e4def0; margin-top: 4px; }
.a-plat { font-weight: 800; }
.a-stars { margin-left: auto; }
.a-stars .stars { color: #ffc94d; } .a-stars .full { fill: #ffc94d; stroke: #ffc94d; } .a-stars .empty { stroke: rgb(255 255 255 / .45); }
.a-tile .card-link { z-index: 3; border-radius: 14px; }
.a-tile:focus-within { outline: 3px solid var(--accent); outline-offset: 3px; }
@media (max-width: 760px) {
  .a-head { padding: 10px 16px; gap: 10px; } .a-tabs { display: none; }
  .a-hero { margin: 4px 16px 0; min-height: 300px; } .a-hero-body { padding: 22px; } .a-hero h1 { font-size: 32px; }
  .a-section { padding: 22px 16px 0; } .a-grid { grid-template-columns: 1fr; } .a-row { grid-auto-columns: 84%; }
}
</style>'''
    body = f'''<header class="a-head">
  <a class="a-logo" href="a-collection.html">{icon("gamepad")}Games<span>·</span>Collection</a>
  <nav class="a-tabs" aria-label="Main"><a href="a-collection.html" aria-current="page">Library</a><a href="wishlist.html">Wishlist</a><a href="statistics.html">Stats</a></nav>
  <span class="spacer"></span>
  <button class="icon-btn" aria-label="Search">{icon("search")}</button>
  {theme_btn()}
  <a class="btn btn-primary" href="add-game.html">{icon("plus", "icon-sm")}Add game</a>
</header>
<main id="main">
<section class="a-hero" aria-label="Continue playing">
  <div class="cover" style="--h:{hero[6]}" aria-hidden="true"></div>
  <div class="a-hero-body">
    <span class="a-eyebrow">Continue playing · last updated 2 days ago</span>
    <h1>{e(hero[0])}</h1>
    <p>{e(hero[1])} · {year(hero[4])} · {e(", ".join(hero[5]))}</p>
    <div>{stars(hero[3])}</div>
    <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:6px"><a class="btn btn-primary" href="game-detail.html">Open game</a><button class="btn">{icon("check", "icon-sm")}Mark completed</button></div>
  </div>
</section>
<section class="a-section" aria-labelledby="np-h"><h2 id="np-h">Now playing <small>{len(playing)} games</small></h2>
  <div class="a-row">{row}</div></section>
<section class="a-section" aria-labelledby="lib-h"><h2 id="lib-h">Library <small>{TOTALS["collection"]} games</small></h2>
  <div class="a-bar" role="toolbar" aria-label="Filters">
    {chip("All", True)}{chip("Owned")}{chip("Playing")}{chip("Completed")}<span class="sep" aria-hidden="true"></span>
    {chip("Switch")}{chip("PS5")}{chip("PC")}{chip("PS4")}{chip("Xbox")}
    <div class="right"><button class="btn btn-sm">{icon("sort", "icon-sm")}Title A–Z</button><button class="btn btn-sm">{icon("filter", "icon-sm")}More filters</button></div>
  </div>
  <div class="a-grid">{tiles}</div>
</section>
</main>''' + spec(
        "Direction A — “Showcase” (not selected, kept for reference)",
        ["Dark-first, cinematic look inspired by console dashboards: a large “Continue playing” hero, a horizontal “Now playing” row, then the library as large landscape (16:9) tiles.",
         "Titles, platform and stars sit on the artwork behind a dark gradient. Filters are a single chip bar (status + platform) with a “More filters” drawer.",
         "Uses RAWG imagery in its native landscape format, so no cropping.",
         "Light theme keeps the tiles dark (text over art needs the scrim) with a light page around them."],
        ["Same <code>GET /api/games</code> as Direction B.",
         "Hero = most recently updated game with status <i>playing</i> (<code>sort=updatedAt&amp;order=desc</code>).",
         "Hero uses the RAWG background image, so the cached cover needs to be high-res (≥ 1280 px wide). Today’s cover cache size should be checked."],
        ["None required. Possible: cache a larger cover size for the hero.",
         "Trade-offs vs B: about 3–4 tiles per row instead of 6–7 (more scrolling with 100+ games); text-on-image needs a strong scrim to keep 4.5:1 contrast; manual entries without art look weaker."])
    return doc("a-collection.html", "Direction A — Showcase (collection)", f'<div class="dir-a">{body}</div>', head_extra=css)


# ================================================================== Statistics
STATUS_SPLIT = [("owned", 71), ("playing", 6), ("completed", 49), ("wishlist", 22)]
RATINGS = [("≤3", 2), ("4", 3), ("5", 5), ("6", 9), ("7", 17), ("8", 25), ("9", 21), ("10", 12)]
GENRES = [("Action", 58), ("RPG", 41), ("Adventure", 37), ("Indie", 30), ("Platformer", 22), ("Shooter", 14), ("Simulation", 11), ("Racing", 8)]
ADDED = [("Dec", 4, "2025"), ("Jan", 7, "2026"), ("Feb", 3, "2026"), ("Mar", 12, "2026"), ("Apr", 5, "2026"), ("May", 6, "2026"),
         ("Jun", 9, "2026"), ("Jul", 4, "2026"), ("Aug", 3, "2026"), ("Sep", 8, "2026"), ("Oct", 6, "2026"), ("Nov", 11, "2026")]


def hbars(items, unit="games"):
    mx = max(v for _, v in items)
    rows = "".join(
        f'<div class="hb-row"><span class="hb-label">{e(k)}</span><span class="hb-track">'
        f'<span class="hb-bar" style="width:{v / mx * 100:.1f}%" tabindex="0" data-tip="{e(k)}: {v} {unit}" aria-label="{e(k)}: {v} {unit}"></span>'
        f'<span class="hb-val">{v}</span></span></div>' for k, v in items)
    return f'<div class="hbars">{rows}</div>'


def table(head, items):
    rows = "".join(f"<tr><th scope=row>{e(str(k))}</th><td>{v}</td></tr>" for k, v in items)
    return f'<details class="tbl"><summary>Show as table</summary><table><thead><tr><th scope="col">{head[0]}</th><th scope="col">{head[1]}</th></tr></thead><tbody>{rows}</tbody></table></details>'


def columns(items, label_idx=None, unit="games", tips=None):
    mx = max(it[1] for it in items)
    label_idx = label_idx or set()
    cols = []
    for i, it in enumerate(items):
        k, v = it[0], it[1]
        tip = tips[i] if tips else f"{k}: {v} {unit}"
        lab = f'<span class="col-val">{v}</span>' if (i in label_idx) else ""
        cols.append(f'<div class="col"><div class="col-plot">{lab}<span class="col-bar" style="height:{v / mx * 100:.1f}%" tabindex="0" data-tip="{e(tip)}" aria-label="{e(tip)}"></span></div><span class="col-x">{e(k)}</span></div>')
    return f'<div class="cols-chart">{"".join(cols)}</div>'


CONS_GAMES = [(c["platform"], c["games"]) for c in sorted(OWNED_CONSOLES, key=lambda c: -c["games"])]


def value_bars():
    mx = max(max(c["price"], c["value"]) for c in OWNED_CONSOLES)
    rows = "".join(
        f'<div class="vb-row"><span class="hb-label">{e(c["platform"])}</span><span class="vb-pair">'
        f'<span class="vb paid" style="width:{c["price"] / mx * 100:.1f}%" tabindex="0" data-tip="{e(c["platform"])} paid {eur(c["price"])}" aria-label="{e(c["platform"])}: paid {eur(c["price"])}"></span>'
        f'<span class="vb est" style="width:{c["value"] / mx * 100:.1f}%" tabindex="0" data-tip="{e(c["platform"])} estimated {eur(c["value"])}" aria-label="{e(c["platform"])}: estimated {eur(c["value"])}"></span></span></div>'
        for c in OWNED_CONSOLES)
    legend = '<ul class="legend" style="margin-top:12px;font-size:14px"><li><span class="sw" style="background:var(--text-2)"></span>Paid</li><li><span class="sw" style="background:var(--accent);outline:1px solid var(--accent)"></span>Estimated value</li></ul>'
    return f'<div class="hbars">{rows}</div>{legend}'


def statistics():
    total = sum(v for _, v in STATUS_SPLIT)
    stack = "".join(
        f'<span class="seg" style="flex:{v};background:var(--{k})" tabindex="0" data-tip="{STATUS_LABEL[k]}: {v} games ({v / total * 100:.0f}%)" aria-label="{STATUS_LABEL[k]}: {v} games"></span>'
        for k, v in STATUS_SPLIT)
    legend = "".join(
        f'<li><span class="sw" style="background:var(--{k})"></span>{STATUS_LABEL[k]}<b class="tnum">{v}</b><span class="muted tnum">{v / total * 100:.0f}%</span></li>'
        for k, v in STATUS_SPLIT)
    css = '''<style>
.stats { display: grid; grid-template-columns: repeat(12, 1fr); gap: 16px; }
.stats > * { min-width: 0; }
.span-4 { grid-column: span 4; } .span-6 { grid-column: span 6; } .span-8 { grid-column: span 8; } .span-12 { grid-column: span 12; } .span-3 { grid-column: span 3; }
.hero-tile { display: grid; gap: 4px; align-content: center; }
.hero-num { font-size: 64px; font-weight: 700; letter-spacing: -.03em; line-height: 1; }
.tile { display: grid; gap: 4px; align-content: start; }
.tile .lbl { font-size: 14px; color: var(--muted); font-weight: 600; }
.tile .val { font-size: 30px; font-weight: 700; letter-spacing: -.02em; }
.tile .val small { font-size: 16px; color: var(--muted); font-weight: 600; }
.meter { height: 8px; border-radius: 4px; background: color-mix(in srgb, var(--completed) 22%, var(--surface)); overflow: hidden; margin-top: 8px; }
.meter > span { display: block; height: 100%; background: var(--completed); border-radius: 4px; }
.chart-h { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; margin-bottom: 16px; }
.stack { display: flex; gap: 2px; height: 24px; margin: 8px 0 16px; }
.stack .seg { min-width: 4px; }
.stack .seg:first-child { border-radius: 4px 0 0 4px; } .stack .seg:last-child { border-radius: 0 4px 4px 0; }
.legend { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 10px 24px; font-size: 15px; }
.legend li { display: flex; align-items: center; gap: 8px; }
.legend .sw { width: 12px; height: 12px; border-radius: 3px; }
.hbars { display: grid; gap: 10px; }
.hb-row { display: grid; grid-template-columns: 110px 1fr; gap: 12px; align-items: center; font-size: 14px; }
.hb-label { color: var(--text-2); text-align: right; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.hb-track { display: flex; align-items: center; gap: 8px; }
.hb-bar { height: 20px; background: var(--accent); border-radius: 0 4px 4px 0; position: relative; }
.hb-val { font-size: 13px; color: var(--text-2); font-variant-numeric: tabular-nums; }
.cols-chart { display: flex; height: 230px; }
.col { flex: 1; display: grid; grid-template-rows: 1fr 26px; }
.col-plot { position: relative; display: flex; flex-direction: column; justify-content: flex-end; align-items: center; border-bottom: 1px solid var(--border-strong); }
.col-bar { width: min(24px, 70%); background: var(--accent); border-radius: 4px 4px 0 0; position: relative; }
.col-val { font-size: 13px; color: var(--text-2); font-weight: 600; margin-bottom: 4px; font-variant-numeric: tabular-nums; }
.col-x { font-size: 13px; color: var(--muted); text-align: center; padding-top: 6px; }
[data-tip] { cursor: default; }
[data-tip]:hover::after, [data-tip]:focus-visible::after { content: attr(data-tip); position: absolute; z-index: 5; left: 50%; bottom: calc(100% + 8px); translate: -50% 0; white-space: nowrap;
  background: var(--text); color: var(--bg); font-size: 13px; font-weight: 600; padding: 5px 9px; border-radius: 6px; pointer-events: none; }
.hb-bar[data-tip]:hover::after, .hb-bar[data-tip]:focus-visible::after { left: auto; right: 0; translate: 0 0; }
.stack .seg { position: relative; }
[data-tip]:hover, [data-tip]:focus-visible { filter: brightness(1.12); }
.vb-row { display: grid; grid-template-columns: 110px 1fr; gap: 12px; align-items: center; font-size: 14px; }
.vb-pair { display: grid; gap: 3px; }
.vb { display: block; height: 10px; border-radius: 0 3px 3px 0; position: relative; }
.vb.paid { background: var(--text-2); } .vb.est { background: var(--accent); }
.tbl { margin-top: 14px; font-size: 14px; }
.tbl summary { cursor: pointer; color: var(--accent-text); font-weight: 600; width: max-content; border-radius: 4px; }
.tbl table { margin-top: 8px; border-collapse: collapse; min-width: 220px; }
.tbl th, .tbl td { text-align: left; padding: 4px 16px 4px 0; border-bottom: 1px solid var(--border); font-variant-numeric: tabular-nums; }
.tbl th[scope=row] { font-weight: 500; }
@media (max-width: 1100px) { .span-3 { grid-column: span 6; } .span-4, .span-8 { grid-column: span 12; } }
@media (max-width: 760px) { .stats { grid-template-columns: 1fr 1fr; gap: 12px; } .span-3 { grid-column: span 1; } .span-4, .span-6, .span-8, .span-12 { grid-column: 1 / -1; } .hero-num { font-size: 52px; } .tile .val { font-size: 26px; } }
</style>'''
    added_tips = [f"{m} {y}: {v} games added" for m, v, y in ADDED]
    main = f'''<div class="page-head"><div><h1>Statistics</h1><p class="sub">Your collection at a glance · updated live</p></div></div>
<div class="stats">
  <section class="panel hero-tile span-4" aria-label="Games in collection"><span class="muted" style="font-weight:600">Games in your collection</span><span class="hero-num">{TOTALS["collection"]}</span><span class="muted" style="font-size:14px">plus {TOTALS["wishlist"]} on the wishlist</span></section>
  <section class="panel span-8"><div class="chart-h"><div><h2>By status</h2><p class="panel-sub">All {total} games, including the wishlist</p></div></div>
    <div class="stack" role="img" aria-label="Status split: Owned 71, Playing 6, Completed 49, Wishlist 22">{stack}</div>
    <ul class="legend">{legend}</ul>
    {table(("Status", "Games"), [(STATUS_LABEL[k], v) for k, v in STATUS_SPLIT])}</section>

  <section class="panel tile span-3"><span class="lbl">Completed</span><span class="val">49 <small>39%</small></span><div class="meter" role="img" aria-label="39% of the collection completed"><span style="width:39%"></span></div></section>
  <section class="panel tile span-3"><span class="lbl">Playing now</span><span class="val">6</span><span class="muted" style="font-size:14px">Baldur’s Gate 3, FF VII Rebirth +4</span></section>
  <section class="panel tile span-3"><span class="lbl">Not started (owned)</span><span class="val">71</span><span class="muted" style="font-size:14px">Your backlog</span></section>
  <section class="panel tile span-3"><span class="lbl">Average rating</span><span class="val">7.7 <small>/ 10</small></span><span class="muted" style="font-size:14px">94 of 126 games rated</span></section>

  <section class="panel span-6"><div class="chart-h"><div><h2>Games per platform</h2><p class="panel-sub">Collection only</p></div></div>
    {hbars(PLATFORM_COUNTS)}{table(("Platform", "Games"), PLATFORM_COUNTS)}</section>
  <section class="panel span-6"><div class="chart-h"><div><h2>Top genres</h2><p class="panel-sub">A game can have several genres</p></div></div>
    {hbars(GENRES)}{table(("Genre", "Games"), GENRES)}</section>

  <section class="panel span-6 cols-wrap"><div class="chart-h"><div><h2>Rating distribution</h2><p class="panel-sub">Your ratings, 1–10</p></div></div>
    {columns(RATINGS, label_idx={5}, unit="games")}
    {table(("Rating", "Games"), RATINGS)}</section>
  <section class="panel span-6 cols-wrap"><div class="chart-h"><div><h2>Games added per month</h2><p class="panel-sub">Last 12 months · Dec 2025 – Nov 2026</p></div></div>
    {columns(ADDED, label_idx={3, 11}, tips=added_tips)}
    {table(("Month", "Games added"), [(f"{m} {y}", v) for m, v, y in ADDED])}</section>
  <h2 class="span-12" id="cons-h" style="font-size:20px;font-weight:800;display:flex;gap:8px;align-items:center;margin-top:8px">{icon("console")}Consoles <a class="btn btn-ghost btn-sm" href="consoles.html" style="margin-left:auto">Open Consoles{icon("arrow-right", "icon-sm")}</a></h2>
  <section class="panel tile span-3"><span class="lbl">Consoles owned</span><span class="val">{len(OWNED_CONSOLES)}</span><span class="muted" style="font-size:14px">plus {len(WISH_CONSOLES)} on the wishlist</span></section>
  <section class="panel tile span-3"><span class="lbl">Total paid</span><span class="val">{eur(CONSOLE_PAID)}</span><span class="muted" style="font-size:14px">6 of 6 consoles have a price</span></section>
  <section class="panel tile span-3"><span class="lbl">Estimated value</span><span class="val">{eur(CONSOLE_VALUE)}</span><span class="muted" style="font-size:14px;display:inline-flex;gap:4px;align-items:center">{icon("arrow-down", "icon-sm")}−{eur(CONSOLE_PAID - CONSOLE_VALUE)} vs paid (−{(CONSOLE_PAID - CONSOLE_VALUE) * 100 // CONSOLE_PAID}%)</span></section>
  <section class="panel tile span-3"><span class="lbl">Games with a console</span><span class="val">90 <small>of 126</small></span><span class="muted" style="font-size:14px">36 without: PC 29, Xbox Series X 7</span></section>
  <section class="panel span-6"><div class="chart-h"><div><h2>Games per console</h2><p class="panel-sub">Collection games with the same platform</p></div></div>
    {hbars(CONS_GAMES)}{table(("Console", "Games"), CONS_GAMES)}</section>
  <section class="panel span-6"><div class="chart-h"><div><h2>Value per console</h2><p class="panel-sub">Paid vs estimated, euros</p></div></div>
    {value_bars()}{table(("Console", "Paid / estimated"), [(console_name(c), f"{eur(c['price'])} / {eur(c['value'])}") for c in OWNED_CONSOLES])}</section>
</div>'''
    body = app("stats", main, filters=False) + spec(
        "Statistics dashboard",
        ["One hero number (games in collection), four stat tiles (completed with a progress meter, playing now, backlog, average rating).",
         "Status split as one stacked bar with legend and values; games per platform and top genres as horizontal bars; rating distribution and games added per month as columns.",
         "Every chart has a hover/focus tooltip and a “Show as table” view, so nothing depends on colour or on a mouse.",
         "Status colours are the same as everywhere else in the app. Single-series charts use the accent colour.",
         "<b>Consoles (ROM-82):</b> a “Consoles” section at the end of the page: consoles owned (+ wished), total paid, estimated value with the difference (arrow + sign + words), games that have a console. “Games per console” bars, and “Value per console” as paired bars (paid in grey, estimated in accent, with a legend, tooltips and a table). The section is hidden when there are no consoles."],
        ["Everything is computed client-side from <code>GET /api/games</code> (full list): counts by <code>status</code>, <code>platform</code>, <code>genres</code>, <code>rating</code> and <code>createdAt</code> month.",
         "Consoles: <code>GET /api/consoles</code> (full list), sums of <code>purchasePrice</code> / <code>estimatedValue</code> (nulls skipped, “N of M have a price”), game counts by matching <code>platform</code>.",
         "No charting library needed: bars are plain HTML/CSS (as in this mockup) or inline SVG."],
        ["None required for v1.",
         "Optional later: <code>GET /api/stats</code> if the collection gets very large.",
         f"{FLAG} Not shown, would need data: “completed this year” / time-to-complete needs a <code>completedAt</code> date (or status history). Ask the board if they want it."],
        ("Accessibility", ["Status palette checked for colour-blind separation in both themes; labels are always shown next to colours.",
                           "Bars are keyboard-focusable and show the same tooltip on focus."]))
    return doc("statistics.html", "Statistics dashboard", body, head_extra=css)


# ================================================================== Empty states
def empty_states():
    css = '''<style>
.states { display: grid; grid-template-columns: repeat(auto-fit, minmax(400px, 1fr)); gap: 20px; }
.state-frame { background: var(--surface); border: 1px solid var(--border); border-radius: 16px; overflow: hidden; display: grid; grid-template-rows: auto 1fr; }
.state-cap { padding: 10px 16px; font-size: 13px; font-weight: 700; color: var(--muted); border-bottom: 1px solid var(--border); background: var(--surface-2); letter-spacing: .04em; text-transform: uppercase; }
.empty { display: grid; justify-items: center; text-align: center; gap: 12px; padding: 44px 28px; }
.empty h2 { font-size: 22px; font-weight: 800; }
.empty p { max-width: 42ch; color: var(--text-2); }
.empty .actions { display: flex; gap: 10px; flex-wrap: wrap; justify-content: center; margin-top: 6px; }
.shelf-art { display: flex; gap: 10px; align-items: flex-end; margin-bottom: 6px; }
.shelf-art span { width: 56px; aspect-ratio: 3/4; border-radius: 8px; border: 2px dashed var(--border-strong); }
.shelf-art span:nth-child(2) { width: 68px; border-style: solid; border-color: var(--accent); background: var(--accent-soft); display: grid; place-items: center; color: var(--accent-text); }
.shelf-art span:nth-child(1) { rotate: -8deg; } .shelf-art span:nth-child(3) { rotate: 8deg; }
.ico-circle { width: 64px; height: 64px; border-radius: 50%; background: var(--surface-2); display: grid; place-items: center; color: var(--text-2); }
.skel { display: grid; grid-template-columns: repeat(4, 1fr); gap: 16px; padding: 24px; }
.skel div { display: grid; gap: 8px; }
.skel i { display: block; border-radius: 8px; background: linear-gradient(90deg, var(--surface-2), var(--surface-3), var(--surface-2)); background-size: 200% 100%; animation: sh 1.4s infinite linear; }
.skel i:first-child { aspect-ratio: 3/4; border-radius: 10px; } .skel i:nth-child(2) { height: 14px; } .skel i:nth-child(3) { height: 12px; width: 60%; }
@keyframes sh { to { background-position: -200% 0; } }
@media (prefers-reduced-motion: reduce) { .skel i { animation: none; } }
.inline-banner { margin: 20px; }
</style>'''
    main = f'''<div class="page-head"><div><h1>Empty, error and loading states</h1><p class="sub">Each frame is one state of an existing screen.</p></div></div>
<div class="states">
  <section class="state-frame"><div class="state-cap">1 · First run — collection is empty (photo import on, ROM-104)</div>
    <div class="empty"><div class="shelf-art" aria-hidden="true"><span></span><span>{icon("plus", "icon-lg")}</span><span></span></div>
      <h2>Your shelf is empty</h2><p>Add your first game. Photograph a shelf of game spines to add several at once, search RAWG, or type it in yourself.</p>
      <div class="actions"><a class="btn btn-primary" href="add-game.html">{icon("plus", "icon-sm")}Add your first game</a></div>
      <p style="font-size:13px;color:var(--muted)">Opens “Add a game” on the “From photo” tab.</p></div></section>

  <section class="state-frame"><div class="state-cap">1b · First run — photo import off (unchanged)</div>
    <div class="empty"><div class="shelf-art" aria-hidden="true"><span></span><span>{icon("plus", "icon-lg")}</span><span></span></div>
      <h2>Your shelf is empty</h2><p>Add your first game. Search RAWG to get the cover and details automatically, or type it in yourself.</p>
      <div class="actions"><a class="btn btn-primary" href="add-game.html">{icon("search", "icon-sm")}Search RAWG</a><a class="btn" href="add-game.html">Add manually</a></div></div></section>

  <section class="state-frame"><div class="state-cap">2 · No results for search / filters</div>
    <div class="empty"><div class="ico-circle">{icon("search", "icon-lg")}</div>
      <h2>No games match “zelda” on PS4</h2><p>Try another spelling, or remove a filter. You have 3 Zelda games on Switch.</p>
      <div class="actions"><button class="btn">Clear filters</button><a class="btn btn-ghost" href="add-game.html">{icon("plus", "icon-sm")}Add “zelda”</a></div></div></section>

  <section class="state-frame"><div class="state-cap">3 · Wishlist is empty</div>
    <div class="empty"><div class="ico-circle">{icon("heart", "icon-lg")}</div>
      <h2>Nothing on your wishlist</h2><p>Keep track of games you want to buy. When you get one, move it to your collection in one tap.</p>
      <div class="actions"><a class="btn btn-primary" href="add-game.html">{icon("plus", "icon-sm")}Add to wishlist</a></div></div></section>

  <section class="state-frame"><div class="state-cap">4 · Statistics with too few games</div>
    <div class="empty"><div class="ico-circle">{icon("chart", "icon-lg")}</div>
      <h2>Stats need a few more games</h2><p>Charts appear once you have at least 3 games. You have 1.</p>
      <div class="actions"><a class="btn" href="b-collection-grid.html">Go to collection</a></div></div></section>

  <section class="state-frame"><div class="state-cap">5 · RAWG disabled (no API key) — in Add dialog</div>
    <div><div class="banner warn inline-banner" role="status">{icon("cloud-off")}<div><b>Game search is turned off.</b><br>The server has no RAWG API key, so covers and details can’t be fetched. You can still add games by hand. To enable search, set <code>RAWG_API_KEY</code> in the server’s environment and restart the container (see README).</div></div>
    <div class="empty" style="padding-top:8px"><a class="btn btn-primary" href="add-game.html">{icon("edit", "icon-sm")}Add manually</a></div></div></section>

  <section class="state-frame"><div class="state-cap">6 · RAWG search found nothing / failed</div>
    <div class="empty"><div class="ico-circle">{icon("alert", "icon-lg")}</div>
      <h2>No match on RAWG for “celeste classic”</h2><p>Check the spelling, or add it manually. If RAWG is down, you’ll see “Couldn’t reach RAWG, try again”.</p>
      <div class="actions"><button class="btn">{icon("refresh", "icon-sm")}Try again</button><a class="btn btn-primary" href="add-game.html">Add manually</a></div></div></section>

  <section class="state-frame" style="grid-column:1/-1"><div class="state-cap">7 · Loading (skeleton) — first load on a slow NAS</div>
    <div class="skel" aria-busy="true" aria-label="Loading games">{"".join("<div><i></i><i></i><i></i></div>" for _ in range(4))}</div></section>

  <section class="state-frame" style="grid-column:1/-1"><div class="state-cap">8 · Server unreachable</div>
    <div class="banner warn inline-banner" role="alert">{icon("alert")}<div><b>Can’t reach the server.</b> Check that the container is running on the NAS. <button class="btn btn-sm" style="margin-left:8px">Retry</button></div></div></section>
</div>'''
    body = app("collection", main, filters=False) + spec(
        "Empty, error and loading states",
        ["Friendly empty states with one clear next action for: first run, no results, empty wishlist, stats with too little data.",
         "RAWG states: key missing (search disabled, manual entry still works) and no match / RAWG unreachable.",
         "Skeleton loading cards and a server-unreachable banner.",
         "ROM-104: with photo import on, the first-run state has one button, “Add your first game”, which opens “Add a game” on the “From photo” tab. With photo import off it stays as today (1b). “Add “zelda”” (no results) still opens the “Search RAWG” tab pre-filled with the query."],
        ["<code>GET /api/health</code> → <code>metadataEnabled</code> decides state 5. <code>GET /api/import/status</code> → <code>enabled</code> decides state 1 or 1b.",
         "<code>/api/metadata/search</code> returning <code>503</code> → state 5; empty <code>results</code> → state 6; network error → state 6 retry message.",
         "Empty <code>items</code> with no filters → state 1; with filters → state 2."],
        ["None.",
         "State 2 hint (“You have 3 Zelda games on Switch”) is optional: it would need a second request without filters. Can be dropped."])
    return doc("empty-states.html", "Empty, error & loading states", body, head_extra=css)


# ================================================================== Mobile
def mobile():
    grid_cards = "".join(card(g) for g in COLLECTION[:8])
    g0 = COLLECTION[0]
    css = '<style>' + PHONE_CSS + pages_login.LOGIN_CSS + pages_login.MENU_CSS + '''
.phone .np-row { grid-auto-columns: 78%; gap: 12px; }
.phone .np-card .btn-text { display: none; }
.phone .np-head h2 { font-size: 17px; }
.m-chips { display: flex; gap: 8px; overflow-x: auto; padding-bottom: 2px; }
.m-chips .chip { min-height: 36px; }
.sheet-scrim { position: absolute; inset: 0; background: rgb(5 7 12 / .5); z-index: 45; }
.sheet { position: absolute; left: 0; right: 0; bottom: 0; z-index: 50; background: var(--surface); border-radius: 22px 22px 0 0; padding: 10px 18px 28px; display: grid; gap: 18px; max-height: 80%; overflow-y: auto; }
.sheet .grab { width: 40px; height: 5px; border-radius: 3px; background: var(--border-strong); justify-self: center; }
.sheet h2 { font-size: 20px; font-weight: 800; display: flex; align-items: center; }
.sheet h2 button { margin-left: auto; }
.sheet .grp { display: grid; gap: 8px; }
.sheet .grp > span { font-size: 12px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; color: var(--muted); }
.sheet .chip { min-height: 40px; padding: 6px 14px; }
.sheet .foot { display: grid; grid-template-columns: 1fr 2fr; gap: 10px; }
.sheet .foot .btn { min-height: 48px; }
.m-detail .cover-wrap { position: relative; }
.m-detail .band { height: 150px; background: radial-gradient(80% 140% at 20% 0%, hsl(var(--h) 80% 55% / .55), transparent 60%), linear-gradient(120deg, hsl(var(--h) 55% 32%), hsl(calc(var(--h) + 40) 50% 18%)); }
.m-detail .head { display: grid; grid-template-columns: 128px 1fr; gap: 14px; align-items: end; padding: 0 16px; margin-top: -90px; }
.m-detail .head h1 { font-size: 22px; font-weight: 800; line-height: 1.2; }
.m-detail .body { display: grid; gap: 16px; padding: 18px 16px; }
.m-detail .segmented { display: grid; grid-template-columns: repeat(4, 1fr); }
.m-detail .segmented button { justify-content: center; padding: 6px 4px; font-size: 13px; }
.m-detail .stars .icon { width: 30px; height: 30px; }
.m-detail .actions { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.m-back { position: absolute; top: 52px; left: 12px; z-index: 5; background: rgb(0 0 0 / .45); color: #fff; }
.m-add .dialog-head { padding: 12px 16px; }
.m-add .results { list-style: none; margin: 0; padding: 0; display: grid; gap: 4px; }
.m-add .result { display: flex; align-items: center; gap: 12px; padding: 8px; border-radius: 10px; min-height: 64px; }
.m-add .result.sel { background: var(--accent-soft); outline: 1px solid var(--accent); }
.m-add .result .thumb { width: 72px; flex: none; } .m-add .result .cover { border-radius: 6px; box-shadow: none; }
.m-add .result b { font-size: 15px; display: block; } .m-add .result small { font-size: 13px; color: var(--muted); }
.m-add .stickyfoot { position: absolute; inset: auto 0 0 0; padding: 12px 16px 30px; background: var(--surface); border-top: 1px solid var(--border); z-index: 40; }
.m-add .stickyfoot .btn { width: 100%; min-height: 50px; }
.m-list { display: grid; gap: 2px; }
.m-list a { display: grid; grid-template-columns: 44px 1fr auto; gap: 12px; align-items: center; padding: 8px 4px; text-decoration: none; color: var(--text); border-bottom: 1px solid var(--border); min-height: 64px; }
.m-list .cover { border-radius: 5px; box-shadow: none; } .m-list .cover-title, .m-list .cover-mark, .m-list .cover::after { display: none; }
.m-list b { font-size: 15px; display: block; } .m-list small { color: var(--muted); font-size: 13px; }
''' + P.TAB_CSS + '''</style>'''

    top = f'''<header class="topbar"><div class="search" role="search">{icon("search")}<input class="input" type="search" placeholder="Search your games…" aria-label="Search games"></div>{theme_btn()}</header>'''
    p1 = f'''<div class="scroll">{top}<div class="content">
  <div class="page-head" style="align-items:center"><div><h1>Collection</h1><p class="sub">126 games</p></div>
    <div class="segmented" style="margin-left:auto" role="group" aria-label="View"><button aria-pressed="true" aria-label="Grid">{icon("grid", "icon-sm")}</button><button aria-pressed="false" aria-label="List">{icon("list", "icon-sm")}</button></div></div>
  <div class="m-chips"><button class="chip">{icon("filter", "icon-sm")}Filters</button><button class="chip">{icon("sort", "icon-sm")}Title A–Z</button><button class="chip">Playing</button><button class="chip">Completed</button><button class="chip">Switch</button></div>
  {now_playing()}
  <section class="grid">{grid_cards}</section></div></div>'''

    sheet_status = "".join(f'<button class="chip" aria-pressed="{"true" if s == "completed" else "false"}">{STATUS_LABEL[s]}</button>' for s in ("owned", "playing", "completed"))
    sheet_plat = '<button class="chip" aria-pressed="false">All</button>' + "".join(f'<button class="chip" aria-pressed="{"true" if p == "Switch" else "false"}">{p}</button>' for p, _ in PLATFORM_COUNTS)
    p2 = f'''<div class="scroll">{top}<div class="content"><div class="page-head"><div><h1>Collection</h1><p class="sub">126 games</p></div></div><section class="grid">{grid_cards}</section></div></div>
  <div class="sheet-scrim"></div>
  <div class="sheet" role="dialog" aria-label="Filters"><span class="grab"></span>
    <h2>Filters &amp; sort <button class="icon-btn" aria-label="Close">{icon("x")}</button></h2>
    <div class="grp"><span>Sort by</span><div class="chips"><button class="chip" aria-pressed="false">Title</button><button class="chip" aria-pressed="true">Rating</button><button class="chip" aria-pressed="false">Recently added</button><button class="chip" aria-pressed="false">Release date</button></div></div>
    <div class="grp"><span>Status</span><div class="chips">{sheet_status}</div></div>
    <div class="grp"><span>Platform</span><div class="chips">{sheet_plat}</div></div>
    <div class="grp"><span>Genre</span><div class="chips">{"".join(f'<button class="chip" aria-pressed="false">{g}</button>' for g, _ in GENRE_COUNTS[:6])}<button class="chip">All genres…</button></div></div>
    <div class="grp"><span>Minimum rating</span><div class="segmented"><button aria-pressed="false">Any</button><button aria-pressed="false">6+</button><button aria-pressed="true">8+</button><button aria-pressed="false">9+</button></div></div>
    <div class="foot"><button class="btn">Reset</button><button class="btn btn-primary">Show 3 games</button></div>
  </div>'''

    seg = "".join(f'<button aria-pressed="{"true" if k == "playing" else "false"}">{STATUS_LABEL[k]}</button>' for k in ("owned", "playing", "completed", "wishlist"))
    p3 = f'''<div class="scroll m-detail" style="padding-top:0"><button class="icon-btn m-back" aria-label="Back">{icon("chevron-left")}</button>
  <div class="band" style="--h:{g0[6]}"></div>
  <div class="head">{cover(g0)}<div><h1>{e(g0[0])}</h1><p class="muted" style="font-size:14px">PC · Aug 3, 2023</p></div></div>
  <div class="body">
    <div class="chips">{"".join(f'<span class="chip chip-static">{x}</span>' for x in g0[5])}</div>
    <div class="segmented" role="group" aria-label="Status">{seg}</div>
    <div>{stars(9)}</div>
    <p style="padding:12px;background:var(--surface-2);border-radius:8px">{e(g0[8])}</p>
    <p class="muted">A party-based role-playing game set in the Forgotten Realms. Gather a band of companions and explore a world shaped by your choices…</p>
    <div class="actions"><button class="btn">{icon("edit", "icon-sm")}Edit</button><button class="btn">{icon("refresh", "icon-sm")}Refresh</button></div>
  </div></div>'''

    res = "".join(
        f'<li><div class="result{" sel" if i == 1 else ""}"><div class="thumb"><div class="cover wide" style="--h:{h}"></div></div><div><b>{e(t)}</b><small>{y} · {e(", ".join(pl[:3]))}</small></div>{"<span class=\"status owned\" style=\"margin-left:auto\">Owned</span>" if o else ""}</div></li>'
        for i, (t, y, pl, h, o) in enumerate([
            ("Hollow Knight", "2017", ["PC", "Switch", "PS4"], 212, True),
            ("Hollow Knight: Silksong", "2025", ["PC", "Switch", "PS5"], 2, False),
            ("Hollow Knight: Voidheart Edition", "2019", ["PS4", "Xbox One"], 230, False),
            ("Hollow Knight: Godmaster", "2018", ["PC", "Switch"], 260, False)]))
    p4 = f'''<div class="scroll m-add" style="background:var(--surface)">
  <div class="dialog-head"><a class="icon-btn" href="#" aria-label="Close">{icon("x")}</a><h2 style="font-size:18px">Add a game</h2></div>
  {P.tabstrip("m4", active="rawg")}
  <div style="display:grid;gap:14px;padding:12px 16px">
    <div class="search" style="max-width:none">{icon("search")}<input class="input" value="hollow knight" aria-label="Search RAWG"></div>
    <ul class="results">{res}</ul>
    <div class="field"><label>Platform</label><select class="select"><option>Switch</option></select></div>
    <div class="field"><span class="label">Status</span><div class="segmented" style="display:grid;grid-template-columns:repeat(4,1fr)"><button aria-pressed="false" style="justify-content:center;padding:6px 2px;font-size:13px">Owned</button><button aria-pressed="false" style="justify-content:center;padding:6px 2px;font-size:13px">Playing</button><button aria-pressed="false" style="justify-content:center;padding:6px 2px;font-size:13px">Done</button><button aria-pressed="true" style="justify-content:center;padding:6px 2px;font-size:13px">Wishlist</button></div></div>
  </div>
  <div class="stickyfoot"><button class="btn btn-primary">{icon("plus", "icon-sm")}Add to wishlist</button></div></div>'''

    rows = "".join(
        f'<a href="#">{cover(g, with_title=False)}<div><b>{e(g[0])}</b><small>{e(g[1])} · {STATUS_LABEL[g[2]]}</small></div>{stars(g[3], show_num=False) if g[3] else ""}</a>'
        for g in COLLECTION[:10])
    p5 = f'''<div class="scroll">{top}<div class="content"><div class="page-head" style="align-items:center"><div><h1>Collection</h1><p class="sub">126 games · list</p></div>
    <div class="segmented" style="margin-left:auto" role="group" aria-label="View"><button aria-pressed="false" aria-label="Grid">{icon("grid", "icon-sm")}</button><button aria-pressed="true" aria-label="List">{icon("list", "icon-sm")}</button></div></div>
  <div class="m-list">{rows}</div></div></div>'''

    p6, p7 = pages_login.phone_login_screens()
    p6 = p6.replace("<p>Sign in", "<p>6 · Sign in", 1)
    p7 = p7.replace("<p>Sign out", "<p>7 · Sign out", 1)
    body = f'''<div class="content" style="padding-bottom:0"><div class="page-head"><div><h1>Mobile layout (Direction B)</h1><p class="sub">390 × 844 (iPhone 14/15 size). The desktop pages are responsive too: narrow your browser window to see them switch to this layout.</p></div></div></div>
<div class="phones">
{phone_frame("1 · Collection grid", p1)}
{phone_frame("2 · Filters & sort bottom sheet", p2)}
{phone_frame("3 · Game detail", p3, fab=False)}
{phone_frame("4 · Add a game, “Search RAWG” tab (the + opens on “From photo”)", p4, nav=None)}
{phone_frame("5 · Collection list", p5)}
{p6}
{p7}
</div>''' + spec(
        "Mobile layout",
        ["Bottom tab bar (Collection / Wishlist / Stats) and a floating “+” button for Add game, both within thumb reach. The + opens “Add a game” directly (no choice sheet), on the “From photo” tab when photo import is on (ROM-104).",
         "Collection opens with the <b>Now playing</b> row: about 1.3 landscape cards visible, swipe sideways for more; “Done” is an icon button with a full label. Same rules as desktop (hidden when filtering).",
         "Search stays at the top. Filters and sort move to a bottom sheet with large chips (status, platform, genre, rating) and a “Show N games” button.",
         "Grid: 2 columns (3 on large phones / small tablets). List: compact rows with thumbnail, title, platform · status, stars.",
         "Detail: cover overlapping a colour band, full-width status control, large stars (30 px) for easy tapping.",
         "Add: full-screen sheet, sticky primary button above the keyboard area.",
         "Sign in (only when a password is set): no card border, form near the top so the keyboard never covers the button. Sign out sits in the “More” (⋯) menu that replaces the theme button. All states in <a href=\"login.html\">login.html</a>."],
        ["Same endpoints as desktop. Login: <code>GET /api/session</code>, <code>POST /api/login</code>, <code>POST /api/logout</code> (see login.html)."],
        ["None beyond the desktop screens (genre filter param, manual-entry fields, cover upload). On phones the cover upload field also offers the camera (<code>accept=\"image/*\"</code>)."],
        ("Accessibility", ["All touch targets ≥ 44 × 44 px; body text 15–16 px; no hover-only actions on touch (quick actions move to the detail page).",
                           "Inputs use 16 px text so iOS does not zoom on focus.",
                           "Respects safe areas (<code>env(safe-area-inset-bottom)</code>) and reduced motion."]))
    return doc("mobile.html", "Mobile layout", body, head_extra=css)


# ================================================================== Overview
def overview():
    screens = [
        ("a-collection.html", "Direction A — Showcase (not selected)", "Kept for reference. Its “Now playing” row was moved into B."),
        ("b-collection-grid.html", "Direction B — Shelf (approved)", "Main screen: “Now playing” row, then the cover grid with sidebar filters."),
        ("b-collection-list.html", "Collection — list view", "Dense, sortable table."),
        ("game-detail.html", "Game detail", "Cover, status, rating, notes, RAWG description."),
        ("add-game.html", "Add game", "One dialog, three tabs: From photo (default when photo import is on), Search RAWG, Manual entry. Which tab opens, phone (ROM-104)."),
        ("edit-game.html", "Edit game", "Edit form and delete confirmation."),
        ("filters-search.html", "Filters, search & sort", "Active filters, chips, sort menu."),
        ("wishlist.html", "Wishlist", "Wanted games, “I got it” action."),
        ("statistics.html", "Statistics", "Dashboard with charts and tables."),
        ("empty-states.html", "Empty & error states", "First run, no results, RAWG off, loading."),
        ("mobile.html", "Mobile layout", "Seven phone screens, including sign in and sign out."),
        ("login.html", "Sign in (built-in password)", "Only when APP_PASSWORD is set: password screen, its states, where “Sign out” goes."),
        ("version.html", "App version and update badge", "ADR-14: version at the bottom of the sidebar and the phone “More” menu, dismissible “Update X.Y.Z available” badge."),
        ("photo-import.html", "“From photo” tab (spines)", "ADR-15 flow, now the default tab of “Add a game” (ROM-104, 0.7.0): photo → analysing → check → adding, leaving mid-flow, 20-row list on the phone, errors."),
        ("consoles.html", "Consoles (ROM-82)", "New section: console grid with generated tiles, totals, link to games by platform, motion preview."),
        ("console-detail.html", "Console sheet", "Condition, purchase, value, serial, accessories, your games for this console."),
        ("console-edit.html", "Add / edit console", "Owned and wishlist forms, accessories editor, delete confirmation."),
        ("consoles-phone.html", "Consoles on the phone", "12 phone screens, light and dark: grid, sheet, add, wishlist, game sheet, statistics."),
        ("rawg-link.html", "RAWG search & link (0.6.0)", "ROM-92: “Search something else” on a row of the “From photo” tab, “Link to RAWG” / “Fix RAWG link” on a game sheet, before/after confirmation, errors, motion demo."),
        ("motion.html", "Motion (animated)", "ROM-75, after 0.4.0: grid, dialogs and action feedback with a live Full / Reduced / Off switch; where the Animations setting lives; motion spec."),
    ]
    cards = "".join(f'<a class="ov-card" href="{f}"><b>{e(t)}</b><span>{e(d)}</span><code>{f}</code></a>' for f, t, d in screens)
    css = '''<style>
.ov { max-width: 1180px; margin: 0 auto; padding: 32px 24px 64px; display: grid; gap: 28px; }
.ov h1 { font-size: 34px; font-weight: 800; letter-spacing: -.02em; }
.ov .lead { font-size: 17px; color: var(--text-2); max-width: 75ch; }
.ab { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; }
.ab .panel { display: grid; gap: 12px; align-content: start; }
.ab .panel.rec { border: 2px solid var(--accent); }
.ab h2 { font-size: 22px; display: flex; gap: 10px; align-items: center; flex-wrap: wrap; }
.pill-rec { font-size: 12px; font-weight: 800; letter-spacing: .06em; text-transform: uppercase; background: var(--accent); color: var(--on-accent); padding: 3px 10px; border-radius: 999px; }
.ab ul { margin: 0; padding-left: 20px; display: grid; gap: 4px; }
.thumbs { display: grid; gap: 8px; }
.thumbs.b { grid-template-columns: repeat(6, 1fr); } .thumbs.a { grid-template-columns: repeat(3, 1fr); }
.thumbs .cover .cover-title { font-size: 10px; left: 6px; right: 6px; bottom: 6px; } .thumbs .cover .cover-mark { display: none; }
.ov-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 14px; }
.ov-card { display: grid; gap: 4px; padding: 16px; border-radius: 12px; background: var(--surface); border: 1px solid var(--border); text-decoration: none; color: var(--text); }
.ov-card:hover { border-color: var(--accent); }
.ov-card span { color: var(--text-2); font-size: 15px; }
.ov-card code { font-size: 13px; color: var(--muted); }
.ov-head { display: flex; align-items: flex-start; gap: 16px; }
.ov-head .icon-btn { margin-left: auto; border: 1px solid var(--border-strong); }
@media (max-width: 800px) { .ab { grid-template-columns: 1fr; } }
</style>'''
    b_th = "".join(cover(g) for g in COLLECTION[:6])
    a_th = "".join(f'<div class="cover wide" style="--h:{g[6]}" aria-hidden="true"><span class="cover-title">{e(g[0])}</span></div>' for g in COLLECTION[:3])
    body = f'''<main class="ov">
  <div class="ov-head"><div><h1>Games Collection — design mockups</h1>
    <p class="lead">Static mockups for board review before development. Two visual directions for the main screen (A and B), then all key screens in the approved direction B. Every page supports light and dark themes: use the theme button (System → Light → Dark). The yellow “Design note” boxes are for the engineers and are not part of the UI.</p></div>
    {theme_btn()}</div>
  <section class="ab" aria-label="Visual directions">
    <div class="panel"><h2>Direction A — “Showcase”</h2><div class="thumbs a">{a_th}</div>
      <ul><li>Dark-first, cinematic, console-dashboard feel.</li><li>“Continue playing” hero and a “Now playing” row.</li><li>Landscape 16:9 tiles with text on the artwork.</li><li>3–4 games per row on desktop, 1 on phone.</li></ul>
      <a class="btn" href="a-collection.html">Open Direction A {icon("arrow-right", "icon-sm")}</a></div>
    <div class="panel rec"><h2>Direction B — “Shelf” <span class="pill-rec">Approved</span></h2><div class="thumbs b">{b_th}</div>
      <ul><li>Clean, calm, light-first (dark equally polished).</li><li>Portrait box-art grid: covers are the hero, text sits under them.</li><li>Sidebar filters on desktop, bottom sheet on phone.</li><li>6–7 games per row on desktop, 2–3 on phone.</li></ul>
      <a class="btn btn-primary" href="b-collection-grid.html">Open Direction B {icon("arrow-right", "icon-sm")}</a></div>
  </section>
  <section class="panel" aria-labelledby="why-h"><h2 id="why-h">Why B</h2>
    <ul style="margin:10px 0 0;padding-left:20px;display:grid;gap:6px">
      <li><b>Scales with a real collection.</b> Twice as many covers per screen as A, which matters at 100+ games and on a phone.</li>
      <li><b>Always readable.</b> Text never sits on artwork, so contrast is guaranteed in both themes, even with bright covers or missing art.</li>
      <li><b>Covers first, without noise.</b> The box-art shelf is the familiar way to browse a collection; the UI around it stays quiet.</li>
      <li><b>Cheapest to build.</b> Closest to the current frontend structure (grid/list, sidebar filters, modal forms). The layout itself needs no new backend work; the backend items below were added to v1 by the board.</li>
    </ul></section>
  <section class="panel" aria-labelledby="dec-h" style="border:2px solid var(--accent)"><h2 id="dec-h">Board decision (Nov 29, 2026)</h2>
    <ul style="margin:10px 0 0;padding-left:20px;display:grid;gap:6px">
      <li><b>Direction B “Shelf”, plus the “Now playing” row from Direction A</b>, restyled for B: landscape cards with the text under the art, at the top of the Collection grid (desktop and phone).</li>
      <li><b>In v1 scope:</b> server-side genre filter (<code>genre</code> param on <code>GET /api/games</code>), and release date, genres and cover upload for manual entry (add and edit).</li>
      <li><b>Not in v1:</b> RAWG slug link, platform-name mapping as a backend feature, <code>completedAt</code>, stats endpoint, pagination.</li>
    </ul></section>
  <section aria-labelledby="sc-h" style="display:grid;gap:14px"><h2 id="sc-h" style="font-size:22px">All screens</h2><div class="ov-grid">{cards}</div></section>
</main>'''
    return doc("index.html", "Overview", body, head_extra=css)
