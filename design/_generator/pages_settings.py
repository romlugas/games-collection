"""Release 0.9.0 shell (ROM-140): the + add menu (ROM-142) and the Settings screen (ROM-143).
Mockups drawn after the release, to match what shipped (ROM-155, found by QA in ROM-145).

add-menu.html  the + button and its two choices (Collection / Wishlist), desktop 1280 px and phone 390 px
settings.html  /settings: Appearance (Theme, Animations) and the RAWG API key card, every key state

The helpers here (shell, + menu, Settings cards) are also used by pages_motion.py (section 4)."""
from common import *  # noqa: F401,F403
from common import e
from pages_login import MENU_CSS
from pages_version import VERSION_CSS
from pages_b import FB_BOARD_CSS

VERSION = "0.9.0"
ENV_HINT = "9c1e"      # last 4 characters of a sample key from RAWG_API_KEY (not a real key)
SAVED_HINT = "4f2a"    # last 4 characters of a sample key saved in the app (not a real key)
SAMPLE_TYPED = "sample-text"   # typed text shown in clear in these mockups (never a real key)
SAMPLE_MASKED = "sampletextsampletext"   # behind the dots when a well-formed value is needed (not a key)

THEMES = (("system", "System"), ("light", "Light"), ("dark", "Dark"))
MOTIONS = (("full", "Full"), ("reduced", "Reduced"), ("off", "Off"))
THEME_TEXT = {"system": "Follows your device’s light or dark setting.", "light": "Always light.", "dark": "Always dark."}
MOTION_TEXT = {"full": "Fades, slides and movement.", "reduced": "Fades only. Nothing slides, scales or moves.",
               "off": "No animations. Changes happen at once."}

# ------------------------------------------------------------------ CSS (mirrors frontend fab.css / settings.css of 0.9.0)
SHELL_CSS = '''
[hidden] { display: none !important; }
/* ---- Motion tokens of 0.9.0 (theme.css). --dur-exit is the closing time of small things. ---- */
:root { --dur-fast: 120ms; --dur-base: 200ms; --dur-exit: 150ms; --ease-out: cubic-bezier(.2, .8, .2, 1);
  --ease-in: cubic-bezier(.4, 0, 1, 1); --ease-move: cubic-bezier(.4, 0, .2, 1); --m-move: 1; }
:root[data-motion="reduced"] { --m-move: 0; }
:root[data-motion="off"] { --dur-fast: 0ms; --dur-base: 0ms; --dur-exit: 0ms; --m-move: 0; }
:root[data-motion="off"] *, :root[data-motion="off"] *::before, :root[data-motion="off"] *::after { transition: none !important; animation: none !important; }
@keyframes m-fade-in { from { opacity: 0; } }
@keyframes m-fade-out { to { opacity: 0; } }

/* ---- 0.9.0 shell: Settings at the bottom of the sidebar; the top bar has only search (+ More on the phone) ---- */
.vfoot { gap: 4px; }
.vfoot .nav { gap: 0; }
.topbar .more-wrap { display: none; }
.more-menu .more-link { display: flex; align-items: center; gap: 12px; min-height: 48px; padding: 8px 12px; border-radius: 8px; color: var(--text); font-size: 15px; font-weight: 600; text-decoration: none; }
.more-menu .more-link:hover { background: var(--surface-2); }
.more-menu .more-link[aria-current="page"] { background: var(--accent-soft); color: var(--accent-text); }
.more-menu .more-link.is-focus { border-radius: 8px; outline-offset: -2px; }
.content { padding-bottom: 112px; }
@media (max-width: 760px) { .topbar .more-wrap { display: block; } .content { padding-bottom: 168px; } }
.phone .topbar .more-wrap { display: block; }
.phone .topbar .search { flex: 1; min-width: 0; }
.phone .topbar .spacer { display: none; }
@media (max-width: 760px) { .topbar .search { flex: 1; min-width: 0; } .topbar .spacer { display: none; } }

/* ---- + add menu (fab.css). Only transform and opacity animate; the open colour is a layer that fades in. ---- */
.add-wrap { position: fixed; right: 24px; bottom: 24px; z-index: 33; }
.add-scrim { position: fixed; inset: 0; z-index: 32; background: rgb(8 10 16 / .55); animation: m-fade-in var(--dur-base) var(--ease-out); }
.add-scrim.is-closing { animation: m-fade-out var(--dur-exit) var(--ease-in) forwards; pointer-events: none; }
.add-fab { position: relative; isolation: isolate; display: grid; place-items: center; width: 60px; height: 60px; padding: 0;
  border: 0; border-radius: 18px; background: var(--accent); color: var(--on-accent); cursor: pointer;
  box-shadow: 0 10px 28px -6px color-mix(in srgb, var(--accent) 60%, transparent), 0 0 24px -4px color-mix(in srgb, var(--accent) 45%, transparent);
  transition: transform var(--dur-fast) var(--ease-out); }
.add-fab:active { transform: scale(calc(1 - .03 * var(--m-move))); }
.add-fab::before { content: ""; position: absolute; inset: 0; z-index: -1; border-radius: inherit; background: var(--muted); opacity: 0; transition: opacity var(--dur-exit) var(--ease-out); }
.add-fab[aria-expanded="true"] { color: var(--surface); }
.add-fab[aria-expanded="true"]::before { opacity: 1; transition-duration: var(--dur-base); }
.add-fab .icon { width: 26px; height: 26px; transition: transform calc(var(--dur-exit) * var(--m-move)) var(--ease-move); }
.add-fab[aria-expanded="true"] .icon { transform: rotate(45deg); transition-duration: calc(var(--dur-base) * var(--m-move)); }
.add-fab:focus-visible, .add-fab.is-focus { outline: 2px solid var(--accent); outline-offset: 3px; border-radius: 18px; }
.add-menu { position: absolute; right: 0; bottom: calc(100% + 14px); display: flex; flex-direction: column-reverse; align-items: flex-end; gap: 10px; }
.add-item { display: flex; align-items: center; gap: 14px; min-height: 60px; padding: 9px 20px 9px 10px; white-space: nowrap;
  border: 1px solid var(--border); border-radius: 16px; background: var(--surface); color: var(--text);
  font: inherit; font-size: 15px; font-weight: 600; cursor: pointer; box-shadow: var(--pop-shadow);
  animation: add-in var(--dur-base) var(--ease-out) backwards; }
.add-item:hover { background: var(--surface-2); }
.add-item:focus-visible, .add-item.is-focus { outline: 2px solid var(--accent); outline-offset: 2px; border-radius: 16px; }
.add-item:nth-child(2) { animation-delay: 45ms; }
.add-ico { display: grid; place-items: center; width: 40px; height: 40px; border-radius: 11px; }
.add-item-game .add-ico { background: var(--accent-soft); color: var(--accent-text); }
.add-item-console .add-ico { background: color-mix(in srgb, var(--playing) 16%, transparent); color: var(--playing); }
.add-menu.is-closing { animation: m-fade-out var(--dur-exit) var(--ease-in) forwards; pointer-events: none; }
@keyframes add-in { from { opacity: 0; transform: translateY(calc(14px * var(--m-move))) scale(calc(1 - .06 * var(--m-move))); } }
@media (max-width: 760px) { .add-wrap { right: 16px; bottom: 84px; } .bottom-nav { z-index: 30; } }
@media (forced-colors: active) { .add-fab, .add-item { border: 1px solid ButtonText; } }

/* Toasts (unchanged component). On the phone they sit above the + button. */
.toasts { position: fixed; z-index: 100; left: 50%; bottom: 20px; translate: -50% 0; display: grid; gap: 8px; justify-items: center; width: max-content; max-width: calc(100vw - 24px); pointer-events: none; }
.toast { pointer-events: auto; display: flex; align-items: center; gap: 10px; padding: 10px 18px; min-height: 48px; border-radius: 999px; background: var(--text); color: var(--bg); font-size: 15px; font-weight: 600; box-shadow: var(--pop-shadow); animation: m-fade-in var(--dur-base) var(--ease-out); }
.toast .icon { width: 18px; height: 18px; }
@media (max-width: 760px) { .toasts { bottom: 156px; } }

/* Pictures (frames): everything is drawn inside the frame instead of the window. */
.dframe { position: relative; }
.dframe .add-wrap, .dframe .add-scrim, .dframe .toasts, .phone .add-scrim, .phone .toasts { position: absolute; }
.dframe .add-scrim, .phone .add-scrim, .dframe .add-item, .phone .add-item, .dframe .toast, .phone .toast { animation: none; }
.phone .add-wrap { position: absolute; right: 16px; bottom: 98px; z-index: 43; }
.phone .add-scrim { z-index: 42; }
.phone .toasts { bottom: 172px; z-index: 44; }
.phone .scroll { padding-bottom: 170px; }
.phone .more-menu { z-index: 45; }
'''

SETTINGS_CSS = '''
/* ---- Settings page (settings.css) ---- */
.settings { display: grid; gap: 16px; max-width: 640px; min-width: 0; }
.set-card { display: grid; grid-template-columns: minmax(0, 1fr); gap: 14px; min-width: 0; padding: 20px; background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius); }
.set-card h2 { font-size: 18px; font-weight: 700; }
.set-card h2:focus-visible, .set-card h2.is-focus { outline: 2px solid var(--accent); outline-offset: 2px; border-radius: 4px; }
.set-text, .set-status { font-size: 15px; color: var(--text-2); overflow-wrap: anywhere; }
.set-text a { color: var(--accent-text); }
.set-status { padding: 10px 12px; border-radius: var(--radius-sm); background: var(--surface-2); }
.set-status b { color: var(--text); font-weight: 700; }
.set-form { display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; }
.set-form .field { display: grid; gap: 6px; }
.set-form .field > label { font-weight: 600; font-size: 14px; }
.set-key { display: flex; gap: 6px; align-items: center; }
.set-key .input { flex: 1; min-width: 0; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; letter-spacing: .02em; }
.set-key .input[aria-invalid="true"] { border-color: var(--danger, #c0392b); }
.set-key .input[readonly] { background: var(--surface-2); color: var(--text-2); }
.set-key .input.is-focus { outline: 2px solid var(--accent); outline-offset: 1px; }
.field-error { display: flex; gap: 6px; align-items: flex-start; font-size: 14px; font-weight: 600; color: var(--danger-text, var(--danger, #b3261e)); }
.field-error .icon { width: 16px; height: 16px; margin-top: 2px; flex: none; }
.set-form .hint { font-size: 13px; color: var(--muted); }
.set-pending { font-size: 14px; color: var(--text-2); }
.set-pending:empty { display: none; }
.set-actions { display: flex; gap: 10px; flex-wrap: wrap; }
.set-actions .btn[aria-disabled="true"] { opacity: .7; cursor: progress; }
.set-note { font-size: 13px; color: var(--muted); overflow-wrap: anywhere; }
.set-load-error { display: grid; gap: 8px; justify-items: start; }
.spinner-sm { width: 14px; height: 14px; border-radius: 50%; border: 2px solid currentColor; border-right-color: transparent; animation: spin 1s linear infinite; }
:root[data-motion="off"] .spinner-sm { animation: none !important; border-right-color: currentColor; opacity: .6; }
@keyframes spin { to { transform: rotate(360deg); } }
.banner { display: flex; flex-wrap: wrap; gap: 8px 10px; align-items: center; padding: 10px 12px; border-radius: var(--radius-sm); font-size: 14px; border: 1px solid color-mix(in srgb, var(--playing) 55%, transparent); background: color-mix(in srgb, var(--playing) 12%, var(--surface)); }
.banner .icon { color: var(--playing); }

/* Theme and Animations radio groups */
.disp-group { border: 0; margin: 0; padding: 0; min-width: 0; display: grid; gap: 6px; }
.disp-group legend { padding: 0; font-size: 12px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; color: var(--muted); margin-bottom: 6px; }
.disp-seg.segmented { display: grid; grid-template-columns: repeat(3, 1fr); }
.disp-seg.segmented label { justify-content: center; min-height: 36px; padding: 6px 8px; font-size: 14px; font-weight: 600; }
.disp-seg label.is-focus { outline: 2px solid var(--accent); outline-offset: 1px; }
.disp-desc { font-size: 13px; color: var(--muted); }
@media (max-width: 760px) { .set-card { padding: 16px; } .disp-seg.segmented label { min-height: 44px; } }
.phone .set-card { padding: 16px; }
.phone .disp-seg.segmented label { min-height: 44px; }

/* "Remove the saved key?" confirmation (ConfirmDelete) */
.cd-backdrop { position: fixed; inset: 0; z-index: 60; display: grid; place-items: center; padding: 16px; background: rgb(5 7 12 / .55); animation: m-fade-in var(--dur-base) var(--ease-out); }
.dframe .cd-backdrop, .phone .cd-backdrop { position: absolute; animation: none; }
.cd { width: min(440px, 100%); display: grid; gap: 12px; padding: 22px; border-radius: 16px; background: var(--surface); border: 1px solid var(--border); box-shadow: var(--pop-shadow); }
.cd h2 { font-size: 19px; font-weight: 800; }
.cd p { color: var(--text-2); font-size: 15px; }
.cd .form-actions { display: flex; justify-content: flex-end; gap: 10px; flex-wrap: wrap; margin-top: 4px; }
.cd .btn.is-focus { outline: 2px solid var(--accent); outline-offset: 2px; }
'''

BOARD_CSS = '''
/* ---- Board: mockup chrome, not part of the product ---- */
.mock-tools { display: flex; flex-wrap: wrap; gap: 8px 18px; align-items: center; padding: 8px 28px; background: #1d2230; color: #e8ebf2; font-size: 14px; }
.mock-tools .tag { font-size: 12px; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; color: #aab3c5; }
.mock-tools fieldset { display: flex; align-items: center; gap: 8px; border: 0; margin: 0; padding: 0; }
.mock-tools legend { float: left; margin-right: 8px; font-weight: 600; }
.mock-tools .segmented { background: #2a3142; border-color: #3a4256; }
.mock-tools .segmented label { color: #d5dae5; min-height: 32px; padding: 4px 10px; }
.mock-tools .segmented input:checked + label { background: #f2f4f8; color: #141821; }
.mock-tools .icon-btn { color: #e8ebf2; }
.mock-tools .note { color: #c3c9d6; }
.dframe.tall { height: 900px; }
.dframe.tall .sidebar { height: 900px; }
.phone .grid { grid-template-columns: repeat(2, 1fr); }
[data-page] { display: contents; }
[data-page][hidden] { display: none; }
.board .phones { gap: 28px; }
'''

# ------------------------------------------------------------------ shell pieces
NAV = [("collection", "b-collection-grid.html", "library", "Collection", "Collection", TOTALS["collection"]),
       ("consoles", "consoles.html", "console", "Consoles", "Consoles", TOTALS["consoles"]),
       ("wishlist", "wishlist.html", "heart", "Wishlist", "Wishlist", TOTALS["wishlist"] + TOTALS["wish_consoles"]),
       ("stats", "statistics.html", "chart", "Statistics", "Stats", None)]


def side090(active, signout=True):
    """0.9.0 sidebar: navigation; footer = Settings (nav link), Sign out (password on only), version."""
    nav = "".join(f'<a href="{h}"{AC if k == active else ""}>{icon(i)}{t}'
                  f'{f"<span class=count>{c}</span>" if c is not None else ""}</a>' for k, h, i, t, _, c in NAV)
    so = f'<button class="nav-btn" type="button">{icon("logout")}Sign out</button>' if signout else ""
    return f'''<aside class="sidebar" aria-label="Navigation">
  <a class="brand" href="b-collection-grid.html"><span class="logo">{icon("gamepad")}</span>Games Collection</a>
  <nav class="nav" aria-label="Main">{nav}</nav>
  <div class="sidebar-foot vfoot"><div class="nav"><a href="settings.html"{AC if active == "settings" else ""}>{icon("settings")}Settings</a></div>{so}
    <p class="app-version" tabindex="-1"><span class="sr-only">App version </span>v{VERSION}</p></div>
</aside>'''


def more_panel(uid, current=False, focus=False, signout=True):
    f = " is-focus" if focus else ""
    so = f'<button type="button">{icon("logout")}Sign out</button>' if signout else ""
    return (f'<div class="more-menu more-panel" id="more-{uid}"><a class="more-link{f}" href="settings.html"{AC if current else ""}>{icon("settings")}Settings</a>'
            f'{so}<hr><p class="app-version" tabindex="-1"><span class="sr-only">App version </span>Games Collection v{VERSION}</p></div>')


def top090(uid, placeholder="Search your games…", more_open=False, current=False, focus=False):
    """0.9.0 top bar: search only. Phone: + the More (⋯) button. No theme button, no Add button."""
    panel = more_panel(uid, current, focus) if more_open else ""
    return f'''<header class="topbar">
  <div class="search" role="search">{icon("search")}<label class="sr-only" for="q-{uid}">Search</label><input class="input" id="q-{uid}" type="search" placeholder="{placeholder}"><kbd aria-hidden="true">/</kbd></div>
  <span class="spacer"></span>
  <div class="more-wrap"><button class="icon-btn more-btn" type="button" aria-label="More" aria-expanded="{"true" if more_open else "false"}" aria-controls="more-{uid}">{icon("more")}</button>{panel}</div>
</header>'''


def bnav(active):
    links = "".join(f'<a href="{h}"{AC if k == active else ""}>{icon(i)}{s}</a>' for k, h, i, _, s, _ in NAV)
    return f'<nav class="bottom-nav" aria-label="Main">{links}</nav>'


def add_fab(uid, page="collection", open_=False, focus=None, live=False):
    """The + button. On the Wishlist page both choices add to the wishlist. In DOM order: button, then the
    choices (CSS draws them above, the first one next to the button)."""
    wl = page == "wishlist"
    name = "Add to wishlist" if wl else "Add"
    to = " to wishlist" if wl else ""
    items = "".join(
        f'<button type="button" class="add-item add-item-{k}{" is-focus" if focus == k else ""}" data-kind="{k}">'
        f'<span class="add-ico" aria-hidden="true">{icon(i)}</span><span class="add-label">{t}{to}</span></button>'
        for k, i, t in (("game", "gamepad", "Add game"), ("console", "console", "Add console")))
    scrim = '<div class="add-scrim" aria-hidden="true"></div>' if open_ else ""
    hidden = "" if open_ else " hidden"
    data = " data-add-live" if live else ""
    return (f'{scrim}<div class="add-wrap"{data}><button type="button" class="add-fab{" is-focus" if focus == "fab" else ""}" aria-label="{name}" '
            f'aria-expanded="{"true" if open_ else "false"}" aria-controls="add-menu-{uid}">{icon("plus")}</button>'
            f'<div class="add-menu" id="add-menu-{uid}" role="group" aria-label="{name}"{hidden}>{items}</div></div>')


def toasts(text=None):
    t = f'<div class="toast">{icon("check")}{e(text)}</div>' if text else ""
    return f'<div class="toasts" role="status" aria-live="polite">{t}</div>'


def coll_main(n=12):
    return (f'{coll_head()}{filter_bar(uid="x")}'
            f'<section class="grid" aria-label="Games">{"".join(card(g) for g in COLLECTION[:n])}</section>')


def wish_main(n=8):
    total = TOTALS["wishlist"] + TOTALS["wish_consoles"]
    return (f'<div class="page-head"><div><h1>Wishlist</h1><p class="sub">{total} items: {TOTALS["wishlist"]} games, {TOTALS["wish_consoles"]} consoles</p></div></div>'
            f'<div class="segmented" role="group" aria-label="Show"><button type="button" aria-pressed="true">Games</button><button type="button" aria-pressed="false">Consoles</button></div>'
            f'<section class="grid" aria-label="Wished games">{"".join(card(g) for g in WISHLIST[:n])}</section>')


def dframe(caption, theme, active, main, overlay="", tall=False, uid="x"):
    """One 1280 px desktop frame (sidebar + main column), forced to one theme, inert (picture only)."""
    noun = "consoles" if active == "consoles" else "games"
    return (f'<figure class="dwrap theme-{theme}"><figcaption class="cap">{e(caption)} · {theme.capitalize()} · 1280 px</figcaption>'
            f'<div class="dframe{" tall" if tall else ""}" inert>{side090(active)}<div class="main">{top090(uid, f"Search your {noun}…")}'
            f'<div class="content">{main}</div></div>{overlay}</div></figure>')


def pframe(caption, theme, active, main, overlay="", uid="p", more_open=False, more_current=False, more_focus=False):
    inner = (f'<div class="scroll">{top090(uid, more_open=more_open, current=more_current, focus=more_focus)}<div class="content">{main}</div></div>'
             f'{bnav(active)}{overlay}')
    return phone_frame(caption, inner, nav=None, fab=False, theme=theme)


def state(title, note, frames):
    return f'<section class="state"><h3>{title}</h3><p>{note}</p><div class="pair">{"".join(frames)}</div></section>'


# ------------------------------------------------------------------ Settings cards
def seg(name, options, checked, focus=None, live_attr=""):
    out = ""
    for v, lbl in options:
        c = " checked" if v == checked else ""
        f = ' class="is-focus"' if v == focus else ""
        out += (f'<input type="radio" name="{name}" id="{name}-{v}" value="{v}"{c}{live_attr} aria-describedby="{name}-d">'
                f'<label for="{name}-{v}"{f}>{lbl}</label>')
    return f'<div class="segmented disp-seg">{out}</div>'


def appearance_card(uid, theme="system", motion="full", focus=None, live=False):
    """focus: ('theme'|'motion', value) to draw the keyboard focus ring on one option."""
    ft = focus[1] if focus and focus[0] == "theme" else None
    fm = focus[1] if focus and focus[0] == "motion" else None
    th_attr = " data-set-theme" if live else ""
    mo_attr = " data-set-motion" if live else ""
    return f'''<section class="set-card" aria-labelledby="set-display-{uid}">
  <h2 id="set-display-{uid}">Appearance</h2>
  <fieldset class="disp-group"><legend>Theme</legend>{seg(f"th-{uid}", THEMES, theme, ft, th_attr)}<p class="disp-desc" id="th-{uid}-d"{" data-theme-desc" if live else ""}>{THEME_TEXT[theme]}</p></fieldset>
  <fieldset class="disp-group"><legend>Animations</legend>{seg(f"mo-{uid}", MOTIONS, motion, fm, mo_attr)}<p class="disp-desc" id="mo-{uid}-d"{" data-motion-text" if live else ""}>{MOTION_TEXT[motion]}</p></fieldset>
  <p class="set-note">Saved on this device only.</p>
</section>'''


def rawg_status_text(source, hint):
    end = f", ends with <b>{hint}</b>" if hint else ""
    if source == "saved":
        return f"Saved in the app{end}."
    if source == "env":
        return f"From RAWG_API_KEY{end}."
    return "Not configured. RAWG search is off; you can still add games by hand."


def rawg_card(uid, source="env", hint=ENV_HINT, st="idle", typed="", shown=False, focus=None, error=None, live=False):
    """st: idle | loading | load-error | offline | saving. error: text under the field (400 or empty field).
    source is ignored while loading / after a load error (no status yet)."""
    known = st not in ("loading", "load-error", "offline")
    if st == "loading":
        status = "Reading the key status…"
    elif not known:
        status = "Key status unknown."
    else:
        status = rawg_status_text(source, hint)
    configured = known and source != "none"
    saved = known and source == "saved"
    load = ""
    if st == "load-error":
        load = (f'<div class="set-load-error" role="alert"><p class="field-error">{icon("alert")}<span>Couldn’t read the key status: Request failed with status 500</span></p>'
                f'<button type="button" class="btn btn-sm">Try again</button></div>')
    elif st == "offline":
        load = (f'<div class="banner" role="alert">{icon("alert")}<span><b>Can’t reach the server.</b> Check that the container is running on the NAS.</span>'
                f'<button type="button" class="btn btn-sm">Retry</button></div>')
    saving = st == "saving"
    inv = ' aria-invalid="true"' if error else ""
    desc = f"rawg-err-{uid} rawg-hint-{uid}" if error else f"rawg-hint-{uid}"
    val = f' value="{e(typed)}"' if typed else ""
    ro = " readonly" if saving else ""
    fin = " is-focus" if focus == "input" else ""
    err = (f'<p class="field-error" id="rawg-err-{uid}" role="alert">{icon("alert")}<span>{e(error)}</span></p>' if error else "")
    btn = (f'<button type="submit" class="btn btn-primary" aria-disabled="true"><span class="spinner-sm" aria-hidden="true"></span>Checking…</button>' if saving
           else '<button type="submit" class="btn btn-primary">Save key</button>')
    remove = (f'<button type="button" class="btn btn-danger-outline" aria-describedby="rawg-note-{uid}"{" aria-disabled=\"true\"" if saving else ""} data-remove>Remove saved key</button>'
              if saved or live else "")
    note = (f'<p class="set-note" id="rawg-note-{uid}"{"" if saved else " hidden"}>Removing it falls back to the RAWG_API_KEY environment variable, if the server has one.</p>'
            if saved or live else "")
    if live and not saved:
        remove = remove.replace("data-remove>", "data-remove hidden>")
    h_focus = " is-focus" if focus == "heading" else ""
    return f'''<section class="set-card" aria-labelledby="set-rawg-{uid}"{" data-rawg-live" if live else ""}>
  <h2 id="set-rawg-{uid}" class="{h_focus.strip()}" tabindex="-1">RAWG API key</h2>
  <p class="set-text">Used to fetch covers and game details. Get a free key on <a href="https://rawg.io/apidocs" target="_blank" rel="noopener noreferrer">rawg.io/apidocs<span class="sr-only"> (opens in a new tab)</span></a>.</p>
  <p class="set-status" role="status" data-status>{status}</p>
  {load}
  <form class="set-form" novalidate>
    <div class="field">
      <label for="rawg-key-{uid}" data-key-label>{"New key" if configured else "Key"}</label>
      <div class="set-key">
        <input class="input{fin}" id="rawg-key-{uid}" type="{"text" if shown else "password"}"{val}{ro}{inv} autocomplete="new-password" autocapitalize="none" spellcheck="false" maxlength="256" aria-describedby="{desc}">
        <button type="button" class="icon-btn" aria-label="Show key" aria-pressed="{"true" if shown else "false"}" aria-controls="rawg-key-{uid}" data-pw-toggle>{icon("eye-off" if shown else "eye")}</button>
      </div>
      {err}
      <p class="hint" id="rawg-hint-{uid}">The key is checked with RAWG, then stored on your server for all devices. It is never shown again.</p>
    </div>
    <p class="set-pending" role="status" data-pending>{"Checking the key with RAWG. This can take a few seconds…" if saving else ""}</p>
    <div class="set-actions">{btn}{remove}</div>
    {note}
  </form>
</section>'''


def settings_main(uid, theme="system", motion="full", afocus=None, live=False, **rawg):
    return (f'<div class="page-head"><div><h1>Settings</h1></div></div>'
            f'<div class="settings">{appearance_card(uid, theme, motion, afocus, live)}{rawg_card(uid, live=live, **rawg)}</div>')


def confirm_remove(uid, focus=True, hidden=False):
    f = " is-focus" if focus else ""
    return f'''<div class="cd-backdrop"{" hidden" if hidden else ""} data-confirm><div class="cd" role="alertdialog" aria-modal="true" aria-labelledby="cd-h-{uid}" aria-describedby="cd-d-{uid}">
  <h2 id="cd-h-{uid}">Remove the saved key?</h2>
  <p id="cd-d-{uid}">The server falls back to the RAWG_API_KEY environment variable. Without one, RAWG search is off until you save a new key.</p>
  <div class="form-actions"><button type="button" class="btn{f}" data-cancel>Cancel</button><button type="button" class="btn btn-danger" data-confirm-remove>Remove key</button></div>
</div></div>'''


# ------------------------------------------------------------------ demo scripts (mockup only, not production code)
MOCK_TOOLS_JS = '''<script>
/* Mockup chrome: the Animations level of the live page (the app sets it in Settings). */
document.addEventListener('DOMContentLoaded', function () {
  document.querySelectorAll('input[data-mock-motion]').forEach(function (r) {
    r.addEventListener('change', function () { if (r.value === 'full') document.documentElement.removeAttribute('data-motion'); else document.documentElement.setAttribute('data-motion', r.value); });
  });
});
</script>'''

ADD_JS = '''<script>
/* + menu demo: a disclosure. Open: focus on the first choice. Esc, a click on the scrim or tabbing out closes it
   and (for Esc / scrim) focus goes back to +. A choice closes it, focus to +, then the dialog would open. */
document.addEventListener('DOMContentLoaded', function () {
  function exitMs() { var v = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--dur-exit')); return isNaN(v) ? 150 : v; }
  document.querySelectorAll('[data-add-live]').forEach(function (wrap) {
    var host = wrap.parentElement, btn = wrap.querySelector('.add-fab'), menu = wrap.querySelector('.add-menu'), scrim = null, timer = null;
    function isOpen() { return btn.getAttribute('aria-expanded') === 'true'; }
    function open() {
      clearTimeout(timer); menu.classList.remove('is-closing'); if (scrim) scrim.remove();
      scrim = document.createElement('div'); scrim.className = 'add-scrim'; scrim.setAttribute('aria-hidden', 'true');
      scrim.addEventListener('click', function () { btn.focus(); close(); });
      host.insertBefore(scrim, wrap);
      menu.hidden = false; btn.setAttribute('aria-expanded', 'true');
      menu.querySelector('.add-item').focus();
    }
    function close() {
      if (!isOpen()) return;
      btn.setAttribute('aria-expanded', 'false');
      var s = scrim; scrim = null; menu.classList.add('is-closing'); if (s) s.classList.add('is-closing');
      timer = setTimeout(function () { menu.hidden = true; menu.classList.remove('is-closing'); if (s) s.remove(); }, exitMs());
    }
    btn.addEventListener('click', function () { if (isOpen()) close(); else open(); });
    wrap.addEventListener('keydown', function (ev) { if (ev.key === 'Escape' && isOpen()) { ev.stopPropagation(); btn.focus(); close(); } });
    wrap.addEventListener('focusout', function (ev) { if (isOpen() && ev.relatedTarget && !wrap.contains(ev.relatedTarget)) close(); });
    menu.addEventListener('click', function (ev) {
      var it = ev.target.closest('.add-item'); if (!it) return;
      btn.focus(); close();
      var wl = btn.getAttribute('aria-label') === 'Add to wishlist';
      var msg = it.dataset.kind === 'game'
        ? (wl ? 'Mockup: “Add a game” would open on Search RAWG, status Wishlist' : 'Mockup: “Add a game” would open (From photo when photo import is on)')
        : (wl ? 'Mockup: “Add a console” would open with the wishlist short form' : 'Mockup: “Add a console” would open');
      toast(msg);
    });
  });
  function toast(msg) {
    var box = document.querySelector('.live-toasts'); if (!box) return;
    box.innerHTML = '<div class="toast">' + msg + '</div>';
    setTimeout(function () { box.innerHTML = ''; }, 3200);
  }
  window.gcToast = toast;
  /* Page context switch (mockup chrome): Collection or Wishlist. */
  document.querySelectorAll('input[data-mock-page]').forEach(function (r) {
    r.addEventListener('change', function () {
      var wl = r.value === 'wishlist';
      document.querySelectorAll('[data-page]').forEach(function (m) { m.hidden = m.getAttribute('data-page') !== r.value; });
      document.querySelectorAll('.app .sidebar .nav[aria-label=Main] a, .bottom-nav a').forEach(function (a) {
        var on = a.getAttribute('href') === (wl ? 'wishlist.html' : 'b-collection-grid.html');
        if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
      });
      document.querySelectorAll('[data-add-live]').forEach(function (w) {
        var name = wl ? 'Add to wishlist' : 'Add';
        w.querySelector('.add-fab').setAttribute('aria-label', name); w.querySelector('.add-menu').setAttribute('aria-label', name);
        w.querySelectorAll('.add-item').forEach(function (it) { it.querySelector('.add-label').textContent = (it.dataset.kind === 'game' ? 'Add game' : 'Add console') + (wl ? ' to wishlist' : ''); });
      });
    });
  });
});
</script>'''

SETTINGS_JS = '''<script>
/* Settings demo: Theme and Animations apply at once; the RAWG key form fakes the server answers.
   Nothing is sent anywhere. Type 16 to 64 letters or digits to see a save; "sample-text" shows the format
   error; a value that starts with 0000 shows "RAWG rejected this key". */
document.addEventListener('DOMContentLoaded', function () {
  var root = document.documentElement;
  var TT = { system: 'Follows your device’s light or dark setting.', light: 'Always light.', dark: 'Always dark.' };
  var MT = { full: 'Fades, slides and movement.', reduced: 'Fades only. Nothing slides, scales or moves.', off: 'No animations. Changes happen at once.' };
  var cur = root.getAttribute('data-theme') || 'system';
  document.querySelectorAll('input[data-set-theme]').forEach(function (r) {
    r.checked = r.value === cur;
    r.addEventListener('change', function () {
      if (r.value === 'system') root.removeAttribute('data-theme'); else root.setAttribute('data-theme', r.value);
      try { localStorage.setItem('gc-mockup-theme', r.value); } catch (e) {}
      document.querySelectorAll('[data-theme-desc]').forEach(function (d) { d.textContent = TT[r.value]; });
    });
  });
  document.querySelectorAll('[data-theme-desc]').forEach(function (d) { d.textContent = TT[cur]; });
  document.querySelectorAll('input[data-set-motion]').forEach(function (r) {
    r.addEventListener('change', function () {
      if (r.value === 'full') root.removeAttribute('data-motion'); else root.setAttribute('data-motion', r.value);
      document.querySelectorAll('[data-motion-text]').forEach(function (d) { d.textContent = MT[r.value]; });
    });
  });

  var card = document.querySelector('[data-rawg-live]'); if (!card) return;
  var form = card.querySelector('form'), input = card.querySelector('input.input'), status = card.querySelector('[data-status]');
  var pending = card.querySelector('[data-pending]'), save = card.querySelector('button[type=submit]'), remove = card.querySelector('[data-remove]');
  var note = card.querySelector('.set-note'), label = card.querySelector('[data-key-label]'), heading = card.querySelector('h2');
  var hintId = input.id.replace('rawg-key', 'rawg-hint'), errId = input.id.replace('rawg-key', 'rawg-err'), busy = false;
  var confirm = document.querySelector('[data-confirm]');
  function setError(msg) {
    var old = card.querySelector('#' + errId); if (old) old.remove();
    if (!msg) { input.removeAttribute('aria-invalid'); input.setAttribute('aria-describedby', hintId); return; }
    var p = document.createElement('p'); p.className = 'field-error'; p.id = errId; p.setAttribute('role', 'alert');
    p.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#i-alert"/></svg><span></span>'; p.querySelector('span').textContent = msg;
    input.closest('.set-key').after(p); input.setAttribute('aria-invalid', 'true'); input.setAttribute('aria-describedby', errId + ' ' + hintId);
  }
  function setSaved(hint) {
    status.innerHTML = hint ? 'Saved in the app, ends with <b>' + hint + '</b>.' : 'From RAWG_API_KEY, ends with <b>9c1e</b>.';
    label.textContent = 'New key'; remove.hidden = !hint; note.hidden = !hint;
  }
  input.addEventListener('input', function () { setError(null); });
  form.addEventListener('submit', function (ev) {
    ev.preventDefault(); if (busy) return;
    var v = input.value.trim();
    if (!v) { setError('Paste a key first.'); input.focus(); return; }
    busy = true; setError(null); input.readOnly = true;
    save.setAttribute('aria-disabled', 'true'); save.innerHTML = '<span class="spinner-sm" aria-hidden="true"></span>Checking…';
    remove.setAttribute('aria-disabled', 'true');
    pending.textContent = 'Checking the key with RAWG. This can take a few seconds…';
    setTimeout(function () {
      busy = false; input.readOnly = false; save.removeAttribute('aria-disabled'); save.textContent = 'Save key'; remove.removeAttribute('aria-disabled'); pending.textContent = '';
      if (!/^[A-Za-z0-9]{16,64}$/.test(v)) { setError('That does not look like a RAWG API key'); input.focus(); return; }
      if (/^0000/.test(v)) { setError('RAWG rejected this key'); input.focus(); return; }
      setSaved(v.slice(-4)); input.value = ''; input.type = 'password';
      var t = card.querySelector('[data-pw-toggle]'); t.setAttribute('aria-pressed', 'false'); t.querySelector('use').setAttribute('href', '#i-eye');
      if (window.gcToast) window.gcToast('RAWG key saved');
    }, 1400);
  });
  remove.addEventListener('click', function () { if (busy) return; confirm.hidden = false; confirm.querySelector('[data-cancel]').focus(); });
  function closeConfirm(back) { confirm.hidden = true; if (back) remove.focus(); }
  confirm.addEventListener('keydown', function (ev) {
    if (ev.key === 'Escape') { closeConfirm(true); return; }
    if (ev.key === 'Tab') { var b = confirm.querySelectorAll('button'); if (ev.shiftKey && document.activeElement === b[0]) { ev.preventDefault(); b[1].focus(); } else if (!ev.shiftKey && document.activeElement === b[1]) { ev.preventDefault(); b[0].focus(); } }
  });
  confirm.addEventListener('mousedown', function (ev) { if (ev.target === confirm) closeConfirm(true); });
  confirm.querySelector('[data-cancel]').addEventListener('click', function () { closeConfirm(true); });
  confirm.querySelector('[data-confirm-remove]').addEventListener('click', function () {
    closeConfirm(false); setSaved(null); heading.focus(); if (window.gcToast) window.gcToast('Saved RAWG key removed');
  });
});
</script>'''


def mock_tools(extra=""):
    motion = "".join(f'<input type="radio" name="mock-motion" id="mm-{v}" value="{v}" data-mock-motion{" checked" if v == "full" else ""}><label for="mm-{v}">{l}</label>'
                     for v, l in MOTIONS)
    return f'''<div class="mock-tools" role="region" aria-label="Mockup controls (not part of the product)">
  <span class="tag">Mockup controls</span>{extra}
  <fieldset><legend>Animations</legend><div class="segmented">{motion}</div></fieldset>
  <button class="icon-btn" type="button" data-theme-toggle aria-label="Theme">{icon("monitor")}</button>
</div>'''


def live_app(active, mains, uid="live"):
    """The working page: 0.9.0 shell, the given main blocks (list of (key, html); the first one is shown)."""
    blocks = "".join(f'<div data-page="{k}"{"" if i == 0 else " hidden"}>{h}</div>' if len(mains) > 1 else h
                     for i, (k, h) in enumerate(mains))
    return f'''<div class="app">
{side090(active)}
<div class="main">
{top090(uid)}
<main class="content" id="main">
{blocks}
</main>
</div>
</div>
{bnav(active)}
{add_fab(uid, "collection", live=True)}
<div class="toasts live-toasts" role="status" aria-live="polite"></div>'''


# ------------------------------------------------------------------ add-menu.html
def add_menu():
    css = FB_BOARD_CSS + "<style>" + PHONE_CSS + MENU_CSS + VERSION_CSS + SHELL_CSS + BOARD_CSS + "</style>" + MOCK_TOOLS_JS + ADD_JS
    page = "".join(f'<input type="radio" name="mock-page" id="mp-{v}" value="{v}" data-mock-page{" checked" if v == "collection" else ""}><label for="mp-{v}">{l}</label>'
                   for v, l in (("collection", "Collection"), ("wishlist", "Wishlist")))
    tools = mock_tools(f'<fieldset><legend>Page</legend><div class="segmented">{page}</div></fieldset>'
                       '<span class="note">Press + (or Tab to it and press Enter). Esc, a click outside or Tab away closes the menu.</span>')
    live = live_app("collection", [("collection", f'{coll_head()}{filter_bar(uid="lv")}<section class="grid" aria-label="Games">{"".join(card(g) for g in COLLECTION)}</section>'),
                                   ("wishlist", wish_main(len(WISHLIST)))])

    def d(caption, theme, page="collection", open_=False, focus=None, uid="d", toast=None):
        main = wish_main() if page == "wishlist" else coll_main()
        return dframe(caption, theme, page, main, add_fab(uid, page, open_, focus) + toasts(toast), uid=uid)

    def p(caption, theme, page="collection", open_=False, focus=None, uid="p", toast=None):
        main = wish_main(6) if page == "wishlist" else f'{coll_head()}{phone_fbar({})}<section class="grid">{"".join(card(g) for g in COLLECTION[:6])}</section>'
        return pframe(caption, theme, page, main, add_fab(uid, page, open_, focus) + toasts(toast), uid=uid)

    board = f"""<div class="board">
<header><h2>States board: desktop 1280 px, light and dark</h2>
<p>Pictures of each state (not clickable). The live page above works with the mouse and the keyboard. The + button is on <b>every</b> screen, including Statistics and Settings, always at the same place.</p></header>
{state("1 · Closed", "A 60 × 60 px accent button, 24 px from the bottom-right corner of the window, above the page. The page keeps 112 px of space at the bottom, so the last row of covers can scroll clear of it. Accessible name “Add” (“Add to wishlist” on the Wishlist page), <code>aria-expanded=\"false\"</code>. There is no Add button in the top bar any more, and no theme button.",
       [d("Collection, menu closed", "light", uid="c1"), d("Collection, menu closed", "dark", uid="c2")])}
{state("2 · Open from the Collection (also Consoles, Statistics, Settings)", "A dark scrim covers the whole window (sidebar included) and the two choices appear above the button, “Add game” next to it, “Add console” above. The + turns 45° into a × on a neutral grey layer, so the same button closes the menu. Focus moves to “Add game” at once (right: keyboard focus ring). Each choice is a 60 px high button with a 40 px icon tile: accent for a game, orange for a console.",
       [d("Open, pointer", "light", open_=True, uid="o1"), d("Open, keyboard: focus on “Add game”", "dark", open_=True, focus="game", uid="o2")])}
{state("3 · Open from the Wishlist page", "Same menu, the labels say where things go: “Add game to wishlist” opens “Add a game” on the Search RAWG tab with the Wishlist status; “Add console to wishlist” opens the console dialog with the wishlist short form. The button and the group are named “Add to wishlist”. This replaces the two add buttons the Wishlist page had before 0.9.0.",
       [d("Wishlist, open", "light", page="wishlist", open_=True, uid="w1"), d("Wishlist, open, keyboard focus on “Add console to wishlist”", "dark", page="wishlist", open_=True, focus="console", uid="w2")])}
{state("4 · After a choice, and focus on the closed button", "A choice closes the menu and opens its dialog; when the dialog closes, focus goes back to +. Toasts stay at the bottom centre on desktop, clear of the button.",
       [d("Game added: toast, focus back on +", "light", focus="fab", toast="Hades added to your collection", uid="t1"),
        d("Game added to the wishlist: toast", "dark", page="wishlist", toast="Astro Bot added to your wishlist", uid="t2")])}
</div>"""

    phones = f"""<div class="board"><header><h2>Phone 390 px, light and dark</h2>
<p>Same button and menu, 16 px from the right edge and just above the bottom tab bar (never over it). The scrim also covers the tab bar while the menu is open. Toasts move above the button. The page keeps 168 px of space at the bottom. The choices are 60 px high, well above the 44 px touch target.</p></header>
<div class="phones">{p("Collection · light: closed", "light", uid="p1")}{p("Collection · light: open", "light", open_=True, uid="p2")}{p("Wishlist · light: open", "light", page="wishlist", open_=True, uid="p3")}
{p("Collection · dark: closed, toast above +", "dark", toast="Hades added to your collection", uid="p4")}{p("Collection · dark: open", "dark", open_=True, uid="p5")}{p("Wishlist · dark: open", "dark", page="wishlist", open_=True, uid="p6")}</div></div>"""

    body = tools + live + board + phones + spec(
        "+ add menu (release 0.9.0, ROM-142)",
        ["<b>One + button</b> at the bottom right of every screen, desktop and phone. It opens two choices: <b>Add game</b> and <b>Add console</b>. On the Wishlist page they read <b>Add game to wishlist</b> / <b>Add console to wishlist</b> and add with the Wishlist status.",
         "<b>Replaces</b> the “Add game” button of the top bar, “Add console” on the Consoles page, the two add buttons of the Wishlist page and the phone’s old + (which added a game, or a console on the Consoles tab). The <b>empty-state buttons stay</b> (“Add your first game”, etc.).",
         "<b>Add game</b> opens “Add a game” with today’s tab rules (From photo when photo import is on; Search RAWG from the Wishlist). <b>Add console</b> opens the console dialog (owned form, or the wishlist short form from the Wishlist).",
         "Closes on: a second press on the button (now a ×), Esc, a click or tap on the scrim, Tab past the last choice, or a choice. A new page starts with the menu closed.",
         "<b>Motion</b> follows the Animations setting: see the + menu row in <code>motion.html</code>."],
        ["<b>None new.</b> Same calls as before: <code>POST /api/games</code> and <code>POST /api/consoles</code> from the dialogs, with <code>status: \"wishlist\"</code> when opened from the Wishlist page."],
        ["<b>Backend:</b> none.", "<b>Frontend:</b> shipped in 0.9.0 (<code>AddMenu.tsx</code>, <code>fab.css</code>). This page documents it; no new work."],
        ("Accessibility", ["A disclosure, not an ARIA menu: <code>button</code> with <code>aria-expanded</code> + <code>aria-controls</code>, the choices in a <code>role=\"group\"</code> with the same name. Plain buttons, so Tab / Shift+Tab move through them.",
                           "The choices come after the button in the DOM (Tab goes from + into them); CSS draws them above it, the first one nearest.",
                           "Focus moves to the first choice on open, back to + on Esc / scrim, and back to + when the opened dialog closes.",
                           "Icon + words on every choice, never colour alone. 2 px focus ring with 3 px offset on the button. Forced colours: real borders on the button and the choices.",
                           "Contrast (measured): + on the accent 6.5:1 light / 7.4:1 dark; × on the grey layer 6.2:1 / 7.3:1; game icon on its tile 7.1:1 / 7.7:1. <b>Console icon on its orange tile: 2.7:1 in light</b> (3.8:1 dark). It is decorative (<code>aria-hidden</code>, the words carry the meaning), so it passes WCAG, but a darker orange for the icon only (<code>#c2491a</code>, 4.1:1) would fix it if the team wants every graphic at 3:1 or more. Small follow-up, not a blocker."]))
    return doc("add-menu.html", "+ add menu", body, title="+ add menu", head_extra=css)


# ------------------------------------------------------------------ settings.html
def settings():
    css = FB_BOARD_CSS + "<style>" + PHONE_CSS + MENU_CSS + VERSION_CSS + SHELL_CSS + SETTINGS_CSS + BOARD_CSS + "</style>" + MOCK_TOOLS_JS + ADD_JS + SETTINGS_JS
    tools = mock_tools('<span class="note">Theme and Animations below apply to this page at once. Key demo: type 16+ letters or digits to save; “sample-text” shows the format error; a value starting with 0000 is rejected. Nothing is sent anywhere.</span>')
    live = live_app("settings", [("settings", settings_main("lv", live=True, source="env", hint=ENV_HINT))]) + confirm_remove("lv", focus=False, hidden=True)

    def d(caption, frame_theme, uid, overlay="", **kw):
        return dframe(caption, frame_theme, "settings", settings_main(uid, **kw), add_fab(uid) + overlay, tall=True, uid=uid)

    board = f"""<div class="board">
<header><h2>States board: desktop 1280 px, light and dark</h2>
<p>Pictures of each state (not clickable). Settings is reached from the <b>Settings</b> link at the bottom of the sidebar, above Sign out and the version; it is highlighted while the page is open. The page is one column, 640 px wide at most: <b>Appearance</b> (Theme, Animations), then <b>RAWG API key</b>.</p></header>
{state("1 · Default: key from the server variable", "Theme and Animations are native radio groups that apply at once and are stored on this device only (<code>gc-theme</code>, <code>gc.motion</code>). The line under each group describes the current choice. The RAWG card shows where the key in force comes from and its last 4 characters at most, never the key. With a key in force the field is labelled “New key”.",
       [d("RAWG_API_KEY set, nothing saved in the app", "light", "s1", source="env", hint=ENV_HINT),
        d("Same, dark theme chosen, Animations Reduced", "dark", "s2", theme="dark", motion="reduced", source="env", hint=ENV_HINT)])}
{state("2 · No key at all, and a key saved in the app", "No key: the status says RAWG search is off and games can still be added by hand; the field is labelled “Key”. Saved: the status says so, and “Remove saved key” appears with a note that the server then falls back to RAWG_API_KEY. A save ends with the toast “RAWG key saved”, an empty field and the new status.",
       [d("No key configured", "light", "s3", source="none", hint=None),
        d("Key saved in the app, just after Save", "dark", "s4", source="saved", hint=SAVED_HINT, overlay=toasts("RAWG key saved"))])}
{state("3 · Saving, and the key refused", "Save checks the key with RAWG first (a few seconds): the button reads “Checking…” with a spinner and stays focusable (<code>aria-disabled</code>), the field is read-only, and a status line says what is happening. Errors appear under the field, are announced, and focus goes back to the field; the typed text is never repeated in a message.",
       [d("Checking the key with RAWG", "light", "s5", source="env", hint=ENV_HINT, st="saving", typed=SAMPLE_MASKED),
        d("Wrong format (“sample-text” shown with the eye button)", "dark", "s6", source="env", hint=ENV_HINT, typed=SAMPLE_TYPED, shown=True, focus="input", error="That does not look like a RAWG API key")])}
{state("4 · Remove the saved key, and RAWG says no", "“Remove saved key” asks first (focus on Cancel). After removal focus goes to the card title and the toast says “Saved RAWG key removed”. “RAWG rejected this key” is the answer for a well-formed key that RAWG does not accept; nothing is saved.",
       [d("Remove confirmation", "light", "s7", source="saved", hint=SAVED_HINT, overlay=confirm_remove("s7")),
        d("RAWG rejected the key", "dark", "s8", source="env", hint=ENV_HINT, typed=SAMPLE_MASKED, focus="input", error="RAWG rejected this key")])}
{state("5 · The status cannot be read, and keyboard focus", "If <code>GET /api/settings/rawg</code> fails, the status reads “Key status unknown.” with the error and Try again; if the server cannot be reached at all, the usual “Can’t reach the server” banner with Retry. The form stays usable. Right: keyboard focus on the “Dark” option (arrow keys move between options).",
       [d("Status could not be read", "light", "s9", st="load-error"),
        d("Keyboard focus on Theme: Dark; server unreachable", "dark", "s10", theme="dark", afocus=("theme", "dark"), st="offline")])}
</div>"""

    coll = f'{coll_head()}{phone_fbar({})}<section class="grid">{"".join(card(g) for g in COLLECTION[:6])}</section>'
    phones = f"""<div class="board"><header><h2>Phone 390 px, light and dark</h2>
<p>On the phone the sidebar is gone: Settings is the first item of the <b>More</b> (⋯) panel in the top bar, above Sign out and the version (highlighted while you are on Settings). The bottom tab bar keeps its four tabs and shows none as current on Settings. Radio options are 44 px high. The page scrolls; the + button stays.</p></header>
<div class="phones">
{pframe("Light: More (⋯) → Settings", "light", "collection", coll, add_fab("q1"), uid="q1", more_open=True, more_focus=True)}
{pframe("Light: Settings, Appearance", "light", None, settings_main("q2", source="env", hint=ENV_HINT), add_fab("q2"), uid="q2")}
{pframe("Light: RAWG key saved (scrolled)", "light", None, '<div class="settings">' + rawg_card("q3", source="saved", hint=SAVED_HINT) + '</div>', add_fab("q3") + toasts("RAWG key saved"), uid="q3")}
{pframe("Dark: More (⋯) open on Settings", "dark", None, settings_main("q4", theme="dark", source="env", hint=ENV_HINT), add_fab("q4"), uid="q4", more_open=True, more_current=True)}
{pframe("Dark: Settings, Animations Off", "dark", None, settings_main("q5", theme="dark", motion="off", afocus=("motion", "off"), source="none", hint=None), add_fab("q5"), uid="q5")}
{pframe("Dark: key refused (scrolled)", "dark", None, '<div class="settings">' + rawg_card("q6", source="env", hint=ENV_HINT, typed=SAMPLE_TYPED, error="That does not look like a RAWG API key") + '</div>', add_fab("q6"), uid="q6")}
</div></div>"""

    body = tools + live + board + phones + spec(
        "Settings screen (release 0.9.0, ROM-143; RAWG key API ADR-18, ROM-141)",
        ["<b>Route</b> <code>/settings</code>, title “Settings”. Reached from <b>Settings</b> at the bottom of the sidebar (desktop) or <b>More (⋯) → Settings</b> (phone). It replaces the ROM-81 “Display” popover and the theme button of the top bar.",
         "<b>Appearance:</b> Theme (System / Light / Dark) and Animations (Full / Reduced / Off), radio groups that apply at once, with a one-line description of the current choice and “Saved on this device only.”",
         "<b>RAWG API key:</b> link to rawg.io/apidocs; status line (“From RAWG_API_KEY, ends with 9c1e.” / “Saved in the app, ends with 4f2a.” / “Not configured…”); a password field with a show/hide eye; Save key; Remove saved key (only for a key saved in the app) with a confirmation.",
         "States: loading, status unknown (+ Try again), server unreachable (banner + Retry), checking, empty field (“Paste a key first.”), wrong format, rejected by RAWG, saved (toast), removed (toast, focus on the card title)."],
        ["<b>Theme / Animations:</b> none, <code>localStorage</code> <code>gc-theme</code> and <code>gc.motion</code>, applied as <code>&lt;html data-theme / data-motion&gt;</code>.",
         "<b>RAWG key (ADR-18):</b> <code>GET /api/settings/rawg</code> → <code>{ configured, source: saved | env | none, hint }</code> (<code>hint</code> = last 4 characters or null); <code>PUT /api/settings/rawg</code> <code>{ key }</code> checks the key with RAWG and saves it to <code>data/rawg-key</code> (400 “That does not look like a RAWG API key” / “RAWG rejected this key”); <code>DELETE /api/settings/rawg</code> forgets it. All behind the login, <code>Cache-Control: no-store</code>, PUT limited to 10 a minute.",
         "After a save or removal the app refreshes whatever reads <code>metadataEnabled</code>, so RAWG search turns on or off without a reload."],
        ["<b>Backend / frontend:</b> none, shipped in 0.9.0 (<code>Settings.tsx</code>, <code>settings.css</code>, <code>routes/settings.ts</code>). This page documents it.",
         "The message for “RAWG cannot be reached while saving” belongs to ROM-153 and is not drawn here.",
         "<b>Note for backups:</b> a key saved in the app is in <code>data/</code>, so backups of <code>data/</code> contain it (CHANGELOG 0.9.0)."],
        ("Accessibility and privacy", ["Native radio groups in a <code>fieldset</code> with a <code>legend</code>; the description is linked with <code>aria-describedby</code>. 36 px options on desktop, 44 px on touch screens. Selected = filled segment + bold accent text, not colour only.",
                                       "The key field has no <code>name</code> (a native submit can never put it in the address), <code>autocomplete=\"new-password\"</code> (no autofill of the app password), no spellcheck or autocapitalise, 256 characters max. The eye button is a toggle with <code>aria-pressed</code>.",
                                       "Status lines are <code>role=\"status\"</code>; errors <code>role=\"alert\"</code> and linked to the field with <code>aria-invalid</code>. The busy Save button keeps focus (<code>aria-disabled</code>).",
                                       "The key is never shown again, never logged and never in a message: the mockups only ever contain “sample-text”."]))
    return doc("settings.html", "Settings", body, title="Settings", head_extra=css)
