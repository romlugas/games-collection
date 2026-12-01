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
TOTALS = {"collection": 126, "owned": 71, "playing": 6, "completed": 49, "wishlist": 22}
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
    ("photo-import.html", "Photo import"),
    ("motion.html", "Motion"),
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


def sidebar(active="collection", filters=True, state=None, signout=False):
    """state: dict with keys statuses(set), platform(str|None), min_rating(int|None), genres(set).
    signout: show the "Sign out" footer (only when the server has a password set)."""
    state = state or {}
    sts = state.get("statuses", set())
    plat = state.get("platform")
    minr = state.get("min_rating")
    nav = [("collection", "b-collection-grid.html", "library", "Collection", TOTALS["collection"]),
           ("wishlist", "wishlist.html", "heart", "Wishlist", TOTALS["wishlist"]),
           ("stats", "statistics.html", "chart", "Statistics", None)]
    nav_html = "".join(
        f'<a href="{h}"{AC if k == active else ""}>{icon(i)}{t}'
        f'{f"<span class=count>{c}</span>" if c is not None else ""}</a>' for k, h, i, t, c in nav)
    f_html = ""
    if filters:
        st_rows = "".join(
            f'<label class="check"><input type="checkbox"{" checked" if s in sts else ""}>'
            f'<span class="dot" style="--dot:var(--{s})" aria-hidden="true"></span>{STATUS_LABEL[s]}<span class="n">{TOTALS[s]}</span></label>'
            for s in ("owned", "playing", "completed"))
        pl_rows = f'<label class="check"><input type="radio" name="pf"{" checked" if not plat else ""}>All platforms<span class="n">{TOTALS["collection"]}</span></label>' + "".join(
            f'<label class="check"><input type="radio" name="pf"{" checked" if p == plat else ""}>{e(p)}<span class="n">{n}</span></label>'
            for p, n in PLATFORM_COUNTS)
        r_opts = "".join(
            f'<button type="button" aria-pressed="{"true" if (minr == v) else "false"}">{lbl}</button>'
            for v, lbl in ((None, "Any"), (6, "6+"), (8, "8+"), (9, "9+")))
        gsel = state.get("genres", set())
        g_rows = "".join(
            f'<label class="check"><input type="checkbox"{" checked" if g in gsel else ""}>{g}<span class="n">{n}</span></label>'
            for g, n in GENRE_COUNTS[:6])
        genre = f'''<fieldset class="filter-group"><legend>Genre</legend>
  <div class="filter-list">{g_rows}
    <button class="btn btn-ghost btn-sm" type="button" style="justify-self:start;margin-left:2px">Show all {len(GENRE_COUNTS)} genres</button>
  </div></fieldset>'''
        f_html = f'''
  <hr class="divider">
  <fieldset class="filter-group"><legend>Status</legend><div class="filter-list">{st_rows}</div></fieldset>
  <fieldset class="filter-group"><legend>Platform</legend><div class="filter-list">{pl_rows}</div></fieldset>
  <fieldset class="filter-group"><legend>Minimum rating</legend>
    <div class="segmented" role="group" aria-label="Minimum rating" style="margin:0 8px">{r_opts}</div></fieldset>
  {genre}'''
    return f'''<aside class="sidebar" aria-label="Navigation and filters">
  <a class="brand" href="b-collection-grid.html"><span class="logo">{icon("gamepad")}</span>Games Collection</a>
  <nav class="nav" aria-label="Main">{nav_html}</nav>{f_html}{signout_foot() if signout else ""}
</aside>'''


def signout_foot():
    return f'''
  <div class="sidebar-foot"><button class="nav-btn" type="button">{icon("logout")}Sign out</button></div>'''


def topbar(query="", placeholder="Search your games…"):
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
  <a class="btn btn-primary desktop-only" href="add-game.html">{icon("plus")}Add game</a>
</header>'''


def bottom_nav(active="collection"):
    items = [("collection", "b-collection-grid.html", "library", "Collection"),
             ("wishlist", "wishlist.html", "heart", "Wishlist"),
             ("stats", "statistics.html", "chart", "Stats")]
    links = "".join(f'<a href="{h}"{AC if k == active else ""}>{icon(i)}{t}</a>' for k, h, i, t in items)
    return (f'<nav class="bottom-nav" aria-label="Main">{links}</nav>'
            f'<a class="fab" href="add-game.html" aria-label="Add game">{icon("plus")}</a>')


def view_tools(view="grid", sort="Title (A–Z)"):
    g = "true" if view == "grid" else "false"
    l = "true" if view == "list" else "false"
    opts = "".join(f"<option{' selected' if o == sort else ''}>{o}</option>" for o in
                   ["Title (A–Z)", "Recently added", "Rating (high to low)", "Release date (newest)", "Platform", "Status", "Last updated"])
    return f'''<div class="tools">
  <button class="btn btn-sm mobile-only" type="button">{icon("filter", "icon-sm")}Filters</button>
  <label class="sort"><span class="desktop-only">Sort</span><select class="select" aria-label="Sort by">{opts}</select></label>
  <div class="segmented" role="group" aria-label="View">
    <a href="b-collection-grid.html" aria-pressed="{g}">{icon("grid", "icon-sm")}<span class="seg-text">Grid</span></a>
    <a href="b-collection-list.html" aria-pressed="{l}">{icon("list", "icon-sm")}<span class="seg-text">List</span></a>
  </div>
</div>'''


def spec(title, shows, data, flags, extra=None):
    def ul(items):
        return "<ul>" + "".join(f"<li>{i}</li>" for i in items) + "</ul>"
    cols = [("What is shown", shows), ("Backend data / API", data), ("New backend work", flags)]
    if extra:
        cols.append(extra)
    body = "".join(f"<div><h3>{h}</h3>{ul(i)}</div>" for h, i in cols)
    return f'<section class="spec" aria-label="Design note"><h2>{e(title)}</h2><div class="cols">{body}</div></section>'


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
.phone .bottom-nav { display: grid; grid-template-columns: repeat(3, 1fr); position: absolute; inset: auto 0 0 0; background: var(--surface); border-top: 1px solid var(--border); padding: 6px 8px 22px; z-index: 40; }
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
