"""Shared sample data and HTML helpers for the Games Collection mockups.

The generated *.html files in design/ are the deliverable and open directly in a
browser. This generator only exists so revisions stay consistent across screens:
    python3 design/_generator/build.py
"""
from html import escape as e

# ---------------------------------------------------------------- sample data
# (title, platform, status, rating 1-10 | None, releaseDate | None, genres, hue, createdAt, notes)
COLLECTION = [
    ("Baldur's Gate 3", "PC", "playing", 9, "2023-08-03", ["RPG", "Strategy", "Adventure"], 25, "2026-01-14", "Act 3, Durge run. Karlach romance."),
    ("Elden Ring", "PS5", "completed", 10, "2022-02-25", ["Action", "RPG"], 42, "2025-03-02", "Platinum done. Shadow of the Erdtree next."),
    ("The Legend of Zelda: Tears of the Kingdom", "Switch", "completed", 10, "2023-05-12", ["Action", "Adventure"], 150, "2025-03-02", None),
    ("Hades", "Switch", "completed", 9, "2020-09-17", ["Action", "Indie", "RPG"], 355, "2025-03-04", "Heat 16 cleared."),
    ("Hollow Knight", "Switch", "owned", None, "2017-02-24", ["Action", "Indie", "Platformer"], 212, "2025-03-04", None),
    ("Final Fantasy VII Rebirth", "PS5", "playing", 8, "2024-02-29", ["Action", "RPG"], 192, "2026-09-21", None),
    ("Super Mario Odyssey", "Switch", "completed", 9, "2017-10-27", ["Platformer", "Adventure"], 0, "2025-03-02", None),
    ("Cyberpunk 2077", "PC", "owned", 7, "2020-12-10", ["Action", "RPG", "Shooter"], 56, "2025-05-18", "Bought with Phantom Liberty."),
    ("Red Dead Redemption 2", "PS4", "completed", 10, "2018-10-26", ["Action", "Adventure"], 14, "2025-03-02", None),
    ("Stardew Valley", "PC", "playing", 9, "2016-02-26", ["Simulation", "Indie", "RPG"], 108, "2025-03-06", "Co-op farm with Léa."),
    ("God of War Ragnarök", "PS5", "completed", 9, "2022-11-09", ["Action", "Adventure"], 202, "2025-04-11", None),
    ("Celeste", "PC", "completed", 9, "2018-01-25", ["Platformer", "Indie"], 322, "2025-03-06", None),
    ("Metroid Dread", "Switch", "owned", 8, "2021-10-08", ["Action", "Platformer"], 10, "2025-06-30", None),
    ("Persona 5 Royal", "PS4", "owned", None, "2020-03-31", ["RPG"], 350, "2025-11-28", None),
    ("Disco Elysium", "PC", "completed", 10, "2019-10-15", ["RPG", "Adventure"], 172, "2025-03-06", None),
    ("Animal Crossing: New Horizons", "Switch", "owned", 7, "2020-03-20", ["Simulation"], 96, "2025-03-02", None),
    ("Halo Infinite", "Xbox Series X", "owned", 6, "2021-12-08", ["Shooter", "Action"], 140, "2025-08-09", None),
    ("Forza Horizon 5", "Xbox Series X", "playing", 8, "2021-11-09", ["Racing"], 282, "2025-08-09", None),
    ("Outer Wilds", "PC", "completed", 10, "2019-05-28", ["Adventure", "Indie"], 30, "2025-03-06", None),
    ("Sekiro: Shadows Die Twice", "PS4", "owned", None, "2019-03-22", ["Action", "Adventure"], 4, "2025-12-26", None),
    ("Mario Kart World", "Switch 2", "owned", 8, "2025-06-05", ["Racing"], 46, "2026-06-05", None),
    ("Donkey Kong Bananza", "Switch 2", "playing", 9, "2025-07-17", ["Platformer", "Action"], 34, "2026-07-20", None),
    ("Metaphor: ReFantazio", "PS5", "playing", 8, "2024-10-11", ["RPG"], 262, "2026-10-02", None),
    ("Celeste Classic", "PC", "owned", None, None, [], 0, "2026-11-20", "Manual entry, no RAWG match."),
]
WISHLIST = [
    ("Hollow Knight: Silksong", "Switch", "wishlist", None, "2025-09-04", ["Action", "Platformer", "Indie"], 2, "2026-11-24", "Physical edition if it ever ships."),
    ("Clair Obscur: Expedition 33", "PC", "wishlist", None, "2025-04-24", ["RPG"], 24, "2026-11-10", "Wait for a sale."),
    ("Astro Bot", "PS5", "wishlist", None, "2024-09-06", ["Platformer"], 214, "2026-10-28", "Birthday list."),
    ("Death Stranding 2: On the Beach", "PS5", "wishlist", None, "2025-06-26", ["Action", "Adventure"], 186, "2026-09-03", None),
    ("Kingdom Come: Deliverance II", "PC", "wishlist", None, "2025-02-04", ["RPG", "Action"], 38, "2026-08-15", None),
    ("Split Fiction", "PS5", "wishlist", None, "2025-03-06", ["Action", "Adventure"], 300, "2026-07-01", "Co-op with Léa."),
    ("The Elder Scrolls VI", "Xbox Series X", "wishlist", None, None, ["RPG"], 120, "2026-04-02", None),
    ("The Witcher 4", "PC", "wishlist", None, None, ["RPG"], 0, "2026-03-19", None),
]

STATUS_LABEL = {"owned": "Owned", "playing": "Playing", "completed": "Completed", "wishlist": "Wishlist"}
# Totals for the (larger) imagined collection used on counters and statistics
TOTALS = {"collection": 126, "owned": 71, "playing": 6, "completed": 49, "wishlist": 22, "consoles": 6, "wish_consoles": 2}
PLATFORM_COUNTS = [("Switch", 38), ("PS5", 31), ("PC", 29), ("PS4", 18), ("Xbox Series X", 7), ("Switch 2", 3)]
GENRE_COUNTS = [("Action", 58), ("RPG", 41), ("Adventure", 37), ("Platformer", 22), ("Indie", 19), ("Simulation", 9),
                ("Shooter", 8), ("Racing", 6), ("Strategy", 5), ("Puzzle", 4), ("Fighting", 3), ("Sports", 2)]
# "Now playing" row: playing games, most recently updated first (updatedAt shown as a relative time)
NOW_PLAYING_UPDATED = {"Baldur's Gate 3": "2 days ago", "Donkey Kong Bananza": "4 days ago", "Metaphor: ReFantazio": "1 week ago",
                       "Final Fantasy VII Rebirth": "3 weeks ago", "Stardew Valley": "1 month ago", "Forza Horizon 5": "2 months ago"}
MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]


def year(d):
    return d[:4] if d else "TBA"


def nice_date(d):
    if not d:
        return "TBA"
    y, m, dd = d.split("-")
    return f"{MONTHS[int(m) - 1]} {int(dd)}, {y}"


def slug(t):
    return "".join(c.lower() if c.isalnum() else "-" for c in t).strip("-")


# ---------------------------------------------------------------- html helpers
def icon(name, cls=""):
    return f'<svg class="icon {cls}" aria-hidden="true"><use href="#i-{name}"/></svg>'


def stars(rating, show_num=True):
    if rating is None:
        return '<span class="unrated">Not rated</span>'
    out = []
    for i in range(1, 6):
        v = rating - (i - 1) * 2
        cls = "full" if v >= 2 else "half" if v == 1 else "empty"
        out.append(f'<svg class="icon {cls}" aria-hidden="true"><use href="#i-star"/></svg>')
    num = f'<span class="rating-num">{rating}/10</span>' if show_num else ""
    return f'<span class="stars" role="img" aria-label="Rated {rating} out of 10">{"".join(out)}</span>{num}'


def status(s):
    return f'<span class="status {s}">{STATUS_LABEL[s]}</span>'


def cover(g, with_title=True, cls="", mark=False):
    title, platform, _, _, _, _, hue = g[:7]
    if title == "Celeste Classic":  # manual entry without cover → neutral placeholder
        return (f'<div class="cover missing {cls}" aria-hidden="true"><div style="display:grid;justify-items:center;gap:6px;padding:12px;text-align:center">'
                f'{icon("image", "icon-lg")}<span style="font-size:13px;font-weight:700;color:var(--text-2)">{e(title)}</span><span style="font-size:12px">No cover</span></div></div>')
    t = f'<span class="cover-title">{e(title)}</span>' if with_title else ""
    m = f'<span class="cover-mark">{e(platform)}</span>' if mark else ""
    return f'<div class="cover {cls}" style="--h:{hue}" aria-hidden="true">{m}{t}</div>'


def card(g, href="game-detail.html", show_status=True):
    title, platform, st, rating, rel = g[:5]
    st_html = status(st) if show_status else ""
    return f'''<article class="card">
  <a class="card-link" href="{href}" aria-label="{e(title)}, {e(platform)}, {STATUS_LABEL[st]}"></a>
  {st_html}
  <div class="quick"><button class="icon-btn" aria-label="Quick actions for {e(title)}">{icon("more")}</button></div>
  {cover(g, mark=False)}
  <div class="card-body">
    <h3 class="card-title">{e(title)}</h3>
    <div class="card-meta"><span>{e(platform)}</span><span class="sep" aria-hidden="true">·</span><span>{year(rel)}</span></div>
    <div>{stars(rating, show_num=False)}</div>
  </div>
</article>'''



def now_playing_card(g):
    title, platform, st, rating, rel = g[:5]
    return f'''<article class="np-card">
  <a class="card-link" href="game-detail.html" aria-label="{e(title)}, {e(platform)}, Playing"></a>
  {status(st)}
  <div class="cover wide" style="--h:{g[6]}" aria-hidden="true"><span class="cover-title">{e(title)}</span></div>
  <div class="np-meta">
    <div><h3 class="card-title" style="-webkit-line-clamp:1">{e(title)}</h3>
      <span class="np-progress">{e(platform)} · updated {NOW_PLAYING_UPDATED.get(title, "recently")}</span></div>
    <button class="btn btn-sm" type="button" aria-label="Mark {e(title)} as completed">{icon("check", "icon-sm")}<span class="btn-text">Done</span></button>
  </div>
</article>'''


def now_playing():
    """Horizontal "Now playing" row shown above the collection grid (board decision: B + A's row)."""
    playing = sorted((g for g in COLLECTION if g[2] == "playing"), key=lambda g: list(NOW_PLAYING_UPDATED).index(g[0]))
    cards = "".join(now_playing_card(g) for g in playing)
    return f'''<section class="np" aria-labelledby="np-h">
  <div class="np-head"><h2 id="np-h">{icon("gamepad")}Now playing</h2><span class="n">{len(playing)} games</span>
    <button class="btn btn-ghost btn-sm" type="button" aria-expanded="true" aria-controls="np-row">Hide{icon("chevron-down", "icon-sm")}</button></div>
  <div class="np-row" id="np-row" role="list" tabindex="0" aria-label="Games you are playing, scroll sideways">{cards.replace('<article class="np-card">', '<article class="np-card" role="listitem">')}</div>
</section>'''


PAGES = [
    ("index.html", "Overview"),
    ("a-collection.html", "A · Collection"),
    ("b-collection-grid.html", "B · Grid"),
    ("b-collection-list.html", "B · List"),
    ("game-detail.html", "Detail"),
    ("add-game.html", "Add"),
    ("edit-game.html", "Edit"),
    ("filters-search.html", "Filters"),
    ("wishlist.html", "Wishlist"),
    ("statistics.html", "Stats"),
    ("empty-states.html", "Empty states"),
    ("mobile.html", "Mobile"),
    ("login.html", "Login"),
    ("version.html", "Version"),
    ("photo-import.html", "From photo"),
    ("motion.html", "Motion"),
    ("consoles.html", "Consoles"),
    ("console-detail.html", "Console sheet"),
    ("console-edit.html", "Console add/edit"),
    ("consoles-phone.html", "Consoles · phone"),
    ("rawg-link.html", "RAWG link"),
    ("add-menu.html", "+ menu"),
    ("settings.html", "Settings"),
    ("igdb-settings.html", "IGDB settings"),
    ("igdb-cover.html", "IGDB cover"),
    ("igdb-logos.html", "IGDB logos"),
    ("igdb-batch.html", "IGDB batch"),
    ("console-models.html", "Console models"),
]


def mock_bar(current, label):
    links = "".join(
        f'<a href="{f}"{AC if f == current else ""}>{e(n)}</a>' for f, n in PAGES)
    return f'''<div class="mock-bar" role="region" aria-label="Mockup navigation (not part of the product)">
  <span class="tag">Mockup</span><strong>{e(label)}</strong>
  <nav aria-label="Mockup screens">{links}</nav>
</div>'''


def theme_btn():
    return f'<button class="icon-btn" type="button" data-theme-toggle aria-label="Theme">{icon("monitor")}</button>'


def doc(current, label, body, title=None, head_extra=""):
    return f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{e(title or label)} — Games Collection mockup</title>
<link rel="stylesheet" href="assets/app.css">
<script src="assets/mockup.js"></script>
{head_extra}
</head>
<body>
{mock_bar(current, label)}
{body}
</body>
</html>
'''


def sidebar(active="collection", filters=False, state=None, signout=False):
    """Navigation only (ROM-112/113: the game filters moved to the filter bar above the results).
    `filters` and `state` are kept for call compatibility and ignored.
    signout: show the "Sign out" footer (only when the server has a password set)."""
    nav = [("collection", "b-collection-grid.html", "library", "Collection", TOTALS["collection"]),
           ("consoles", "consoles.html", "console", "Consoles", TOTALS["consoles"]),
           ("wishlist", "wishlist.html", "heart", "Wishlist", TOTALS["wishlist"] + TOTALS["wish_consoles"]),
           ("stats", "statistics.html", "chart", "Statistics", None)]
    nav_html = "".join(
        f'<a href="{h}"{AC if k == active else ""}>{icon(i)}{t}'
        f'{f"<span class=count>{c}</span>" if c is not None else ""}</a>' for k, h, i, t, c in nav)
    return f'''<aside class="sidebar" aria-label="Navigation">
  <a class="brand" href="b-collection-grid.html"><span class="logo">{icon("gamepad")}</span>Games Collection</a>
  <nav class="nav" aria-label="Main">{nav_html}</nav>{signout_foot() if signout else ""}
</aside>'''


def signout_foot():
    return f'''
  <div class="sidebar-foot"><button class="nav-btn" type="button">{icon("logout")}Sign out</button></div>'''


def topbar(query="", placeholder="Search your games…", add=("add-game.html", "Add game")):
    val = f' value="{e(query)}"' if query else ""
    tail = (f'<button class="icon-btn clear" aria-label="Clear search">{icon("x", "icon-sm")}</button>' if query
            else '<kbd aria-hidden="true">/</kbd>')
    return f'''<header class="topbar">
  <button class="icon-btn mobile-only" aria-label="Open menu">{icon("menu")}</button>
  <div class="search" role="search">{icon("search")}
    <label class="sr-only" for="q">Search games</label>
    <input class="input" id="q" type="search" placeholder="{placeholder}"{val}>{tail}
  </div>
  <span class="spacer"></span>
  {theme_btn()}
  <a class="btn btn-primary desktop-only" href="{add[0]}">{icon("plus")}{add[1]}</a>
</header>'''


def bottom_nav(active="collection"):
    items = [("collection", "b-collection-grid.html", "library", "Collection"),
             ("consoles", "consoles.html", "console", "Consoles"),
             ("wishlist", "wishlist.html", "heart", "Wishlist"),
             ("stats", "statistics.html", "chart", "Stats")]
    links = "".join(f'<a href="{h}"{AC if k == active else ""}>{icon(i)}{t}</a>' for k, h, i, t in items)
    fab = ('<a class="fab" href="console-edit.html" aria-label="Add console">' if active == "consoles"
           else '<a class="fab" href="add-game.html" aria-label="Add game">')
    return f'<nav class="bottom-nav" aria-label="Main">{links}</nav>{fab}{icon("plus")}</a>'


SORT_ITEMS = ["Title (A–Z)", "Recently added", "Rating (high to low)", "Release date (newest)", "Platform", "Status", "Last updated"]
COLL_STATUSES = ("owned", "playing", "completed")


def sort_pop(sort="Title (A–Z)", open_=False, uid="s"):
    """The existing sort control (SortMenu): a button + listbox popover, unchanged by ROM-112."""
    items = "".join(
        f'<li role="option" id="{uid}-o{i}" aria-selected="{"true" if o == sort else "false"}"{" class=active" if (open_ and o == sort) else ""}>'
        f'{icon("check", "icon-sm") if o == sort else "<span class=gap></span>"}{o}</li>' for i, o in enumerate(SORT_ITEMS))
    desc = "Desc" if "high" in sort or "newest" in sort or "Recently" in sort or "Last" in sort else "Asc"
    order = (f'<li class="order" role="presentation"><div class="segmented" role="group" aria-label="Order">'
             f'<button type="button" aria-pressed="{"true" if desc == "Asc" else "false"}">{icon("arrow-up", "icon-sm")}Asc</button>'
             f'<button type="button" aria-pressed="{"true" if desc == "Desc" else "false"}">{icon("arrow-down", "icon-sm")}Desc</button></div></li>')
    menu = f'<ul class="menu" id="{uid}-menu" role="listbox" aria-label="Sort by" tabindex="-1"{"" if open_ else " hidden"}>{items}{order}</ul>'
    return (f'<div class="sort-pop" data-pop><button class="btn" type="button" aria-haspopup="listbox" aria-expanded="{"true" if open_ else "false"}" aria-controls="{uid}-menu">'
            f'{icon("sort", "icon-sm")}<span class="sort-label"><span class="sr-only">Sort by: </span>{e(sort)}</span>{icon("chevron-down", "icon-sm")}</button>{menu}</div>')


def _trigger(key, label, values, open_, uid):
    """Trigger button. Idle: 'Status'. One value: 'Status: Completed'. Several: 'Status' + count badge."""
    on = bool(values)
    if len(values) == 1:
        inner = (f'<span class="fb-lbl">{label}<span class="fb-colon">: </span><span class="fb-val">{e(values[0])}</span></span>'
                 f'<span class="fb-n single" aria-hidden="true">1</span>')
        sr = ""
    elif values:
        inner = f'{label}<span class="fb-n" aria-hidden="true">{len(values)}</span>'
        sr = f'<span class="sr-only">, {len(values)} selected: {e(", ".join(values))}</span>'
    else:
        inner, sr = label, ""
    return (f'<button class="btn fb-trig{" on" if on else ""}" type="button" aria-haspopup="listbox" aria-expanded="{"true" if open_ else "false"}" '
            f'aria-controls="{uid}-{key}">{inner}{sr}{icon("chevron-down", "icon-sm")}</button>')


def _opt(oid, label, selected, n, kind, active=False, dot=None, zero=False):
    mark = (f'<span class="box" aria-hidden="true">{icon("check")}</span>' if kind == "multi"
            else f'<span class="radio" aria-hidden="true">{icon("check") if selected else ""}</span>')
    d = f'<span class="dot" style="--dot:var(--{dot})" aria-hidden="true"></span>' if dot else ""
    cls = "opt" + (" active" if active else "") + (" zero" if zero else "")
    return (f'<li role="option" id="{oid}" class="{cls}" aria-selected="{"true" if selected else "false"}">'
            f'{mark}{d}<span>{e(label)}</span><span class="n">{n}</span></li>')


def filter_menu(key, state, open_=False, uid="fb", active=None, extra_platform=None):
    """Listbox for one filter. Status/Genre: aria-multiselectable. Platform: single choice."""
    sts = state.get("statuses", set())
    plat = state.get("platform")
    gsel = state.get("genres", set())
    mid = f"{uid}-{key}"
    if key == "status":
        opts = "".join(_opt(f"{mid}-{s}", STATUS_LABEL[s], s in sts, TOTALS[s], "multi", active == s, dot=s) for s in COLL_STATUSES)
        attrs = 'aria-multiselectable="true" aria-label="Status"'
    elif key == "platform":
        rows = [("", "All platforms", TOTALS["collection"])]
        if extra_platform:
            rows.append((extra_platform, extra_platform, 0))
        rows += [(p, p, n) for p, n in PLATFORM_COUNTS]
        opts = "".join(_opt(f"{mid}-{i}", lbl, (v == (plat or "")), n, "single", active == v, zero=(n == 0)) for i, (v, lbl, n) in enumerate(rows))
        attrs = 'aria-label="Platform"'
    else:  # genre: every genre, selected first, then by count; the menu scrolls
        ordered = [g for g in GENRE_COUNTS if g[0] in gsel] + [g for g in GENRE_COUNTS if g[0] not in gsel]
        opts = "".join(_opt(f"{mid}-{slug(g)}", g, g in gsel, n, "multi", active == g) for g, n in ordered)
        attrs = 'aria-multiselectable="true" aria-label="Genre"'
    import re
    m = re.search(r'id="([^"]+)" class="opt active', opts)
    act = f' aria-activedescendant="{m.group(1)}"' if (open_ and m) else ""
    return f'<ul class="fb-menu fb-{key}" id="{mid}" role="listbox" tabindex="-1" {attrs}{act}{"" if open_ else " hidden"}>{opts}</ul>'


def filter_bar(state=None, open_=None, view="grid", sort="Title (A–Z)", uid="fb", active=None, extra_platform=None, sort_open=False):
    """One row above the results: Status / Platform / Genre menus, spacer, sort, Grid/List.
    Phone (≤ 760 px): only 'Filters · N' (opens the bottom sheet) and Grid/List are shown."""
    state = state or {}
    sts = [STATUS_LABEL[s] for s in COLL_STATUSES if s in state.get("statuses", set())]
    plat = [state["platform"]] if state.get("platform") else []
    gen = [g for g, _ in GENRE_COUNTS if g in state.get("genres", set())]
    n_active = len(sts) + len(plat) + len(gen)
    pops = "".join(
        f'<div class="fb-pop" data-pop>{_trigger(k, lbl, vals, open_ == k, uid)}'
        f'{filter_menu(k, state, open_ == k, uid, active if open_ == k else None, extra_platform)}</div>'
        for k, lbl, vals in (("status", "Status", sts), ("platform", "Platform", plat), ("genre", "Genre", gen)))
    g = "true" if view == "grid" else "false"
    l = "true" if view == "list" else "false"
    return f'''<div class="fbar" role="group" aria-label="Filter and sort games">
  <button class="btn btn-sm mobile-only" type="button" aria-haspopup="dialog">{icon("filter", "icon-sm")}Filters{f" · {n_active}" if n_active else ""}</button>
  {pops}
  <span class="fb-spacer"></span>
  {sort_pop(sort, sort_open, uid + "s")}
  <div class="segmented" role="group" aria-label="View">
    <a href="b-collection-grid.html" aria-pressed="{g}">{icon("grid", "icon-sm")}<span class="seg-text">Grid</span></a>
    <a href="b-collection-list.html" aria-pressed="{l}">{icon("list", "icon-sm")}<span class="seg-text">List</span></a>
  </div>
</div>'''


def active_chips(state, count, total=None):
    """ActiveFilters component, unchanged: one removable chip per value, then Clear all. No rating chip."""
    chips = []
    for s in COLL_STATUSES:
        if s in state.get("statuses", set()):
            chips.append((STATUS_LABEL[s], f"Status: {STATUS_LABEL[s]}"))
    if state.get("platform"):
        chips.append((state["platform"], f"Platform: {state['platform']}"))
    for g, _ in GENRE_COUNTS:
        if g in state.get("genres", set()):
            chips.append((g, f"Genre: {g}"))
    if not chips:
        return ""
    body = "".join(f'<button class="chip" type="button" aria-pressed="true" aria-label="Remove filter {e(a)}">{e(t)}{icon("x", "icon-sm x")}</button>' for t, a in chips)
    return (f'<div class="active-filters" role="group" aria-label="Active filters"><span class="label" aria-hidden="true">Filters:</span>{body}'
            f'<button class="btn btn-ghost btn-sm" type="button">Clear all</button></div>')


def coll_head(count=None, total=None):
    """Page head: title + live result count (aria-live, unchanged)."""
    total = total or TOTALS["collection"]
    sub = (f'<b>{count}</b> of {total} games match' if count is not None else f'{total} games')
    return (f'<div class="page-head"><div><h1>Collection</h1>'
            f'<p class="sub result-count" aria-live="polite" aria-atomic="true">{sub}</p></div></div>')


# Small script for the mockups: opens/closes the filter and sort menus (click, Esc, outside click),
# toggles options visually. Not production code.
FILTER_BAR_JS = '''<script>
document.addEventListener('DOMContentLoaded', function () {
  var pops = [].slice.call(document.querySelectorAll('.app [data-pop]'));
  function close(p, refocus) { var m = p.querySelector('[role=listbox]'), b = p.querySelector('button'); if (!m.hidden) { m.hidden = true; b.setAttribute('aria-expanded', 'false'); if (refocus) b.focus(); } }
  pops.forEach(function (p) {
    var b = p.querySelector('button'), m = p.querySelector('[role=listbox]');
    b.addEventListener('click', function () { var was = !m.hidden; pops.forEach(function (o) { close(o); }); if (!was) { m.hidden = false; b.setAttribute('aria-expanded', 'true'); m.focus(); } });
    m.addEventListener('keydown', function (ev) {
      var opts = [].slice.call(m.querySelectorAll('[role=option]')), i = opts.findIndex(function (o) { return o.classList.contains('active'); });
      if (ev.key === 'Escape') { close(p, true); ev.preventDefault(); return; }
      if (ev.key === 'Tab') { close(p); return; }
      if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') { ev.preventDefault(); if (i >= 0) opts[i].classList.remove('active'); i = ev.key === 'ArrowDown' ? (i + 1) % opts.length : (i <= 0 ? opts.length - 1 : i - 1); opts[i].classList.add('active'); opts[i].scrollIntoView({ block: 'nearest' }); m.setAttribute('aria-activedescendant', opts[i].id); }
      if ((ev.key === ' ' || ev.key === 'Enter') && i >= 0) { ev.preventDefault(); opts[i].click(); }
    });
    m.addEventListener('click', function (ev) {
      var o = ev.target.closest('[role=option]'); if (!o) return;
      if (m.getAttribute('aria-multiselectable') === 'true') { o.setAttribute('aria-selected', o.getAttribute('aria-selected') === 'true' ? 'false' : 'true'); }
      else { m.querySelectorAll('[role=option]').forEach(function (x) { x.setAttribute('aria-selected', 'false'); var r = x.querySelector('.radio'); if (r) r.innerHTML = ''; }); o.setAttribute('aria-selected', 'true'); var r = o.querySelector('.radio'); if (r) r.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#i-check"/></svg>'; close(p, true); }
    });
  });
  document.addEventListener('mousedown', function (ev) { pops.forEach(function (p) { if (!p.contains(ev.target)) close(p); }); });
});
</script>'''


def view_tools(view="grid", sort="Title (A–Z)"):
    """Kept for pages outside the collection; the collection pages use filter_bar()."""
    return filter_bar(view=view, sort=sort)


def spec(title, shows, data, flags, extra=None):
    def ul(items):
        return "<ul>" + "".join(f"<li>{i}</li>" for i in items) + "</ul>"
    cols = [("What is shown", shows), ("Backend data / API", data), ("New backend work", flags)]
    if extra:
        cols.append(extra)
    body = "".join(f"<div><h3>{h}</h3>{ul(i)}</div>" for h, i in cols)
    return f'<section class="spec" aria-label="Design note"><h2>{e(title)}</h2><div class="cols">{body}</div></section>'


# Phone bottom sheet "Filters & sort" (FilterSheet). ROM-112: no Minimum rating group any more.
SHEET_CSS = '''
.sheet-scrim { position: absolute; inset: 0; background: rgb(5 7 12 / .5); z-index: 45; }
.sheet { position: absolute; left: 0; right: 0; bottom: 0; z-index: 50; background: var(--surface); border-radius: 22px 22px 0 0; padding: 10px 18px 28px; display: grid; gap: 18px; max-height: 84%; overflow-y: auto; }
.sheet .grab { width: 40px; height: 5px; border-radius: 3px; background: var(--border-strong); justify-self: center; }
.sheet h2 { font-size: 20px; font-weight: 800; display: flex; align-items: center; }
.sheet h2 button { margin-left: auto; }
.sheet .grp { display: grid; gap: 8px; }
.sheet .grp > span { font-size: 12px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; color: var(--muted); }
.sheet .grp > .segmented { justify-self: start; }
.sheet .chip { min-height: 44px; padding: 6px 14px; }
.chip .chip-n { font-size: 12px; font-weight: 600; color: var(--muted); font-variant-numeric: tabular-nums; }
.chip[aria-pressed="true"] .chip-n { color: var(--accent-text); }
.sheet .foot { display: grid; grid-template-columns: 1fr 2fr; gap: 10px; position: sticky; bottom: -28px; background: var(--surface); padding: 8px 0 4px; }
.sheet .foot .btn { min-height: 48px; }
'''


def filter_sheet(state, count, sort="Rating"):
    """Phone sheet, unchanged except: the Minimum rating group is removed (and not counted in the badge)."""
    sts = state.get("statuses", set())
    plat = state.get("platform")
    gsel = state.get("genres", set())
    sorts = "".join(f'<button class="chip" type="button" aria-pressed="{"true" if x == sort else "false"}">{x}</button>'
                    for x in ("Title", "Recently added", "Rating", "Release date", "Platform", "Status", "Last updated"))
    st = "".join(f'<button class="chip" type="button" aria-pressed="{"true" if s in sts else "false"}">{STATUS_LABEL[s]}<span class="chip-n">{TOTALS[s]}</span></button>' for s in COLL_STATUSES)
    pl = (f'<button class="chip" type="button" aria-pressed="{"false" if plat else "true"}">All<span class="chip-n">{TOTALS["collection"]}</span></button>'
          + "".join(f'<button class="chip" type="button" aria-pressed="{"true" if p == plat else "false"}">{e(p)}<span class="chip-n">{n}</span></button>' for p, n in PLATFORM_COUNTS))
    gn = "".join(f'<button class="chip" type="button" aria-pressed="{"true" if g in gsel else "false"}">{g}<span class="chip-n">{n}</span></button>' for g, n in GENRE_COUNTS[:6])
    return f'''<div class="sheet-scrim"></div>
  <div class="sheet" role="dialog" aria-modal="true" aria-label="Filters and sort"><span class="grab" aria-hidden="true"></span>
    <h2>Filters &amp; sort <button class="icon-btn" type="button" aria-label="Close">{icon("x")}</button></h2>
    <div class="grp" role="group" aria-label="Sort by"><span aria-hidden="true">Sort by</span><div class="chips">{sorts}</div>
      <div class="segmented" role="group" aria-label="Order"><button type="button" aria-pressed="false">{icon("arrow-up", "icon-sm")}Ascending</button><button type="button" aria-pressed="true">{icon("arrow-down", "icon-sm")}Descending</button></div></div>
    <div class="grp" role="group" aria-label="Status"><span aria-hidden="true">Status</span><div class="chips">{st}</div></div>
    <div class="grp" role="group" aria-label="Platform"><span aria-hidden="true">Platform</span><div class="chips">{pl}</div></div>
    <div class="grp" role="group" aria-label="Genre"><span aria-hidden="true">Genre</span><div class="chips">{gn}<button class="chip" type="button" aria-expanded="false">All {len(GENRE_COUNTS)} genres…</button></div></div>
    <div class="foot"><button class="btn" type="button">Reset</button><button class="btn btn-primary" type="button">Show {count} games</button></div>
  </div>'''


def phone_fbar(state, view="grid"):
    """Phone version of the bar: 'Filters · N' (badge counts status + platform + genre values) and Grid/List."""
    n = len(state.get("statuses", set())) + (1 if state.get("platform") else 0) + len(state.get("genres", set()))
    return (f'<div class="fbar"><button class="btn btn-sm" type="button" aria-haspopup="dialog">{icon("filter", "icon-sm")}Filters{f" · {n}" if n else ""}</button>'
            f'<span class="fb-spacer"></span><div class="segmented" role="group" aria-label="View">'
            f'<button type="button" aria-pressed="{"true" if view == "grid" else "false"}" aria-label="Grid">{icon("grid", "icon-sm")}</button>'
            f'<button type="button" aria-pressed="{"true" if view == "list" else "false"}" aria-label="List">{icon("list", "icon-sm")}</button></div></div>')


# Phone frame used by mobile.html and login.html (390 x 844 viewport)
PHONE_CSS = '''
.phones { display: flex; flex-wrap: wrap; gap: 36px; justify-content: center; padding: 32px 20px 40px; }
.phone-wrap { display: grid; gap: 12px; justify-items: center; align-content: start; }
.phone-wrap > p { font-weight: 700; font-size: 15px; max-width: 390px; text-align: center; }
.phone { position: relative; width: 390px; height: 844px; border-radius: 48px; border: 12px solid #0c0d10; background: var(--bg); overflow: hidden; box-shadow: 0 30px 60px -20px rgb(0 0 0 / .45); }
.phone .notch { position: absolute; top: 8px; left: 50%; translate: -50% 0; width: 110px; height: 30px; border-radius: 20px; background: #0c0d10; z-index: 60; }
.phone .scroll { position: absolute; inset: 0; overflow-y: auto; padding-top: 44px; padding-bottom: 96px; }
.phone .topbar { position: sticky; top: 0; padding: 8px 14px; gap: 8px; }
.phone .search .input { min-height: 44px; }
.phone .search kbd { display: none; }
.phone .content { padding: 14px 14px 24px; gap: 14px; }
.phone .page-head h1 { font-size: 24px; }
.phone .grid { grid-template-columns: repeat(2, 1fr); gap: 18px 12px; }
.phone .card .quick { display: none; }
.phone .bottom-nav { display: grid; grid-template-columns: repeat(4, 1fr); position: absolute; inset: auto 0 0 0; background: var(--surface); border-top: 1px solid var(--border); padding: 6px 8px 22px; z-index: 40; }
.phone .bottom-nav a { display: grid; justify-items: center; gap: 2px; padding: 6px 0; min-height: 52px; font-size: 12px; font-weight: 600; color: var(--muted); text-decoration: none; }
.phone .bottom-nav a[aria-current="page"] { color: var(--accent-text); }
.phone .fab { display: inline-grid; place-items: center; position: absolute; right: 16px; bottom: 98px; width: 56px; height: 56px; border-radius: 18px; background: var(--accent); color: var(--on-accent); box-shadow: var(--pop-shadow); z-index: 41; }
'''


def phone_frame(caption, inner, nav="collection", fab=True, theme=""):
    bn = bottom_nav(nav) if nav else ""
    if not fab:
        bn = bn.split('<a class="fab"')[0]
    cls = f" theme-{theme}" if theme else ""
    return f'<div class="phone-wrap"><div class="phone{cls}" role="img" aria-label="{e(caption)}"><span class="notch" aria-hidden="true"></span>{inner}{bn}</div><p>{e(caption)}</p></div>'


AC = ' aria-current="page"'
FLAG = '<span class="flag">new</span>'


# ---------------------------------------------------------------- consoles (ROM-82)
# Platform comes from the ADR-12 list (home + handheld groups); the edition is free text.
# games = number of games in the collection with exactly the same platform value (automatic link).
CONDITIONS = [("new", "New (sealed)"), ("like-new", "Like new"), ("good", "Good"), ("worn", "Worn"), ("faulty", "Faulty")]
COND_LABEL = dict(CONDITIONS)
CONSOLE_PLATFORM_GROUPS = [
    ("Home consoles", ["PS1", "PS2", "PS3", "PS4", "PS5", "NES", "SNES", "Nintendo 64", "GameCube", "Wii", "Wii U", "Switch", "Switch 2"]),
    ("Handheld consoles", ["PSP", "PS Vita", "Game Boy", "Game Boy Color", "Game Boy Advance", "Nintendo DS", "Nintendo 3DS"]),
]
# Neutral family hues for the generated console tile (no logos, no photos).
FAMILY_HUE = {"PS": 222, "Switch": 352, "Nintendo": 352, "SNES": 262, "NES": 262, "Game Boy": 160, "GameCube": 262, "Wii": 200}


def console_hue(platform):
    for k, h in FAMILY_HUE.items():
        if platform.startswith(k):
            return h
    return 210


CONSOLES = [
    dict(id=1, platform="PS5", edition="Slim · Disc edition", status="owned", condition="good", bought="2024-03-15", price=449, value=380,
         serial="S01-F4321 9874B", games=31, notes="Bought at launch of the Slim. Vertical stand in the box.",
         acc=[("Controller (DualSense)", 2), ("HDMI cable", 1), ("Power cable", 1), ("Vertical stand", 1), ("Original box", 1)]),
    dict(id=2, platform="Switch", edition="OLED · White", status="owned", condition="like-new", bought="2022-10-02", price=349, value=260,
         serial="XTW7 0012 3456 7", games=38, notes="Screen protector since day one.",
         acc=[("Joy-Con pair", 2), ("Pro Controller", 1), ("Dock", 1), ("HDMI cable", 1), ("Power adapter", 1), ("Original box", 1)]),
    dict(id=3, platform="Switch 2", edition="Mario Kart World bundle", status="owned", condition="new", bought="2025-06-05", price=509, value=480,
         serial="", games=3, notes=None, acc=[("Joy-Con 2 pair", 1), ("Dock", 1), ("Original box", 1)]),
    dict(id=4, platform="PS4", edition="Pro · 1 TB", status="owned", condition="worn", bought="2017-12-20", price=399, value=150,
         serial="CUH-7216B 03-2741", games=18, notes="Loud fan. Kept for PS4-only games.", acc=[("Controller (DualShock 4)", 1), ("Power cable", 1)]),
    dict(id=5, platform="Nintendo 3DS", edition="New 3DS XL · Galaxy", status="owned", condition="good", bought="2016-04-09", price=199, value=180,
         serial="QEF1 2398 7712", games=0, notes="Cartridges not catalogued yet.", acc=[("Charger", 1), ("Stylus", 1)]),
    dict(id=6, platform="SNES", edition="PAL", status="owned", condition="worn", bought="2019-05-11", price=90, value=140,
         serial="SNSP-EUR 4102 99", games=0, notes="Second-hand, yellowed case.", acc=[("Controller", 2), ("Power adapter", 1), ("AV cable", 1)]),
    # Wishlist
    dict(id=7, platform="PS5", edition="Pro", status="wishlist", condition=None, bought=None, price=None, value=799,
         serial="", games=31, notes="Only if a good bundle shows up.", acc=[]),
    dict(id=8, platform="Game Boy Advance", edition="SP · AGS-101 backlit", status="wishlist", condition=None, bought=None, price=None, value=120,
         serial="", games=0, notes="Boxed, if possible.", acc=[]),
]
OWNED_CONSOLES = [c for c in CONSOLES if c["status"] == "owned"]
WISH_CONSOLES = [c for c in CONSOLES if c["status"] == "wishlist"]
CONSOLE_PAID = sum(c["price"] for c in OWNED_CONSOLES)
CONSOLE_VALUE = sum(c["value"] for c in OWNED_CONSOLES)


def eur(v):
    return "—" if v is None else f"€{v:,}"


def plural(n, word="game"):
    return f"{n} {word}{'' if n == 1 else 's'}"


def console_name(c):
    return f'{c["platform"]} {c["edition"]}'.strip()


def console_tile(c, cls=""):
    """Generated tile instead of a photo: big platform label on a family colour band, edition under it."""
    return (f'<div class="ctile {cls}" style="--h:{console_hue(c["platform"])}" aria-hidden="true">'
            f'<svg class="icon ctile-ico" aria-hidden="true"><use href="#i-console"/></svg>'
            f'<span class="ctile-name">{e(c["platform"])}</span><span class="ctile-ed">{e(c["edition"])}</span></div>')


def cond_badge(c):
    if not c.get("condition"):
        return ""
    return f'<span class="cond cond-{c["condition"]}">{COND_LABEL[c["condition"]]}</span>'


def console_card(c, href="console-detail.html"):
    st = status("wishlist") if c["status"] == "wishlist" else ""
    games = (f'<a class="cgames" href="b-collection-grid.html?platform={e(c["platform"])}">{icon("library", "icon-sm")}{plural(c["games"])}</a>'
             if c["games"] else f'<span class="cgames none">{icon("library", "icon-sm")}No games yet</span>')
    val = (f'<span>Est. {eur(c["value"])}</span>' if c["status"] == "wishlist" else
           f'<span>{c["bought"][:4]}</span><span class="sep" aria-hidden="true">·</span><span>Est. {eur(c["value"])}</span>')
    return f'''<article class="ccard" data-id="{c["id"]}">
  <a class="card-link" href="{href}" aria-label="{e(console_name(c))}{', wishlist' if c['status'] == 'wishlist' else ''}, {plural(c['games'])}"></a>
  {st}
  <div class="quick"><button class="icon-btn" aria-label="Quick actions for {e(console_name(c))}">{icon("more")}</button></div>
  {console_tile(c)}
  <div class="card-body">
    <h3 class="card-title">{e(c["platform"])} <span class="ced">{e(c["edition"])}</span></h3>
    <div class="card-meta">{cond_badge(c)}{val}</div>
    {games}
  </div>
</article>'''


CONSOLE_CSS = '''
/* ---- Consoles (ROM-82): generated tile instead of a photo ---- */
.ctile { position: relative; aspect-ratio: 16 / 10; border-radius: var(--cover-radius); overflow: hidden; display: grid; align-content: end; gap: 0; padding: 12px 14px;
  color: #fff; box-shadow: var(--cover-shadow);
  background: radial-gradient(90% 120% at 85% 0%, hsl(var(--h) 70% 52% / .55), transparent 60%), linear-gradient(135deg, hsl(var(--h) 48% 30%), hsl(calc(var(--h) + 25) 42% 17%)); }
.ctile::after { content: ""; position: absolute; inset: 0; border-radius: inherit; box-shadow: inset 0 0 0 1px rgb(255 255 255 / .10); pointer-events: none; }
.ctile-ico { position: absolute; top: 10px; right: 12px; width: 34px; height: 34px; opacity: .55; }
.ctile-name { font-size: 28px; font-weight: 800; letter-spacing: -.02em; line-height: 1.05; text-shadow: 0 1px 2px rgb(0 0 0 / .35); }
.ctile-ed { font-size: 13px; font-weight: 600; opacity: .92; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.ctile.lg .ctile-name { font-size: 44px; } .ctile.lg .ctile-ed { font-size: 15px; } .ctile.lg .ctile-ico { width: 48px; height: 48px; }
.ctile.sm { padding: 6px 8px; border-radius: 6px; box-shadow: none; } .ctile.sm .ctile-name { font-size: 15px; } .ctile.sm .ctile-ed, .ctile.sm .ctile-ico { display: none; }
.cgrid { display: grid; grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); gap: 26px 20px; }
.ccard { position: relative; display: grid; gap: 10px; align-content: start; }
.ccard > .status { position: absolute; top: 8px; left: 8px; z-index: 2; }
.ccard .quick { position: absolute; top: 6px; right: 6px; z-index: 3; opacity: 0; }
.ccard:hover .quick, .ccard:focus-within .quick { opacity: 1; }
.ccard .quick .icon-btn { background: var(--surface); box-shadow: var(--cover-shadow); }
.ccard .card-title { font-size: 16px; }
.ccard .ced { font-weight: 500; color: var(--text-2); }
.ccard .card-meta { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
.cgames { position: relative; z-index: 3; justify-self: start; display: inline-flex; align-items: center; gap: 6px; font-size: 14px; font-weight: 700; color: var(--accent-text); text-decoration: underline; text-underline-offset: 3px; text-decoration-thickness: 1px; padding: 2px 0; }
.cgames.none { color: var(--muted); text-decoration: none; font-weight: 600; }
.cond { display: inline-flex; align-items: center; gap: 5px; font-size: 12px; font-weight: 700; padding: 2px 8px; border-radius: 6px; background: var(--surface-2); color: var(--text-2); border: 1px solid var(--border); }
.cond::before { content: ""; width: 8px; height: 8px; border-radius: 50%; background: currentColor; opacity: .7; }
.cond-new::before, .cond-like-new::before { background: var(--completed); opacity: 1; }
.cond-worn::before { background: var(--playing); opacity: 1; }
.cond-faulty { color: var(--danger); border-color: color-mix(in srgb, var(--danger) 45%, transparent); } .cond-faulty::before { background: var(--danger); opacity: 1; }
.runs-on { display: grid; gap: 8px; }
.runs-on ul { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 8px; }
.runs-on a.rc { display: grid; grid-template-columns: 64px auto; gap: 10px; align-items: center; padding: 6px 12px 6px 6px; border-radius: 10px; border: 1px solid var(--border); background: var(--surface-2); color: var(--text); text-decoration: none; min-height: 48px; }
.runs-on a.rc:hover { border-color: var(--border-strong); }
.runs-on a.rc b { display: block; font-size: 14px; } .runs-on a.rc small { font-size: 13px; color: var(--muted); }
.runs-on .none { font-size: 14px; color: var(--muted); }
@media (max-width: 760px) { .cgrid { grid-template-columns: repeat(2, 1fr); gap: 18px 12px; } .ctile { padding: 8px 10px; } .ctile-name { font-size: 22px; } .ctile-ico { width: 26px; height: 26px; top: 8px; right: 8px; } .ctile-ed { font-size: 12px; } }
'''


def runs_on(platform, compact=False):
    """'Your consoles' block on a game sheet: consoles you own with the same platform. Nothing to enter."""
    mine = [c for c in OWNED_CONSOLES if c["platform"] == platform]
    if not mine:
        return (f'<div class="runs-on"><p class="none">No {e(platform)} console in your collection. '
                f'<a href="console-edit.html">Add a console</a></p></div>')
    items = "".join(
        f'<li><a class="rc" href="console-detail.html">{console_tile(c, "sm")}<span><b>{e(console_name(c))}</b><small>{COND_LABEL[c["condition"]]}</small></span></a></li>'
        for c in mine)
    return f'<div class="runs-on"><ul aria-label="Your {e(platform)} consoles">{items}</ul></div>'
