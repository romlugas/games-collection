"""Console models (ROM-169 proposal, ADR-20 draft; mockups ROM-170).

console-models.html  Several models / editions of one console platform: grouped grid, console sheet with
                     "Add another" and the model-aware logo picker, Add / Edit dialog with the model picker,
                     the one-time "Match models" review, the game sheet "Plays on your console" block and the
                     statistics consoles section. Desktop 1280 px and phone 390 px, light and dark.

Every frame has an id; open console-models.html?shot=<id> to show that frame alone (used for the PNG exports).
Logos are placeholders drawn for the mockup, not IGDB artwork."""
from common import *  # noqa: F401,F403
from common import e
import pages_igdb as IG
import pages_rawg as RW
from pages_consoles import PAGE_CSS, DETAIL_CSS, EDIT_CSS, cond_seg, status_seg, platform_select, acc_list

# ------------------------------------------------------------------ catalogue (subset shown in the mockups)
# (key, label, codes, year). Order = release order. label == platform -> the name does not repeat it.
CATALOGUE = {
    "PS3": [("ps3-fat", 'Original "Fat"', "CECHA–CECHQ", 2006), ("ps3-slim", "Slim", "CECH-2000 / 2100 / 2500 / 3000", 2009),
            ("ps3-superslim", "Super Slim", "CECH-4000 / 4200 / 4300", 2012)],
    "Game Boy Color": [("gbc", "Game Boy Color", "CGB-001", 1998)],
    "Game Boy Advance": [("gba", "Game Boy Advance", "AGB-001", 2001), ("gba-sp-001", "SP (AGS-001)", "Front-lit screen", 2003),
                         ("gba-sp-101", "SP (AGS-101)", "Backlit screen", 2005), ("gba-micro", "Micro", "OXY-001", 2005)],
    "Switch": [("switch", "Original", "HAC-001", 2017), ("switch-2019", "Original (2019 battery)", "HAC-001(-01)", 2019),
               ("switch-lite", "Lite", "HDH-001", 2019), ("switch-oled", "OLED", "HEG-001", 2021)],
}
MODEL = {k: (p, lbl, codes, yr) for p, ms in CATALOGUE.items() for k, lbl, codes, yr in ms}
EDITION_SUGG = {"gbc": ["Berry", "Grape", "Kiwi", "Dandelion", "Teal", "Atomic Purple", "Pokémon edition"],
                "gba-sp-001": ["Platinum", "Cobalt", "Flame", "NES Classic", "Tribal"],
                "gba-sp-101": ["Platinum", "Cobalt", "Flame", "NES Classic", "Tribal"]}
GAMES = {"PS3": 41, "Game Boy Color": 9, "Game Boy Advance": 14, "Switch": 38}
KIND = {"PS3": "Home console", "Switch": "Home console", "Game Boy Color": "Handheld", "Game Boy Advance": "Handheld"}

# logo: None (generated tile) or a placeholder logo key
UNITS = [
    dict(id=3, platform="PS3", model="ps3-fat", edition="60 GB", status="owned", condition="worn", bought="2007-03-23", price=599, value=120,
         serial="CECHC04 02-27461530", logo="ps3", notes="Launch unit, plays PS2 discs. Fan cleaned in 2024.",
         acc=[("Controller (Sixaxis)", 1), ("Power cable", 1), ("AV cable", 1)]),
    dict(id=4, platform="PS3", model="ps3-slim", edition="120 GB", status="owned", condition="good", bought="2009-09-04", price=299, value=90,
         serial="CECH-2004A 03-27735901", logo="ps3-slim", notes="Living-room PS3. Thermal paste redone in 2023.",
         acc=[("Controller (DualShock 3)", 2), ("HDMI cable", 1), ("Power cable", 1), ("Original box", 1)]),
    dict(id=9, platform="PS3", model="ps3-superslim", edition="500 GB", status="owned", condition="like-new", bought="2013-11-29", price=229, value=110,
         serial="CECH-4004C 01-31842207", logo=None, notes=None, acc=[("Controller (DualShock 3)", 1), ("HDMI cable", 1), ("Power cable", 1)]),
    dict(id=5, platform="Game Boy Color", model="gbc", edition="Atomic Purple", status="owned", condition="good", bought="2021-06-12", price=65, value=85,
         serial="C10482271", logo=None, notes="Second-hand, new screen lens.", acc=[]),
    dict(id=7, platform="Game Boy Color", model="gbc", edition="Pokémon edition", status="owned", condition="good", bought="2022-02-03", price=120, value=150,
         serial="CH21749012", logo="gbc", notes=None, acc=[("Original box", 1)]),
    dict(id=2, platform="Game Boy Advance", model="gba-sp-001", edition="Platinum", status="owned", condition="worn", bought="2003-12-24", price=129, value=75,
         serial="XEH10391827", logo="gba", notes="Christmas 2003.", acc=[("Charger", 1)]),
    dict(id=8, platform="Game Boy Advance", model="gba-sp-101", edition="NES Classic", status="owned", condition="like-new", bought="2023-05-14", price=180, value=210,
         serial="XJF20755013", logo=None, notes=None, acc=[("Charger", 1), ("Original box", 1)]),
    dict(id=1, platform="Switch", model="switch-oled", edition="White", status="owned", condition="like-new", bought="2022-10-02", price=349, value=260,
         serial="XTW70012345", logo="switch", notes="Screen protector since day one.", acc=[("Joy-Con pair", 2), ("Dock", 1), ("Original box", 1)]),
]
WISHED = dict(id=10, platform="Game Boy Advance", model="gba-sp-101", edition="", status="wishlist", condition=None, bought=None, price=None, value=140,
              serial="", logo=None, notes="Boxed, if possible.", acc=[])
for u in UNITS + [WISHED]:
    u["games"] = GAMES[u["platform"]]
BYID = {u["id"]: u for u in UNITS + [WISHED]}
PAID = sum(u["price"] for u in UNITS)
VALUE = sum(u["value"] for u in UNITS)
PLATFORMS = sorted({u["platform"] for u in UNITS})

# PS3 games used on the sheet / game sheet (placeholder covers)
PS3_GAMES = [("Demon's Souls", "PS3", "completed", 9, "2009-02-05", ["Action", "RPG"], 18, "2025-03-02", None),
             ("The Last of Us", "PS3", "completed", 10, "2013-06-14", ["Action", "Adventure"], 96, "2025-03-02", None),
             ("Uncharted 2: Among Thieves", "PS3", "completed", 9, "2009-10-13", ["Action", "Adventure"], 32, "2025-03-02", None),
             ("Metal Gear Solid 4", "PS3", "owned", 8, "2008-06-12", ["Action"], 140, "2025-03-02", None),
             ("Red Dead Redemption", "PS3", "completed", 10, "2010-05-18", ["Action", "Adventure"], 12, "2025-03-02", None)]
GBA_GAME = ("The Legend of Zelda: The Minish Cap", "Game Boy Advance", "completed", 9, "2004-11-04", ["Action", "Adventure"], 120, "2025-03-02", "Played on the NES Classic SP.")


def mlabel(u):
    return MODEL[u["model"]][1] if u.get("model") else None


def sub(u):
    """Card subtitle: model · edition (the model is left out when it only repeats the platform)."""
    m = mlabel(u)
    parts = [x for x in (m if m != u["platform"] else None, u["edition"]) if x]
    return " · ".join(parts)


def fname(u):
    """Full name (consoleName()): platform + model label, then · edition."""
    m = mlabel(u)
    head = u["platform"] + (f" {m}" if m and m != u["platform"] else "")
    return head + (f' · {u["edition"]}' if u["edition"] else "")


def tile_line(u):
    """Line under the platform on the generated tile: the model label (edition when the platform has one model)."""
    m = mlabel(u)
    return m if m and m != u["platform"] else (u["edition"] or "")


# ------------------------------------------------------------------ placeholder logos
LOGOS = {  # key: (platform for the family band, plate tone)
    "ps3": ("PS3", "light"), "ps3-slim": ("PS3", "light"), "ps3-superslim": ("PS3", "light"), "ps3-fat": ("PS3", "light"),
    "gbc": ("Game Boy Color", "light"), "gba": ("Game Boy Advance", "light"), "gba-sp": ("Game Boy Advance", "dark"), "switch": ("Switch", "light"),
}


def logo_svg(key):
    f = 'font-family="system-ui,Segoe UI,Arial,sans-serif"'
    if key.startswith("ps3"):
        variant = {"ps3": 0, "ps3-fat": 0, "ps3-slim": 1, "ps3-superslim": 2}[key]
        ink = "#111216"
        txt = ["PS3", "PS3", "ps3"][variant]
        extra = ['<rect x="104" y="136" width="360" height="10" rx="5" fill="#111216"/>',
                 '<rect x="164" y="138" width="240" height="6" rx="3" fill="#111216"/>',
                 '<circle cx="284" cy="141" r="7" fill="#111216"/>'][variant]
        body = f'<text x="284" y="118" text-anchor="middle" {f} font-size="112" font-weight="{800 if variant < 2 else 600}" letter-spacing="22" fill="{ink}">{txt}</text>{extra}'
        vb = "0 0 568 160"
    elif key == "gbc":
        cols = ("#c8102e", "#e8a400", "#2a8f3c", "#2b59c3", "#7a3db8")
        letters = "COLOR"
        body = (f'<text x="284" y="74" text-anchor="middle" {f} font-size="58" font-weight="800" letter-spacing="8" fill="#2d2f38">GAME BOY</text>'
                + "".join(f'<text x="{150 + i * 68}" y="146" text-anchor="middle" {f} font-size="64" font-weight="900" fill="{c}">{l}</text>'
                          for i, (l, c) in enumerate(zip(letters, cols))))
        vb = "0 0 568 160"
    elif key == "gba-sp":
        body = (f'<text x="250" y="112" text-anchor="middle" {f} font-size="104" font-weight="900" font-style="italic" letter-spacing="10" fill="#ffffff">GBA</text>'
                f'<text x="470" y="112" text-anchor="middle" {f} font-size="70" font-weight="800" fill="#c9c6ff">SP</text>')
        vb = "0 0 568 160"
    elif key == "gba":
        return IG.logo_svg("Game Boy Advance")
    else:
        return IG.logo_svg("Switch")
    return f'<svg class="logo-img" viewBox="{vb}" aria-hidden="true">{body}</svg>'


def plate(key, cls="", strip=True):
    p, tone = LOGOS[key]
    s = f'<span class="plate-strip" style="--h:{console_hue(p)}"></span>' if strip else ""
    return f'<div class="plate {tone} {cls}" aria-hidden="true">{logo_svg(key)}{s}</div>'


def tile(u, cls=""):
    return (f'<div class="ctile {cls}" style="--h:{console_hue(u["platform"])}" aria-hidden="true">'
            f'<svg class="icon ctile-ico" aria-hidden="true"><use href="#i-console"/></svg>'
            f'<span class="ctile-name">{e(u["platform"])}</span><span class="ctile-ed">{e(tile_line(u))}</span></div>')


def media(u, cls=""):
    return plate(u["logo"], cls) if u.get("logo") else tile(u, cls)


# ------------------------------------------------------------------ cards and grid
def mcard(u, flat=False, legacy=False):
    """Console card. Grouped grid: no game count on the card (it is in the header). Flat sorts keep it.
    legacy: before the model exists (edition as typed), used on the Match models banner frame."""
    s = u.get("typed", "") if legacy else sub(u)
    name = f'{u["platform"]} {s}'.strip() if legacy else fname(u)
    games = (f'<a class="cgames" href="b-collection-grid.html?platform={e(u["platform"])}">{icon("library", "icon-sm")}{plural(u["games"])}</a>' if flat else "")
    st = status("wishlist") if u["status"] == "wishlist" else ""
    val = (f'<span>Est. {eur(u["value"])}</span>' if u["status"] == "wishlist" else
           f'<span>{u["bought"][:4]}</span><span class="sep" aria-hidden="true">·</span><span>Est. {eur(u["value"])}</span>')
    m = (tile(dict(u, model=None, edition=u.get("typed", ""))) if legacy and not u.get("logo") else media(u))
    return f'''<article class="ccard">
  <a class="card-link" href="#" aria-label="{e(name)}{', wishlist' if u['status'] == 'wishlist' else ''}{', ' + plural(u['games']) if flat else ''}"></a>
  {st}<div class="quick"><button class="icon-btn" type="button" aria-label="Quick actions for {e(name)}">{icon("more")}</button></div>
  {m}
  <div class="card-body">
    <h3 class="card-title">{e(u["platform"])}</h3>
    <p class="csub">{e(s) or "&nbsp;"}</p>
    <div class="card-meta">{cond_badge(u)}{val}</div>
    {games}
  </div>
</article>'''


def order_key(u):
    keys = [k for k, *_ in CATALOGUE[u["platform"]]]
    return (keys.index(u["model"]) if u.get("model") else 99, u["edition"], u["id"])


def ghead(p, units, legacy=False):
    n = len(units)
    return (f'<h2 class="ghead" style="--h:{console_hue(p)}"><span class="fam" aria-hidden="true"></span>{e(p)}'
            f'<span class="gmeta"><span aria-hidden="true">·</span> {plural(n, "console")} <span aria-hidden="true">·</span> '
            f'<a href="b-collection-grid.html?platform={e(p)}" aria-label="{GAMES[p]} {e(p)} games in your collection">{plural(GAMES[p])}</a></span></h2>')


def grouped(units=None, only=None, legacy=False):
    units = units or UNITS
    out = []
    for p in PLATFORMS:
        if only and p not in only:
            continue
        us = sorted([u for u in units if u["platform"] == p], key=order_key)
        out.append(f'<section class="cgroup" aria-label="{e(p)}">{ghead(p, us, legacy)}<div class="cgrid">{"".join(mcard(u, legacy=legacy) for u in us)}</div></section>')
    return "".join(out)


def flat(units=None):
    units = sorted(units or UNITS, key=lambda u: -u["id"])
    return f'<section class="cgrid" aria-label="Consoles">{"".join(mcard(u, flat=True) for u in units)}</section>'


SORTS = ["Platform (A–Z)", "Recently added", "Most games", "Estimated value (high to low)", "Purchase date (newest)"]


def sort_sel(sort):
    opts = "".join(f"<option{' selected' if o == sort else ''}>{o}</option>" for o in SORTS)
    return f'<label class="sort"><span class="desktop-only">Sort</span><select class="select" aria-label="Sort consoles by">{opts}</select></label>'


def summary():
    return f'''<dl class="csum" aria-label="Console totals">
  <div><dt>Consoles</dt><dd>{len(UNITS)}</dd></div>
  <div><dt>Platforms</dt><dd>{len(PLATFORMS)}</dd></div>
  <div><dt>Total paid</dt><dd>{eur(PAID)}</dd></div>
  <div><dt>Estimated value</dt><dd>{eur(VALUE)} <span class="delta">{icon("arrow-down", "icon-sm")}−{eur(PAID - VALUE)} vs paid</span></dd></div>
  <div><dt>Games for them</dt><dd>{sum(GAMES.values())}</dd></div>
</dl>'''


def consoles_head(sort):
    return (f'<div class="page-head"><div><h1>Consoles</h1><p class="sub">{len(UNITS)} consoles you own · {len(PLATFORMS)} platforms · 1 on the <a href="wishlist.html#consoles">wishlist</a></p></div>'
            f'<div class="tools">{sort_sel(sort)}</div></div>')


# ------------------------------------------------------------------ frames
def dshot(sid, caption, theme, inner, app=None, h=None):
    """Desktop frame, 1280 px wide, forced theme, inert (picture only). app = active nav key for the shell."""
    style = f' style="height:{h}px"' if h else ""
    if app:
        top = topbar(placeholder="Search your consoles…" if app == "consoles" else "Search your games…",
                     add=("console-edit.html", "Add console") if app == "consoles" else ("add-game.html", "Add game"))
        top = top.replace('id="q"', f'id="q-{sid}"').replace('for="q"', f'for="q-{sid}"')
        side = sidebar(app).replace('Consoles<span class=count>6</span>', f'Consoles<span class=count>{len(UNITS)}</span>').replace('Wishlist<span class=count>24</span>', 'Wishlist<span class=count>23</span>')
        body = f'<div class="dfr appf"{style} inert>{side}<div class="main">{top}<div class="content">{inner}</div></div></div>'
    else:
        body = f'<div class="dfr"{style} inert>{inner}</div>'
    return (f'<figure class="dwrap theme-{theme}" id="{sid}"><figcaption class="cap">{caption} · {theme.capitalize()} · 1280 px</figcaption>{body}</figure>')


def pshot(sid, caption, inner, theme="light", nav="consoles", fab=True):
    html = phone_frame(f"{caption} · {theme.capitalize()}", inner, nav=nav, fab=fab, theme=theme)
    return html.replace('<div class="phone-wrap">', f'<div class="phone-wrap" id="{sid}">', 1)


def section(num, sid, title, subtitle, body):
    return (f'<section class="sec" aria-labelledby="{sid}"><div><h2 class="sec-h" id="{sid}"><span class="num">{num}</span>{title}</h2>'
            f'<p class="sec-sub">{subtitle}</p></div>{body}</section>')


def ph_top(placeholder="Search your consoles…"):
    return (f'<header class="topbar"><div class="search" role="search">{icon("search")}<input class="input" type="search" placeholder="{placeholder}" aria-label="Search"></div>'
            f'<button class="icon-btn" type="button" aria-label="More">{icon("more")}</button></header>')


# ================================================================== 1 · Consoles grid
def d_grid(sid, theme, sort="Platform (A–Z)"):
    body = grouped() if sort.startswith("Platform") else flat()
    note = ("" if sort.startswith("Platform") else
            f'<p class="hint-line">{icon("info", "icon-sm")} Other sorts stay a flat grid, as today: each card keeps its own “41 games” link and the full name.</p>')
    return dshot(sid, f"Consoles · sorted by {sort}", theme, consoles_head(sort) + summary() + note + body, app="consoles")


def p_grid(only=None, sort="Platform (A–Z)", scrolled=False):
    head = ("" if scrolled else
            f'<div class="page-head" style="align-items:center"><div><h1>Consoles</h1><p class="sub">{len(UNITS)} consoles · {len(PLATFORMS)} platforms · 1 wished</p></div>'
            f'{sort_sel(sort)}</div>')
    body = grouped(only=only) if sort.startswith("Platform") else flat()
    return f'<div class="scroll">{ph_top()}<div class="content">{head}{body}</div></div>'


def p_wish():
    u = WISHED
    return f'''<div class="scroll">{ph_top("Search your wishlist…")}<div class="content">
  <div class="page-head"><div><h1>Wishlist</h1><p class="sub">22 games · 1 console</p></div></div>
  <div class="segmented m-tabs" role="tablist" aria-label="Wishlist type"><button role="tab" aria-selected="false" aria-pressed="false">Games 22</button><button role="tab" aria-selected="true" aria-pressed="true">Consoles 1</button></div>
  <article class="wc">{tile(u)}<div><b>{e(fname(u))}</b><small>Expected {eur(u["value"])} · {plural(u["games"])} ready</small>
    <small style="font-style:italic">“{e(u["notes"])}”</small><button class="btn btn-sm" type="button">{icon("box", "icon-sm")}I got it</button></div></article>
  <p class="ph-note">A wished model works like an owned one: “I got it” moves it to Consoles with its model.</p></div></div>'''


# ================================================================== 2 · Console sheet
def others_block(u):
    sib = sorted([x for x in UNITS if x["platform"] == u["platform"] and x["id"] != u["id"]], key=order_key)
    if not sib:
        return ""
    items = "".join(f'<li><a class="rc" href="#">{media(x, "sm")}<span><b>{e(fname(x))}</b><small>{COND_LABEL[x["condition"]]}</small></span></a></li>' for x in sib)
    return (f'<section class="cblock" aria-labelledby="oth-{u["id"]}"><h2 id="oth-{u["id"]}" class="block-h">Your other {e(u["platform"])} consoles</h2>'
            f'<div class="runs-on"><ul>{items}</ul></div></section>')


def model_fact(u):
    p, lbl, codes, yr = MODEL[u["model"]]
    return f'<div><dt>Model</dt><dd>{e(lbl)}<small>{e(codes)} · {yr}</small></dd></div>'


def facts(u):
    diff = u["value"] - u["price"]
    d = f'{"−" if diff < 0 else "+"}{eur(abs(diff))} vs paid'
    img = "Logo from IGDB" if u.get("logo") else "Generated tile (no logo yet)"
    return f'''<dl class="facts">
  {model_fact(u)}
  <div><dt>Edition / colour</dt><dd>{e(u["edition"]) or "—"}</dd></div>
  <div><dt>Condition</dt><dd>{cond_badge(u)}</dd></div>
  <div><dt>Purchased</dt><dd>{nice_date(u["bought"])}</dd></div>
  <div><dt>Paid</dt><dd>{eur(u["price"])}</dd></div>
  <div><dt>Estimated value</dt><dd>{eur(u["value"])}<small>{d}</small></dd></div>
  <div><dt>Serial number</dt><dd><span class="serial">{e(u["serial"])}</span></dd></div>
  <div><dt>Image</dt><dd style="font-weight:600;font-size:15px">{img}</dd></div>
</dl>'''


def sheet_actions(u, hl=False, phone=False):
    add = f'<button class="btn wide" type="button">{icon("plus", "icon-sm")}Add another {e(u["platform"])}</button>'
    if hl:
        add = f'<div class="hl wide">{add}</div>'
    rm = f'<button class="btn btn-ghost btn-sm wide" type="button">{icon("x", "icon-sm")}Remove logo</button>' if u.get("logo") else ""
    return (f'<div class="cdetail-actions"><button class="btn" type="button">{icon("edit", "icon-sm")}Edit</button>'
            f'<button class="btn btn-danger-outline" type="button">{icon("trash", "icon-sm")}Delete</button>{add}'
            f'<button class="btn wide" type="button">{icon("image", "icon-sm")}Choose logo (IGDB)</button>{rm}</div>')


def d_sheet(sid, theme, u, hl=False):
    covers = "".join(card(g) for g in PS3_GAMES[:5]) if u["platform"] == "PS3" else ""
    games = (f'<section class="cblock" aria-labelledby="g-{sid}"><h2 id="g-{sid}" class="block-h">{icon("library", "icon-sm")}Your games for this console <span class="count" style="font-weight:700;color:var(--text)">{u["games"]}</span></h2>'
             f'<div class="cgames-row">{covers}<a class="see-all" href="#">See all {u["games"]}<br>{e(u["platform"])} games {icon("arrow-right", "icon-sm")}</a></div>'
             f'<p class="hint-line">Every {e(u["platform"])} game in your collection, shared by your {u["platform"]} consoles. The link still follows the platform.</p></section>')
    inner = f'''<a class="btn btn-ghost btn-sm" href="#" style="justify-self:start">{icon("chevron-left", "icon-sm")}Back to consoles</a>
<article class="cdetail">
  <div class="cdetail-hero" style="--h:{console_hue(u["platform"])}" aria-hidden="true"></div>
  <div class="cdetail-grid">
    <div class="cdetail-side">{media(u, "lg")}{sheet_actions(u, hl)}</div>
    <div class="cdetail-info">
      <div class="chips"><span class="chip chip-static">{icon("console", "icon-sm")}{e(u["platform"])}</span><span class="chip chip-static">{KIND[u["platform"]]}</span></div>
      <h1 class="cdetail-title">{e(u["platform"])}<span>{e(sub(u))}</span></h1>
      <section class="cblock" aria-labelledby="d-{sid}"><h2 id="d-{sid}" class="block-h">Details</h2>{facts(u)}</section>
      {others_block(u)}
      {games if u["platform"] == "PS3" else ""}
    </div>
  </div>
</article>'''
    return dshot(sid, f"Console sheet · {fname(u)}", theme, inner, app="consoles")


def p_sheet(u, overlay=""):
    covers = "".join(cover(g) for g in PS3_GAMES[:4]) if u["platform"] == "PS3" else ""
    games = (f'<section style="display:grid;gap:8px"><h2 class="blk-h">Your games · {u["games"]}</h2><div class="mini-covers">{covers}</div>'
             f'<a class="btn" href="#">See all {u["games"]} {e(u["platform"])} games{icon("arrow-right", "icon-sm")}</a></section>') if covers else (
             f'<a class="btn" href="#">{icon("library", "icon-sm")}See your {u["games"]} {e(u["platform"])} games{icon("arrow-right", "icon-sm")}</a>')
    sib = sorted([x for x in UNITS if x["platform"] == u["platform"] and x["id"] != u["id"]], key=order_key)
    others = "".join(f'<li><a class="rc" href="#">{media(x, "sm")}<span><b>{e(fname(x))}</b><small>{COND_LABEL[x["condition"]]}</small></span></a></li>' for x in sib)
    others = f'<section style="display:grid;gap:8px"><h2 class="blk-h">Your other {e(u["platform"])} consoles</h2><div class="runs-on"><ul>{others}</ul></div></section>' if sib else ""
    rm = f'<button class="btn btn-ghost wide" type="button">{icon("x", "icon-sm")}Remove logo</button>' if u.get("logo") else ""
    return (f'<div class="scroll" style="padding-top:0"><button class="icon-btn m-back" aria-label="Back to consoles">{icon("chevron-left")}</button>'
            f'<div class="m-console">{media(u, "lg")}<h1>{e(u["platform"])}<span>{e(sub(u))}</span></h1>'
            f'<div class="actions"><button class="btn" type="button">{icon("edit", "icon-sm")}Edit</button><button class="btn btn-danger-outline" type="button">{icon("trash", "icon-sm")}Delete</button>'
            f'<button class="btn wide" type="button">{icon("plus", "icon-sm")}Add another {e(u["platform"])}</button>'
            f'<button class="btn wide" type="button">{icon("image", "icon-sm")}Choose logo (IGDB)</button>{rm}</div>'
            f'<section style="display:grid;gap:8px"><h2 class="blk-h">Details</h2><dl class="facts">{model_fact(u)}<div><dt>Condition</dt><dd>{cond_badge(u)}</dd></div>'
            f'<div><dt>Purchased</dt><dd>{nice_date(u["bought"])}</dd></div><div><dt>Est. value</dt><dd>{eur(u["value"])}</dd></div></dl></section>'
            f'{others}{games}</div></div>{overlay}')


# Logo picker: (logo key, IGDB name, version or None, matches model)
LOGO_PICK = {
    "ps3-superslim": [("ps3-superslim", "PlayStation 3", "Super Slim", True), ("ps3", "PlayStation 3", None, False),
                      ("ps3-fat", "PlayStation 3", "Original", False), ("ps3-slim", "PlayStation 3", "Slim", False)],
    "gba-sp-101": [("gba-sp", "Game Boy Advance", "Game Boy Advance SP", True), ("gba", "Game Boy Advance", None, False)],
}


def lcand(key, i, r, sel=False, focus=False):
    lk, name, ver, match = r
    s = f"Version: {ver}" if ver else "Platform logo"
    badge = f'<span class="match">{icon("check", "icon-sm")}Matches your model</span>' if match else ""
    return (f'<label class="cc{" is-sel" if sel else ""}{" is-focus" if focus else ""}"><input type="radio" name="{key}-l"{" checked" if sel else ""}>'
            f'{plate(lk, strip=False)}<span class="tick" aria-hidden="true">{icon("check")}</span><b>{e(name)}</b><small>{e(s)}</small>{badge}</label>')


def logo_body(key, u, sel=0, focus=None):
    rs = LOGO_PICK[u["model"]]
    items = "".join(lcand(key, i, r, sel == i, focus == i) for i, r in enumerate(rs))
    tog = '<div class="bg-toggle"><span>Preview background</span><div class="segmented" role="group" aria-label="Preview background"><button type="button" aria-pressed="true">Light</button><button type="button" aria-pressed="false">Dark</button></div></div>'
    return (f'<p class="ig-note">{icon("info", "icon-sm")}<span>Logos for your <b>{e(fname(u))}</b>. The version that matches your model comes first.</span></p>'
            f'<div style="display:flex;flex-wrap:wrap;gap:10px;justify-content:space-between;align-items:center"><p class="sd-count" role="status">{len(rs)} logos from IGDB</p>{tog}</div>'
            f'<div class="ccg logos" role="radiogroup" aria-label="Logos from IGDB">{items}</div>'
            f'<form class="ig-form" role="search" onsubmit="return false" style="grid-template-columns:minmax(0,1fr) auto"><div class="fld"><label for="{key}-q">Another IGDB platform</label>'
            f'<div class="search">{icon("search")}<input class="input" id="{key}-q" type="search" placeholder="Search by name" autocomplete="off"></div></div>'
            f'<button class="btn" type="submit" aria-label="Search IGDB platforms">{icon("search", "icon-sm")}<span class="btn-text-wide">Search</span></button></form>')


def d_logo(sid, theme, u, focus=None):
    rs = LOGO_PICK[u["model"]]
    lk, name, ver, _ = rs[0]
    dlg = f'''<div class="dialog ig" role="dialog" aria-modal="true" aria-labelledby="{sid}-h">
  <div class="dialog-head"><h2 id="{sid}-h">Choose logo (IGDB)</h2><button class="icon-btn" type="button" aria-label="Close">{icon("x")}</button></div>
  <div class="dialog-body">{logo_body(sid, u, 0, focus)}</div>
  <div class="dialog-foot"><span class="sel-note" aria-live="polite">Selected: {e(name)} · {e(ver)}</span><button class="btn" type="button">Cancel</button><button class="btn btn-primary" type="button">{icon("check", "icon-sm")}Use this logo</button></div>
</div>'''
    return dshot(sid, f"Choose logo (IGDB) · {fname(u)}", theme, f'<div class="scrimf">{dlg}</div>')


# ================================================================== 3 · Add / Edit dialog
def model_picker(key, platform, sel, open_=False, active=None, other=False):
    ms = CATALOGUE[platform]
    cur = next((m for m in ms if m[0] == sel), None)
    btn_txt = (f'{e(cur[1])}<small>{e(cur[2])}</small>' if cur else ("Other / not listed" if other else "Choose a model…"))
    opts = "".join(
        f'<li role="option" id="{key}-m{i}" aria-selected="{"true" if k == sel else "false"}"{" class=active" if active == k else ""}>'
        f'<span class="ck" aria-hidden="true">{icon("check", "icon-sm") if k == sel else ""}</span><b>{e(lbl)}</b><span class="yr">{yr}</span><small>{e(codes)}</small></li>'
        for i, (k, lbl, codes, yr) in enumerate(ms))
    opts += (f'<li role="option" id="{key}-mo" class="other{" active" if active == "other" else ""}" aria-selected="{"true" if other else "false"}"><span class="ck" aria-hidden="true">{icon("check", "icon-sm") if other else ""}</span>'
             f'<b>Other / not listed</b><small>Keep the model in “Edition / colour”</small></li>')
    act = f' aria-activedescendant="{key}-m{[m[0] for m in ms].index(active)}"' if open_ and active and active != "other" else ""
    lst = f'<ul class="mlist" id="{key}-ml" role="listbox" aria-label="Model" tabindex="-1"{act}{"" if open_ else " hidden"}>{opts}</ul>'
    return (f'<div class="mpick"><button class="mpick-btn{" is-open" if open_ else ""}" type="button" id="{key}-mb" aria-haspopup="listbox" aria-expanded="{"true" if open_ else "false"}" aria-controls="{key}-ml" aria-labelledby="{key}-mlbl {key}-mb">'
            f'<span class="mp-val">{btn_txt}</span>{icon("chevron-down", "icon-sm")}</button>{lst}</div>')


def edition_field(key, u, focus=False, chips=None, pressed=None):
    sugg = EDITION_SUGG.get(u.get("model"), [])
    ph = "Storage, colour, bundle…" if not sugg else "Colour or special edition"
    ch = ""
    if sugg and chips is not False:
        ch = ('<div class="quick-add" role="group" aria-label="Suggestions for Edition / colour"><span>Suggestions:</span>'
              + "".join(f'<button class="chip" type="button" aria-pressed="{"true" if s == pressed else "false"}">{e(s)}</button>' for s in sugg) + '</div>')
    return (f'<div class="field full"><label for="{key}-ed">Edition / colour</label><input class="input{" is-focus" if focus else ""}" id="{key}-ed" value="{e(u["edition"])}" placeholder="{ph}" list="{key}-dl">'
            f'{ch}<span class="hint">Free text. What makes this unit different: storage, colour, limited edition.</span></div>')


def preview_media(u, copy=False):
    m = media(u)
    note = (f'<p class="ph-note" style="text-align:center">{icon("image", "icon-sm")} Logo copied from your {e(fname(BYID[4]))}</p>' if copy else
            '<p class="ph-note" style="text-align:center">Preview</p>')
    return f'<div class="prev">{m}{note}</div>'


def console_form(key, u, picker_open=False, active=None, focus_ed=False, other=False, add_another=False, pressed=None):
    owned = u["status"] == "owned"
    link = f'<p class="link-note">{icon("library", "icon-sm")}<span><b>{u["games"]} {e(u["platform"])} games</b> in your collection will show on this console. Nothing to link by hand.</span></p>'
    purchase = f'''<section class="fsec" aria-labelledby="{key}-ph"><h2 id="{key}-ph">Condition and purchase</h2>
      <div class="form-grid">
        <div class="field full"><span class="label" id="{key}-cl">Condition</span><div class="segmented" role="radiogroup" aria-labelledby="{key}-cl">{cond_seg(key + "-c", u["condition"])}</div></div>
        <div class="field"><label for="{key}-d">Purchase date</label><input class="input{" is-empty" if add_another else ""}" id="{key}-d" type="date" value="{u["bought"] or ""}"></div>
        <div class="field"><label for="{key}-p">Price paid</label><div class="money"><span aria-hidden="true">€</span><input class="input{" is-empty" if add_another else ""}" id="{key}-p" inputmode="decimal" value="{u["price"] or ""}"></div></div>
        <div class="field"><label for="{key}-v">Estimated value</label><div class="money"><span aria-hidden="true">€</span><input class="input" id="{key}-v" inputmode="decimal" value="{u["value"] or ""}"></div></div>
        <div class="field"><label for="{key}-s">Serial number</label><input class="input{" is-empty" if add_another else ""}" id="{key}-s" value="{e(u["serial"])}" style="font-family:ui-monospace,Consolas,monospace" autocomplete="off" spellcheck="false"></div>
      </div></section>
    <section class="fsec" aria-labelledby="{key}-ah"><h2 id="{key}-ah">Accessories you own</h2>{acc_list(u) if u["acc"] else '<p class="hint">None yet.</p>'}</section>''' if owned else ""
    return f'''<div class="dialog-body">
    <div class="preview-row">{preview_media(u, add_another)}
      <div class="form-grid">
        <div class="field"><label for="{key}-pl">Platform <span class="req" aria-hidden="true">*</span></label>{platform_select(u["platform"], key + "-pl")}</div>
        <div class="field"><span class="label" id="{key}-mlbl">Model</span>{model_picker(key, u["platform"], u.get("model"), picker_open, active, other)}</div>
        {edition_field(key, u, focus_ed, pressed=pressed)}
        <div class="field full"><span class="label" id="{key}-stl">Status <span class="req" aria-hidden="true">*</span></span><div class="segmented" role="radiogroup" aria-labelledby="{key}-stl">{status_seg(key + "-st", u["status"])}</div></div>
      </div>
    </div>
    {link}
    {purchase}
    <section class="fsec" aria-labelledby="{key}-nh"><h2 id="{key}-nh">Notes</h2><label class="sr-only" for="{key}-n">Notes</label><textarea class="textarea{" is-empty" if add_another else ""}" id="{key}-n" placeholder="Where you bought it, repairs, who borrowed it…">{e(u["notes"] or "")}</textarea></section>
  </div>'''


def add_another_unit():
    src = BYID[4]
    return dict(src, id=0, bought=None, price=None, serial="", notes=None)


def d_add(sid, theme, mode):
    if mode == "picker":
        u = dict(BYID[4], edition="", bought=None, price=None, value=None, serial="", notes=None, acc=[], logo=None, condition="good")
        title, body, cta = "Add a console", console_form(sid, u, picker_open=True, active="ps3-slim"), f'{icon("plus", "icon-sm")}Add console'
        cap = "Add a console · Model picker open (PS3)"
    elif mode == "edition":
        u = dict(BYID[8], edition="NES Classic", bought=None, price=None, value=None, serial="", notes=None, acc=[], logo=None, condition="like-new")
        title, body, cta = "Add a console", console_form(sid, u, pressed="NES Classic"), f'{icon("plus", "icon-sm")}Add console'
        cap = "Add a console · Game Boy Advance SP (AGS-101), edition suggestions"
    else:
        u = add_another_unit()
        title = "Add another PS3"
        banner = (f'<div class="banner" role="note">{icon("copy")}<div><b>Copied from your {e(fname(BYID[4]))}</b>'
                  f'<p>Platform, model, edition, condition, estimated value, accessories and the logo. <b>Serial number, purchase date, price paid and notes are empty.</b></p></div></div>')
        body = console_form(sid, u, focus_ed=True, add_another=True).replace('<div class="dialog-body">', '<div class="dialog-body">' + banner, 1)
        cta = f'{icon("plus", "icon-sm")}Add console'
        cap = "“Add another PS3” · prefilled from PS3 Slim · 120 GB"
    dlg = f'''<div class="dialog" role="dialog" aria-modal="true" aria-labelledby="{sid}-h">
  <div class="dialog-head"><h2 id="{sid}-h">{title}</h2><button class="icon-btn" type="button" aria-label="Close">{icon("x")}</button></div>
  {body}
  <div class="dialog-foot"><button class="btn" type="button">Cancel</button><button class="btn btn-primary" type="button">{cta}</button></div>
</div>'''
    return dshot(sid, cap, theme, f'<div class="scrimf">{dlg}</div>')


def p_add(mode):
    if mode == "picker":
        u = dict(BYID[4], edition="")
        lst = "".join(f'<li role="option" aria-selected="{"true" if k == "ps3-slim" else "false"}"><span class="ck" aria-hidden="true">{icon("check", "icon-sm") if k == "ps3-slim" else ""}</span><b>{e(lbl)}</b><span class="yr">{yr}</span><small>{e(codes)}</small></li>'
                      for k, lbl, codes, yr in CATALOGUE["PS3"])
        lst += f'<li role="option" class="other" aria-selected="false"><span class="ck"></span><b>Other / not listed</b><small>Keep the model in “Edition / colour”</small></li>'
        sheet = RW.psheet("pm", "PS3 model", f'<ul class="mlist static" role="listbox" aria-label="PS3 model">{lst}</ul>', "", full=False)
        body = f'''<div class="field"><label>Platform <span class="req" aria-hidden="true">*</span></label>{platform_select("PS3", "pm-pl")}</div>
    <div class="field"><span class="label">Model</span>{model_picker("pmx", "PS3", "ps3-slim")}</div>
    <div class="field"><label for="pm-ed">Edition / colour</label><input class="input" id="pm-ed" placeholder="Storage, colour, bundle…"></div>'''
        return p_dlg("Add a console", body, "Add console", overlay=sheet)
    if mode == "edition":
        u = dict(BYID[7])
        body = f'''<div class="field"><label>Platform <span class="req" aria-hidden="true">*</span></label>{platform_select("Game Boy Color", "pe-pl")}</div>
    <div class="field"><span class="label">Model</span>{model_picker("pe", "Game Boy Color", "gbc")}<span class="hint">Only one model for this platform: chosen for you.</span></div>
    {edition_field("pe", u, pressed="Pokémon edition")}
    <div class="field"><span class="label">Status</span><div class="segmented">{status_seg("pe-st", "owned")}</div></div>
    <p class="link-note">{icon("library", "icon-sm")}<span><b>9 Game Boy Color games</b> will show on this console.</span></p>'''
        return p_dlg("Add a console", body, "Add console")
    u = add_another_unit()
    body = f'''<div class="banner" role="note">{icon("copy")}<div><b>Copied from PS3 Slim · 120 GB</b><p>Serial, date, price and notes are empty.</p></div></div>
    <div class="field"><label>Platform</label>{platform_select("PS3", "pa-pl")}</div>
    <div class="field"><span class="label">Model</span>{model_picker("pa", "PS3", "ps3-slim")}</div>
    <div class="field"><label for="pa-ed">Edition / colour</label><input class="input is-focus" id="pa-ed" value="120 GB"></div>
    <div class="field cond-wrap"><span class="label">Condition</span><div class="segmented">{cond_seg("pa-c", "good")}</div></div>
    <div class="form-grid" style="grid-template-columns:1fr 1fr"><div class="field"><label for="pa-p">Price paid</label><div class="money"><span aria-hidden="true">€</span><input class="input is-empty" id="pa-p"></div></div>
      <div class="field"><label for="pa-v">Est. value</label><div class="money"><span aria-hidden="true">€</span><input class="input" id="pa-v" value="90"></div></div></div>
    <div class="field"><label for="pa-d">Purchase date</label><input class="input is-empty" id="pa-d" type="date"></div>
    <div class="field"><label for="pa-s">Serial number</label><input class="input is-empty" id="pa-s"></div>'''
    return p_dlg("Add another PS3", body, "Add console")


def p_dlg(title, body, cta, overlay=""):
    return (f'<div class="m-dlg" role="dialog" aria-modal="true" aria-label="{e(title)}"><div class="dialog-head"><h2>{e(title)}</h2><button class="icon-btn" aria-label="Close">{icon("x")}</button></div>'
            f'<div class="dialog-body">{body}</div><div class="foot"><button class="btn">Cancel</button><button class="btn btn-primary">{e(cta)}</button></div></div>{overlay}')


# ================================================================== 4 · Match models
# (unit id, edition as typed before the upgrade, matched alias, kind, model key, edition after)
SUGG = [
    (3, "Fat 60GB", "Fat", "ok", "ps3-fat", "60GB"),
    (4, "Slim 120GB", "Slim", "ok", "ps3-slim", "120GB"),
    (9, "Super Slim 500GB", "Super Slim", "ok", "ps3-superslim", "500GB"),
    (5, "Atomic Purple", None, "one", "gbc", "Atomic Purple"),
    (7, "Pokémon edition", None, "one", "gbc", "Pokémon edition"),
    (2, "SP Platinum", "SP", "check", None, "Platinum"),
    (8, "AGS-101 NES Classic", "AGS-101", "ok", "gba-sp-101", "NES Classic"),
    (1, "OLED · White", "OLED", "ok", "switch-oled", "White"),
    (10, "SP AGS-101 backlit", "AGS-101", "ok", "gba-sp-101", "SP backlit"),
]
N_SUGG = len(SUGG)


def typed_units():
    out = []
    for uid, typed, *_ in SUGG:
        u = BYID[uid]
        if u["status"] == "owned":
            out.append(dict(u, typed=typed, model=None))
    return out


def marked(typed, alias):
    if not alias:
        return e(typed)
    i = typed.lower().find(alias.lower())
    return f'{e(typed[:i])}<mark>{e(typed[i:i + len(alias)])}</mark>{e(typed[i + len(alias):])}'


def mm_row(key, i, row, picked=None, keep=False, phone=False):
    uid, typed, alias, kind, mk, after = row
    u = BYID[uid]
    mk = mk or picked
    on = kind in ("ok", "one") or picked is not None
    rid = f"{key}-r{i}"
    if kind == "check" and picked is None:
        tag = f'<span class="mini check">{icon("info")}Check: pick a model</span>'
    elif picked is not None:
        tag = f'<span class="mini picked">{icon("check")}Picked by you</span>'
    elif kind == "one":
        tag = f'<span class="mini ok">{icon("check")}Only model for this platform</span>'
    else:
        tag = f'<span class="mini ok">{icon("check")}Sure match</span>'
    before = f'<div class="mm-b"><small>Now</small><b>{e(u["platform"])}</b><span class="typed">“{marked(typed, alias)}”</span></div>'
    if mk:
        ed_after = typed if keep else after
        ed_html = f'<span class="typed">“{e(ed_after)}”</span>' if ed_after else '<span class="typed none">no edition</span>'
        after_html = f'<div class="mm-a"><small>After</small><b>{e(u["platform"])} <span class="mpill">{e(MODEL[mk][1])}</span></b>{ed_html}</div>'
    else:
        alts = "".join(f'<label class="alt{" is-sel" if picked == k else ""}"><input type="radio" name="{rid}"{" checked" if picked == k else ""}><span><b>{e(MODEL[k][1])}</b><small>{e(MODEL[k][2])}</small></span></label>'
                       for k in ("gba-sp-001", "gba-sp-101"))
        after_html = f'<div class="mm-a"><small>After</small><b>{e(u["platform"])} · which SP?</b><div class="alts" role="radiogroup" aria-label="Model for {e(u["platform"])} {e(typed)}">{alts}</div></div>'
    wl = '<span class="mini">Wishlist</span>' if u["status"] == "wishlist" else ""
    sw = (f'<label class="swt"><input type="checkbox" role="switch"{" checked" if keep else ""} aria-describedby="{rid}-k"><span class="trk" aria-hidden="true"></span>'
          f'<span id="{rid}-k">Keep my text as is</span></label>') if (mk or kind == "check") and kind != "one" else '<span class="swt none">Edition unchanged</span>'
    cb = f'<input type="checkbox"{" checked" if on else ""} aria-label="Set a model for {e(u["platform"])} “{e(typed)}”">'
    return (f'<li class="mm-row{" on" if on else ""}">{cb}{before}<span class="mm-ar" aria-hidden="true">{icon("arrow-right")}</span>{after_html}'
            f'<div class="mm-side"><div class="rv-tags">{tag}{wl}</div>{sw}</div></li>')


def mm_body(key, picked=None, keep_last=True, phone=False, rows=None):
    picked_n = 1 if picked else 0
    chips = [("All", N_SUGG, True), ("Sure", N_SUGG - 1, False), ("To check", 1 - picked_n, False)]
    ch = "".join(f'<button class="chip" type="button" aria-pressed="{"true" if on else "false"}">{t}<span class="n">{n}</span></button>' for t, n, on in chips)
    rws = rows if rows is not None else list(range(N_SUGG))
    lis = "".join(mm_row(key, i, SUGG[i], picked if SUGG[i][3] == "check" else None, keep=(keep_last and i == N_SUGG - 1), phone=phone) for i in rws)
    intro = (f'<p class="ig-note">{icon("info", "icon-sm")}<span>We looked for a model name in what you typed. Ticked rows get the model and lose the matched words from “Edition / colour”. '
             f'<b>Nothing is saved before Apply.</b> Untouched consoles keep their text, which stays valid.</span></p>')
    return f'{intro}<div class="filt" role="group" aria-label="Show">{ch}</div><ul class="mm-list" aria-label="Suggested models">{lis}</ul>'


def mm_foot(n):
    return (f'<div class="dialog-foot"><span class="sel-note" aria-live="polite">{n} of {N_SUGG} ticked</span><button class="btn" type="button">Cancel</button>'
            f'<button class="btn btn-primary" type="button">{icon("check", "icon-sm")}Apply to {n} consoles</button></div>')


def d_review(sid, theme, picked=None):
    n = N_SUGG - 1 + (1 if picked else 0)
    dlg = f'''<div class="dialog wide mm" role="dialog" aria-modal="true" aria-labelledby="{sid}-h">
  <div class="dialog-head"><h2 id="{sid}-h">Match models</h2><button class="icon-btn" type="button" aria-label="Close">{icon("x")}</button></div>
  <div class="dialog-body">{mm_body(sid, picked)}</div>{mm_foot(n)}
</div>'''
    cap = "“Match models” review · " + ("as it opens: sure rows ticked, one to check" if not picked else "SP (AGS-001) picked, “Keep my text as is” on the wished SP")
    return dshot(sid, cap, theme, f'<div class="scrimf">{dlg}</div>')


def banner(phone=False):
    return (f'<div class="banner mm-banner" role="region" aria-label="Console models">{icon("sparkles")}<div><b>{N_SUGG} consoles could get a model</b>'
            f'<p>{"Found in what you typed, for example “Slim 120GB”." if phone else "We found a model name in what you typed, for example “Slim 120GB” → PS3 Slim · 120GB. Nothing changes until you review and apply."}</p>'
            f'<div class="bn-actions"><button class="btn btn-primary btn-sm" type="button">Review</button><button class="btn btn-ghost btn-sm" type="button">Not now</button></div></div>'
            f'<button class="icon-btn" type="button" aria-label="Hide this message">{icon("x", "icon-sm")}</button></div>')


def d_banner(sid, theme):
    inner = consoles_head("Platform (A–Z)") + banner() + grouped(units=typed_units(), legacy=True)
    return dshot(sid, "Consoles page after the upgrade · “Match models” banner (models not set yet)", theme, inner, app="consoles", h=980)


def p_banner():
    return (f'<div class="scroll">{ph_top()}<div class="content"><div class="page-head"><div><h1>Consoles</h1><p class="sub">8 consoles · 4 platforms</p></div></div>'
            f'{banner(phone=True)}{grouped(units=typed_units(), legacy=True)}</div></div>')


def p_review(picked=None, rows=None):
    n = N_SUGG - 1 + (1 if picked else 0)
    body = mm_body("pr" + ("p" if picked else ""), picked, phone=True, rows=rows)
    foot = f'<div class="ph-foot sel"><button class="btn" type="button">Cancel</button><button class="btn btn-primary" type="button">Apply to {n}</button></div>'
    return f'<div class="scroll">{p_banner_bg()}</div>' + RW.psheet("mm" + ("p" if picked else ""), "Match models", body, foot)


def p_banner_bg():
    return f'{ph_top()}<div class="content"><div class="page-head"><div><h1>Consoles</h1></div></div></div>'


# ================================================================== 5 · Game sheet
def plays_on(platform, sm_media=True):
    mine = sorted([u for u in UNITS if u["platform"] == platform], key=order_key)
    items = "".join(f'<li><a class="rc" href="#">{media(u, "sm")}<span><b>{e(fname(u))}</b><small>{COND_LABEL[u["condition"]]}</small></span></a></li>' for u in mine)
    return f'<div class="runs-on"><ul aria-label="Your {e(platform)} consoles">{items}</ul></div>'


def d_game(sid, theme):
    g = PS3_GAMES[0]
    seg = "".join(f'<button type="button" aria-pressed="{"true" if k == g[2] else "false"}">{STATUS_LABEL[k]}</button>' for k in ("owned", "playing", "completed", "wishlist"))
    inner = f'''<article class="gs"><div class="gs-hero" style="--h:{g[6]}" aria-hidden="true"></div>
  <div class="gs-grid"><div class="gs-cover">{cover(g)}</div>
  <div class="gs-info"><div class="chips"><span class="chip chip-static">{icon("gamepad", "icon-sm")}PS3</span><span class="chip chip-static">Action</span><span class="chip chip-static">RPG</span></div>
    <h3>{e(g[0])}</h3><p class="muted">PS3 · Feb 5, 2009</p>
    <div class="segmented" role="group" aria-label="Status" style="justify-self:start">{seg}</div>
    <div>{stars(9)}</div>
    <section class="cblock" aria-labelledby="{sid}-po"><h2 id="{sid}-po" class="block-h">{icon("console", "icon-sm")}Plays on your console <span style="font-weight:500;text-transform:none;letter-spacing:0">· 3 PS3 consoles</span></h2>{plays_on("PS3")}
      <p class="hint-line">Every PS3 you own. The game is linked to the platform, not to one console.</p></section>
    <dl class="meta"><div><dt>Platform</dt><dd>PS3</dd></div><div><dt>Added</dt><dd>Mar 2, 2025</dd></div></dl></div></div>
</article>'''
    return dshot(sid, f"Game sheet · {g[0]} · “Plays on your console”", theme, f'<div style="padding:24px">{inner}</div>')


def p_game(g, platform):
    seg = "".join(f'<button aria-pressed="{"true" if k == g[2] else "false"}">{STATUS_LABEL[k]}</button>' for k in ("owned", "playing", "completed", "wishlist"))
    n = len([u for u in UNITS if u["platform"] == platform])
    return f'''<div class="scroll m-detail" style="padding-top:0"><button class="icon-btn m-back" aria-label="Back">{icon("chevron-left")}</button>
  <div class="band" style="--h:{g[6]}"></div>
  <div class="head">{cover(g)}<div><h1>{e(g[0])}</h1><p class="muted" style="font-size:14px">{e(platform)} · {nice_date(g[4])}</p></div></div>
  <div class="body">
    <div class="segmented" role="group" aria-label="Status">{seg}</div>
    <div>{stars(g[3])}</div>
    <section style="display:grid;gap:8px"><h2 class="blk-h">Plays on your console · {n}</h2>{plays_on(platform)}</section>
    {f'<p style="padding:12px;background:var(--surface-2);border-radius:8px">{e(g[8])}</p>' if g[8] else ""}
  </div></div>'''


# ================================================================== 6 · Statistics
def games_per_platform():
    rows = sorted(PLATFORMS, key=lambda p: -GAMES[p])
    mx = max(GAMES.values())
    out = "".join(
        f'<div class="sb-row"><span class="sb-label"><b>{e(p)}</b><small>{plural(len([u for u in UNITS if u["platform"] == p]), "console")}</small></span>'
        f'<span class="sb-track"><span class="sb-bar" style="width:{GAMES[p] / mx * 100:.1f}%" tabindex="0" aria-label="{e(p)}: {GAMES[p]} games"></span><span class="sb-val">{GAMES[p]}</span></span></div>'
        for p in rows)
    return f'<div class="sbars">{out}</div>'


def value_per_console(short=False):
    us = sorted(UNITS, key=lambda u: (u["platform"], order_key(u)))
    mx = max(max(u["price"], u["value"]) for u in us)
    out = "".join(
        f'<div class="sb-row v"><span class="sb-label"><b>{e(fname(u))}</b></span><span class="vb-pair">'
        f'<span class="vb paid" style="width:{u["price"] / mx * 100:.1f}%" tabindex="0" aria-label="{e(fname(u))}: paid {eur(u["price"])}"></span>'
        f'<span class="vb est" style="width:{u["value"] / mx * 100:.1f}%" tabindex="0" aria-label="{e(fname(u))}: estimated {eur(u["value"])}"></span></span>'
        f'<span class="sb-val">{eur(u["price"])} / {eur(u["value"])}</span></div>' for u in us)
    legend = '<ul class="legend"><li><span class="sw" style="background:var(--text-2)"></span>Paid</li><li><span class="sw" style="background:var(--accent)"></span>Estimated value</li></ul>'
    return f'<div class="sbars">{out}</div>{legend}'


def stat_tiles():
    return f'''<section class="panel st"><span class="lbl">Consoles owned</span><span class="val">{len(UNITS)} <small>consoles</small> · {len(PLATFORMS)} <small>platforms</small></span><span class="muted">plus 1 on the wishlist</span></section>
  <section class="panel st"><span class="lbl">Total paid</span><span class="val">{eur(PAID)}</span><span class="muted">8 of 8 consoles have a price</span></section>
  <section class="panel st"><span class="lbl">Estimated value</span><span class="val">{eur(VALUE)}</span><span class="muted">{icon("arrow-down", "icon-sm")}−{eur(PAID - VALUE)} vs paid</span></section>
  <section class="panel st"><span class="lbl">Games with a console</span><span class="val">102 <small>of 126</small></span><span class="muted">24 without: PC 15, PS4 9</span></section>'''


def d_stats(sid, theme):
    inner = f'''<div class="page-head"><div><h1>Statistics</h1><p class="sub">Scrolled to “Consoles”</p></div></div>
<h2 class="st-h">{icon("console")}Consoles <a class="btn btn-ghost btn-sm" href="#" style="margin-left:auto">Open Consoles{icon("arrow-right", "icon-sm")}</a></h2>
<div class="st-grid">{stat_tiles()}
  <section class="panel s6"><h2>Games per platform</h2><p class="panel-sub">Collection games with that platform, counted once even if you own several consoles of it</p>{games_per_platform()}</section>
  <section class="panel s6"><h2>Value per console</h2><p class="panel-sub">Each unit with its full name · paid / estimated, euros</p>{value_per_console()}</section>
</div>'''
    return dshot(sid, "Statistics · Consoles section", theme, inner, app="stats")


def p_stats():
    return f'''<div class="scroll">{ph_top("Search your games…")}<div class="content">
  <div class="page-head"><div><h1>Statistics</h1><p class="sub">Scrolled to “Consoles”</p></div></div>
  <h2 class="st-h">{icon("console")}Consoles</h2>
  <div class="st-grid ph">{stat_tiles()}
    <section class="panel s6"><h2>Games per platform</h2>{games_per_platform()}</section>
    <section class="panel s6"><h2>Value per console</h2>{value_per_console()}</section></div></div></div>'''


# ================================================================== CSS
CSS = '''
[hidden] { display: none !important; }
.page-wrap { max-width: 1360px; margin: 0 auto; width: 100%; padding: 24px 28px 40px; display: grid; gap: 40px; }
.sec { display: grid; gap: 16px; }
.sec-h { font-size: 22px; font-weight: 800; display: flex; align-items: center; gap: 10px; }
.sec-h .num { display: inline-grid; place-items: center; width: 30px; height: 30px; border-radius: 50%; background: var(--accent-soft); color: var(--accent-text); font-size: 15px; }
.sec-sub { color: var(--text-2); margin-top: 2px; max-width: 100ch; }
.shots { display: grid; gap: 24px; }
.dwrap { margin: 0; width: fit-content; max-width: 100%; overflow-x: auto; border-radius: 14px; border: 1px solid var(--border-strong); box-shadow: 0 20px 40px -24px rgb(0 0 0 / .45); }
.dwrap .cap { display: block; padding: 6px 12px; font-size: 13px; font-weight: 700; color: var(--muted); background: var(--surface-2); border-bottom: 1px solid var(--border); }
.dfr { width: 1280px; overflow: hidden; background: var(--bg); }
.dfr.appf { display: grid; grid-template-columns: var(--sidebar-w) minmax(0, 1fr); }
.dfr .sidebar { position: static; height: auto; align-self: stretch; }
.dfr .topbar { position: static; }
.dfr .main { min-width: 0; }
.dfr .content { padding-bottom: 28px; }
.dfr .bottom-nav, .dfr .fab, .dfr .mobile-only { display: none !important; }
.scrimf { padding: 36px 40px; background: color-mix(in srgb, #05070c 55%, var(--bg)); display: grid; justify-items: center; }
.scrimf .dialog { max-width: 820px; width: 100%; }
.scrimf .dialog.wide { max-width: 1120px; }
.phones { display: flex; flex-wrap: wrap; gap: 32px; justify-content: flex-start; padding: 8px 0 0; }
.ph-note { font-size: 13px; color: var(--muted); }

/* grouped grid */
.cgroup { display: grid; gap: 12px; }
.cgroup + .cgroup { margin-top: 10px; }
.ghead { display: flex; align-items: center; flex-wrap: wrap; gap: 4px 10px; font-size: 19px; font-weight: 800; padding-bottom: 8px; border-bottom: 1px solid var(--border); }
.ghead .fam { width: 12px; height: 12px; border-radius: 4px; background: hsl(var(--h) 55% 46%); flex: none; }
.ghead .gmeta { font-size: 15px; font-weight: 600; color: var(--text-2); display: inline-flex; gap: 6px; align-items: baseline; }
.ghead .gmeta a { font-weight: 700; color: var(--accent-text); text-underline-offset: 3px; }
.ccard .csub { font-size: 14px; color: var(--text-2); font-weight: 500; margin-top: -6px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.ccard .plate { box-shadow: var(--cover-shadow); }
.dfr .cgrid { grid-template-columns: repeat(4, minmax(0, 1fr)); }
.dfr .csum { margin-bottom: 4px; }
.mm-banner { align-items: flex-start; }
.mm-banner > div { flex: 1; }
.mm-banner .bn-actions { display: flex; gap: 8px; margin-top: 8px; }
.mm-banner > .icon { color: var(--accent-text); }

/* sheet */
.cdetail-actions .wide { grid-column: 1 / -1; justify-content: flex-start; }
.cdetail-actions .hl { grid-column: 1 / -1; }
.hl { position: relative; display: grid; }
.hl > .btn { justify-content: flex-start; width: 100%; }
.hl::after { content: ""; position: absolute; inset: -4px; border: 2px dashed var(--accent); border-radius: 12px; pointer-events: none; }
.runs-on .plate.sm, .runs-on .ctile.sm { width: 64px; }
.runs-on .ctile.sm .ctile-name { font-size: 11px; line-height: 1.1; }
.match { display: inline-flex; align-items: center; gap: 4px; justify-self: start; margin-top: 2px; padding: 1px 8px 1px 6px; border-radius: 99px; font-size: 12.5px; font-weight: 700; color: var(--success); border: 1px solid color-mix(in srgb, var(--success) 60%, transparent); }
.match .icon { width: 14px; height: 14px; }
.m-console .facts { grid-template-columns: 1fr 1fr; gap: 12px 16px; }
.m-console .runs-on ul { display: grid; }
.m-console .runs-on a.rc { grid-template-columns: 64px 1fr; }

/* form + model picker */
.prev { display: grid; gap: 6px; }
.mpick { position: relative; }
.mpick-btn { width: 100%; display: flex; justify-content: space-between; align-items: center; gap: 8px; min-height: 44px; padding: 8px 12px; border: 1px solid var(--border-strong); border-radius: 8px; background: var(--surface); color: var(--text); font: inherit; font-size: 16px; text-align: left; cursor: pointer; }
.mpick-btn .mp-val { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.mpick-btn small { color: var(--muted); font-size: 13px; margin-left: 8px; }
.mpick-btn.is-open { border-color: var(--accent); box-shadow: 0 0 0 3px var(--accent-soft); }
.mlist { list-style: none; margin: 0; padding: 6px; display: grid; gap: 2px; background: var(--surface); border: 1px solid var(--border-strong); border-radius: 12px; box-shadow: var(--pop-shadow); }
.mpick .mlist { position: absolute; z-index: 10; left: 0; top: calc(100% + 4px); width: max(100%, 380px); }
.mlist li { display: grid; grid-template-columns: 20px minmax(0, 1fr) auto; gap: 0 10px; align-items: center; padding: 8px 10px; border-radius: 8px; cursor: pointer; min-height: 44px; }
.mlist li b { font-weight: 600; font-size: 15px; }
.mlist li small { grid-column: 2 / -1; font-size: 13px; color: var(--muted); }
.mlist li .yr { font-size: 13px; color: var(--muted); font-variant-numeric: tabular-nums; }
.mlist li .ck { color: var(--accent-text); display: grid; }
.mlist li:hover { background: var(--surface-2); }
.mlist li.active { background: var(--accent-soft); box-shadow: inset 0 0 0 2px var(--accent); }
.mlist li[aria-selected="true"] b { font-weight: 800; }
.mlist li.other { border-top: 1px solid var(--border); border-radius: 0 0 8px 8px; margin-top: 4px; }
.mlist.static { box-shadow: none; border: 0; padding: 0; }
.input.is-focus { outline: 2px solid var(--accent); outline-offset: 1px; border-color: var(--accent); }
.input.is-empty, .textarea.is-empty { border-style: dashed; }
.scrimf .preview-row { grid-template-columns: 200px 1fr; align-items: start; }
.scrimf .acc { grid-template-columns: 1fr 1fr; }

/* Match models review */
.mm .dialog-body { gap: 12px; }
.mm-list { list-style: none; margin: 0; padding: 0; display: grid; border: 1px solid var(--border); border-radius: 12px; overflow: hidden; background: var(--surface); }
.mm-row { display: grid; grid-template-columns: 22px minmax(0, 1fr) 20px minmax(0, 1.25fr) 230px; gap: 14px; align-items: center; padding: 10px 14px; border-bottom: 1px solid var(--border); border-left: 3px solid transparent; }
.mm-row:last-child { border-bottom: 0; }
.mm-row.on { border-left-color: var(--accent); background: color-mix(in srgb, var(--accent) 4%, var(--surface)); }
.mm-row > input[type=checkbox] { width: 20px; height: 20px; margin: 0; accent-color: var(--accent); }
.mm-b, .mm-a { display: grid; gap: 1px; min-width: 0; }
.mm-b small, .mm-a small { font-size: 12px; font-weight: 700; letter-spacing: .05em; text-transform: uppercase; color: var(--muted); }
.mm-b b, .mm-a b { font-size: 15px; }
.typed { font-size: 14.5px; color: var(--text-2); }
.typed.none { font-style: italic; color: var(--muted); }
.typed mark { background: var(--accent-soft); color: var(--text); font-weight: 700; text-decoration: underline; text-decoration-thickness: 2px; text-underline-offset: 2px; border-radius: 3px; padding: 0 2px; }
.mm-ar { color: var(--muted); display: grid; }
.mpill { display: inline-flex; padding: 0 8px; border-radius: 6px; background: var(--accent-soft); color: var(--accent-text); font-weight: 800; font-size: 14px; }
.mm-side { display: grid; gap: 6px; justify-items: start; }
.mm-a .alts { margin-top: 4px; }
.mm-a .alt { grid-template-columns: minmax(0, 1fr); padding: 4px 10px; min-height: 44px; }
.swt { display: inline-flex; align-items: center; gap: 8px; font-size: 14px; color: var(--text-2); cursor: pointer; min-height: 32px; }
.swt input { position: absolute; opacity: 0; width: 1px; height: 1px; }
.swt .trk { position: relative; width: 36px; height: 20px; border-radius: 99px; background: var(--surface-3); border: 1px solid var(--border-strong); flex: none; }
.swt .trk::after { content: ""; position: absolute; top: 2px; left: 2px; width: 14px; height: 14px; border-radius: 50%; background: var(--text-2); }
.swt input:checked + .trk { background: var(--accent); border-color: var(--accent); }
.swt input:checked + .trk::after { left: 18px; background: var(--on-accent); }
.swt input:focus-visible + .trk { outline: 2px solid var(--accent); outline-offset: 2px; }
.swt.none { cursor: default; color: var(--muted); font-size: 13px; }
.mini { display: inline-flex; align-items: center; gap: 4px; padding: 1px 8px 1px 6px; border-radius: 99px; font-size: 12.5px; font-weight: 700; border: 1px solid var(--border-strong); color: var(--text-2); white-space: nowrap; }
.mini .icon { width: 14px; height: 14px; }
.mini.ok { border-color: color-mix(in srgb, var(--success) 60%, transparent); color: var(--success); }
.mini.check { border-color: color-mix(in srgb, #f5a623 70%, transparent); background: color-mix(in srgb, #f5a623 14%, var(--surface)); color: var(--text); }
.mini.picked { border-color: color-mix(in srgb, var(--accent) 60%, transparent); background: var(--accent-soft); color: var(--accent-text); }
.rv-tags { display: flex; flex-wrap: wrap; gap: 6px; }

/* game sheet crop */
.gs .runs-on ul { display: flex; flex-wrap: wrap; }

/* statistics */
.st-h { font-size: 20px; font-weight: 800; display: flex; gap: 8px; align-items: center; }
.st-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 16px; }
.st-grid .s6 { grid-column: span 2; display: grid; gap: 10px; align-content: start; }
.panel.st { display: grid; gap: 4px; align-content: start; }
.panel.st .lbl { font-size: 14px; color: var(--muted); font-weight: 600; }
.panel.st .val { font-size: 28px; font-weight: 800; font-variant-numeric: tabular-nums; }
.panel.st .val small { font-size: 15px; font-weight: 600; color: var(--text-2); }
.panel.st .muted { font-size: 14px; display: inline-flex; gap: 4px; align-items: center; }
.sbars { display: grid; gap: 10px; }
.sb-row { display: grid; grid-template-columns: 150px minmax(0, 1fr); gap: 12px; align-items: center; font-size: 14px; }
.sb-row.v { grid-template-columns: 210px minmax(0, 1fr) 96px; }
.sb-label { text-align: right; min-width: 0; }
.sb-label b { display: block; font-weight: 600; color: var(--text); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.sb-label small { color: var(--muted); font-size: 12.5px; }
.sb-track { display: flex; align-items: center; gap: 8px; }
.sb-bar { height: 18px; background: var(--accent); border-radius: 0 4px 4px 0; min-width: 2px; }
.sb-val { font-size: 13px; color: var(--text-2); font-variant-numeric: tabular-nums; }
.vb-pair { display: grid; gap: 3px; }
.vb { display: block; height: 8px; border-radius: 0 3px 3px 0; }
.vb.paid { background: var(--text-2); } .vb.est { background: var(--accent); }
.legend { list-style: none; margin: 4px 0 0; padding: 0; display: flex; gap: 16px; font-size: 14px; color: var(--text-2); }
.legend li { display: inline-flex; gap: 6px; align-items: center; } .legend .sw { width: 12px; height: 12px; border-radius: 3px; }

/* phone */
.phone .cgrid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px 12px; }
.phone .ccard .quick { display: none; }
.phone .ctile { padding: 8px 10px; } .phone .ctile-name { font-size: 18px; } .phone .ctile-ico { width: 22px; height: 22px; top: 8px; right: 8px; } .phone .ctile-ed { font-size: 12px; }
.phone .ctile.lg .ctile-name { font-size: 30px; } .phone .ctile.lg .ctile-ed { font-size: 14px; }
.phone .ghead { font-size: 17px; } .phone .ghead .gmeta { font-size: 14px; }
.phone .ccard .card-title { font-size: 15px; } .phone .ccard .csub { font-size: 13px; }
.phone .ccard .card-meta { font-size: 13px; }
.phone .page-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.phone .page-head .sort .select { max-width: 150px; min-height: 40px; font-size: 14px; }
.phone .mm-banner { padding: 10px 12px; } .phone .mm-banner p { font-size: 13.5px; }
.phone .m-back { position: absolute; top: 52px; left: 12px; z-index: 5; background: rgb(0 0 0 / .45); color: #fff; }
.phone .m-console { display: grid; gap: 14px; padding: 52px 16px 24px; }
.phone .m-console .plate.lg, .phone .m-console .ctile.lg { box-shadow: var(--pop-shadow); }
.phone .m-console h1 { font-size: 24px; font-weight: 800; line-height: 1.15; }
.phone .m-console h1 span { display: block; font-size: 16px; font-weight: 600; color: var(--text-2); }
.phone .m-console .actions { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.phone .m-console .actions .btn { min-height: 46px; justify-content: center; }
.phone .m-console .actions .wide { grid-column: 1 / -1; }
.phone .mini-covers { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; }
.phone .mini-covers .cover .cover-title { font-size: 10px; }
.blk-h { font-size: 12px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; color: var(--muted); }
.phone .m-dlg { position: absolute; inset: 0; padding-top: 44px; background: var(--surface); display: grid; grid-template-rows: auto 1fr auto; z-index: 44; }
.phone .m-dlg .dialog-head { padding: 10px 16px; } .phone .m-dlg .dialog-head h2 { font-size: 18px; }
.phone .m-dlg .dialog-body { overflow: hidden; padding: 12px 16px; gap: 14px; align-content: start; }
.phone .m-dlg .segmented { display: grid; grid-template-columns: 1fr 1fr; } .phone .m-dlg .segmented label { justify-content: center; }
.phone .m-dlg .cond-wrap .segmented { grid-template-columns: repeat(3, 1fr); } .phone .m-dlg .cond-wrap label { font-size: 13px; padding: 8px 4px; }
.phone .m-dlg .foot { display: grid; grid-template-columns: 1fr 2fr; gap: 10px; padding: 12px 16px 30px; border-top: 1px solid var(--border); background: var(--surface); }
.phone .m-dlg .foot .btn { min-height: 50px; }
.phone .m-dlg .banner { padding: 10px 12px; font-size: 14px; } .phone .m-dlg .banner p { font-size: 13px; }
.phone .m-dlg .quick-add { gap: 6px; } .phone .m-dlg .quick-add .chip { min-height: 36px; }
.phone .psheet .mlist li { min-height: 52px; }
.phone .m-detail .band { height: 140px; background: radial-gradient(80% 140% at 20% 0%, hsl(var(--h) 80% 55% / .55), transparent 60%), linear-gradient(120deg, hsl(var(--h) 55% 32%), hsl(calc(var(--h) + 40) 50% 18%)); }
.phone .m-detail .head { display: grid; grid-template-columns: 120px 1fr; gap: 14px; align-items: end; padding: 0 16px; margin-top: -84px; }
.phone .m-detail .head h1 { font-size: 21px; font-weight: 800; line-height: 1.2; }
.phone .m-detail .body { display: grid; gap: 16px; padding: 16px; }
.phone .m-detail .segmented { display: grid; grid-template-columns: repeat(4, 1fr); } .phone .m-detail .segmented button { justify-content: center; padding: 6px 2px; font-size: 13px; }
.phone .runs-on ul { display: grid; } .phone .runs-on a.rc { grid-template-columns: 64px 1fr; width: 100%; }
.phone .m-tabs { display: grid; grid-template-columns: 1fr 1fr; }
.phone .wc { display: grid; grid-template-columns: 120px 1fr; gap: 12px; padding: 10px; border: 1px solid var(--border); border-radius: 14px; background: var(--surface); }
.phone .wc b { font-size: 15px; display: block; } .phone .wc small { color: var(--muted); font-size: 13px; display: block; }
.phone .wc .btn { min-height: 40px; margin-top: 6px; }
.phone .mm-row { grid-template-columns: 22px minmax(0, 1fr); gap: 6px 10px; padding: 10px; align-items: start; }
.phone .mm-row > input { margin-top: 2px; }
.phone .mm-row .mm-ar { display: none; }
.phone .mm-row .mm-a, .phone .mm-row .mm-side { grid-column: 2; }
.phone .mm-row .mm-b { grid-template-columns: auto 1fr; column-gap: 8px; } .phone .mm-row .mm-b small { grid-column: 1 / -1; }
.phone .mm-a .alts { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
.phone .filt { display: flex; gap: 6px; overflow-x: auto; }
.phone .filt .chip { white-space: nowrap; min-height: 40px; }
.phone .st-grid.ph { grid-template-columns: 1fr 1fr; gap: 10px; }
.phone .st-grid.ph .panel { padding: 12px; }
.phone .st-grid.ph .panel.st:first-child { grid-column: 1 / -1; }
.phone .st-grid.ph .s6 { grid-column: 1 / -1; }
.phone .panel.st .val { font-size: 21px; } .phone .panel.st .lbl, .phone .panel.st .muted { font-size: 13px; }
.phone .sb-row { grid-template-columns: 96px minmax(0, 1fr); gap: 8px; font-size: 13px; }
.phone .sb-row.v { grid-template-columns: minmax(0, 1fr); gap: 3px; }
.phone .sb-row.v .sb-label { text-align: left; }
.phone .sb-row.v .sb-val { justify-self: start; }
.phone .st-h { font-size: 18px; }

/* shot mode: ?shot=<id> shows one frame alone (PNG export) */
html.shot body { margin: 0; padding: 0; background: #ffffff; }
html.shot .dwrap { border-radius: 0; border: 0; box-shadow: none; max-width: none; overflow: visible; }
html.shot .phone-wrap { padding: 16px; background: #e9ebef; width: fit-content; }
html.shot .phone-wrap > p { color: #1b1d23; }
.phone .sort .desktop-only { display: none; }
.phone .ghead .gmeta { flex-basis: 100%; }
.phone .ghead .gmeta > span:first-child { display: none; }
.phone .ccard .card-meta > span:not(.cond):not(:last-child) { display: none; }
html.shot.shot-dark .phone-wrap { background: #0e1014; }
html.shot.shot-dark .phone-wrap > p { color: #e6e8ee; }
@media (max-width: 1320px) { .dwrap .dfr { zoom: .75; } html.shot .dwrap .dfr { zoom: 1; } }
'''

SHOT_JS = '''<script>
/* Mockup only: console-models.html?shot=<id> shows one frame alone and puts its size in the title (PNG export). */
(function () {
  var m = location.search.match(/shot=([\\w-]+)/);
  if (!m) return;
  document.documentElement.classList.add('shot');
  document.addEventListener('DOMContentLoaded', function () {
    var el = document.getElementById(m[1]);
    if (!el) { document.title = 'missing'; return; }
    if (el.querySelector('.theme-dark') || el.classList.contains('theme-dark')) document.documentElement.classList.add('shot-dark');
    Array.prototype.slice.call(document.body.children).forEach(function (c) { if (c.tagName.toLowerCase() !== 'svg') c.style.display = 'none'; });
    document.body.appendChild(el);
    var r = el.getBoundingClientRect();
    document.title = Math.ceil(r.width) + 'x' + Math.ceil(r.height);
  });
})();
</script>'''


# ================================================================== page
def console_models():
    css = "<style>" + PHONE_CSS + RW.CSS + CONSOLE_CSS + IG.CSS + PAGE_CSS + DETAIL_CSS + EDIT_CSS + CSS + "</style>" + SHOT_JS
    slim, sup, gbc, sp101 = BYID[4], BYID[9], BYID[5], BYID[8]
    s1 = (f'<div class="shots">{d_grid("g-d-light", "light")}{d_grid("g-d-dark", "dark")}{d_grid("g-d-flat", "light", "Recently added")}</div>'
          f'<div class="phones">{pshot("g-p-light", "Grouped by platform (top)", p_grid())}'
          f'{pshot("g-p-dark", "Grouped, scrolled to PS3", p_grid(only=["PS3", "Switch"], scrolled=True), "dark")}'
          f'{pshot("g-p-flat", "Flat sort: Recently added", p_grid(sort="Recently added"), "dark")}'
          f'{pshot("g-p-wish", "Wishlist › Consoles: a wished model", p_wish(), "light", nav="wishlist")}</div>')
    s2 = (f'<div class="shots">{d_sheet("s-d-light", "light", slim, hl=True)}{d_sheet("s-d-dark", "dark", sup)}'
          f'{d_logo("l-d-light", "light", sup, focus=0)}{d_logo("l-d-dark", "dark", sp101)}</div>'
          f'<div class="phones">{pshot("s-p-light", "Console sheet: Add another PS3", p_sheet(slim), "light", fab=False)}'
          f'{pshot("s-p-dark", "Sheet of a unit without a logo", p_sheet(sp101), "dark", fab=False)}'
          f'{pshot("l-p-light", "Choose logo: Matches your model", p_sheet(sup, overlay=RW.psheet("lp", "Choose logo (IGDB)", logo_body("lp", sup), IG.logo_foot())), "light", nav=None)}'
          f'{pshot("l-p-dark", "Choose logo, dark", p_sheet(sp101, overlay=RW.psheet("lpd", "Choose logo (IGDB)", logo_body("lpd", sp101), IG.logo_foot())), "dark", nav=None)}</div>')
    s3 = (f'<div class="shots">{d_add("a-d-picker", "light", "picker")}{d_add("a-d-edition", "dark", "edition")}'
          f'{d_add("a-d-another", "light", "another")}{d_add("a-d-another-dark", "dark", "another")}</div>'
          f'<div class="phones">{pshot("a-p-picker", "Model: a list sheet with codes", p_add("picker"), "light", nav=None)}'
          f'{pshot("a-p-edition", "Edition / colour suggestions", p_add("edition"), "dark", nav=None)}'
          f'{pshot("a-p-another", "Add another PS3 (prefilled)", p_add("another"), "light", nav=None)}'
          f'{pshot("a-p-another-dark", "Add another PS3, dark", p_add("another"), "dark", nav=None)}</div>')
    s4 = (f'<div class="shots">{d_banner("m-d-banner", "light")}{d_review("m-d-light", "light")}{d_review("m-d-dark", "dark", picked="gba-sp-001")}</div>'
          f'<div class="phones">{pshot("m-p-banner", "Banner on the Consoles page", p_banner(), "dark")}'
          f'{pshot("m-p-light", "Review: bottom sheet", p_review(rows=[0, 1, 2, 5]), "light", nav=None)}'
          f'{pshot("m-p-dark", "Review: SP picked, keep my text", p_review(picked="gba-sp-001", rows=[5, 6, 7, 8]), "dark", nav=None)}</div>')
    s5 = (f'<div class="shots">{d_game("gm-d-light", "light")}{d_game("gm-d-dark", "dark")}</div>'
          f'<div class="phones">{pshot("gm-p-light", "Demon’s Souls: 3 PS3 consoles", p_game(PS3_GAMES[0], "PS3"), "light", nav="collection", fab=False)}'
          f'{pshot("gm-p-dark", "The Minish Cap: 2 GBA SP", p_game(GBA_GAME, "Game Boy Advance"), "dark", nav="collection", fab=False)}</div>')
    s6 = (f'<div class="shots">{d_stats("st-d-light", "light")}{d_stats("st-d-dark", "dark")}</div>'
          f'<div class="phones">{pshot("st-p-light", "Statistics: Consoles", p_stats(), "light", nav="stats", fab=False)}'
          f'{pshot("st-p-dark", "Statistics, dark", p_stats(), "dark", nav="stats", fab=False)}</div>')
    main = f'''<div class="page-wrap">
  <div class="page-head"><div><h1>Console models · ROM-169 proposal</h1>
    <p class="sub">Mockups for the draft ADR-20 (several models and editions of one console platform). <b>Proposal only: nothing is built until the board decides on ROM-169.</b>
    Sample collection: 3 PS3 (Original “Fat” 60 GB, Slim 120 GB, Super Slim 500 GB), 2 Game Boy Color (Atomic Purple, Pokémon edition), 2 Game Boy Advance SP (AGS-001 Platinum, AGS-101 NES Classic), a Switch OLED, and a wished GBA SP AGS-101.
    Some units have an IGDB logo (placeholders drawn for the mockup), the others keep the generated tile, which now shows the <b>model</b> under the platform.</p></div></div>
  {section(1, "sec1", "Consoles grid: grouped by platform", "With the default sort (Platform), one header per platform: “PS3 · 3 consoles · 41 games” (the games link opens the Collection filtered on PS3). Cards: title = platform, subtitle = model · edition. The game count moves from the cards to the header, so “41 games” is not repeated three times. Any other sort is a flat grid as today, where each card keeps its count.", s1)}
  {section(2, "sec2", "Console sheet, “Add another”, logo picker", "The sheet shows the model (label, codes, year) next to “Edition / colour”, lists your other units of the same platform, and gets <b>Add another PS3</b> under Edit / Delete. The logo picker lists the IGDB version that matches the model first, marked “Matches your model”.", s2)}
  {section(3, "sec3", "Add / Edit console: the model picker", "Platform first (unchanged), then <b>Model</b>: catalogue entries in release order, codes in small text, year on the right, and “Other / not listed” at the end. Then <b>Edition / colour</b> (free text) with suggestion chips when the catalogue has some (Game Boy Color, GBA SP). “Add another PS3” opens the same dialog prefilled from the unit; serial number, purchase date, price paid and notes are empty (dashed fields), focus on Edition / colour.", s3)}
  {section(4, "sec4", "“Match models”: one-time review after the upgrade", "Existing consoles keep their text. A banner on the Consoles page offers a review (dismissible). The review follows the photo-import / IGDB-batch pattern: before → after per console, sure rows ticked, a row to check asks to pick a model, a per-row <b>Keep my text as is</b> switch, nothing written before Apply.", s4)}
  {section(5, "sec5", "Game sheet: “Plays on your console”", "Unchanged rule (the game is linked to the platform): the block lists every owned unit of the platform, now with its full name. No per-game unit picker in this proposal.", s5)}
  {section(6, "sec6", "Statistics: consoles section", "“8 consoles · 4 platforms”. “Games per console” becomes <b>Games per platform</b> (one bar per platform, each game counted once). “Value per console” stays per unit, labelled with the full name.", s6)}
</div>'''
    body = main + spec(
        "Console models (ROM-169 proposal, ADR-20 draft)",
        ["<b>Names:</b> card title = platform; subtitle = model · edition; full name (sheet, game sheet, statistics, dialogs, screen readers) = “PS3 Slim · 120 GB”, “Game Boy Color · Atomic Purple”, “Game Boy Advance SP (AGS-101) · NES Classic”. A model that only repeats the platform (Game Boy Color) is not repeated.",
         "<b>Grid:</b> grouped by platform with the Platform sort only; header = family colour mark, platform, “N consoles”, “N games” link. Inside a group: catalogue order, then edition. Other sorts flat, as today. The totals strip adds “Platforms”.",
         "<b>Tile without a logo:</b> platform, and the model label under it (the edition when the platform has one model).",
         "<b>Sheet:</b> Model fact (label, codes, year), Edition / colour, Image source; “Your other PS3 consoles” (links to the sibling units); actions Edit, Delete, Add another PS3, Choose logo (IGDB), Remove logo.",
         "<b>Dialog:</b> Platform → Model (custom listbox, codes and year) → Edition / colour (suggestion chips + free text). Changing the platform resets Model to “Choose a model…”. “Other / not listed” = no model. A platform with one catalogue model gets it preselected.",
         "<b>Match models:</b> banner “9 consoles could get a model · Review · Not now”; review dialog with filter chips (All / Sure / To check), rows Now → After with the matched words highlighted, tags, per-row switch, “Apply to N consoles”. After Apply: toast “8 consoles updated”, banner gone."],
        ["<code>Console</code> gains <code>model</code> and <code>modelLabel</code> (ADR-20). The grid groups client-side by <code>platform</code>; group counts and “N games” from the data already loaded (<code>gameCount</code>).",
         "Model picker: <code>GET /api/console-models</code> (label, codes, year, hidden, editions). Sheet “Model” fact needs <code>codes</code> and <code>year</code> from the same catalogue.",
         "Add another: <code>POST /api/consoles</code> with the copied fields and <code>copyImageFrom</code>.",
         "Logo picker: <code>GET /api/igdb/platform-logos</code> ordered with the model's <code>igdbVersion</code> first; the frontend needs to know which result matches (a <code>matchesModel: true</code> flag, or compare with the catalogue's <code>igdbVersion</code>).",
         "Review: <code>GET /api/consoles/model-suggestions</code>, then <code>PATCH /api/consoles/:id { model, edition }</code> per ticked row.",
         "Statistics: client-side from <code>GET /api/consoles</code> and the games list."],
        [f"{FLAG} <b>Check rows in the review:</b> “SP Platinum” matches the alias “sp” of two models (AGS-001 and AGS-101). The ADR drops such rows; the mockup shows them as “Check: pick a model” with the candidates. That needs <code>candidates: [key]</code> (and <code>model: null</code>) in the suggestion. CTO to choose: candidates, or no row at all.",
         f"{FLAG} <b>Platforms with one model</b> (Game Boy Color): the mockup suggests the only model even without an alias, edition unchanged (“Only model for this platform”). The ADR's rule (exactly one alias in the edition) would not suggest them. CTO to choose.",
         f"{FLAG} <b>Overlapping aliases:</b> “Super Slim 500GB” contains both “super slim” and “slim”. The matcher must prefer the longest alias, or the row would be dropped as ambiguous. <code>editionAfter</code> should also trim leftover separators (“OLED · White” → “White”, not “· White”).",
         "No other new backend work beyond ADR-20."],
        ("Accessibility and motion", ["Group headers are real <code>h2</code> headings; each card's link name is the full name (“PS3 Slim · 120 GB, 41 games” in flat sorts). The “41 games” header link is named “41 PS3 games in your collection”.",
                                      "Model picker: button + <code>listbox</code> (same keyboard model as the sort menu: arrows, Enter, Esc returns focus); options are named with label, codes and year. On the phone it opens as a bottom sheet list with 52 px rows.",
                                      "Review: native checkboxes; “Keep my text as is” is <code>role=\"switch\"</code> with a visible label; the matched words are shown with highlight <b>and</b> bold underline (not colour only); the check row's candidates are a radio group.",
                                      "Contrast: subtitles and small codes use the existing --text-2 / --muted tokens (≥ 4.5:1 in both themes); the family colour mark in headers is decorative. Inputs stay 16 px.",
                                      "Motion: switching between grouped and flat sorts uses the existing FLIP glide (cards move, headers fade 120 ms). Applying the review: rows fade out, toast; Reduced = fades only, Off = instant."]))
    return doc("console-models.html", "Console models (ROM-169)", body, title="Console models (ROM-169 proposal)", head_extra=css)
