"""Add games from a photo of game spines (ADR-15, ROM-68 / ROM-70). Reduced scope: spines only, rows are suggestions."""
from common import *  # noqa: F401,F403
from common import e

STATUSES = ("owned", "playing", "completed", "wishlist")
# ADR-12 fixed list (frontend/src/platformList.ts)
PLATFORM_GROUPS = [
    ("Home consoles", ["PS1", "PS2", "PS3", "PS4", "PS5", "NES", "SNES", "Nintendo 64", "GameCube", "Wii", "Wii U", "Switch", "Switch 2"]),
    ("Handheld consoles", ["PSP", "PS Vita", "Game Boy", "Game Boy Color", "Game Boy Advance", "Nintendo DS", "Nintendo 3DS"]),
    ("PC", ["Steam", "Emulation", "Hack"]),
]

# Sample analysis of a PS4 / PS3 shelf. Detected text is written the way OCR reads spines (spike examples).
# (detectedText, platformHint, preselected, [(title, year, hue)], duplicate)
ROWS = [
    ("BLOODBORNE", "PS4", True, [("Bloodborne", 2015, 220), ("Bloodborne: The Old Hunters", 2015, 230)], False),
    ("SEKIRO SHADOWS DIE TWICE", "PS4", True, [("Sekiro: Shadows Die Twice", 2019, 4)], True),
    ("THE LAST OF US PART II", "PS4", True, [("The Last of Us Part II", 2020, 140), ("The Last of Us", 2013, 120), ("The Last of Us Remastered", 2014, 125)], False),
    ("UNCHARTED4 A THIEF'S END", "PS4", True, [("Uncharted 4: A Thief's End", 2016, 32), ("Uncharted: The Lost Legacy", 2017, 40)], False),
    ("GHOST OF TSUSHIMA", "PS4", True, [("Ghost of Tsushima", 2020, 0), ("Ghost of Tsushima: Director's Cut", 2021, 350)], False),
    ("HORIZON ZERO DAWN", None, True, [("Horizon Zero Dawn", 2017, 18), ("Horizon Forbidden West", 2022, 190)], False),
    ("RESISTANCE", "PS3", False, [("Resistance: Fall of Man", 2006, 0), ("Resistance 2", 2008, 10), ("Resistance 3", 2011, 20)], False),
    ("GRAN TURISMO5", "PS3", True, [("Gran Turismo 5", 2010, 210), ("Gran Turismo 5 Prologue", 2007, 200)], False),
    ("PERSONA5", "PS4", True, [("Persona 5", 2016, 352), ("Persona 5 Royal", 2019, 345), ("Persona 5 Strikers", 2020, 330)], False),
    ("MADDENNE", None, False, [("Madden NFL 25", 2013, 100), ("Madden NFL 11", 2010, 95)], False),
    ("DEATH STRANDING", "PS4", True, [("Death Stranding", 2019, 196)], False),
    ("SPIDER-MAN", "PS4", True, [("Marvel's Spider-Man", 2018, 356), ("Spider-Man: Miles Morales", 2020, 300), ("Spider-Man 3", 2007, 0)], False),
    ("FLPLAYERS", None, False, [], False),
    ("PLAY HAS NO LIMITS", None, False, [], False),
]


def ticked(r):
    # SPA rule: backend `preselected`, but rows already in the collection start unticked too
    return r[2] and not r[4]


N_SEL = sum(1 for r in ROWS if ticked(r))
M = len(ROWS)

# Phone sample of a long list (ROM-104): the same shelf plus six PS3 spines = 20 rows.
ROWS_20 = ROWS + [
    ("GOD OF WAR III", "PS3", True, [("God of War III", 2010, 8), ("God of War III Remastered", 2015, 14)], False),
    ("LITTLEBIGPLANET", "PS3", True, [("LittleBigPlanet", 2008, 48), ("LittleBigPlanet 2", 2011, 52)], False),
    ("DEMON'S SOULS", "PS3", True, [("Demon's Souls", 2009, 260), ("Demon's Souls (2020)", 2020, 250)], False),
    ("INFAMOUS", "PS3", True, [("inFAMOUS", 2009, 30), ("inFAMOUS 2", 2011, 26)], False),
    ("KILLZONE2", "PS3", True, [("Killzone 2", 2009, 15), ("Killzone 3", 2011, 20)], False),
    ("METAL GEAR SOLID4", "PS3", True, [("Metal Gear Solid 4: Guns of the Patriots", 2008, 90)], False),
]

# ------------------------------------------------------------------ ROM-104: tabbed "Add a game" shell
# The real dialog (frontend/src/components/AddGame.tsx) is titled "Add a game" with the tabs
# "Search RAWG" and "Manual entry". The photo flow becomes a third tab, placed first.
TABS = [("photo", "camera", "From photo"), ("rawg", "search", "Search RAWG"), ("manual", "edit", "Manual entry")]


def tabstrip(key, active="photo", photo=True, rawg=True, locked=False, ind=None, live=False):
    """ind: None, "busy" (analysis running in the background) or an int (suggestions waiting).
    locked: "Adding" is running, the other tabs are aria-disabled. live: plain buttons wired by the page JS."""
    out = []
    for k, ic, label in TABS:
        if k == "photo" and not photo:
            continue
        sel = k == active
        dis = (locked and not sel) or (k == "rawg" and not rawg)
        extra, aria_extra = "", ""
        if k == "photo" and ind == "busy" and not sel:
            extra = '<span class="tab-spin" aria-hidden="true"></span>'
            aria_extra = ", analysing"
        elif k == "photo" and isinstance(ind, int) and not sel:
            extra = f'<span class="tab-badge" aria-hidden="true">{ind}</span>'
            aria_extra = f", {ind} suggestions to check"
        lab = f' aria-label="{label}{aria_extra}"' if aria_extra else ""
        out.append(f'<button type="button" role="tab" id="{key}-tab-{k}" aria-controls="{key}-panel" aria-selected="{"true" if sel else "false"}"'
                   f' tabindex="{0 if sel else -1}"{" aria-disabled=\"true\"" if dis else ""}{lab}{" data-tab=\"" + k + "\"" if live else ""}>{icon(ic, "icon-sm")}{label}{extra}</button>')
    return f'<div class="tabs tx" role="tablist" aria-label="How to add the game">{"".join(out)}</div>'


def top(key, close=True, pinned="", **tabs):
    x = f'<button class="icon-btn" type="button" aria-label="Close">{icon("x")}</button>' if close else ""
    pin = f'<div class="pinned">{pinned}</div>' if pinned else ""
    return f'''<div class="dlg-top"><div class="dialog-head"><h1 id="{key}-h">Add a game</h1>{x}</div>
  {tabstrip(key, **tabs)}{pin}</div>'''


def step_head(key, title):
    return f'<div class="step-head"><h2 id="{key}-s" tabindex="-1">{title}</h2></div>'


def shell(key, body, foot, step=None, wide=False, close=True, pinned="", cls="", **tabs):
    """One "Add a game" dialog: title, tab strip, the active panel, the footer."""
    act = tabs.get("active", "photo")
    return f'''<div class="dialog{" wide" if wide else ""}{cls}" role="dialog" aria-modal="true" aria-labelledby="{key}-h">
  {top(key, close, pinned, **tabs)}
  <div class="dialog-body" role="tabpanel" id="{key}-panel" aria-labelledby="{key}-tab-{act}">{step_head(key, step) if step else ""}{body}</div>
  <div class="dialog-foot">{foot}</div>
</div>'''


NOTICE = f'<div class="banner warn notice" role="note">{icon("info")}<span>These are suggestions. Check every row before adding.</span></div>'

CSS = '''
[hidden] { display: none !important; }
.sec-h { font-size: 22px; font-weight: 800; }
.sec-sub { color: var(--text-2); margin-top: 2px; max-width: 90ch; }
.sec { display: grid; gap: 14px; }
.duo { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; align-items: start; }
.frame-cap { margin-bottom: 8px; font-size: 13px; font-weight: 700; color: var(--muted); letter-spacing: .04em; text-transform: uppercase; }
.frame { border-radius: 16px; padding: 28px 20px; background: color-mix(in srgb, #05070c 55%, var(--bg)); }
.frame .dialog { max-width: 560px; }
.frame .dialog.wide { max-width: 1080px; }
.states { display: grid; grid-template-columns: repeat(auto-fill, minmax(330px, 1fr)); gap: 18px; }
.state-cap { font-size: 13px; font-weight: 700; color: var(--text-2); margin-bottom: 8px; }
.state-cap small { display: block; font-weight: 500; color: var(--muted); font-size: 13px; }
.state .frame { padding: 16px 12px; }

/* Entry point (top bar crop) */
.bar-crop { border: 1px solid var(--border); border-radius: 14px; overflow: hidden; background: var(--bg); }
.bar-crop .topbar { position: relative; }
.bar-crop .search { flex: 1 1 200px; min-width: 210px; max-width: 360px; }
.bar-crop .more-x { width: 40px; height: 40px; }

/* Upload */
.pick { display: grid; justify-items: center; gap: 10px; padding: 26px 18px; text-align: center; border: 2px dashed var(--border-strong); border-radius: 14px; background: var(--surface-2); }
.pick:focus-within { outline: 2px solid var(--accent); outline-offset: 2px; }
.pick .big { width: 44px; height: 44px; color: var(--accent-text); stroke-width: 1.6; }
.pick-lead { font-size: 18px; font-weight: 800; }
.pick-actions { display: flex; gap: 10px; flex-wrap: wrap; justify-content: center; }
.tips { margin: 0; padding: 0; list-style: none; display: grid; gap: 6px; font-size: 14px; color: var(--text-2); }
.tips li { display: flex; gap: 8px; align-items: flex-start; }
.tips .icon { margin-top: 2px; color: var(--muted); }
.privacy { display: flex; gap: 8px; align-items: center; font-size: 14px; color: var(--text-2); }
.privacy .icon { color: var(--success); }
.chosen { display: grid; grid-template-columns: 132px 1fr; gap: 14px; align-items: center; padding: 12px; border-radius: 12px; background: var(--surface-2); }
.chosen p { font-size: 14px; color: var(--text-2); }
.chosen b { color: var(--text); }

/* Fake photo of a shelf of spines (browser copy of the user's photo) */
.shelf { display: flex; align-items: flex-end; gap: 2px; height: 88px; padding: 8px 6px 6px; border-radius: 8px; overflow: hidden;
  background: linear-gradient(#3b2a1d, #2a1d13); box-shadow: inset 0 -6px 0 #1b120b; }
.shelf span { flex: none; width: var(--w); height: var(--ht); border-radius: 1px; background: hsl(var(--h) 45% 38%);
  background-image: linear-gradient(transparent 18%, rgb(255 255 255 / .55) 18% 20%, transparent 20% 72%, rgb(255 255 255 / .35) 72% 74%, transparent 74%); }
.shelf.lg { height: 120px; }

/* Analysing */
.busy { display: grid; gap: 14px; justify-items: center; text-align: center; padding: 12px 4px; }
.busy .shelf { width: 220px; }
.busy-title { font-size: 18px; font-weight: 800; }
.bar { width: 100%; max-width: 360px; height: 6px; border-radius: 99px; background: var(--surface-3); overflow: hidden; position: relative; }
.bar::after { content: ""; position: absolute; inset: 0 auto 0 0; width: 35%; border-radius: 99px; background: var(--accent); animation: slide 1.6s ease-in-out infinite; }
@keyframes slide { 0% { left: -35%; } 100% { left: 100%; } }
.elapsed { font-size: 14px; color: var(--muted); font-variant-numeric: tabular-nums; }
.spin { width: 18px; height: 18px; border-radius: 50%; border: 2.5px solid var(--surface-3); border-top-color: var(--accent); animation: rot .9s linear infinite; flex: none; }
@keyframes rot { to { transform: rotate(360deg); } }

/* Validation */
.v-top { display: grid; grid-template-columns: 150px 1fr; gap: 16px; align-items: start; }
.v-top .shelf { height: 100px; }
.v-photo { display: grid; grid-template-columns: minmax(0, 1fr); gap: 4px; font-size: 13px; color: var(--muted); }
.v-photo button { all: unset; display: block; width: 100%; cursor: zoom-in; border-radius: 8px; }
.shelf { width: 100%; min-width: 0; }
.v-photo button:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.v-tools { display: grid; gap: 12px; }
.notice { font-weight: 700; }
.v-bar { display: flex; flex-wrap: wrap; gap: 10px 16px; align-items: center; }
.v-count { font-size: 15px; font-weight: 700; font-variant-numeric: tabular-nums; }
.v-bar .btn-group { display: flex; gap: 6px; }
.all-plat { display: flex; gap: 8px; align-items: center; margin-left: auto; }
.all-plat label { font-size: 14px; font-weight: 600; color: var(--text-2); white-space: nowrap; }
.all-plat .select { width: 150px; min-height: 36px; padding-top: 4px; padding-bottom: 4px; font-size: 15px; }
.rows-head, .row { display: grid; grid-template-columns: 28px 48px minmax(0, 1fr) 160px 140px; gap: 12px; align-items: start; }
.rows-head { padding: 0 12px 6px 15px; font-size: 12px; font-weight: 700; letter-spacing: .05em; text-transform: uppercase; color: var(--muted); border-bottom: 1px solid var(--border); }
.rows-head span:first-child { grid-column: 3; }
.row .ps { display: contents; }
.rows { list-style: none; margin: 0; padding: 0; display: grid; }
.row { padding: 10px 12px; border-left: 3px solid transparent; border-bottom: 1px solid var(--border); }
.row.on { border-left-color: var(--accent); background: color-mix(in srgb, var(--accent) 4%, var(--surface)); }
.row > input[type=checkbox] { width: 20px; height: 20px; margin: 12px 0 0; accent-color: var(--accent); }
.row .cover { width: 48px; border-radius: 4px; box-shadow: none; }
.row .cover .cover-title { display: none; }
.row .cover.missing .icon { width: 18px; height: 18px; }
.row .select, .row .input { min-height: 40px; padding-top: 6px; padding-bottom: 6px; font-size: 15px; }
.t-cell { display: grid; gap: 4px; min-width: 0; }
.read { font-size: 13px; color: var(--muted); overflow-wrap: anywhere; }
.read q { font-family: ui-monospace, "Cascadia Mono", Consolas, monospace; font-size: 12.5px; color: var(--text-2); quotes: "\\201C" "\\201D"; }
.tagline { display: flex; flex-wrap: wrap; gap: 6px; }
.mini { display: inline-flex; align-items: center; gap: 4px; padding: 1px 8px 1px 6px; border-radius: 99px; font-size: 12.5px; font-weight: 600; border: 1px solid var(--border-strong); color: var(--text-2); }
.mini .icon { width: 14px; height: 14px; }
.mini.dup { border-color: color-mix(in srgb, #f5a623 70%, transparent); background: color-mix(in srgb, #f5a623 14%, var(--surface)); color: var(--text); }
.mini.err { border-color: var(--danger); color: var(--danger); }
.p-hint { font-size: 12.5px; color: var(--muted); margin-top: 3px; display: block; }
.need { color: var(--danger); font-size: 14px; font-weight: 600; display: inline-flex; gap: 6px; align-items: center; }
.select.invalid { border-color: var(--danger); }
.more-rows { padding: 10px 12px; font-size: 14px; color: var(--muted); }
.dialog.wide .dialog-body { gap: 14px; }

/* Adding */
.add-list { list-style: none; margin: 0; padding: 0; display: grid; }
.add-list li { display: grid; grid-template-columns: 24px 36px 1fr auto; gap: 12px; align-items: center; padding: 8px 4px; border-bottom: 1px solid var(--border); font-size: 15px; }
.add-list .cover { width: 36px; border-radius: 4px; box-shadow: none; }
.add-list .cover .cover-title { display: none; }
.add-list .st { font-size: 14px; color: var(--muted); }
.add-list .ok { color: var(--success); }
.add-list .ko { color: var(--danger); }
.add-list li.failed { background: var(--danger-soft); border-radius: 8px; border-bottom-color: transparent; padding: 8px; }
.add-list .t small { display: block; font-size: 13px; color: var(--muted); }
.add-list li.failed .t small { color: var(--text-2); }
.summary { display: flex; gap: 12px; align-items: flex-start; }
.summary h3 { font-size: 18px; }
.summary > .icon { color: var(--success); width: 28px; height: 28px; }

/* Errors */
.banner.err { background: var(--danger-soft); border-color: color-mix(in srgb, var(--danger) 55%, transparent); }
.banner.err > .icon { color: var(--danger); }
.banner b { display: block; }
.banner p { font-size: 14px; color: var(--text-2); margin-top: 2px; }
.empty { display: grid; justify-items: center; gap: 8px; text-align: center; padding: 18px 8px; }
.empty .icon-lg { color: var(--muted); }
.empty h3 { font-size: 18px; }
.empty p { color: var(--text-2); font-size: 15px; max-width: 46ch; }

/* Phone sheet + phone dialogs */
.sheet-scrim { position: absolute; inset: 0; background: rgb(5 7 12 / .55); z-index: 45; }
.sheet { position: absolute; inset: auto 0 0 0; z-index: 46; background: var(--surface); border-radius: 20px 20px 0 0; padding: 10px 16px 30px; display: grid; gap: 8px; }
.sheet .grab { width: 40px; height: 5px; border-radius: 9px; background: var(--surface-3); justify-self: center; margin-bottom: 6px; }
.sheet h2 { font-size: 17px; font-weight: 800; padding: 0 4px 4px; }
.sheet-opt { all: unset; box-sizing: border-box; display: grid; grid-template-columns: 44px 1fr; gap: 12px; align-items: center; padding: 10px; min-height: 64px; border-radius: 12px; border: 1px solid var(--border); cursor: pointer; }
.sheet-opt:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.sheet-opt .ic { display: grid; place-items: center; width: 44px; height: 44px; border-radius: 12px; background: var(--accent-soft); color: var(--accent-text); }
.sheet-opt b { display: block; font-size: 16px; }
.sheet-opt span span { font-size: 14px; color: var(--muted); }
.phone .dialog { border-radius: 0; border: 0; box-shadow: none; min-height: 100%; }
.phone .scroll.dlg { padding-bottom: 0; }
.phone .dialog-head { padding: 12px 16px; }
.phone .dialog-head h1 { font-size: 18px; }
.phone .dialog-body { padding: 14px 16px 110px; }
.phone .dialog-foot { position: absolute; inset: auto 0 0 0; padding: 12px 16px 28px; z-index: 5; }
.phone .dialog-foot .btn { flex: 1; justify-content: center; }
.phone .notice { position: sticky; top: 0; z-index: 4; }
.v-top > *, .dialog-body > * { min-width: 0; }
.phone .dialog { max-width: 100%; }
.phone .v-bar { gap: 8px; }
.phone .v-tools > p { display: none; }
.phone .v-top { grid-template-columns: minmax(0, 1fr); gap: 10px; }
.phone .v-top .shelf { height: 56px; }
.phone .v-photo { grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 8px; }
.phone .all-plat { margin-left: 0; width: 100%; flex-wrap: wrap; }
.phone .all-plat label { width: 100%; }
.phone .all-plat .select { flex: 1; width: auto; }
.phone .rows-head { display: none; }
.phone .row { grid-template-columns: 24px 44px minmax(0, 1fr); gap: 8px 10px; padding: 12px 8px 12px 9px; }
.phone .row .cover { width: 44px; }
.phone .row > input[type=checkbox] { margin-top: 10px; }
.phone .row .p-cell, .phone .row .s-cell { grid-column: span 1; }
.phone .row .ps { grid-column: 2 / -1; display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.phone .row .p-hint { display: none; }
.phone .pick { padding: 22px 14px; }
.phone .pick-actions { display: grid; width: 100%; }
.phone .pick-actions .btn { justify-content: center; min-height: 48px; }
.phone .busy { padding-top: 60px; }
/* ROM-104: the photo flow is the first tab of "Add a game" */
.tabs.tx { overflow-x: auto; scrollbar-width: none; }
.tabs.tx [role=tab] { all: unset; box-sizing: border-box; display: inline-flex; align-items: center; gap: 8px; padding: 12px 14px; min-height: 48px; font-weight: 700; font-size: 15px; color: var(--muted); border-bottom: 3px solid transparent; margin-bottom: -1px; cursor: pointer; white-space: nowrap; }
.tabs.tx [role=tab]:hover { color: var(--text); }
.tabs.tx [role=tab][aria-selected=true] { color: var(--accent-text); border-bottom-color: var(--accent); }
.tabs.tx [role=tab]:focus-visible { outline: 2px solid var(--accent); outline-offset: -4px; border-radius: 6px; }
.tabs.tx [role=tab][aria-disabled=true] { opacity: .5; cursor: not-allowed; color: var(--muted); }
.tab-badge { display: inline-grid; place-items: center; min-width: 22px; height: 22px; padding: 0 7px; border-radius: 99px; background: var(--accent); color: var(--on-accent); font-size: 12.5px; font-weight: 800; font-variant-numeric: tabular-nums; }
.tab-spin { width: 14px; height: 14px; border-radius: 50%; border: 2px solid var(--surface-3); border-top-color: var(--accent); animation: rot .9s linear infinite; flex: none; }
.step-head { display: flex; align-items: baseline; gap: 10px; flex-wrap: wrap; }
.step-head h2 { font-size: 18px; font-weight: 800; }
.step-head h2:focus { outline: none; }
.pick h2.pick-lead, .busy h2.busy-title { font-size: 18px; font-weight: 800; }
.off-note { display: flex; gap: 8px; align-items: flex-start; font-size: 14px; color: var(--text-2); }
.off-note .icon { color: var(--muted); margin-top: 2px; flex: none; }
.frame .dialog.fixed-h { height: 780px; display: flex; flex-direction: column; }
.frame .dialog.fixed-h .dialog-body { flex: 1; min-height: 0; overflow-y: auto; }
.frame .dialog.fixed-h .dlg-top, .frame .dialog.fixed-h .dialog-foot { flex: none; }
.mini-search { display: grid; gap: 10px; }
.mini-res { display: flex; align-items: center; gap: 12px; padding: 8px; border-radius: 10px; border: 1px solid var(--border); }
.mini-res .cover { width: 72px; aspect-ratio: 16/9; border-radius: 6px; box-shadow: none; }
.mini-res .cover .cover-title { display: none; }
.mini-res b { display: block; font-size: 15px; } .mini-res small { font-size: 13px; color: var(--muted); }
.live-note { display: flex; gap: 8px; align-items: center; padding: 8px 12px; border-radius: 10px; background: var(--accent-soft); font-size: 14px; }
.live-note .icon { color: var(--accent-text); flex: none; }
.live-note button { margin-left: auto; }
/* Discard confirmation (stacked over the dialog) */
.stack-c { position: relative; }
.stack-c .scrim-c { position: absolute; inset: 0; background: rgb(5 7 12 / .5); border-radius: 16px; }
.stack-c .confirm { position: absolute; left: 50%; top: 50%; translate: -50% -50%; width: min(420px, calc(100% - 32px)); background: var(--surface); border: 1px solid var(--border); border-radius: 16px; box-shadow: var(--pop-shadow); overflow: hidden; z-index: 3; }
.confirm .dialog-body { gap: 8px; }
.confirm h2 { font-size: 18px; font-weight: 800; }
.confirm p { color: var(--text-2); font-size: 15px; }

/* Phone: full-screen dialog; header + tabs pinned at the top, the panel scrolls, buttons pinned at the bottom */
.phone .pdlg { position: absolute; inset: 0; display: flex; flex-direction: column; background: var(--surface); }
.phone .pdlg > .dialog, .phone .pdlg > .stack-c > .dialog { flex: 1; min-height: 0; display: flex; flex-direction: column; border-radius: 0; border: 0; box-shadow: none; max-width: 100%; min-height: 0; }
.phone .pdlg > .stack-c { flex: 1; min-height: 0; display: flex; flex-direction: column; }
.phone .pdlg .stack-c .scrim-c { border-radius: 0; z-index: 2; }
.phone .pdlg .dlg-top { padding-top: 44px; flex: none; background: var(--surface); }
.phone .pdlg .dialog-body { flex: 1; min-height: 0; overflow-y: auto; padding: 14px 16px 20px; align-content: start; }
.phone .pdlg .dialog-foot { position: static; flex: none; padding: 12px 16px 28px; }
.phone .pdlg .pinned { padding: 10px 16px 0; }
.phone .pdlg .pinned .banner { padding: 8px 12px; font-size: 14px; }
.phone .tabs.tx { padding: 0 6px; gap: 0; }
.phone .tabs.tx [role=tab] { flex: 1; justify-content: center; padding: 10px 6px; font-size: 14.5px; gap: 6px; }
.phone .tabs.tx [role=tab] > .icon { display: none; }
.phone .busy { padding-top: 40px; }
.trio { display: grid; grid-template-columns: repeat(3, 1fr); gap: 20px; align-items: start; }
.trio .frame { padding: 20px 14px; }
@media (max-width: 1100px) { .duo, .trio { grid-template-columns: 1fr; } }
@media (max-width: 760px) { .ph-sec { display: none; } .rows-head { display: none; } .row { grid-template-columns: 24px 44px minmax(0, 1fr); } .row .ps { grid-column: 2 / -1; display: grid; grid-template-columns: 1fr 1fr; gap: 8px; } .v-top { grid-template-columns: 1fr; } }
@media (prefers-reduced-motion: reduce) { .bar::after { animation: none; width: 100%; opacity: .5; } .spin, .tab-spin { animation-duration: 3s; } }
'''

TAB_CSS = '''.tabs.tx { overflow-x: auto; scrollbar-width: none; }
.tabs.tx [role=tab] { all: unset; box-sizing: border-box; display: inline-flex; align-items: center; gap: 8px; padding: 12px 14px; min-height: 48px; font-weight: 700; font-size: 15px; color: var(--muted); border-bottom: 3px solid transparent; margin-bottom: -1px; cursor: pointer; white-space: nowrap; }
.tabs.tx [role=tab]:hover { color: var(--text); }
.tabs.tx [role=tab][aria-selected=true] { color: var(--accent-text); border-bottom-color: var(--accent); }
.tabs.tx [role=tab]:focus-visible { outline: 2px solid var(--accent); outline-offset: -4px; border-radius: 6px; }
.tabs.tx [role=tab][aria-disabled=true] { opacity: .5; cursor: not-allowed; color: var(--muted); }
.tab-badge { display: inline-grid; place-items: center; min-width: 22px; height: 22px; padding: 0 7px; border-radius: 99px; background: var(--accent); color: var(--on-accent); font-size: 12.5px; font-weight: 800; font-variant-numeric: tabular-nums; }
.tab-spin { width: 14px; height: 14px; border-radius: 50%; border: 2px solid var(--surface-3); border-top-color: var(--accent); animation: rot .9s linear infinite; flex: none; }
.phone .tabs.tx { padding: 0 6px; gap: 0; }
.phone .tabs.tx [role=tab] { flex: 1; justify-content: center; padding: 10px 6px; font-size: 14.5px; gap: 6px; }
.phone .tabs.tx [role=tab] > .icon { display: none; }
@keyframes rot { to { transform: rotate(360deg); } }
'''

DEMO_JS = '''<script>
/* Mockup only: live "N of M selected" count, Select all / none, and the row highlight. */
function gcCount(list) {
  var boxes = list.querySelectorAll('.row > input[type=checkbox]'); var n = 0;
  boxes.forEach(function (b) { b.closest('.row').classList.toggle('on', b.checked); if (b.checked) n++; });
  n += +(list.getAttribute('data-hidden-on') || 0); var total = boxes.length + (+(list.getAttribute('data-hidden-rows') || 0));
  var dlg = list.closest('.dialog');
  dlg.querySelectorAll('[data-count]').forEach(function (c) { c.textContent = n + ' of ' + total + ' selected'; });
  dlg.querySelectorAll('[data-add]').forEach(function (b) { b.lastChild.textContent = n === 1 ? 'Add 1 game' : 'Add ' + n + ' games'; b.setAttribute('aria-disabled', n ? 'false' : 'true'); });
}
document.addEventListener('change', function (ev) { var l = ev.target.closest('.rows'); if (l) gcCount(l);
  if (ev.target.matches('[data-title]')) { var inp = ev.target.parentNode.querySelector('[data-typed]'); if (inp) inp.hidden = ev.target.value !== 'type'; } });
document.addEventListener('click', function (ev) {
  var b = ev.target.closest('[data-all]'); if (!b) return;
  var list = b.closest('.dialog').querySelector('.rows');
  list.querySelectorAll('.row > input[type=checkbox]').forEach(function (c) { c.checked = b.getAttribute('data-all') === 'all'; });
  gcCount(list);
});
</script>'''

SPINES = [(220, 14, 92), (4, 18, 96), (140, 12, 88), (32, 16, 94), (0, 15, 90), (18, 13, 97), (0, 20, 84), (210, 11, 93),
          (352, 14, 95), (100, 17, 88), (196, 12, 96), (356, 15, 91), (60, 10, 80), (270, 16, 94), (160, 13, 89), (30, 18, 97),
          (240, 12, 90), (330, 15, 86), (90, 14, 95), (200, 11, 92), (10, 17, 96), (280, 13, 88)]


def shelf(n=22, cls=""):
    sp = "".join(f'<span style="--h:{h};--w:{w}px;--ht:{ht}%"></span>' for h, w, ht in SPINES[:n])
    return f'<div class="shelf {cls}" aria-hidden="true">{sp}</div>'


def thumb_cover(hue=None, missing=False):
    if missing:
        return f'<div class="cover missing" aria-hidden="true">{icon("image")}</div>'
    return f'<div class="cover" style="--h:{hue}" aria-hidden="true"></div>'


def plat_select(value, rid, invalid=False, label="Platform"):
    opts = f'<option value=""{" selected" if not value else ""}>Choose…</option>'
    for g, ps in PLATFORM_GROUPS:
        opts += f'<optgroup label="{g}">' + "".join(f'<option{" selected" if p == value else ""}>{p}</option>' for p in ps) + "</optgroup>"
    inv = ' invalid' if invalid else ""
    aria = f' aria-invalid="true" aria-describedby="{rid}-perr"' if invalid else ""
    return f'<label class="sr-only" for="{rid}-p">{e(label)}</label><select class="select{inv}" id="{rid}-p"{aria}>{opts}</select>'


def status_select(rid, value="owned"):
    opts = "".join(f'<option{" selected" if s == value else ""}>{STATUS_LABEL[s]}</option>' for s in STATUSES)
    return f'<label class="sr-only" for="{rid}-s">Status</label><select class="select" id="{rid}-s">{opts}</select>'


def row(i, r, key, apply_all=None, show_missing_platform=True):
    """apply_all: value of "Platform for all" after Apply (overwrites every row, ADR-15 SPA rule)."""
    det, hint, pre, matches, dup = r
    rid = f"{key}-r{i}"
    on = ticked(r)
    first = matches[0] if matches else None
    name = first[0] if first else "this row"
    platform = apply_all or hint
    if matches:
        opts = "".join(f'<option{" selected" if j == 0 else ""}>{e(t)} ({y})</option>' for j, (t, y, _) in enumerate(matches))
        title = (f'<label class="sr-only" for="{rid}-t">Title</label><select class="select" id="{rid}-t" data-title>{opts}'
                 f'<option value="type">Type a title…</option></select>'
                 f'<input class="input" data-typed hidden aria-label="Type the title" placeholder="Type the title">')
        cov = thumb_cover(first[2])
    else:
        title = f'<label class="sr-only" for="{rid}-t">Title</label><input class="input" id="{rid}-t" placeholder="No match. Type the title">'
        cov = thumb_cover(missing=True)
    tags = []
    if dup:
        tags.append(f'<span class="mini dup">{icon("alert")}Already in your collection ({e(hint)})</span>')
    if matches and not pre:
        tags.append(f'<span class="mini">{icon("info")}Unsure match</span>')
    invalid = on and show_missing_platform and not platform
    if invalid:
        tags.append(f'<span class="mini err" id="{rid}-perr">{icon("alert")}Choose a platform</span>')
    tag_html = f'<div class="tagline">{"".join(tags)}</div>' if tags else ""
    p_hint = '<span class="p-hint">Read on the spine</span>' if hint and not apply_all else ""
    return f'''<li class="row{" on" if on else ""}">
  <input type="checkbox"{" checked" if on else ""} aria-label="Add {e(name)}" aria-describedby="{rid}-read">
  {cov}
  <div class="t-cell">{title}<span class="read" id="{rid}-read">Read: <q>{e(det)}</q></span>{tag_html}</div>
  <div class="ps"><div class="p-cell">{plat_select(platform, rid, invalid)}{p_hint}</div><div class="s-cell">{status_select(rid)}</div></div>
</li>'''


def validation(key, rows=None, limit=None, phone=False, apply_all=None, start=0, scrolled=False, fixed=False, scroll=None, tabs=None):
    """Check step inside the "From photo" tab. phone: the notice is pinned under the tab strip and the list scrolls.
    scroll: phone only, initial scroll position of the panel ("mid" or "end"), set by a tiny script."""
    rows = ROWS if rows is None else rows
    shown = rows[start:start + limit] if limit else rows
    items = "".join(row(i, r, key, apply_all) for i, r in enumerate(shown, start + 1))
    rest = len(rows) - start - len(shown)
    more = f'<li class="more-rows">… {rest} more rows (up to 60)</li>' if rest > 0 else ""
    end = '<li class="more-rows">End of the list · 20 rows</li>' if phone and not rest and len(rows) == 20 else ""
    hidden_on = sum(1 for r in rows if ticked(r)) - sum(1 for r in shown if ticked(r))
    n = sum(1 for r in rows if ticked(r))
    missing = sum(1 for r in rows if ticked(r) and not (r[1] or apply_all))
    need = (f'<span class="left need">{icon("alert", "icon-sm")}{missing} selected row needs a platform</span>' if missing and not phone else "")
    head = "" if phone else '<div class="rows-head" aria-hidden="true"><span>Title</span><span>Platform</span><span>Status</span></div>'
    all_opts = plat_select(apply_all, f"{key}-all", label="Platform for all rows")
    tools = "" if scrolled else f'''<div class="v-top">
      <div class="v-photo"><button type="button" aria-label="Your photo, open larger">{shelf()}</button><span>Your photo</span></div>
      <div class="v-tools">
        <p style="font-size:14px;color:var(--text-2)">{len(rows)} titles found. Unsure matches start unticked.</p>
        <div class="v-bar">
          <span class="v-count" data-count aria-live="polite">{n} of {len(rows)} selected</span>
          <span class="btn-group"><button class="btn btn-sm" type="button" data-all="all">Select all</button><button class="btn btn-sm" type="button" data-all="none">Select none</button></span>
          <div class="all-plat">{all_opts.replace('class="sr-only" for', 'for')}<button class="btn btn-sm" type="button">Apply to all</button></div>
        </div>
      </div>
    </div>'''
    body = f'''{"" if phone else NOTICE}{tools}
    <div>{head}<ul class="rows" aria-label="Suggested games" data-hidden-on="{hidden_on}" data-hidden-rows="{len(rows) - len(shown)}">{items}{more}{end}</ul></div>'''
    foot = f'{need}<button class="btn" type="button">Cancel</button><button class="btn btn-primary" type="button" data-add aria-disabled="false">{icon("plus", "icon-sm")}<span>Add {n} games</span></button>'
    html = shell(key, body, foot, step="Check the suggestions", wide=True, pinned=NOTICE if phone else "",
                 cls=" fixed-h" if fixed else "", **(tabs or {}))
    if scroll:
        html = html.replace('class="dialog-body"', f'class="dialog-body" data-scroll="{scroll}"', 1)
    return html


def upload(key, chosen=False, error=None, phone=False, tabs=None, rawg_off=False):
    err = ""
    if error:
        ic, t, p = error
        err = f'<div class="banner err" role="alert">{icon(ic)}<div><b>{t}</b><p>{p}</p></div></div>'
    if chosen:
        pick = f'''<div class="chosen">{shelf(16)}<div><h2 class="sr-only" id="{key}-s" tabindex="-1">Photo chosen</h2><p><b>IMG_4127.jpg</b></p><p>JPEG · 4.2 MiB</p>
      <label class="btn btn-sm" for="{key}-f" style="margin-top:8px">{icon("refresh", "icon-sm")}Choose another</label><input class="sr-only" id="{key}-f" type="file" accept="image/*"></div></div>'''
    else:
        cam = (f'<label class="btn btn-primary" for="{key}-cam">{icon("camera", "icon-sm")}Take a photo</label>'
               f'<input class="sr-only" id="{key}-cam" type="file" accept="image/*" capture="environment">') if phone else ""
        lib = "Choose from library" if phone else "Choose a photo"
        cls = "btn" if phone else "btn btn-primary"
        drop = "" if phone else '<p style="font-size:14px;color:var(--text-2)">or drop it here</p>'
        pick = f'''<div class="pick">{icon("camera", "big")}<h2 class="pick-lead" id="{key}-s" tabindex="-1">Photograph a shelf of game spines</h2>
      <div class="pick-actions">{cam}<label class="{cls}" for="{key}-f">{icon("image", "icon-sm")}{lib}</label><input class="sr-only" id="{key}-f" type="file" accept="image/*"></div>{drop}
      <p style="font-size:13px;color:var(--muted)">JPEG, PNG or WebP, up to 15 MiB</p></div>'''
    tips = f'''<ul class="tips" aria-label="Tips">
      <li>{icon("check", "icon-sm")}Spines upright, side by side. Box fronts are not supported.</li>
      <li>{icon("check", "icon-sm")}Good light, no glare. Fill the frame with the shelf.</li></ul>'''
    off = (f'<p class="off-note">{icon("cloud-off", "icon-sm")}<span>RAWG search is off on this server: titles are read but not matched, so you type or confirm each one, without a cover.</span></p>'
           if rawg_off else "")
    btn = (f'<button class="btn btn-primary" type="button">{icon("arrow-right", "icon-sm")}Analyse photo</button>' if chosen
           else f'<button class="btn btn-primary" type="button" aria-disabled="true" style="opacity:.55">{icon("arrow-right", "icon-sm")}Analyse photo</button>')
    body = f'''{err}{pick}{tips}{off}
    <p class="privacy">{icon("lock", "icon-sm")}Analysed on your NAS, the photo is not kept.</p>'''
    t = dict(tabs or {})
    if rawg_off:
        t.setdefault("rawg", False)
    return shell(key, body, f'<button class="btn" type="button">Cancel</button>{btn}', **t)


def analysing(key, busy429=False, tabs=None):
    if busy429:
        body = f'''<div class="banner warn" role="alert">{icon("clock")}<div><b>Another analysis is running</b><p>Only one photo can be analysed at a time on the NAS. Your photo is still selected.</p></div></div>
    <div class="chosen">{shelf(16)}<div><p><b>IMG_4127.jpg</b></p><p>JPEG · 4.2 MiB</p></div></div>'''
        foot = f'<button class="btn" type="button">Cancel</button><button class="btn btn-primary" type="button" aria-disabled="true" style="opacity:.55">{icon("refresh", "icon-sm")}Try again in 0:38</button>'
    else:
        body = f'''<div class="busy" role="status" aria-live="polite">{shelf(18)}
      <h2 class="busy-title" id="{key}-s" tabindex="-1">Reading the spines…</h2>
      <div class="bar" aria-hidden="true"></div>
      <p style="color:var(--text-2);font-size:15px">Then each title is matched with RAWG. This can take up to a minute on the NAS. You can switch tabs meanwhile: the analysis goes on.</p>
      <p class="elapsed">0:24 elapsed</p></div>'''
        foot = '<button class="btn" type="button">Cancel</button>'
    return shell(key, body, foot, **(tabs or {}))


ADDED = [("Bloodborne", "PS4", 220, "ok"), ("The Last of Us Part II", "PS4", 140, "ok"), ("Uncharted 4: A Thief's End", "PS4", 32, "ok"),
         ("Ghost of Tsushima", "PS4", 0, "ok"), ("Horizon Zero Dawn", "PS4", 18, "fail"), ("Gran Turismo 5", "PS3", 210, "ok"),
         ("Persona 5", "PS4", 352, "busy"), ("Death Stranding", "PS4", 196, "wait"), ("Marvel's Spider-Man", "PS4", 356, "wait")]


def adding(key, done=False):
    items = ""
    for t, p, h, st in ADDED:
        if done and st in ("busy", "wait"):
            st = "ok"
        mark = {"ok": f'<span class="ok">{icon("check")}</span><span class="sr-only">Added</span>',
                "fail": f'<span class="ko">{icon("alert")}</span><span class="sr-only">Failed</span>',
                "busy": '<span class="spin" aria-hidden="true"></span><span class="sr-only">Adding</span>',
                "wait": '<span aria-hidden="true" style="width:10px;height:10px;border-radius:50%;border:2px solid var(--border-strong);justify-self:center"></span><span class="sr-only">Waiting</span>'}[st]
        right = {"ok": '<span class="st">Added</span>', "busy": '<span class="st">Adding…</span>', "wait": '<span class="st">Waiting</span>',
                 "fail": f'<button class="btn btn-sm" type="button">{icon("refresh", "icon-sm")}Retry</button>'}[st]
        sub = "The server did not answer. Nothing was added." if st == "fail" else e(p)
        items += f'<li class="{"failed" if st == "fail" else ""}"><span style="display:grid">{mark}</span>{thumb_cover(h)}<span class="t">{e(t)}<small>{sub}</small></span>{right}</li>'
    if done:
        head = f'''<div class="summary" role="status">{icon("check")}<div><h3>8 games added to your collection</h3>
      <p style="color:var(--text-2);font-size:15px">1 game could not be added. Retry it, or add it from the “Search RAWG” tab.</p></div></div>'''
        foot = f'<button class="btn" type="button">Close</button><button class="btn btn-primary" type="button">{icon("library", "icon-sm")}View collection</button>'
    else:
        head = '<p class="v-count" role="status" aria-live="polite">Adding 7 of 9…</p><div class="bar" aria-hidden="true" style="max-width:none"></div>'
        foot = '<span class="left muted" style="font-size:14px;align-self:center">Games already added stay in your collection.</span><button class="btn" type="button">Stop</button>'
    body = f'{head}<ul class="add-list" aria-label="Games">{items}</ul>'
    # While adding: no close button and the other tabs are locked (aria-disabled), as decided with the CTO.
    return shell(key, body, foot, step="Done" if done else "Adding games", wide=True, close=done, locked=not done)


ERRORS = [
    ("413", "Photo too big", ("alert", "This photo is too big (18.6 MiB)", "The limit is 15 MiB. Crop it, or take it again at a lower resolution.")),
    ("415", "Wrong format", ("alert", "This file is not a supported image", "Use a JPEG, PNG or WebP photo. Phone photos (HEIC) are converted by the picker.")),
    ("503", "OCR service down", ("cloud-off", "Photo analysis is not available right now", "The analysis service on your NAS is not responding. You can still add games with the “Search RAWG” or “Manual entry” tab.")),
    ("504", "Timeout", ("clock", "The analysis took too long and was stopped", "It ran for more than 60 seconds. Try again, or use a photo with fewer games.")),
]


def empty_state(key, kind):
    if kind == "none":
        inner = f'''<div class="empty">{icon("image", "icon-lg")}<h2 class="step-like" id="{key}-s" tabindex="-1" style="font-size:18px">No game titles found</h2>
      <p>We could not read any title on this photo. Make sure the spines face the camera, upright, in good light without glare.</p></div>'''
        foot = f'<button class="btn" type="button">Cancel</button><button class="btn btn-primary" type="button">{icon("camera", "icon-sm")}Try another photo</button>'
        return shell(key, inner, foot)
    rows = [r for r in ROWS if not r[3]] + [("HORIZON ZERO DAWN", None, False, [], False)]
    items = "".join(row(i, r, key) for i, r in enumerate(rows, 1))
    inner = f'''<div class="banner warn" role="note">{icon("info")}<div><b>No match found on RAWG</b><p>Type the titles you recognise, or try another photo. Games without a match are added without a cover.</p></div></div>
      <ul class="rows" aria-label="Detected text">{items}</ul>'''
    foot = f'<button class="btn" type="button">Try another photo</button><button class="btn btn-primary" type="button" aria-disabled="true" style="opacity:.55">{icon("plus", "icon-sm")}Add 0 games</button>'
    return shell(key, inner, foot, step="Check the suggestions", wide=True)


# ------------------------------------------------------------------ ROM-104: leaving mid-flow
MINI_RES = [("Hollow Knight", "2017 · PC, Switch, PS4, Xbox One", 212), ("Hollow Knight: Silksong", "2025 · PC, Switch, Switch 2, PS5 +2", 2)]


def search_panel(key, ind=None, note=False, **tabs):
    """Simplified "Search RAWG" panel, to show the photo tab working in the background."""
    res = "".join(f'<div class="mini-res"><div class="cover" style="--h:{h}" aria-hidden="true"></div><div><b>{e(t)}</b><small>{m}</small></div></div>' for t, m, h in MINI_RES)
    live = ""
    if note:
        live = (f'<div class="live-note" role="status">{icon("camera", "icon-sm")}<span><b>Photo analysed:</b> {ind} suggestions to check.</span>'
                f'<button class="btn btn-sm" type="button">Check them</button></div>')
    body = f'''{live}<div class="mini-search"><div class="search" role="search" style="max-width:none">{icon("search")}<label class="sr-only" for="{key}-q">Search RAWG</label>
      <input class="input" id="{key}-q" type="search" value="hollow knight"></div>
      <p class="muted" style="font-size:14px">5 results from RAWG</p>{res}</div>'''
    tabs.setdefault("active", "rawg")
    return shell(key, body, '<button class="btn" type="button">Cancel</button>', ind=ind, **tabs)


def manual_panel(key, ind=None, **tabs):
    body = f'''<div class="field"><label for="{key}-t">Title <span class="req" aria-hidden="true">*</span></label><input class="input" id="{key}-t" value="Celeste Classic"></div>
    <div class="field"><label for="{key}-p">Platform <span class="req" aria-hidden="true">*</span></label><input class="input" id="{key}-p" value="PC"></div>
    <p class="muted" style="font-size:14px">… release date, genres, cover: unchanged</p>'''
    return shell(key, body, f'<button class="btn" type="button">Cancel</button><button class="btn btn-primary" type="button">{icon("plus", "icon-sm")}Add to collection</button>',
                 active="manual", ind=ind, **tabs)


def discard(key, n=None, phone=False):
    rows = ROWS_20 if phone else ROWS
    n = n or sum(1 for r in rows if ticked(r))
    under = validation(key, limit=None if phone else 3, phone=phone, rows=rows)
    conf = f'''<div class="scrim-c" aria-hidden="true"></div><div class="confirm" role="alertdialog" aria-modal="true" aria-labelledby="{key}-ch" aria-describedby="{key}-cd">
    <div class="dialog-body"><h2 id="{key}-ch">Discard {n} suggestions?</h2><p id="{key}-cd">They have not been added yet. The photo is not kept, so you would need to take it again.</p></div>
    <div class="dialog-foot"><button class="btn" type="button">Keep checking</button><button class="btn btn-danger" type="button">Discard</button></div></div>'''
    return f'<div class="stack-c">{under}{conf}</div>'


def bar_crop(theme="light", old=False):
    """Desktop top bar. ROM-104: the separate "Add from photo" button is gone, "Add game" opens the tabbed dialog."""
    photo = (f'<button class="btn" type="button" style="text-decoration:line-through;opacity:.6" tabindex="-1">{icon("camera")}Add from photo</button>'
             if old else "")
    return f'''<div class="bar-crop theme-{theme}"><header class="topbar">
  <div class="search" role="search">{icon("search")}<input class="input" type="search" placeholder="Search your games…" aria-label="Search games"><kbd aria-hidden="true">/</kbd></div>
  <span class="spacer"></span>{theme_btn()}<button class="icon-btn more-x" type="button" aria-label="More">{icon("more")}</button>
  {photo}<button class="btn btn-primary" type="button">{icon("plus")}Add game</button></header></div>'''


def framed(inner, theme=None):
    cls = f" theme-{theme}" if theme else ""
    return f'<div class="frame{cls}">{inner}</div>'


def duo(cap_l, l, cap_r, r):
    return f'<div class="duo"><div><div class="frame-cap">{cap_l}</div>{l}</div><div><div class="frame-cap">{cap_r}</div>{r}</div></div>'


def ph(caption, inner, theme="light", nav=None):
    """Phone: full-screen dialog (header + tabs pinned, panel scrolls, buttons pinned)."""
    return phone_frame(caption, f'<div class="pdlg">{inner}</div>', nav=nav, theme=theme)


SCROLL_JS = '''<script>
/* Mockup only: start some phone frames scrolled, to show a long list. */
window.addEventListener('load', function () {
  document.querySelectorAll('[data-scroll]').forEach(function (el) {
    var v = el.getAttribute('data-scroll');
    el.scrollTop = v === 'end' ? el.scrollHeight : v === 'mid' ? el.scrollHeight * 0.42 : +v;
  });
});
</script>'''


def photo_import():
    css = "<style>" + PHONE_CSS + CSS + "</style>" + DEMO_JS + SCROLL_JS
    err_states = "".join(
        f'<div class="state"><div class="state-cap">{code} · {name}</div>{framed(upload(f"e{code}", chosen=code != "415" and code != "413", error=err), theme="light" if i % 2 == 0 else "dark")}</div>'
        for i, (code, name, err) in enumerate(ERRORS))
    n20 = sum(1 for r in ROWS_20 if ticked(r))

    phones = "".join([
        ph("+ opens “Add a game” on “From photo”", upload("pu", phone=True), theme="light"),
        ph("Analysing (up to about a minute)", analysing("pa"), theme="dark"),
        ph(f"Check, 20 rows: top of the list ({n20} ticked)", validation("pv", rows=ROWS_20, phone=True), theme="light"),
        ph("Same list scrolled: tabs, notice and buttons stay", validation("pv2", rows=ROWS_20, phone=True, scroll="mid"), theme="dark"),
        ph("End of the list", validation("pv3", rows=ROWS_20, phone=True, scroll="end"), theme="light"),
        ph("Switched to “Search RAWG”: the photo tab waits with its count", search_panel("ps", 20, note=True), theme="dark"),
        ph(f"Close (×) with ticked rows: “Discard {n20} suggestions?”", discard("pdc", n20, phone=True), theme="light"),
        ph("Adding: other tabs and × are locked", adding("pd"), theme="dark"),
        ph("Error: OCR service down (503)", upload("pe", chosen=True, error=ERRORS[2][2]), theme="light"),
    ])

    main = f'''<div class="content" style="max-width:1320px;margin:0 auto;width:100%">
  <div class="page-head"><div><h1>Add games from a photo of spines: the “From photo” tab</h1>
    <p class="sub"><b>ROM-104 (for ROM-103, release 0.7.0):</b> “Add from photo” is no longer a separate dialog. It is the <b>first tab, opened by default</b>, of the existing “Add a game” dialog: <b>From photo</b> · Search RAWG · Manual entry. The flow inside the tab is unchanged from ADR-15 / 0.4.0 (photo → analysing → check → adding) and from 0.6.0 (“Search something else”, <code>rawg-link.html</code>). Which tab opens, and the case where photo import is off, are in <code>add-game.html</code>. Frames are forced light or dark; the page theme button switches the rest.</p></div></div>

  <section class="sec" aria-labelledby="s1"><div><h2 class="sec-h" id="s1">1 · Entry point</h2>
    <p class="sec-sub">The secondary “Add from photo” button is <b>removed</b> from the desktop top bar, and the phone's two-option sheet is removed too: <b>“Add game” and the + button open “Add a game” directly</b>, on the “From photo” tab when photo import is on. When it is off (<code>GET /api/import/status</code> → <code>enabled: false</code>) the bar and the dialog are exactly today's (see <code>add-game.html</code>, section 2).</p></div>
    {duo("Before (0.4.0 – 0.6.x) · light", bar_crop("light", old=True), "After · dark", bar_crop("dark"))}</section>

  <section class="sec" aria-labelledby="s2"><div><h2 class="sec-h" id="s2">2 · Upload (the tab as it opens)</h2>
    <p class="sec-sub">Title “Add a game”, then the tab strip, then the same upload step as before. “Analyse photo” is enabled once a photo is chosen. Each step keeps a heading inside the tab (here the “Photograph…” line, later “Check the suggestions”, “Adding games”, “Done”) so focus has a place to land.</p></div>
    {duo("Light · nothing chosen yet", framed(upload("u1"), "light"), "Dark · photo chosen", framed(upload("u2", chosen=True), "dark"))}
    <div><div class="frame-cap">Light · RAWG key missing on the server (photo import on): “Search RAWG” disabled as today, one line explains the photo result</div>{framed(upload("u3", rawg_off=True), "light")}</div></section>

  <section class="sec" aria-labelledby="s3"><div><h2 class="sec-h" id="s3">3 · Analysing</h2>
    <p class="sec-sub">Unchanged: indeterminate bar, elapsed time, “up to a minute”. Cancel aborts the request (the server stops the OCR call and keeps nothing) and goes back to the upload step. <b>New:</b> the user may switch to another tab meanwhile (section 6).</p></div>
    {duo("Light · analysing", framed(analysing("a1"), "light"), "Dark · another analysis is running (429)", framed(analysing("a2", busy429=True), "dark"))}</section>

  <section class="sec" aria-labelledby="s4"><div><h2 class="sec-h" id="s4">4 · Check the suggestions</h2>
    <p class="sec-sub">Same content as before, inside the tab. The list scrolls <b>inside the panel</b>: the title and tab strip stay at the top, “Cancel / Add N games” stays at the bottom (desktop frame below has a fixed height to show it). Sample: a PS4/PS3 shelf, {M} rows found, {N_SEL} ticked. Try it: tick rows, “Select all / none”, or pick “Type a title…” in a title list.</p></div>
    <div><div class="frame-cap">Light · desktop, panel scrolls, footer pinned</div>{framed(validation("v1", fixed=True), "light")}</div>
    <div><div class="frame-cap">Dark · desktop, after “Platform for all: PS4 → Apply to all” (first 6 rows)</div>{framed(validation("v2", limit=6, apply_all="PS4"), "dark")}</div>
    {duo("Light · nothing detected", framed(empty_state("n1", "none"), "light"), "Dark · nothing detected", framed(empty_state("n1d", "none"), "dark"))}
    <div><div class="frame-cap">Dark · nothing matched (also what users see without a RAWG key)</div>{framed(empty_state("n2", "nomatch"), "dark")}</div></section>

  <section class="sec" aria-labelledby="s5"><div><h2 class="sec-h" id="s5">5 · Adding</h2>
    <p class="sec-sub">Unchanged: one <code>POST /api/games</code> per ticked row, in list order, with Retry and Stop. <b>New:</b> while it runs, the two other tabs are <code>aria-disabled</code> and the × is hidden (Stop is the way out). On “Done” the tabs and × come back; “Close” closes the dialog.</p></div>
    {duo("Light · in progress, one failed, tabs locked", framed(adding("d1"), "light"), "Dark · summary, tabs available again", framed(adding("d2", done=True), "dark"))}</section>

  <section class="sec" aria-labelledby="s6"><div><h2 class="sec-h" id="s6">6 · Leaving mid-flow</h2>
    <p class="sec-sub"><b>Switching tab keeps everything</b> as long as the dialog is open: the analysis goes on, the results and the user's ticks and edits are kept. The “From photo” tab shows a small spinner while it analyses, then a count of suggestions to check; a polite status line in the open tab says it is ready, with “Check them”. <b>Nothing switches tab by itself.</b> <b>Closing the dialog</b> (×, Cancel, Esc, backdrop) during analysis aborts the request and discards everything, without a question. On the check step with ticked rows, it asks first: “Discard N suggestions?” (focus on “Keep checking”). With no ticked row it just closes. The photo is never stored, in any case.</p></div>
    <div class="trio"><div><div class="frame-cap">Light · on “Search RAWG” while the photo is analysed</div>{framed(search_panel("l1", "busy"), "light")}</div>
      <div><div class="frame-cap">Dark · on “Manual entry”, analysis done</div>{framed(manual_panel("l2", M), "dark")}</div>
      <div><div class="frame-cap">Light · ready note with “Check them”</div>{framed(search_panel("l3", M, note=True), "light")}</div></div>
    <div><div class="frame-cap">Dark · × (or Esc, Cancel, backdrop) on the check step with {N_SEL} ticked rows</div>{framed(discard("l4", N_SEL), "dark")}</div></section>

  <section class="sec" aria-labelledby="s7"><div><h2 class="sec-h" id="s7">7 · Errors</h2>
    <p class="sec-sub">All errors appear at the top of the upload step, so the user can try again without starting over. 413 and 415 clear the chosen file; 503 and 504 keep it. The 503 text now points to the other two tabs. A <code>401</code> follows the existing “session ended” flow (login.html).</p></div>
    <div class="states">{err_states}</div></section>

  <section class="sec ph-sec" aria-labelledby="s8"><div><h2 class="sec-h" id="s8">8 · Phone (390 px)</h2>
    <p class="sec-sub">Full-screen dialog. <b>Pinned at the top:</b> “Add a game”, ×, the tab strip (three equal tabs, text only, 48 px high) and, on the check step, the notice. <b>Pinned at the bottom:</b> Cancel / Add N games. Only the panel scrolls. The three frames in the middle show the <b>same 20-row list</b> at the top, in the middle and at the end (they are live: scroll them). About five rows are visible at a time.</p></div>
    <div class="phones">{phones}</div></section>
</div>'''

    body = main + spec(
        "“From photo” tab of “Add a game” (ADR-15 flow, ROM-104 placement)",
        ["<b>Entry:</b> no separate entry any more. “Add game” (desktop top bar), the + button (phone), the empty-collection button and the console sheet's “Add a game” open “Add a game” on <b>From photo</b> when photo import is on. Details and exceptions in <code>add-game.html</code>.",
         "<b>Tab strip:</b> From photo (camera) · Search RAWG (search) · Manual entry (edit). Phone: text only, three equal tabs.",
         "<b>Upload:</b> unchanged, plus a one-line note when the server has no RAWG key. Desktop: Choose a photo + drop. Phone: “Take a photo” (<code>capture=\"environment\"</code>) and “Choose from library”.",
         "<b>Analysing, Check, Adding, Errors, Empty:</b> unchanged content, now inside the tab, with an <code>h2</code> per step. While adding, the other tabs are disabled and × is hidden.",
         "<b>Tab indicator:</b> spinner while analysing, count badge when suggestions wait, only when another tab is open. Status note “Photo analysed: N suggestions to check” + “Check them” in the open tab."],
        ["<b>No API change.</b> Same calls as 0.6.0: <code>GET /api/import/status</code> (read when the app loads), <code>POST /api/import/photo</code>, <code>GET /api/metadata/search</code> (Search something else), <code>POST /api/games</code> per row.",
         "Abort on close: the same <code>AbortController</code> as today's Cancel; the server already stops the OCR call and keeps nothing.",
         "Duplicate check, client-side, as before (<code>rawgId</code> + platform against the loaded games)."],
        ["<b>Backend:</b> none.",
         "<b>Frontend (flag for estimate):</b> (1) <code>PhotoImport</code> becomes a panel inside <code>AddGame</code> (no own <code>Modal</code>); its state lives in <code>AddGame</code> (or a hook lifted there) so it survives tab switches and is dropped when the dialog unmounts; (2) <code>AddGame</code> gets <code>importEnabled</code> and a third tab, the tab set is fixed when the dialog opens; (3) the dialog width follows the panel as today (narrow for upload / analysing / manual, wide for check / adding / search); (4) remove the top-bar button, the <code>AddChoice</code> phone sheet and <code>photoOpen</code> in <code>App.tsx</code>; (5) tab indicator + status note; (6) the “Discard N suggestions?” confirmation (already exists for the check step, now with the count); (7) tests and docs.",
         "Revoke the photo object URL on add, cancel, close and when the dialog unmounts (unchanged rule)."],
        ("Accessibility", ["Tabs follow the ARIA tabs pattern: <code>role=\"tablist\"</code> labelled “How to add the game”, roving <code>tabindex</code>, Left / Right / Home / End move between tabs, a disabled tab is <code>aria-disabled</code> and skipped.",
                           "The tab indicator is not colour-only and not icon-only for screen readers: the tab's name becomes “From photo, analysing” or “From photo, 20 suggestions to check”. The ready note is a polite <code>role=\"status\"</code>; nothing steals focus.",
                           "Each step has an <code>h2</code> that receives focus on a step change (not on a tab change, where focus stays on the tab).",
                           "Discard confirmation: <code>role=\"alertdialog\"</code>, focus on “Keep checking”, Esc = Keep checking.",
                           "Text ≥ 13 px, tabs 48 px high on the phone and desktop, visible 2 px focus ring, contrast as in the rest of the app (inactive tab text uses <code>--muted</code>, ≥ 4.5:1 on the surface in both themes)."]))
    return doc("photo-import.html", "Add game: “From photo” tab (spines)", body, head_extra=css)
