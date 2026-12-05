"""Release 0.10.0, IGDB images (ADR-19, ROM-156; mockups ROM-158).

igdb-settings.html  Settings: the IGDB card under the RAWG one (credentials, status, attribution, batch entry point)
igdb-cover.html     Game sheet: "Choose cover (IGDB)" dialog, its states, replacing an uploaded cover
igdb-logos.html     Console logos: logo study (shapes x themes x backgrounds), cards and sheet with a logo,
                    "Choose logo (IGDB)" dialog
igdb-batch.html     Batch fill: scope -> find -> review -> apply -> summary, desktop and phone

Logos and covers are placeholders drawn for the mockups (no real artwork, no trademarked logo art)."""
from common import *  # noqa: F401,F403
from common import e
import pages_photo as P
import pages_rawg as RW
import pages_settings as S
from pages_login import MENU_CSS
from pages_version import VERSION_CSS
from pages_b import FB_BOARD_CSS

README_URL = "https://github.com/romlugas/games-collection#igdb-images"
SAVED_HINT = "q7tz"   # last 4 characters of a sample Client ID saved in the app (not a real ID)
ENV_HINT = "m3kd"     # last 4 characters of a sample Client ID from IGDB_CLIENT_ID (not a real ID)
SAMPLE_ID = "sampletextsampletext"   # well-formed filler behind the dots / in the ID field (not an ID)
COUNTS = (14, 8)      # games without a cover, consoles without a logo

# ------------------------------------------------------------------ placeholder logos
# (shape, ink) - shape: wide | square | badge; ink: dark | light | colour.  plate = the plate the frontend picks.
LOGO_INFO = {
    "PS5": ("wide", "dark", "Wide wordmark, dark ink"),
    "PS4": ("wide", "light", "Wide wordmark, white ink"),
    "Switch": ("square", "colour", "Square mark, red"),
    "Nintendo 3DS": ("badge", "colour", "2:1 badge, red"),
    "SNES": ("wide", "dark", "Wide wordmark, dark + colour dots"),
    "Game Boy Advance": ("wide", "colour", "Wide wordmark, indigo"),
}


def logo_svg(p, alt=False):
    """Inline SVG standing in for the transparent PNG from IGDB (object-fit: contain)."""
    f = 'font-family="system-ui,Segoe UI,Arial,sans-serif"'
    if p == "PS5":
        body = (f'<text x="284" y="118" text-anchor="middle" {f} font-size="112" font-weight="800" letter-spacing="26" fill="#111216">PS5</text>'
                '<rect x="104" y="136" width="360" height="10" rx="5" fill="#111216"/>')
        vb = "0 0 568 160"
    elif p == "PS4":
        body = (f'<text x="284" y="118" text-anchor="middle" {f} font-size="112" font-weight="800" letter-spacing="26" fill="#ffffff">PS4</text>'
                '<path d="M110 142h348" stroke="#ffffff" stroke-width="10" stroke-linecap="round"/>')
        vb = "0 0 568 160"
    elif p == "Switch":
        body = ('<path fill="none" stroke="#e4002b" stroke-width="28" stroke-linejoin="round" d="M160 30 273 95v130L160 290 47 225V95Z"/>'
                '<circle cx="160" cy="160" r="46" fill="#e4002b"/>')
        vb = "0 0 320 320"
    elif p == "Nintendo 3DS":
        ink = "#5b5f69" if alt else "#c8102e"
        body = (f'<rect x="14" y="20" width="372" height="160" rx="80" fill="none" stroke="{ink}" stroke-width="16"/>'
                f'<text x="200" y="132" text-anchor="middle" {f} font-size="96" font-weight="800" letter-spacing="4" fill="{ink}">3DS</text>')
        vb = "0 0 400 200"
    elif p == "SNES":
        dots = "".join(f'<circle cx="{40 + i * 46}" cy="80" r="18" fill="{c}"/>' for i, c in enumerate(("#5d4fc9", "#8f84e8", "#d63a3a", "#2f8f5b")))
        body = dots + f'<text x="372" y="112" text-anchor="middle" {f} font-size="92" font-weight="800" letter-spacing="6" fill="#33343c">SNES</text>'
        vb = "0 0 568 160"
    else:  # Game Boy Advance
        body = (f'<text x="284" y="112" text-anchor="middle" {f} font-size="104" font-weight="900" font-style="italic" letter-spacing="10" fill="#2d2a8f">GBA</text>'
                '<path d="M70 136c120-26 300-26 428 0" fill="none" stroke="#2d2a8f" stroke-width="9" stroke-linecap="round"/>')
        vb = "0 0 568 160"
    return f'<svg class="logo-img" viewBox="{vb}" aria-hidden="true">{body}</svg>'


def plate_for(p):
    return "dark" if LOGO_INFO[p][1] == "light" else "light"


def plate(p, tone=None, cls="", alt=False, strip=True):
    tone = tone or plate_for(p)
    s = f'<span class="plate-strip" style="--h:{console_hue(p)}"></span>' if strip else ""
    return f'<div class="plate {tone} {cls}" aria-hidden="true">{logo_svg(p, alt)}{s}</div>'


def logo_card(c, logo=True):
    """Console card (common.console_card) with the logo plate instead of the generated tile."""
    html = console_card(c)
    if logo and c["platform"] in LOGO_INFO:
        html = html.replace(console_tile(c), plate(c["platform"]), 1)
    return html


# ------------------------------------------------------------------ CSS
CSS = '''
[hidden] { display: none !important; }
.sec { display: grid; gap: 14px; }
.sec-h { font-size: 22px; font-weight: 800; display: flex; align-items: center; gap: 10px; }
.sec-h .num { display: inline-grid; place-items: center; width: 30px; height: 30px; border-radius: 50%; background: var(--accent-soft); color: var(--accent-text); font-size: 15px; }
.sec-sub { color: var(--text-2); margin-top: 2px; max-width: 92ch; }
.page-wrap { max-width: 1320px; margin: 0 auto; width: 100%; padding: 24px 28px 40px; display: grid; gap: 36px; }
.duo { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; align-items: start; }
.trio { display: grid; grid-template-columns: repeat(3, 1fr); gap: 20px; align-items: start; }
.frame-cap { margin-bottom: 8px; font-size: 13px; font-weight: 700; color: var(--muted); letter-spacing: .04em; text-transform: uppercase; }
.frame { border-radius: 16px; padding: 28px 20px; background: color-mix(in srgb, #05070c 55%, var(--bg)); }
.frame.flat { padding: 20px; background: var(--bg); border: 1px solid var(--border); }
.frame .dialog { max-width: 720px; }
.frame .dialog.wide { max-width: 1080px; }
.rec-box { display: grid; gap: 8px; padding: 16px 18px; border-radius: 12px; border: 2px solid var(--accent); background: var(--surface); }
.rec-box h3 { font-size: 17px; font-weight: 800; display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
.rec-box ul { margin: 0; padding-left: 20px; display: grid; gap: 4px; color: var(--text-2); }
.var-tag { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; font-weight: 800; letter-spacing: .06em; text-transform: uppercase; padding: 3px 10px; border-radius: 999px; background: var(--surface-3); color: var(--text-2); }
.var-tag.rec { background: var(--accent); color: var(--on-accent); }
.ph-note { font-size: 13px; color: var(--muted); }

/* ---- Logo plate (ADR-19: logo with object-fit: contain; the plate is ours) ---- */
.plate { position: relative; aspect-ratio: 16 / 10; border-radius: var(--cover-radius); overflow: hidden; display: grid; place-items: center; padding: 11% 15% 13%; }
.plate.light { background: #eef0f3; box-shadow: inset 0 0 0 1px rgb(16 20 30 / .10); }
.plate.dark { background: #1d2027; box-shadow: inset 0 0 0 1px rgb(255 255 255 / .12); }
.plate .logo-img { width: 100%; height: 100%; display: block; }
.plate-strip { position: absolute; left: 0; right: 0; bottom: 0; height: 4px; background: hsl(var(--h) 55% 46%); }
.plate.lg { padding: 12% 16% 14%; box-shadow: var(--pop-shadow); }
.plate.sm { padding: 10% 12%; border-radius: 6px; }
.ccard .plate { box-shadow: var(--cover-shadow); }
.ccard .plate.light { box-shadow: var(--cover-shadow), inset 0 0 0 1px rgb(16 20 30 / .10); }
.plate.raw { background: transparent; box-shadow: none; }
.plate.on-tile { background: radial-gradient(90% 120% at 85% 0%, hsl(var(--h) 70% 52% / .55), transparent 60%), linear-gradient(135deg, hsl(var(--h) 48% 30%), hsl(calc(var(--h) + 25) 42% 17%)); box-shadow: none; }
.plate.on-surface { background: var(--surface); box-shadow: inset 0 0 0 1px var(--border); }
.plate.check { background: repeating-conic-gradient(#c9cdd5 0 25%, #f2f3f6 0 50%) 0 0 / 16px 16px; }

/* Logo study table */
table.study { width: 100%; border-collapse: separate; border-spacing: 10px 8px; table-layout: fixed; }
table.study th { font-size: 12px; font-weight: 700; letter-spacing: .05em; text-transform: uppercase; color: var(--muted); text-align: left; vertical-align: bottom; padding: 0 2px; }
table.study th.rh { text-transform: none; letter-spacing: 0; font-size: 13.5px; color: var(--text); vertical-align: middle; width: 132px; }
table.study th.rh small { display: block; font-weight: 500; color: var(--muted); font-size: 12.5px; }
table.study td { vertical-align: top; padding: 0; }
table.study .plate { padding: 12% 14%; }
.verdict { display: flex; gap: 5px; align-items: center; margin-top: 5px; font-size: 12.5px; font-weight: 700; }
.verdict.ok { color: var(--success); } .verdict.ko { color: var(--danger); } .verdict.meh { color: var(--text-2); }
.verdict .icon { width: 14px; height: 14px; flex: none; }
.col-rec { color: var(--accent-text) !important; }

/* ---- Settings IGDB card ---- */
.set-card h3 { font-size: 16px; font-weight: 800; }
.set-sub { display: grid; gap: 10px; padding-top: 14px; border-top: 1px solid var(--border); }
.set-counts { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 8px 18px; font-size: 15px; }
.set-counts li { display: inline-flex; gap: 8px; align-items: center; }
.set-counts b { font-variant-numeric: tabular-nums; }
.set-counts .icon { color: var(--muted); }
.attrib { display: flex; gap: 6px; align-items: center; font-size: 13px; color: var(--muted); }
.attrib a { color: var(--text-2); }
.set-form .input.mono { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; letter-spacing: .02em; }
.form-error { display: flex; gap: 10px; align-items: flex-start; padding: 10px 12px; border-radius: var(--radius-sm); background: var(--danger-soft); border: 1px solid color-mix(in srgb, var(--danger) 50%, transparent); font-size: 14px; }
.form-error .icon { color: var(--danger); flex: none; margin-top: 2px; }
.form-error b { display: block; }
.form-error span span { color: var(--text-2); }
.dframe .settings { gap: 12px; }
.dframe.xtall { height: 1020px; } .dframe.xtall .sidebar { height: 1020px; }

/* ---- Cover picker ---- */
.ig { max-width: 760px; }
.ig .dialog-head { padding: 14px 20px; } .ig .dialog-head h2 { font-size: 18px; }
.ig .dialog-body { padding: 16px 20px; gap: 12px; }
.ig .dialog-foot { padding: 12px 20px; align-items: center; }
.ig .dialog-foot .sel-note { margin-right: auto; font-size: 14px; color: var(--text-2); }
.ig-form { display: grid; grid-template-columns: minmax(0, 1fr) 170px auto; gap: 8px; align-items: end; }
.ig-form .fld { display: grid; gap: 4px; }
.ig-form .fld > label { font-size: 13px; font-weight: 700; color: var(--text-2); }
.trio .ig-form { grid-template-columns: minmax(0, 1fr) auto; }
.trio .ig-form .fld.pl { grid-column: 1 / -1; grid-row: 2; }
.trio .ig-form > .btn { grid-column: 2; grid-row: 1; }
.trio .ig-form .btn .btn-text-wide { display: none; }
.trio .ccg { grid-template-columns: repeat(3, minmax(0, 1fr)); }
.ig-form .search .input { padding-right: 12px; }
.ig-form .select, .ig-form .input { min-height: 42px; }
.ig-note { display: flex; gap: 8px; align-items: flex-start; font-size: 14px; color: var(--text-2); }
.ig-note .icon { flex: none; margin-top: 2px; color: var(--muted); }
.ccg { display: grid; grid-template-columns: repeat(auto-fill, minmax(118px, 1fr)); gap: 14px 12px; max-height: 470px; overflow: auto; padding: 4px; margin: -4px; }
.cc { position: relative; display: grid; gap: 6px; align-content: start; padding: 6px; border-radius: 12px; border: 2px solid transparent; cursor: pointer; }
.cc:hover { background: var(--surface-2); }
.cc input { position: absolute; opacity: 0; width: 1px; height: 1px; }
.cc .cover { border-radius: 6px; box-shadow: var(--cover-shadow); }
.cc .cover .cover-title { font-size: 12px; left: 8px; right: 8px; bottom: 8px; }
.cc b { font-size: 13.5px; line-height: 1.3; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.cc small { font-size: 12.5px; color: var(--muted); line-height: 1.3; }
.cc:has(input:checked), .cc.is-sel { border-color: var(--accent); background: var(--accent-soft); }
.cc:has(input:focus-visible), .cc.is-focus { outline: 2px solid var(--accent); outline-offset: 2px; }
.cc .tick { position: absolute; top: 12px; right: 12px; display: none; place-items: center; width: 26px; height: 26px; border-radius: 50%; background: var(--accent); color: var(--on-accent); box-shadow: 0 0 0 2px var(--surface); }
.cc .tick .icon { width: 16px; height: 16px; }
.cc:has(input:checked) .tick, .cc.is-sel .tick { display: grid; }
.cc .plate { padding: 12% 14%; }
.ccg.logos { grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); }
.ccg-sk { display: grid; gap: 6px; padding: 6px; }
.ccg-sk i { display: block; border-radius: 6px; background: var(--surface-3); animation: rl-shimmer 1.4s linear infinite; }
.ccg-sk i:first-child { aspect-ratio: 264 / 374; } .ccg-sk i + i { height: 11px; } .ccg-sk i + i + i { width: 60%; }
.ccg-sk.lg i:first-child { aspect-ratio: 16 / 10; }
@keyframes rl-shimmer { 0%, 100% { opacity: 1; } 50% { opacity: .5; } }
:root[data-motion="reduced"] .ccg-sk i, :root[data-motion="off"] .ccg-sk i { animation: none; }
@media (prefers-reduced-motion: reduce) { .ccg-sk i { animation: none; } }
.cover.ig-cov { aspect-ratio: 264 / 374; }
.cover.upl { background: repeating-linear-gradient(135deg, hsl(var(--h) 30% 42%) 0 8px, hsl(var(--h) 30% 36%) 8px 16px); }
.swap { display: grid; grid-template-columns: 150px auto 150px; gap: 18px; align-items: center; justify-content: center; padding: 6px 0; }
.swap figure { margin: 0; display: grid; gap: 6px; text-align: center; font-size: 13px; color: var(--muted); font-weight: 600; }
.swap .arrow { color: var(--muted); }
.warn-line { display: flex; gap: 8px; align-items: flex-start; font-size: 15px; }
.warn-line .icon { color: var(--danger); flex: none; margin-top: 2px; }
.bg-toggle { display: flex; gap: 10px; align-items: center; font-size: 14px; color: var(--text-2); }
.bg-toggle .segmented button { min-height: 32px; padding: 4px 12px; font-size: 14px; }

/* Game sheet crop */
.gs { background: var(--surface); border: 1px solid var(--border); border-radius: 16px; overflow: hidden; }
.gs-hero { height: 84px; background: radial-gradient(80% 140% at 20% 0%, hsl(var(--h) 80% 55% / .55), transparent 60%), linear-gradient(120deg, hsl(var(--h) 55% 32%), hsl(calc(var(--h) + 40) 50% 18%)); }
.gs-hero.none { background: linear-gradient(120deg, var(--surface-3), var(--surface-2)); }
.gs-grid { display: grid; grid-template-columns: 200px minmax(0, 1fr); gap: 28px; padding: 0 28px 24px; margin-top: -56px; }
.gs-cover { display: grid; gap: 12px; align-content: start; }
.gs-cover .cover { box-shadow: var(--pop-shadow); }
.gs-actions { display: grid; gap: 8px; }
.gs-actions .btn { justify-content: flex-start; }
.gs-info { display: grid; gap: 12px; align-content: start; padding-top: 70px; }
.gs-info h3 { font-size: 26px; font-weight: 800; letter-spacing: -.01em; line-height: 1.2; }
.gs .meta { display: flex; flex-wrap: wrap; gap: 10px 32px; margin: 4px 0 0; padding-top: 12px; border-top: 1px solid var(--border); }
.gs .meta dt { font-size: 13px; color: var(--muted); } .gs .meta dd { margin: 0; font-weight: 600; font-size: 15px; }
.hl { position: relative; display: grid; }
.hl > .btn { justify-content: flex-start; width: 100%; }
.hl::after { content: ""; position: absolute; inset: -4px; border: 2px dashed var(--accent); border-radius: 12px; pointer-events: none; }
.cover.missing .in-btn { margin-top: 6px; font-size: 13px; min-height: 34px; padding: 4px 10px; }
.cover.missing .miss { display: grid; justify-items: center; gap: 6px; padding: 12px; text-align: center; }
.src { display: inline-flex; gap: 6px; align-items: center; }
.src .icon { width: 15px; height: 15px; color: var(--muted); }

/* ---- Console sheet crop ---- */
.cs { background: var(--surface); border: 1px solid var(--border); border-radius: 16px; overflow: hidden; }
.cs-hero { height: 110px; background: radial-gradient(80% 140% at 20% 0%, hsl(var(--h) 80% 55% / .5), transparent 60%), linear-gradient(120deg, hsl(var(--h) 50% 30%), hsl(calc(var(--h) + 30) 45% 16%)); }
.cs-grid { display: grid; grid-template-columns: 300px minmax(0, 1fr); gap: 28px; padding: 0 28px 26px; margin-top: -72px; }
.cs-side { display: grid; gap: 12px; align-content: start; }
.cs-side .ctile { box-shadow: var(--pop-shadow); }
.cs-actions { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.cs-actions .wide { grid-column: 1 / -1; justify-content: flex-start; }
.cs-info { display: grid; gap: 14px; align-content: start; padding-top: 84px; }
.cs-info h3 { font-size: 30px; font-weight: 800; letter-spacing: -.02em; line-height: 1.1; }
.cs-info h3 span { display: block; font-size: 18px; font-weight: 600; color: var(--text-2); letter-spacing: 0; margin-top: 4px; }
.cs .meta { display: flex; flex-wrap: wrap; gap: 10px 32px; margin: 0; padding-top: 12px; border-top: 1px solid var(--border); }
.cs .meta dt { font-size: 13px; color: var(--muted); } .cs .meta dd { margin: 0; font-weight: 600; font-size: 15px; }
.cgrid.six { grid-template-columns: repeat(3, minmax(0, 1fr)); }

/* ---- Batch fill ---- */
.bf-dlg .dialog-body { gap: 14px; }
.bf-steps { display: flex; flex-wrap: wrap; gap: 4px 6px; list-style: none; margin: 0; padding: 0 24px 12px; font-size: 13px; font-weight: 700; color: var(--muted); }
.bf-steps li { display: inline-flex; align-items: center; gap: 6px; }
.bf-steps li + li::before { content: ""; width: 18px; height: 2px; background: var(--border-strong); border-radius: 2px; margin-right: 2px; }
.bf-steps .n { display: inline-grid; place-items: center; width: 22px; height: 22px; border-radius: 50%; border: 2px solid var(--border-strong); font-size: 12px; }
.bf-steps [aria-current] { color: var(--accent-text); } .bf-steps [aria-current] .n { border-color: var(--accent); background: var(--accent); color: var(--on-accent); }
.bf-steps .done { color: var(--text-2); } .bf-steps .done .n { border-color: var(--success); color: var(--success); }
.scope { display: grid; gap: 10px; }
.scope-opt { display: grid; grid-template-columns: 22px 64px minmax(0, 1fr); gap: 14px; align-items: center; padding: 14px; border-radius: 12px; border: 1px solid var(--border); background: var(--surface); cursor: pointer; }
.scope-opt:has(input:checked) { border-color: var(--accent); background: color-mix(in srgb, var(--accent) 5%, var(--surface)); }
.scope-opt input { width: 20px; height: 20px; margin: 0; accent-color: var(--accent); }
.scope-opt b { font-size: 16px; display: block; } .scope-opt small { font-size: 14px; color: var(--text-2); }
.scope-opt .n { font-variant-numeric: tabular-nums; }
.scope-opt.off { opacity: .65; cursor: default; }
.scope-ic { display: grid; place-items: center; width: 64px; height: 48px; border-radius: 8px; background: var(--surface-2); color: var(--muted); }
.prog { display: grid; gap: 8px; }
.prog-top { display: flex; justify-content: space-between; gap: 12px; font-size: 15px; font-weight: 700; font-variant-numeric: tabular-nums; }
.prog-top span { font-weight: 500; color: var(--text-2); }
.pbar { height: 8px; border-radius: 99px; background: var(--surface-3); overflow: hidden; }
.pbar i { display: block; height: 100%; width: var(--p); border-radius: 99px; background: var(--accent); transition: width var(--dur-base, 200ms) var(--ease-out, ease-out); }
.tally { display: flex; flex-wrap: wrap; gap: 8px; list-style: none; margin: 0; padding: 0; }
.tally li { display: inline-flex; align-items: center; gap: 6px; padding: 4px 10px; border-radius: 999px; border: 1px solid var(--border); background: var(--surface); font-size: 14px; font-weight: 600; font-variant-numeric: tabular-nums; }
.tally .icon { width: 15px; height: 15px; }
.k-ok .icon, .k-ok > .icon { color: var(--success); }
.k-check .icon { color: #b06a00; }
.theme-dark .k-check .icon, :root[data-theme="dark"] .k-check .icon { color: #f5b54a; }
.k-none .icon { color: var(--muted); }
.k-fail .icon { color: var(--danger); }
.now-line { display: grid; grid-template-columns: 30px minmax(0, 1fr) auto; gap: 10px; align-items: center; font-size: 14px; color: var(--text-2); padding: 8px 10px; border-radius: 10px; background: var(--surface-2); }
.now-line .cover { width: 30px; border-radius: 3px; box-shadow: none; } .now-line .cover .cover-title { display: none; }
.spin { width: 18px; height: 18px; border-radius: 50%; border: 2.5px solid var(--surface-3); border-top-color: var(--accent); animation: rot .9s linear infinite; flex: none; }
@keyframes rot { to { transform: rotate(360deg); } }
:root[data-motion="off"] .spin { animation: none; }
.filt { display: flex; flex-wrap: wrap; gap: 6px; }
.filt .chip { min-height: 34px; }
.filt .chip .n { font-variant-numeric: tabular-nums; color: var(--muted); font-weight: 600; margin-left: 4px; }
.filt .chip[aria-pressed="true"] .n { color: var(--accent-text); }
.rv-group { display: grid; gap: 0; border: 1px solid var(--border); border-radius: 12px; overflow: hidden; background: var(--surface); }
.rv-group > h3 { display: flex; gap: 8px; align-items: center; padding: 10px 14px; font-size: 13px; font-weight: 800; letter-spacing: .05em; text-transform: uppercase; color: var(--muted); background: var(--surface-2); border-bottom: 1px solid var(--border); }
.rv { display: grid; grid-template-columns: 24px 120px minmax(0, 1fr); gap: 14px; align-items: start; padding: 12px 14px; border-bottom: 1px solid var(--border); border-left: 3px solid transparent; }
.rv:last-child { border-bottom: 0; }
.rv.on { border-left-color: var(--accent); background: color-mix(in srgb, var(--accent) 4%, var(--surface)); }
.rv > input[type=checkbox] { width: 20px; height: 20px; margin: 4px 0 0; accent-color: var(--accent); }
.rv > input[disabled] { opacity: .35; }
.rv .pair { display: grid; grid-template-columns: 44px 18px 52px; gap: 3px; align-items: center; }
.rv .pair .cover { box-shadow: none; border-radius: 4px; } .rv .pair .cover .cover-title { display: none; }
.rv .pair .cover.missing .icon { width: 16px; height: 16px; }
.rv .pair .ar { color: var(--muted); width: 16px; height: 16px; }
.rv .pair.logo { grid-template-columns: 1fr; }
.rv .pair.logo .plate { padding: 10% 12%; border-radius: 6px; }
.rv .pair .q { display: grid; place-items: center; aspect-ratio: 264 / 374; border-radius: 4px; border: 1px dashed var(--border-strong); color: var(--muted); }
.rv .pair.logo .q { aspect-ratio: 16 / 10; }
.rv-t { display: grid; gap: 4px; min-width: 0; }
.rv-t b { font-size: 15px; }
.rv-t .sub { font-size: 13.5px; color: var(--muted); }
.rv-tags { display: flex; flex-wrap: wrap; gap: 6px 12px; align-items: center; }
.mini { display: inline-flex; align-items: center; gap: 4px; padding: 1px 8px 1px 6px; border-radius: 99px; font-size: 12.5px; font-weight: 700; border: 1px solid var(--border-strong); color: var(--text-2); white-space: nowrap; }
.mini .icon { width: 14px; height: 14px; }
.mini.ok { border-color: color-mix(in srgb, var(--success) 60%, transparent); color: var(--success); }
.mini.check { border-color: color-mix(in srgb, #f5a623 70%, transparent); background: color-mix(in srgb, #f5a623 14%, var(--surface)); color: var(--text); }
.mini.fail { border-color: var(--danger); color: var(--danger); }
.mini.picked { border-color: color-mix(in srgb, var(--accent) 60%, transparent); background: var(--accent-soft); color: var(--accent-text); }
.alts { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 4px; }
.alt { position: relative; display: grid; grid-template-columns: 34px minmax(0, 1fr); gap: 8px; align-items: center; padding: 4px 10px 4px 4px; min-height: 52px; max-width: 230px; border-radius: 10px; border: 1px solid var(--border); background: var(--surface); cursor: pointer; font-size: 13px; line-height: 1.25; }
.alt input { position: absolute; opacity: 0; width: 1px; height: 1px; }
.alt .cover { width: 34px; border-radius: 3px; box-shadow: none; } .alt .cover .cover-title { display: none; }
.alt .plate { width: 64px; padding: 8% 10%; border-radius: 5px; }
.alt.lg { grid-template-columns: 64px minmax(0, 1fr); }
.alt b { display: block; font-size: 13px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .alt small { color: var(--muted); font-size: 12.5px; }
.alt:has(input:checked), .alt.is-sel { border-color: var(--accent); background: var(--accent-soft); box-shadow: inset 0 0 0 1px var(--accent); }
.alt:has(input:focus-visible), .alt.is-focus { outline: 2px solid var(--accent); outline-offset: 2px; }
.link-btn { all: unset; box-sizing: border-box; display: inline-flex; align-items: center; gap: 6px; min-height: 32px; padding: 4px 8px 4px 6px; margin-left: -6px; border-radius: 8px; font-size: 14px; font-weight: 700; color: var(--accent-text); cursor: pointer; white-space: nowrap; }
.link-btn:hover { background: var(--accent-soft); }
.link-btn:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
.link-btn .icon { width: 16px; height: 16px; }
.rv-more { padding: 10px 14px; font-size: 14px; color: var(--muted); }
.ap-list { list-style: none; margin: 0; padding: 0; display: grid; border: 1px solid var(--border); border-radius: 12px; overflow: hidden; background: var(--surface); }
.ap-list li { display: grid; grid-template-columns: 22px 40px minmax(0, 1fr) auto; gap: 12px; align-items: center; padding: 8px 12px; border-bottom: 1px solid var(--border); font-size: 15px; }
.ap-list li:last-child { border-bottom: 0; }
.ap-list .cover { width: 30px; border-radius: 3px; box-shadow: none; } .ap-list .cover .cover-title { display: none; }
.ap-list .plate { width: 40px; padding: 8% 10%; border-radius: 4px; }
.ap-list .st { font-size: 14px; color: var(--muted); display: inline-flex; gap: 6px; align-items: center; }
.ap-list .st.ok { color: var(--success); } .ap-list .st.ko { color: var(--danger); font-weight: 600; }
.ap-list li.failed { background: var(--danger-soft); }
.ap-list .t small { display: block; font-size: 13px; color: var(--muted); }
.ap-list li.failed .t small { color: var(--text-2); }
.sum-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; }
.sum-tile { display: grid; gap: 2px; padding: 12px 14px; border-radius: 12px; border: 1px solid var(--border); background: var(--surface); }
.sum-tile b { font-size: 26px; font-weight: 800; font-variant-numeric: tabular-nums; display: flex; gap: 8px; align-items: center; }
.sum-tile b .icon { width: 20px; height: 20px; }
.sum-tile span { font-size: 14px; color: var(--text-2); }
.summary-h { display: flex; gap: 12px; align-items: flex-start; }
.summary-h > .icon { width: 28px; height: 28px; color: var(--success); flex: none; }
.summary-h h3 { font-size: 19px; font-weight: 800; }
.summary-h p { color: var(--text-2); font-size: 15px; }
.banner.err { background: var(--danger-soft); border-color: color-mix(in srgb, var(--danger) 55%, transparent); }
.banner.err > .icon { color: var(--danger); }
.banner b { display: block; } .banner p { font-size: 14px; color: var(--text-2); margin-top: 2px; }
.empty { display: grid; justify-items: center; gap: 8px; text-align: center; padding: 18px 8px; }
.empty .icon-lg { color: var(--muted); }
.empty h3 { font-size: 18px; } .empty p { color: var(--text-2); font-size: 15px; max-width: 50ch; }
.stack-c { position: relative; }
.stack-c .scrim-c { position: absolute; inset: 0; background: rgb(5 7 12 / .5); border-radius: 16px; }
.stack-c .confirm { position: absolute; left: 50%; top: 50%; translate: -50% -50%; width: min(440px, calc(100% - 32px)); background: var(--surface); border: 1px solid var(--border); border-radius: 16px; box-shadow: var(--pop-shadow); overflow: hidden; z-index: 3; }
.confirm .dialog-body { gap: 8px; } .confirm h2 { font-size: 18px; font-weight: 800; } .confirm p { color: var(--text-2); font-size: 15px; }

/* ---- Phone ---- */
.phone .pdlg { position: absolute; inset: 0; display: flex; flex-direction: column; background: var(--surface); z-index: 50; }
.phone .pdlg > .dialog { flex: 1; min-height: 0; display: flex; flex-direction: column; border-radius: 0; border: 0; box-shadow: none; max-width: 100%; }
.phone .pdlg .dialog-head { padding: 52px 16px 10px; }
.phone .pdlg .dialog-head h2 { font-size: 18px; }
.phone .pdlg .bf-steps { padding: 0 16px 10px; font-size: 12px; }
.phone .pdlg .bf-steps .lbl { display: none; } .phone .pdlg .bf-steps [aria-current] .lbl { display: inline; }
.phone .pdlg .dialog-body { flex: 1; min-height: 0; overflow-y: auto; padding: 12px 14px 18px; align-content: start; }
.phone .pdlg .dialog-foot { flex: none; padding: 12px 16px 28px; }
.phone .pdlg .dialog-foot .btn { flex: 1; justify-content: center; min-height: 48px; }
.phone .rv { grid-template-columns: 24px 86px minmax(0, 1fr); gap: 10px; padding: 12px 10px; }
.phone .rv .pair { grid-template-columns: 30px 14px 38px; gap: 2px; }
.phone .rv .pair.logo { grid-template-columns: 1fr; }
.phone .rv .alts { grid-column: 2 / -1; }
.phone .alts { display: grid; grid-template-columns: 1fr; }
.phone .alt { max-width: none; min-height: 56px; }
.phone .sum-grid { grid-template-columns: 1fr 1fr; }
.phone .scope-opt { grid-template-columns: 22px minmax(0, 1fr); }
.phone .scope-opt .scope-ic { display: none; }
.phone .filt { flex-wrap: nowrap; overflow-x: auto; scrollbar-width: none; margin: 0 -14px; padding: 0 14px; }
.phone .filt .chip { white-space: nowrap; min-height: 40px; }
.phone .ap-list li { grid-template-columns: 22px 34px minmax(0, 1fr); }
.phone .ap-list li .st { grid-column: 3; }
.phone .ccg { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px 8px; max-height: none; }
.phone .ccg.logos { grid-template-columns: 1fr 1fr; }
.phone .cc { padding: 4px; }
.phone .ig-form { grid-template-columns: minmax(0, 1fr) 48px; }
.phone .ig-form .fld.pl { grid-column: 1 / -1; grid-row: 2; }
.phone .ig-form .btn { min-height: 44px; padding: 0; justify-content: center; }
.phone .ig-form .btn .btn-text-wide { display: none; }
.phone .psheet .ph-foot.sel { grid-template-columns: 1fr 1.4fr; }
.phone .swap { grid-template-columns: 110px auto 110px; gap: 10px; }
.phone .m-detail .head .cover.missing { box-shadow: var(--pop-shadow); }
.phone .m-console { display: grid; gap: 14px; padding: 52px 16px 24px; }
.phone .m-console .plate, .phone .m-console .ctile { box-shadow: var(--pop-shadow); }
.phone .m-console h1 { font-size: 24px; font-weight: 800; line-height: 1.15; }
.phone .m-console h1 span { display: block; font-size: 16px; font-weight: 600; color: var(--text-2); }
.phone .m-console .actions { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.phone .m-console .actions .btn { min-height: 46px; justify-content: center; }
.phone .m-console .actions .wide { grid-column: 1 / -1; }
.phone .cgrid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 18px 12px; }
.phone .cgrid .ctile-name { font-size: 20px; } .phone .cgrid .ctile { padding: 8px 10px; } .phone .cgrid .ctile-ico { width: 24px; height: 24px; top: 8px; right: 8px; }
.phone .toast-s { position: absolute; left: 50%; translate: -50% 0; bottom: 104px; z-index: 60; white-space: nowrap; font-size: 14px; }
.toast-s { display: inline-flex; align-items: center; gap: 12px; padding: 8px 18px; min-height: 48px; background: var(--text); color: var(--bg); border-radius: 999px; box-shadow: var(--pop-shadow); font-size: 15px; font-weight: 600; }
.toast-s .icon { color: var(--bg); }

@media (max-width: 1100px) { .duo, .trio { grid-template-columns: 1fr; } .cgrid.six { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (max-width: 760px) { .gs-grid, .cs-grid { grid-template-columns: 1fr; margin-top: -40px; } .gs-info, .cs-info { padding-top: 0; } .ig-form { grid-template-columns: 1fr; } .rv { grid-template-columns: 24px 86px minmax(0, 1fr); } .sum-grid { grid-template-columns: 1fr 1fr; } .page-wrap { padding: 16px 14px 32px; } table.study { border-spacing: 4px; } }
'''


# ------------------------------------------------------------------ small helpers
def framed(inner, theme=None, flat=False):
    cls = f" theme-{theme}" if theme else ""
    return f'<div class="frame{" flat" if flat else ""}{cls}">{inner}</div>'


def cap(c, inner):
    return f'<div><div class="frame-cap">{c}</div>{inner}</div>'


def section(num, sid, title, sub, body):
    return (f'<section class="sec" aria-labelledby="{sid}"><div><h2 class="sec-h" id="{sid}"><span class="num">{num}</span>{title}</h2>'
            f'<p class="sec-sub">{sub}</p></div>{body}</section>')


def ph(caption, inner, theme="light"):
    return phone_frame(caption, inner, nav=None, fab=False, theme=theme)


def toast(text):
    return f'<div class="toast-s" role="status">{icon("check")}{e(text)}</div>'


def cov(hue, title="", cls="ig-cov"):
    t = f'<span class="cover-title">{e(title)}</span>' if title else ""
    return f'<div class="cover {cls}" style="--h:{hue}" aria-hidden="true">{t}</div>'


def missing_cov(cls="ig-cov"):
    return f'<div class="cover missing {cls}" aria-hidden="true">{icon("image")}</div>'


PLATFORM_OPTS = ["PS1", "PS2", "PS3", "PS4", "PS5", "NES", "SNES", "Nintendo 64", "GameCube", "Wii", "Wii U", "Switch", "Switch 2",
                 "PSP", "PS Vita", "Game Boy", "Game Boy Color", "Game Boy Advance", "Nintendo DS", "Nintendo 3DS", "Steam"]


def plat_select(fid, value):
    opts = '<option value="">Any platform</option>' + "".join(
        f'<option{" selected" if p == value else ""}>{p}</option>' for p in PLATFORM_OPTS)
    if value and value not in PLATFORM_OPTS:
        opts += f'<option selected>{e(value)} (no IGDB platform)</option>'
    return f'<select class="select" id="{fid}">{opts}</select>'


def steps(cur, done=()):
    names = ["Choose", "Find", "Review", "Save", "Summary"]
    out = ""
    for i, n in enumerate(names, 1):
        a = ' aria-current="step"' if i == cur else ""
        c = ' class="done"' if i < cur else ""
        mark = icon("check", "icon-sm") if i < cur else str(i)
        out += f'<li{a}{c}><span class="n" aria-hidden="true">{mark}</span><span class="lbl">{n}</span></li>'
    return f'<ol class="bf-steps" aria-label="Steps">{out}</ol>'


# ================================================================== 1 · Settings
def igdb_status(source, hint):
    end = f", Client ID ends with <b>{hint}</b>" if hint else ""
    if source == "saved":
        return f"Saved in the app{end}."
    if source == "env":
        return f"From IGDB_CLIENT_ID and IGDB_CLIENT_SECRET{end}."
    return "Not configured. IGDB images are off: covers come from RAWG or your uploads, consoles keep their generated tiles."


def igdb_card(uid, source="none", hint=None, st="idle", typed_id="", typed_secret="", shown=False, focus=None,
              err_id=None, err_secret=None, form_err=None, counts=COUNTS, live=False):
    """st: idle | saving. form_err: (title, text) after Twitch's answer (400 / 502 / 429)."""
    configured = source != "none"
    saved = source == "saved"
    saving = st == "saving"
    ro = " readonly" if saving else ""

    def fld(key, label, value, err, pw):
        fid = f"ig-{key}-{uid}"
        desc = f"ig-{key}-err-{uid} ig-hint-{uid}" if err else f"ig-hint-{uid}"
        inv = ' aria-invalid="true"' if err else ""
        fc = " is-focus" if focus == key else ""
        val = f' value="{e(value)}"' if value else ""
        typ = "text" if (not pw or shown) else "password"
        eye = (f'<button type="button" class="icon-btn" aria-label="Show secret" aria-pressed="{"true" if shown else "false"}" aria-controls="{fid}" data-pw-toggle>{icon("eye-off" if shown else "eye")}</button>'
               if pw else "")
        er = f'<p class="field-error" id="ig-{key}-err-{uid}" role="alert">{icon("alert")}<span>{e(err)}</span></p>' if err else ""
        lab = f"New {label}" if configured else label
        return (f'<div class="field"><label for="{fid}">{lab}</label><div class="set-key">'
                f'<input class="input mono{fc}" id="{fid}" type="{typ}"{val}{ro}{inv} autocomplete="{"new-password" if pw else "off"}" autocapitalize="none" spellcheck="false" maxlength="64" aria-describedby="{desc}"{" data-ig-" + key if live else ""}>{eye}</div>{er}</div>')

    fe = ""
    if form_err:
        fe = f'<div class="form-error" role="alert">{icon("alert")}<span><b>{form_err[0]}</b><span>{form_err[1]}</span></span></div>'
    btn = (f'<button type="submit" class="btn btn-primary" aria-disabled="true"><span class="spinner-sm" aria-hidden="true"></span>Checking…</button>' if saving
           else '<button type="submit" class="btn btn-primary">Save</button>')
    remove = ""
    note = ""
    if saved or live:
        remove = (f'<button type="button" class="btn btn-danger-outline"{" aria-disabled=\"true\"" if saving else ""} aria-describedby="ig-note-{uid}" data-ig-remove'
                  f'{"" if saved else " hidden"}>Remove saved credentials</button>')
        note = (f'<p class="set-note" id="ig-note-{uid}"{"" if saved else " hidden"} data-ig-note>Removing them falls back to IGDB_CLIENT_ID and IGDB_CLIENT_SECRET, if the server has both.</p>')
    g, c = counts
    if g or c:
        batch = (f'<ul class="set-counts"><li>{icon("library", "icon-sm")}<span><b>{g}</b> games without a cover</span></li>'
                 f'<li>{icon("console", "icon-sm")}<span><b>{c}</b> consoles without a logo</span></li></ul>'
                 f'<div class="set-actions"><a class="btn" href="igdb-batch.html">{icon("sparkles", "icon-sm")}Find missing images…</a></div>')
    else:
        batch = f'<p class="ig-note">{icon("check", "icon-sm")}<span>Every game has a cover and every console has a logo.</span></p>'
    sub = (f'<div class="set-sub"{"" if configured else " hidden"} data-ig-batch><h3>Fill missing images</h3>'
           f'<p class="set-text">Looks for a cover for each game without one and a logo for each console without one. You check every match before anything is saved. Covers you uploaded are never touched.</p>{batch}</div>')
    return f'''<section class="set-card" aria-labelledby="set-igdb-{uid}"{" data-igdb-live" if live else ""}>
  <h2 id="set-igdb-{uid}" tabindex="-1">IGDB images</h2>
  <p class="set-text">Game covers and console logos from IGDB, the game database run by Twitch. RAWG still provides search and game details. You need a free Twitch application: <a href="{README_URL}" target="_blank" rel="noopener noreferrer">how to get a Client ID and Secret<span class="sr-only"> (opens in a new tab)</span></a>.</p>
  <p class="set-status" role="status" data-ig-status>{igdb_status(source, hint)}</p>
  <form class="set-form" novalidate>
    {fld("id", "Client ID", typed_id, err_id, False)}
    {fld("secret", "Client Secret", typed_secret, err_secret, True)}
    <p class="hint" id="ig-hint-{uid}">Both are checked with Twitch, then stored on your server for all devices. The secret is never shown again.</p>
    {fe}
    <p class="set-pending" role="status" data-ig-pending>{"Checking with Twitch. This can take a few seconds…" if saving else ""}</p>
    <div class="set-actions">{btn}{remove}</div>
    {note}
  </form>
  {sub}
  <p class="attrib">{icon("image", "icon-sm")}<span>Images from <a href="https://www.igdb.com" target="_blank" rel="noopener noreferrer">IGDB.com<span class="sr-only"> (opens in a new tab)</span></a></span></p>
</section>'''


def confirm_remove_igdb(uid, hidden=False, focus=True):
    f = " is-focus" if focus else ""
    return f'''<div class="cd-backdrop"{" hidden" if hidden else ""} data-ig-confirm><div class="cd" role="alertdialog" aria-modal="true" aria-labelledby="icd-h-{uid}" aria-describedby="icd-d-{uid}">
  <h2 id="icd-h-{uid}">Remove the saved IGDB credentials?</h2>
  <p id="icd-d-{uid}">The server falls back to IGDB_CLIENT_ID and IGDB_CLIENT_SECRET. Without them IGDB images are off. Covers and logos you already have stay.</p>
  <div class="form-actions"><button type="button" class="btn{f}" data-cancel>Cancel</button><button type="button" class="btn btn-danger" data-confirm-remove>Remove</button></div>
</div></div>'''


def settings_scrolled(uid, rawg_source="env", **kw):
    """Desktop frames: the page scrolled down to the IGDB card (Appearance and RAWG are above it)."""
    return (f'<p class="set-note" style="margin:-4px 0 2px">↑ Appearance and RAWG API key are above (scrolled)</p>'
            f'<div class="settings">{igdb_card(uid, **kw)}</div>')


IGDB_JS = '''<script>
/* IGDB card demo: fakes Twitch's answers. Nothing is sent anywhere. Fill both fields with 20 to 64 letters or
   digits to save; "sample-text" shows the format error; an ID starting with 0000 is "rejected by Twitch";
   one starting with 9999 shows "Twitch cannot be reached". */
document.addEventListener('DOMContentLoaded', function () {
  var card = document.querySelector('[data-igdb-live]'); if (!card) return;
  var form = card.querySelector('form'), id = card.querySelector('[data-ig-id]'), sec = card.querySelector('[data-ig-secret]');
  var status = card.querySelector('[data-ig-status]'), pending = card.querySelector('[data-ig-pending]'), save = form.querySelector('button[type=submit]');
  var remove = card.querySelector('[data-ig-remove]'), note = card.querySelector('[data-ig-note]'), batch = card.querySelector('[data-ig-batch]'), heading = card.querySelector('h2');
  var confirm = document.querySelector('[data-ig-confirm]'), busy = false, RX = /^[A-Za-z0-9]{20,64}$/;
  function clear() { card.querySelectorAll('.field-error, .form-error').forEach(function (n) { n.remove(); }); [id, sec].forEach(function (i) { i.removeAttribute('aria-invalid'); }); }
  function fieldErr(input, msg) {
    var p = document.createElement('p'); p.className = 'field-error'; p.setAttribute('role', 'alert');
    p.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#i-alert"/></svg><span></span>'; p.querySelector('span').textContent = msg;
    input.closest('.set-key').after(p); input.setAttribute('aria-invalid', 'true');
  }
  function formErr(t, d) {
    var p = document.createElement('div'); p.className = 'form-error'; p.setAttribute('role', 'alert');
    p.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#i-alert"/></svg><span><b></b><span></span></span>';
    p.querySelector('b').textContent = t; p.querySelector('span span').textContent = d; pending.before(p);
  }
  function setSource(src, hint) {
    status.innerHTML = src === 'saved' ? 'Saved in the app, Client ID ends with <b>' + hint + '</b>.' : 'Not configured. IGDB images are off: covers come from RAWG or your uploads, consoles keep their generated tiles.';
    var on = src === 'saved'; remove.hidden = !on; note.hidden = !on; batch.hidden = !on;
    card.querySelectorAll('.field > label').forEach(function (l, i) { l.textContent = (on ? 'New ' : '') + (i ? 'Client Secret' : 'Client ID'); });
  }
  [id, sec].forEach(function (i) { i.addEventListener('input', clear); });
  form.addEventListener('submit', function (ev) {
    ev.preventDefault(); if (busy) return; clear();
    var a = id.value.trim(), b = sec.value.trim(), bad = false;
    if (!a) { fieldErr(id, 'Paste the Client ID first.'); bad = true; } else if (!RX.test(a)) { fieldErr(id, 'That does not look like a Client ID (20 to 64 letters or digits).'); bad = true; }
    if (!b) { fieldErr(sec, 'Paste the Client Secret first.'); bad = true; } else if (!RX.test(b)) { fieldErr(sec, 'That does not look like a Client Secret (20 to 64 letters or digits).'); bad = true; }
    if (bad) { (id.getAttribute('aria-invalid') ? id : sec).focus(); return; }
    busy = true; id.readOnly = sec.readOnly = true; save.setAttribute('aria-disabled', 'true');
    save.innerHTML = '<span class="spinner-sm" aria-hidden="true"></span>Checking…'; pending.textContent = 'Checking with Twitch. This can take a few seconds…';
    setTimeout(function () {
      busy = false; id.readOnly = sec.readOnly = false; save.removeAttribute('aria-disabled'); save.textContent = 'Save'; pending.textContent = '';
      if (/^0000/.test(a)) { formErr('Twitch rejected this Client ID and Secret.', ' Check both values, and that the Twitch application is of type “Confidential”. Nothing was saved.'); id.focus(); return; }
      if (/^9999/.test(a)) { formErr('Can’t reach Twitch to check them.', ' Nothing was saved. Try again in a moment.'); save.focus(); return; }
      setSource('saved', a.slice(-4)); id.value = ''; sec.value = ''; sec.type = 'password';
      if (window.gcToast) window.gcToast('IGDB credentials saved');
    }, 1400);
  });
  remove.addEventListener('click', function () { if (busy) return; confirm.hidden = false; confirm.querySelector('[data-cancel]').focus(); });
  function closeC(back) { confirm.hidden = true; if (back) remove.focus(); }
  confirm.addEventListener('keydown', function (ev) { if (ev.key === 'Escape') closeC(true); });
  confirm.querySelector('[data-cancel]').addEventListener('click', function () { closeC(true); });
  confirm.querySelector('[data-confirm-remove]').addEventListener('click', function () { closeC(false); setSource('none'); heading.focus(); if (window.gcToast) window.gcToast('Saved IGDB credentials removed'); });
  card.querySelectorAll('[data-pw-toggle]').forEach(function (t) {
    t.addEventListener('click', function () { var on = t.getAttribute('aria-pressed') !== 'true'; t.setAttribute('aria-pressed', on); sec.type = on ? 'text' : 'password'; t.querySelector('use').setAttribute('href', on ? '#i-eye-off' : '#i-eye'); });
  });
});
</script>'''


def igdb_settings():
    css = (FB_BOARD_CSS + "<style>" + PHONE_CSS + MENU_CSS + VERSION_CSS + S.SHELL_CSS + S.SETTINGS_CSS + S.BOARD_CSS + CSS + "</style>"
           + S.MOCK_TOOLS_JS + S.ADD_JS + S.SETTINGS_JS + IGDB_JS)
    tools = S.mock_tools('<span class="note">The IGDB card works: fill both fields with 20+ letters or digits to save; “sample-text” shows the format error; an ID starting with 0000 is rejected by Twitch, 9999 means Twitch cannot be reached. Nothing is sent anywhere.</span>')
    main = (f'<div class="page-head"><div><h1>Settings</h1></div></div><div class="settings">{S.appearance_card("lv", live=True)}'
            f'{S.rawg_card("lv", source="env", hint=S.ENV_HINT)}{igdb_card("lv", live=True)}</div>')
    live = S.live_app("settings", [("settings", main)]) + confirm_remove_igdb("lv", hidden=True, focus=False)

    def d(caption, theme, uid, overlay="", **kw):
        return S.dframe(caption, theme, "settings", settings_scrolled(uid, **kw), S.add_fab(uid) + overlay, tall=True, uid=uid).replace('class="dframe tall"', 'class="dframe xtall"', 1)

    board = f"""<div class="board">
<header><h2>States board: desktop 1280 px, light and dark (page scrolled to the IGDB card)</h2>
<p>Pictures of each state (not clickable). The live page above has the whole Settings screen: <b>Appearance</b>, <b>RAWG API key</b>, then the new <b>IGDB images</b> card. It reuses the RAWG card's parts: status line, write-only fields with the eye button, Checking…, Remove with a confirmation.</p></header>
{S.state("1 · Not configured", "Status: IGDB images are off and what that means. Two fields, <b>Client ID</b> (plain text: it is not a secret, and seeing it helps to paste it right) and <b>Client Secret</b> (password field, eye button). The link opens the README steps (Twitch account with 2FA, application of type Confidential). “Images from IGDB.com” is always at the bottom of the card. <b>No batch block</b> while IGDB is off, like every other IGDB action.",
       [d("Not configured", "light", "a1"), d("Not configured, keyboard focus on Client ID", "dark", "a2", focus="id")])}
{S.state("2 · Saved in the app, and from the environment", "Status gives the source and the <b>last 4 characters of the Client ID</b> (never of the secret). Fields are then labelled “New Client ID / New Client Secret”. Saved: “Remove saved credentials” and its note. From env: no Remove (the app cannot change env variables). In both, the <b>Fill missing images</b> block shows the counts and opens the batch screen.",
       [d("Saved, just after Save: toast", "light", "b1", source="saved", hint=SAVED_HINT, overlay=S.toasts("IGDB credentials saved")),
        d("From IGDB_CLIENT_ID + IGDB_CLIENT_SECRET", "dark", "b2", source="env", hint=ENV_HINT)])}
{S.state("3 · Checking with Twitch, and Twitch says no", "Save asks Twitch for a token first: “Checking…” with a spinner (focusable, <code>aria-disabled</code>), both fields read-only, a status line. A <b>400</b> from our API shows one message for the pair, above the buttons, because Twitch does not say which value is wrong. Focus goes to Client ID. Nothing is saved.",
       [d("Checking", "light", "c1", typed_id=SAMPLE_ID, typed_secret=SAMPLE_ID, st="saving"),
        d("Rejected by Twitch (400)", "dark", "c2", typed_id=SAMPLE_ID, typed_secret=SAMPLE_ID, focus="id",
          form_err=("Twitch rejected this Client ID and Secret.", " Check both values, and that the Twitch application is of type “Confidential”. Nothing was saved."))])}
{S.state("4 · Wrong format, and Twitch cannot be reached", "Format errors are checked in the browser first (20 to 64 letters or digits, like the API), one message per field, focus on the first wrong field; the typed text is never repeated. <b>502</b>: Twitch did not answer; nothing was saved, try again. <b>429</b> (more than 10 tries a minute) uses the same box: “Too many tries. Wait a minute, then try again.”",
       [d("Empty secret, wrong ID (“sample-text”)", "light", "d1", typed_id="sample-text", focus="id",
          err_id="That does not look like a Client ID (20 to 64 letters or digits).", err_secret="Paste the Client Secret first."),
        d("Twitch unreachable (502)", "dark", "d2", typed_id=SAMPLE_ID, typed_secret=SAMPLE_ID,
          form_err=("Can’t reach Twitch to check them.", " Nothing was saved. Try again in a moment."))])}
{S.state("5 · Remove, and the batch block when there is nothing to fill", "Remove asks first (focus on Cancel). After it, focus goes to the card title and the toast says “Saved IGDB credentials removed”; the status falls back to the env pair or to “Not configured”. When every game has a cover and every console a logo, the block says so and has no button.",
       [d("Remove confirmation", "light", "e1", source="saved", hint=SAVED_HINT, overlay=confirm_remove_igdb("e1")),
        d("Nothing left to fill", "dark", "e2", source="saved", hint=SAVED_HINT, counts=(0, 0))])}
</div>"""

    def p(caption, theme, uid, **kw):
        return S.pframe(caption, theme, None, f'<div class="settings">{igdb_card(uid, **kw)}</div>', S.add_fab(uid), uid=uid)

    phones = f"""<div class="board"><header><h2>Phone 390 px, light and dark (Settings scrolled to the IGDB card)</h2>
<p>Same card, one column. Fields and buttons are 44 px or more. The batch button opens the batch screen full screen (see <code>igdb-batch.html</code>).</p></header>
<div class="phones">
{p("Light: not configured", "light", "q1")}
{p("Light: saved, Fill missing images", "light", "q2", source="saved", hint=SAVED_HINT)}
{p("Dark: rejected by Twitch", "dark", "q3", typed_id=SAMPLE_ID, typed_secret=SAMPLE_ID, form_err=("Twitch rejected this Client ID and Secret.", " Check both values. Nothing was saved."))}
{p("Dark: from the environment", "dark", "q4", source="env", hint=ENV_HINT)}
</div></div>"""

    body = tools + live + board + phones + spec(
        "Settings: IGDB images (ADR-19, ROM-156)",
        ["<b>New card “IGDB images”</b> under “RAWG API key”: a line on what IGDB gives (covers and console logos; RAWG keeps search and details), link to the README steps, status line, <b>Client ID</b> (text) and <b>Client Secret</b> (password + eye), Save, Remove saved credentials (saved only) with a confirmation, and “Images from IGDB.com”.",
         "<b>Status</b>: “Saved in the app, Client ID ends with q7tz.” / “From IGDB_CLIENT_ID and IGDB_CLIENT_SECRET, Client ID ends with m3kd.” / “Not configured. IGDB images are off…”. Loading, “status unknown + Try again” and “server unreachable” reuse the RAWG card's states (not drawn again).",
         "<b>Messages</b>: “Paste the Client ID first.”, “That does not look like a Client ID (20 to 64 letters or digits).” (same for the secret), “Twitch rejected this Client ID and Secret.” (400), “Can’t reach Twitch to check them.” (502), “Too many tries. Wait a minute, then try again.” (429). Toasts: “IGDB credentials saved”, “Saved IGDB credentials removed”.",
         "<b>Fill missing images</b> (only when IGDB is configured): counts of games without a cover and consoles without a logo, “Find missing images…” opens the batch screen. “Every game has a cover and every console has a logo.” when both are 0."],
        ["<code>GET /api/settings/igdb</code> → <code>{ configured, source: saved | env | none, hint }</code> (hint = last 4 of the Client ID).",
         "<code>PUT /api/settings/igdb</code> <code>{ clientId, clientSecret }</code> → same shape; 400 malformed or rejected, 502 Twitch unreachable, 429 over 10/min. <code>DELETE /api/settings/igdb</code> → same shape. All <code>no-store</code>.",
         "After a save or removal, refetch <code>GET /api/health</code> (<code>igdbEnabled</code>) so every IGDB action appears or hides without a reload.",
         "Counts: client-side from the lists already loaded: games with <code>coverUrl</code> null, consoles with <code>imageUrl</code> null (wishlist included)."],
        ["<b>Backend:</b> nothing beyond ADR-19.",
         "<b>Small API point for the CTO:</b> a 400 does not say whether it is a format error or a Twitch refusal. The UI checks the format first, so a 400 after that is shown as “Twitch rejected…”. If BE prefers, an <code>error</code> text that tells them apart would make it exact.",
         "<b>DevOps (ROM-160):</b> the README needs an anchor for the steps; the mockup links to <code>#igdb-images</code>.",
         "<b>Frontend:</b> one more card in <code>Settings.tsx</code>, built from the RAWG card's parts."],
        ("Accessibility and privacy", ["Two labelled fields, hint and errors linked with <code>aria-describedby</code>, <code>aria-invalid</code> on wrong fields; form-level errors are <code>role=\"alert\"</code>, status lines <code>role=\"status\"</code>.",
                                       "Fields have no <code>name</code>, <code>autocomplete=\"off\"</code> / <code>\"new-password\"</code>, no spellcheck or autocapitalise, 64 characters max. The secret is never shown again and never in a message: the mockups only contain sample text.",
                                       "Busy Save keeps focus (<code>aria-disabled</code>). After Remove, focus goes to the card title. The batch entry is a real button-styled link with a visible label.",
                                       "Contrast: the card reuses the Settings tokens (text ≥ 4.5:1 in both themes). Attribution line 13 px muted (5.9:1 light, 7.6:1 dark)."]))
    return doc("igdb-settings.html", "IGDB · Settings", body, title="IGDB images: Settings", head_extra=css)


# ================================================================== 2 · Choose cover (game sheet)
# IGDB search results: (title, year, platforms as IGDB abbreviations, hue)
RES_P5R = [("Persona 5 Royal", 2019, ["PS4", "PS5", "Switch", "PC", "XONE"], 322), ("Persona 5", 2016, ["PS4", "PS3"], 352),
           ("Persona 5 Strikers", 2020, ["PS4", "Switch", "PC"], 330), ("Persona 5: Dancing in Starlight", 2018, ["PS4", "Vita"], 300),
           ("Persona 4 Golden", 2012, ["Vita", "PC", "PS4", "Switch"], 50), ("Persona 3 Reload", 2024, ["PS4", "PS5", "PC", "XONE"], 210)]
RES_BOTW = [("The Legend of Zelda: Breath of the Wild", 2017, ["Switch", "WiiU"], 150), ("The Legend of Zelda: Breath of the Wild - The Master Trials", 2017, ["Switch", "WiiU"], 140),
            ("The Legend of Zelda: Breath of the Wild - The Champions' Ballad", 2017, ["Switch", "WiiU"], 160), ("The Legend of Zelda: Tears of the Kingdom", 2023, ["Switch"], 128),
            ("The Legend of Zelda: Breath of the Wild – Nintendo Switch 2 Edition", 2025, ["Switch 2"], 170)]
RES_OKAMI = [("Okami HD", 2017, ["Switch", "PS4", "XONE", "PC"], 8), ("Okami", 2006, ["PS2", "Wii"], 14), ("Okamiden", 2010, ["DS"], 22)]


def plats(ps, n=3):
    return ", ".join(ps[:n]) + (f" +{len(ps) - n}" if len(ps) > n else "")


def cand(key, i, r, sel=False, focus=False):
    t, y, ps, hue = r
    return (f'<label class="cc{" is-sel" if sel else ""}{" is-focus" if focus else ""}"><input type="radio" name="{key}-c"{" checked" if sel else ""}>'
            f'{cov(hue, t)}<span class="tick" aria-hidden="true">{icon("check")}</span><b>{e(t)}</b><small>{y} · {e(plats(ps))}</small></label>')


def cover_body(key, query, platform, results=None, state="results", sel=None, focus=None, ctx=None, note=None):
    ctx = ctx or query
    head = f'<p class="ig-note">{icon("info", "icon-sm")}<span>Covers for <b>{e(ctx)}</b>. Only the cover changes; nothing is saved until you choose “Use this cover”.</span></p>'
    form = f'''<form class="ig-form" role="search" onsubmit="return false">
      <div class="fld"><label for="{key}-q">Title</label><div class="search">{icon("search")}<input class="input" id="{key}-q" type="search" value="{e(query)}" autocomplete="off"></div></div>
      <div class="fld pl"><label for="{key}-p">Platform</label>{plat_select(key + "-p", platform)}</div>
      <button class="btn" type="submit" aria-label="Search IGDB">{icon("search", "icon-sm")}<span class="btn-text-wide">Search</span></button></form>'''
    if state == "loading":
        out = '<p class="sd-count" role="status">Searching IGDB…</p><div class="ccg" aria-hidden="true">' + "".join('<div class="ccg-sk"><i></i><i></i><i></i></div>' for _ in range(6)) + "</div>"
    elif state == "none":
        out = (f'<div class="empty" role="status">{icon("image", "icon-lg")}<h3>No cover found for “{e(query)}”</h3>'
               f'<p>{e(note) if note else "Try fewer words, the original title, or “Any platform”."}</p></div>')
    elif state == "error":
        out = (f'<div class="banner err" role="alert">{icon("cloud-off")}<div><b>IGDB is not responding</b><p>The search took too long or IGDB is down. Nothing was changed. Try again in a moment.</p>'
               f'<button class="btn btn-sm" type="button" style="margin-top:8px">{icon("refresh", "icon-sm")}Try again</button></div></div>')
    elif state == "ratelimit":
        out = f'<div class="banner warn" role="alert">{icon("clock")}<div><b>Too many requests to IGDB</b><p>Wait a few seconds, then search again. Nothing was changed.</p></div></div>'
    else:
        items = "".join(cand(key, i, r, sel == i, focus == i) for i, r in enumerate(results))
        n = f'<p class="sd-count" role="status">{len(results)} covers from IGDB{" · " + e(note) if note else ""}</p>'
        out = f'{n}<div class="ccg" role="radiogroup" aria-label="Covers from IGDB">{items}</div>'
    return head + form + out


def use_btn(on):
    return (f'<button class="btn btn-primary" type="button"{"" if on else " aria-disabled=\"true\" style=\"opacity:.55\""}>{icon("check", "icon-sm")}Use this cover</button>')


def cover_dialog(key, query, platform, results=None, state="results", sel=None, focus=None, ctx=None, note=None):
    seln = f'<span class="sel-note" aria-live="polite">{"Selected: " + e(results[sel][0]) + " (" + str(results[sel][1]) + ")" if sel is not None else "Pick a cover"}</span>'
    return f'''<div class="dialog ig" role="dialog" aria-modal="true" aria-labelledby="{key}-h">
  <div class="dialog-head"><h2 id="{key}-h">Choose cover (IGDB)</h2><button class="icon-btn" type="button" aria-label="Close">{icon("x")}</button></div>
  <div class="dialog-body">{cover_body(key, query, platform, results, state, sel, focus, ctx, note)}</div>
  <div class="dialog-foot">{seln}<button class="btn" type="button">Cancel</button>{use_btn(sel is not None)}</div>
</div>'''


def swap_body(new_hue, new_title, phone=False):
    return f'''<div class="swap"><figure>{cov(150, "Your photo", "ig-cov upl")}<figcaption>Now · uploaded by you</figcaption></figure>
      <span class="arrow">{icon("arrow-right", "icon-lg")}</span><figure>{cov(new_hue, new_title)}<figcaption>After · from IGDB</figcaption></figure></div>
    <p class="warn-line">{icon("alert")}<span><b>The photo you uploaded is deleted from the server.</b> To use it again later, upload it from Edit.</span></p>
    <p class="ig-note">{icon("lock", "icon-sm")}<span>Only the cover changes. Title, platform, status, rating, notes and the RAWG link stay as they are.</span></p>'''


def confirm_upload(key):
    return f'''<div class="dialog ig" role="dialog" aria-modal="true" aria-labelledby="{key}-h">
  <div class="dialog-head"><button class="icon-btn" type="button" aria-label="Back to the covers" style="margin-left:0">{icon("chevron-left")}</button><h2 id="{key}-h" tabindex="-1">Replace your uploaded cover?</h2><button class="icon-btn" type="button" aria-label="Close">{icon("x")}</button></div>
  <div class="dialog-body">{swap_body(150, RES_BOTW[0][0])}</div>
  <div class="dialog-foot"><button class="btn is-focus" type="button">Cancel</button><button class="btn btn-danger" type="button">{icon("image", "icon-sm")}Replace cover</button></div>
</div>'''


GS = {
    "rawg": dict(t="Persona 5 Royal", plat="PS4", hue=350, date="Oct 31, 2019", genres=["RPG", "Adventure"], src=("RAWG", "From RAWG"), rawg=True, added="Nov 28, 2025"),
    "igdb": dict(t="Persona 5 Royal", plat="PS4", hue=322, date="Oct 31, 2019", genres=["RPG", "Adventure"], src=("IGDB", "From IGDB · kept when you refresh metadata"), rawg=True, added="Nov 28, 2025"),
    "none": dict(t="Okami HD", plat="Switch", hue=None, date=None, genres=["Action", "Adventure"], src=(None, "None yet"), rawg=False, added="Dec 3, 2026"),
    "upload": dict(t="Zelda Breath of the Wild (Collector's)", plat="Switch", hue=150, date=None, genres=["Adventure"], src=("upload", "Uploaded by you"), rawg=False, added="Nov 2, 2026"),
}


def gs_desktop(kind, hl=False, igdb=True):
    g = GS[kind]
    if kind == "none":
        inbtn = f'<button class="btn btn-sm in-btn" type="button">{icon("image", "icon-sm")}Choose cover (IGDB)</button>' if igdb else ""
        cv = (f'<div class="cover missing"><div class="miss">{icon("image", "icon-lg")}<span style="font-size:13px;font-weight:700;color:var(--text-2)">No cover</span>{inbtn}</div></div>')
    elif kind == "upload":
        cv = cov(g["hue"], "Your photo", "upl")
    else:
        cv = f'<div class="cover" style="--h:{g["hue"]}" aria-hidden="true"><span class="cover-title">{e(g["t"])}</span></div>'
    acts = [("edit", "Edit", False)]
    if g["rawg"]:
        acts += [("refresh", "Refresh metadata", False), ("link", "Fix RAWG link", False)]
    else:
        acts += [("link", "Link to RAWG", False)]
    if igdb:
        acts += [("image", "Choose cover (IGDB)", True)]
    acts += [("trash", "Delete", False)]
    btns = ""
    for ic, lbl, new in acts:
        b = f'<button class="{"btn btn-danger-outline" if ic == "trash" else "btn"}" type="button">{icon(ic, "icon-sm")}{lbl}</button>'
        btns += f'<div class="hl">{b}</div>' if (new and hl) else b
    date = f'<span class="chip chip-static">{icon("calendar", "icon-sm")}{g["date"]}</span>' if g["date"] else ""
    hero = f'<div class="gs-hero" style="--h:{g["hue"]}" aria-hidden="true"></div>' if g["hue"] is not None else '<div class="gs-hero none" aria-hidden="true"></div>'
    meta_rawg = "RAWG #58779" if g["rawg"] else "Not linked to RAWG"
    return f'''<article class="gs" aria-label="Game sheet, {e(g["t"])}">{hero}
  <div class="gs-grid"><div class="gs-cover">{cv}<div class="gs-actions">{btns}</div></div>
  <div class="gs-info"><div class="chips"><span class="chip chip-static">{icon("gamepad", "icon-sm")}{g["plat"]}</span>{date}</div>
    <h3>{e(g["t"])}</h3><div class="chips">{"".join(f'<span class="chip chip-static">{x}</span>' for x in g["genres"])}</div>
    <dl class="meta"><div><dt>Added</dt><dd>{g["added"]}</dd></div><div><dt>Metadata</dt><dd>{meta_rawg}</dd></div><div><dt>Cover</dt><dd class="src">{icon("image", "icon-sm")}{g["src"][1]}</dd></div></dl></div></div>
</article>'''


def gs_phone(kind, overlay="", igdb=True, toast_html=""):
    g = GS[kind]
    if kind == "none":
        cv = '<div class="cover missing" aria-hidden="true">' + icon("image", "icon-lg") + "</div>"
    elif kind == "upload":
        cv = cov(g["hue"], "Your photo", "upl")
    else:
        cv = f'<div class="cover" style="--h:{g["hue"]}" aria-hidden="true"><span class="cover-title">{e(g["t"])}</span></div>'
    acts = f'<button class="btn" type="button">{icon("edit", "icon-sm")}Edit</button>'
    acts += (f'<button class="btn" type="button">{icon("refresh", "icon-sm")}Refresh</button><button class="btn" type="button">{icon("link", "icon-sm")}Fix RAWG link</button>'
             if g["rawg"] else f'<button class="btn" type="button">{icon("link", "icon-sm")}Link to RAWG</button>')
    if igdb:
        acts += f'<button class="btn" type="button">{icon("image", "icon-sm")}Choose cover</button>'
    acts += f'<button class="btn btn-danger-outline" type="button">{icon("trash", "icon-sm")}Delete</button>'
    seg = "".join(f'<button aria-pressed="{"true" if k == "owned" else "false"}">{STATUS_LABEL[k]}</button>' for k in ("owned", "playing", "completed", "wishlist"))
    band = f'<div class="band" style="--h:{g["hue"]}"></div>' if g["hue"] is not None else '<div class="band" style="background:linear-gradient(120deg,var(--surface-3),var(--surface-2))"></div>'
    sub = f'{g["plat"]} · {g["date"] or "no release date"}'
    return f'''<div class="scroll m-detail" style="padding-top:0"><button class="icon-btn m-back" aria-label="Back">{icon("chevron-left")}</button>
  {band}
  <div class="head">{cv}<div><h1>{e(g["t"])}</h1><p class="muted" style="font-size:14px">{sub}</p></div></div>
  <div class="body"><div class="chips">{"".join(f'<span class="chip chip-static">{x}</span>' for x in g["genres"])}</div>
    <div class="segmented" role="group" aria-label="Status">{seg}</div>
    <div class="actions">{acts}</div>
    <p class="meta-m">Cover: {g["src"][1]}{"" if igdb else " · IGDB images are off on this server"}</p></div></div>{toast_html}{overlay}'''


def pick_foot(on=True):
    return f'<div class="ph-foot sel"><button class="btn" type="button">Cancel</button>{use_btn(on)}</div>'


def igdb_cover():
    css = "<style>" + PHONE_CSS + RW.CSS + CSS + "</style>"
    s1 = (f'<div class="duo">{cap("Light · cover from RAWG: “Choose cover (IGDB)” after the RAWG actions", framed(gs_desktop("rawg", hl=True), "light", flat=True))}'
          f'{cap("Dark · no cover yet: the same action also sits inside the empty cover", framed(gs_desktop("none", hl=True), "dark", flat=True))}</div>'
          f'<div class="duo">{cap("Light · after a pick: “Cover: From IGDB”", framed(gs_desktop("igdb"), "light", flat=True))}'
          f'{cap("Dark · IGDB not configured: no IGDB action at all (as today)", framed(gs_desktop("rawg", igdb=False), "dark", flat=True))}</div>')
    s2 = (f'<div class="duo">{cap("Light · prefilled with the title and the platform, one cover selected", framed(cover_dialog("c1", "Persona 5 Royal", "PS4", RES_P5R, sel=0), "light"))}'
          f'{cap("Dark · keyboard: arrow keys move between covers (radio group), focus ring on the 2nd", framed(cover_dialog("c2", "Persona 5 Royal", "PS4", RES_P5R, focus=1, sel=1), "dark"))}</div>'
          f'<div class="trio">{cap("Light · loading (skeleton covers)", framed(cover_dialog("c3", "Okami HD", "Switch", state="loading", ctx="Okami HD"), "light"))}'
          f'{cap("Dark · no result (label with no IGDB platform)", framed(cover_dialog("c4", "Pokémon Prism", "Hack", state="none", note="“Hack” has no IGDB platform, so every platform was searched. Try the original title, or fewer words."), "dark"))}'
          f'{cap("Light · IGDB down or timeout (502 / 504)", framed(cover_dialog("c5", "Okami HD", "Switch", state="error"), "light"))}</div>')
    s3 = (f'<div class="duo">{cap("Light · current cover uploaded by you: a second step before replacing", framed(confirm_upload("u1"), "light"))}'
          f'{cap("Dark · same step", framed(confirm_upload("u2"), "dark"))}</div>')
    phones = "".join([
        ph("Game sheet: “Choose cover” in the actions grid", gs_phone("rawg"), "light"),
        ph("Bottom sheet, 3 covers a row, one selected", gs_phone("rawg", overlay=RW.psheet("p1", "Choose cover (IGDB)", cover_body("p1", "Persona 5 Royal", "PS4", RES_P5R, sel=0), pick_foot())), "dark"),
        ph("No cover yet: Okami HD", gs_phone("none", overlay=RW.psheet("p2", "Choose cover (IGDB)", cover_body("p2", "Okami HD", "Switch", RES_OKAMI), pick_foot(False))), "light"),
        ph("Uploaded cover: replace?", gs_phone("upload", overlay=RW.psheet("p3", "Replace your uploaded cover?", swap_body(150, RES_BOTW[0][0], True),
                                                                          f'<div class="ph-foot"><button class="btn" type="button">Cancel</button><button class="btn btn-danger" type="button">Replace cover</button></div>', full=False, back=True)), "dark"),
        ph("Done: cover updated, toast", gs_phone("igdb", toast_html=toast("Cover updated from IGDB")), "light"),
        ph("Too many requests (429)", gs_phone("rawg", overlay=RW.psheet("p4", "Choose cover (IGDB)", cover_body("p4", "Persona 5 Royal", "PS4", state="ratelimit"), pick_foot(False), full=False)), "dark"),
    ])
    main = f'''<div class="page-wrap">
  <div class="page-head"><div><h1>Choose cover (IGDB) · 0.10.0</h1>
    <p class="sub">ROM-156 / ADR-19. A game sheet action that searches IGDB for covers, prefilled with the game's title and platform, and replaces the cover with the one you pick. Frames are forced light or dark; the theme button switches the rest of the page. Covers are coloured placeholders, not real artwork.</p></div></div>
  {section(1, "s1", "Where it is: the game sheet", "One new action, <b>Choose cover (IGDB)</b> (image icon), in the action column under the cover, after the RAWG actions and before Delete. On the phone it is “Choose cover” in the actions grid. A game without a cover also gets the button <b>inside the empty cover</b>, where you look first. The Metadata line gets a <b>Cover</b> entry with the source: From RAWG / From IGDB / Uploaded by you / None yet. Hidden when IGDB is not configured (<code>igdbEnabled: false</code>), like the RAWG actions without a key.", s1)}
  {section(2, "s2", "The dialog: search, then pick a cover", "Same shape as the RAWG search dialog of 0.6.0, wider (760 px) because covers are the content. The <b>Title</b> field is prefilled with the game's title and the <b>Platform</b> menu with its platform (our ADR-12 labels plus “Any platform”); Search or Enter runs it. Results are a grid of portrait covers (IGDB ratio 264:374) with title, year and up to 3 IGDB platform abbreviations. A click <b>selects</b> (accent border + check), it does not apply: “Use this cover” in the footer applies, so a mis-tap on the phone costs nothing. With a mapped platform the server searches that platform first and falls back to all platforms; a label with no IGDB platform (Emulation, Hack) always searches all.", s2)}
  {section(3, "s3", "Replacing a cover you uploaded", "ADR-19: a manual pick replaces any cover, and asks first when the current one is an upload. The dialog moves to a second step with Now → After and says plainly that the uploaded photo is <b>deleted</b> (the server removes the old file after the update). <b>Replace cover</b> is a danger button; focus starts on Cancel. A cover from RAWG or from IGDB is replaced at once, without this step, and the toast says “Cover updated from IGDB”. There is no Undo (same as the RAWG link).", s3)}
  <section class="sec" aria-labelledby="s4"><div><h2 class="sec-h" id="s4"><span class="num">4</span>Phone 390 px</h2>
    <p class="sec-sub">The dialog is a bottom sheet (92 % high, as the RAWG search). Title and platform stack; 3 covers a row; Cancel and “Use this cover” are pinned at the bottom, 48 px high.</p></div>
    <div class="phones">{phones}</div></section>
</div>'''
    body = main + spec(
        "Choose cover (IGDB) on the game sheet (ADR-19)",
        ["<b>Game sheet</b>: “Choose cover (IGDB)” (phone: “Choose cover”) after the RAWG actions; also inside an empty cover. Metadata line: “Cover: From RAWG / From IGDB · kept when you refresh metadata / Uploaded by you / None yet”.",
         "<b>Dialog</b> (desktop 760 px, phone bottom sheet): context line, Title (prefilled) + Platform menu (prefilled, “Any platform”) + Search, count “6 covers from IGDB”, cover grid as a radio group, footer “Selected: … / Pick a cover”, Cancel, Use this cover.",
         "<b>States</b>: loading (6 skeleton covers), no result (with the “no IGDB platform” note for Emulation / Hack), IGDB down / timeout with Try again, 429. Errors never change the game.",
         "<b>Uploaded cover</b>: second step “Replace your uploaded cover?” (Now / After, “The photo you uploaded is deleted from the server”), Cancel (focused) / Replace cover. After any pick: the sheet cover cross-fades, toast “Cover updated from IGDB”."],
        ["<code>GET /api/health</code> → <code>igdbEnabled</code> (show or hide the actions).",
         "<code>GET /api/igdb/games?q=&amp;platform=</code> → <code>{ results: [{ igdbId, title, year, platforms, imageId, previewUrl }] }</code>, max 12. Previews load straight from <code>images.igdb.com</code> (CSP <code>img-src</code>).",
         "<code>POST /api/games/:id/igdb-cover</code> <code>{ imageId }</code> → updated <code>Game</code> with <code>coverSource: 'igdb'</code>. 502 / 504 when the download fails: the dialog stays open with the error and the game is unchanged.",
         "The “Cover” line reads <code>coverSource</code> (<code>rawg | upload | igdb | null</code>)."],
        ["<b>Backend:</b> nothing beyond ADR-19.",
         "<b>Optional, small (for the CTO):</b> the search does not say when it fell back from the platform to all platforms. A <code>platformFallback: true</code> in the response would let the count line say “Nothing on PS4: showing every platform”. Without it, the UI says nothing; acceptable.",
         "<b>Frontend:</b> new <code>IgdbCoverPicker</code> (dialog / sheet), reusing the RAWG search dialog's shell, states and focus rules; the confirmation step reuses the step pattern of the RAWG link."],
        ("Accessibility", ["Dialog labelled by its title; focus starts in the Title field. Esc / Cancel close it; focus returns to the button that opened it.",
                           "The grid is a native radio group (“Covers from IGDB”): Tab enters it, arrow keys move, Space selects. Each option is named “Title, year · platforms”. The selection is a 2 px accent border, a tinted background <b>and</b> a check mark, never colour only; the footer repeats it in words (polite live region).",
                           "“Use this cover” is <code>aria-disabled</code> until a pick (it stays focusable and says “Pick a cover”). The upload step: focus on the step title, then Cancel first in the tab order of the footer.",
                           "Text ≥ 12.5 px (meta), titles 13.5 px; 44 px targets on the phone (covers are about 110 px wide)."]))
    return doc("igdb-cover.html", "IGDB · Choose cover", body, title="IGDB images: Choose cover", head_extra=css)


# ================================================================== 3 · Console logos
STUDY_ROWS = ["PS5", "PS4", "Switch", "Nintendo 3DS", "SNES"]
TREATS = [("tile", "Today's colour tile"), ("surface", "Card surface, no plate"), ("light", "Light plate, always"), ("adaptive", "Adaptive plate")]


def verdict(p, treat, theme):
    ink = LOGO_INFO[p][1]
    hue = console_hue(p)
    if treat == "tile":
        if ink == "light":
            return ("ok", "Readable")
        if ink == "colour" and hue != 352:
            return ("meh", "Weak")
        return ("ko", "Lost on the tile" if ink == "dark" else "Red on red")
    if treat == "surface":
        if ink == "dark" and theme == "dark":
            return ("ko", "Lost in dark theme")
        if ink == "light" and theme == "light":
            return ("ko", "Invisible in light theme")
        return ("ok", "Readable")
    if treat == "light":
        return ("ko", "White logo invisible") if ink == "light" else ("ok", "Readable")
    return ("ok", "Readable, same in both themes")


def study_cell(p, treat, theme):
    if treat == "tile":
        pl = f'<div class="plate on-tile" style="--h:{console_hue(p)}" aria-hidden="true">{logo_svg(p)}</div>'
    elif treat == "surface":
        pl = f'<div class="plate on-surface" aria-hidden="true">{logo_svg(p)}</div>'
    elif treat == "light":
        pl = plate(p, "light", strip=False)
    else:
        pl = plate(p, strip=True)
    k, t = verdict(p, treat, theme)
    ic = {"ok": "check", "ko": "x", "meh": "info"}[k]
    return f'<td>{pl}<p class="verdict {k}">{icon(ic)}{t}</p></td>'


def study(theme):
    head = "".join(f'<th scope="col"{" class=col-rec" if k == "adaptive" else ""}>{t}{" ★" if k == "adaptive" else ""}</th>' for k, t in TREATS)
    rows = "".join(f'<tr><th scope="row" class="rh">{e(p)}<small>{LOGO_INFO[p][2]}</small></th>{"".join(study_cell(p, k, theme) for k, _ in TREATS)}</tr>' for p in STUDY_ROWS)
    return f'<table class="study"><caption class="sr-only">Five logo shapes on four backgrounds, {theme} theme</caption><thead><tr><th scope="col"><span class="sr-only">Logo</span></th>{head}</tr></thead><tbody>{rows}</tbody></table>'


def checker_row():
    cells = "".join(f'<div><div class="plate check" aria-hidden="true">{logo_svg(p)}</div><p class="verdict meh">{icon("info")}{e(p)} · {LOGO_INFO[p][2]}</p></div>' for p in ["PS5", "PS4", "Switch", "Nintendo 3DS", "Game Boy Advance"])
    return f'<div style="display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:12px">{cells}</div>'


def cgrid_logos(logo_set=None):
    out = []
    for c in sorted(OWNED_CONSOLES, key=console_name):
        has = c["platform"] in LOGO_INFO and (logo_set is None or c["platform"] in logo_set)
        out.append(logo_card(c, has))
    return f'<section class="cgrid six" aria-label="Consoles">{"".join(out)}</section>'


def cs_desktop(c, logo=True, hl=False):
    p = c["platform"]
    media = plate(p, cls="lg") if logo else console_tile(c, "lg")
    choose = f'<button class="btn wide" type="button">{icon("image", "icon-sm")}Choose logo (IGDB)</button>'
    if hl:
        choose = f'<div class="hl wide" style="grid-column:1/-1">{choose}</div>'
    rm = f'<button class="btn btn-ghost btn-sm wide" type="button">{icon("x", "icon-sm")}Remove logo</button>' if logo else ""
    src = "Logo from IGDB" if logo else "Generated tile (no logo yet)"
    return f'''<article class="cs" aria-label="Console sheet, {e(console_name(c))}"><div class="cs-hero" style="--h:{console_hue(p)}" aria-hidden="true"></div>
  <div class="cs-grid"><div class="cs-side">{media}
    <div class="cs-actions"><button class="btn" type="button">{icon("edit", "icon-sm")}Edit</button><button class="btn btn-danger-outline" type="button">{icon("trash", "icon-sm")}Delete</button>{choose}{rm}</div></div>
  <div class="cs-info"><div class="chips"><span class="chip chip-static">{icon("console", "icon-sm")}{e(p)}</span>{cond_badge(c)}</div>
    <h3>{e(p)}<span>{e(c["edition"])}</span></h3>
    <dl class="meta"><div><dt>Purchased</dt><dd>{nice_date(c["bought"]) if c["bought"] else "—"}</dd></div><div><dt>Estimated value</dt><dd>{eur(c["value"])}</dd></div><div><dt>Image</dt><dd class="src">{icon("image", "icon-sm")}{src}</dd></div></dl></div></div>
</article>'''


# Logo candidates: (platform drawn, IGDB platform name, version or None)
LOGO_CANDS = {
    "Switch": [("Switch", "Nintendo Switch", None), ("Switch", "Nintendo Switch", "OLED Model"), ("Switch", "Nintendo Switch", "Lite")],
    "PS4": [("PS4", "PlayStation 4", None), ("PS4", "PlayStation 4", "Pro"), ("PS4", "PlayStation 4", "Slim")],
    "Nintendo 3DS": [("Nintendo 3DS", "Nintendo 3DS", "New Nintendo 3DS"), ("Nintendo 3DS*", "Nintendo 3DS", "Nintendo 3DS XL")],
}


def logo_cand(key, i, r, bg, sel=False, focus=False):
    p, name, ver = r
    alt = p.endswith("*")
    p = p.rstrip("*")
    sub = f"Version: {ver}" if ver else "Platform logo"
    return (f'<label class="cc{" is-sel" if sel else ""}{" is-focus" if focus else ""}"><input type="radio" name="{key}-l"{" checked" if sel else ""}>'
            f'{plate(p, bg, alt=alt, strip=False)}<span class="tick" aria-hidden="true">{icon("check")}</span><b>{e(name)}</b><small>{e(sub)}</small></label>')


def logo_body(key, c, state="results", bg="light", sel=None, focus=None, query=None):
    p = c["platform"]
    head = f'<p class="ig-note">{icon("info", "icon-sm")}<span>Logos for your <b>{e(console_name(c))}</b>: the IGDB platform and its versions. Only the image changes.</span></p>'
    form = f'''<form class="ig-form" role="search" onsubmit="return false" style="grid-template-columns:minmax(0,1fr) auto">
      <div class="fld"><label for="{key}-q">Another IGDB platform</label><div class="search">{icon("search")}<input class="input" id="{key}-q" type="search" value="{e(query or "")}" placeholder="Search by name, for example “Game Boy”" autocomplete="off"></div></div>
      <button class="btn" type="submit" aria-label="Search IGDB platforms">{icon("search", "icon-sm")}<span class="btn-text-wide">Search</span></button></form>'''
    tog = "".join(f'<button type="button" aria-pressed="{"true" if v == bg else "false"}">{l}</button>' for v, l in (("light", "Light"), ("dark", "Dark")))
    toggle = f'<div class="bg-toggle"><span id="{key}-bg">Preview background</span><div class="segmented" role="group" aria-labelledby="{key}-bg">{tog}</div></div>'
    if state == "loading":
        out = '<p class="sd-count" role="status">Loading logos from IGDB…</p><div class="ccg logos" aria-hidden="true">' + "".join('<div class="ccg-sk lg"><i></i><i></i><i></i></div>' for _ in range(3)) + "</div>"
    elif state == "none":
        out = (f'<div class="empty" role="status">{icon("image", "icon-lg")}<h3>No logo on IGDB for “{e(p)}” yet</h3>'
               f'<p>Your console keeps its generated tile. Search another IGDB platform by name below, or try again later.</p></div>')
    elif state == "error":
        out = (f'<div class="banner err" role="alert">{icon("cloud-off")}<div><b>IGDB is not responding</b><p>Nothing was changed. Try again in a moment.</p>'
               f'<button class="btn btn-sm" type="button" style="margin-top:8px">{icon("refresh", "icon-sm")}Try again</button></div></div>')
    else:
        rs = LOGO_CANDS[p]
        items = "".join(logo_cand(key, i, r, bg, sel == i, focus == i) for i, r in enumerate(rs))
        out = f'<div style="display:flex;flex-wrap:wrap;gap:10px;justify-content:space-between;align-items:center"><p class="sd-count" role="status">{len(rs)} logos from IGDB</p>{toggle}</div><div class="ccg logos" role="radiogroup" aria-label="Logos from IGDB">{items}</div>'
    return head + out + form


def logo_dialog(key, c, **kw):
    sel = kw.get("sel")
    on = sel is not None
    note = f'<span class="sel-note" aria-live="polite">{"Selected: " + e(LOGO_CANDS[c["platform"]][sel][1]) + (" · " + e(LOGO_CANDS[c["platform"]][sel][2]) if LOGO_CANDS[c["platform"]][sel][2] else "") if on else "Pick a logo"}</span>'
    btn = f'<button class="btn btn-primary" type="button"{"" if on else " aria-disabled=\"true\" style=\"opacity:.55\""}>{icon("check", "icon-sm")}Use this logo</button>'
    return f'''<div class="dialog ig" role="dialog" aria-modal="true" aria-labelledby="{key}-h">
  <div class="dialog-head"><h2 id="{key}-h">Choose logo (IGDB)</h2><button class="icon-btn" type="button" aria-label="Close">{icon("x")}</button></div>
  <div class="dialog-body">{logo_body(key, c, **kw)}</div>
  <div class="dialog-foot">{note}<button class="btn" type="button">Cancel</button>{btn}</div>
</div>'''


def con(platform, status="owned"):
    return next(c for c in CONSOLES if c["platform"] == platform and c["status"] == status)


def p_consoles(logo_set=None, toast_html=""):
    cards = "".join(logo_card(c, c["platform"] in LOGO_INFO and (logo_set is None or c["platform"] in logo_set)) for c in sorted(OWNED_CONSOLES, key=console_name))
    return (f'<div class="scroll"><div class="content"><div class="page-head"><div><h1>Consoles</h1><p class="sub">6 consoles you own</p></div></div>'
            f'<section class="cgrid" aria-label="Consoles">{cards}</section></div></div>'
            + bnav_html("consoles") + toast_html)


def bnav_html(active):
    return S.bnav(active)


def p_console(c, logo=True, overlay="", toast_html=""):
    p = c["platform"]
    media = plate(p, cls="lg") if logo else console_tile(c, "lg")
    rm = f'<button class="btn btn-ghost wide" type="button">{icon("x", "icon-sm")}Remove logo</button>' if logo else ""
    return (f'<div class="scroll"><button class="icon-btn m-back" aria-label="Back">{icon("chevron-left")}</button><div class="m-console">{media}'
            f'<h1>{e(p)}<span>{e(c["edition"])}</span></h1>'
            f'<div class="actions"><button class="btn" type="button">{icon("edit", "icon-sm")}Edit</button><button class="btn btn-danger-outline" type="button">{icon("trash", "icon-sm")}Delete</button>'
            f'<button class="btn wide" type="button">{icon("image", "icon-sm")}Choose logo (IGDB)</button>{rm}</div>'
            f'<p class="ph-note">Image: {"logo from IGDB" if logo else "generated tile, no logo yet"}</p></div></div>{toast_html}{overlay}')


def logo_foot(on=True):
    btn = f'<button class="btn btn-primary" type="button"{"" if on else " aria-disabled=\"true\" style=\"opacity:.55\""}>Use this logo</button>'
    return f'<div class="ph-foot sel"><button class="btn" type="button">Cancel</button>{btn}</div>'


def igdb_logos():
    css = "<style>" + PHONE_CSS + RW.CSS + CONSOLE_CSS + CSS + "</style>"
    ps5, ps4, sw, sw2, n3ds = con("PS5"), con("PS4"), con("Switch"), con("Switch 2"), con("Nintendo 3DS")
    s1 = (f'{cap("Light theme · five logo shapes on four backgrounds", framed(study("light"), "light", flat=True))}'
          f'{cap("Dark theme · the same logos", framed(study("dark"), "dark", flat=True))}'
          f'{cap("For reference · the same placeholders on a transparency checkerboard (what IGDB sends)", framed(checker_row(), "light", flat=True))}'
          f'''<div class="rec-box"><h3>Decision: the logo sits on a neutral plate that follows the logo, not the theme <span class="var-tag rec">Recommended</span></h3>
  <ul><li><b>Light plate</b> (#eef0f3) for dark and coloured logos, <b>dark plate</b> (#1d2027) for white or very light logos. A logo always looks the same, in both themes: it is artwork, like a cover.</li>
    <li>The frontend picks the plate once per image: draw the downloaded PNG (same origin, <code>/covers/…</code>) on a small canvas and average the lightness of its non-transparent pixels; above 0.6 → dark plate. About 20 lines, cached per URL; if it fails, light plate.</li>
    <li>A 4 px band in the console's family colour runs along the bottom of the plate, so a grid with logos keeps the colour cues of today's tiles. A console without a logo keeps its generated tile, unchanged.</li>
    <li>Rejected: the logo on today's colour tile (dark and red logos disappear), straight on the card surface (white logos vanish in light theme, dark ones in dark theme), a light plate always (white logos vanish).</li>
    <li>Logo inside the plate: <code>object-fit: contain</code>, padding 11 % top, 13 % bottom (above the band), 15 % sides, so wide wordmarks and square marks get the same visual weight.</li></ul></div>''')
    s2 = (f'<div class="duo">{cap("Light · console grid: 5 logos, Switch 2 keeps its generated tile", framed(cgrid_logos(), "light", flat=True))}'
          f'{cap("Dark · same grid: the plates do not change with the theme", framed(cgrid_logos(), "dark", flat=True))}</div>')
    s3 = (f'<div class="duo">{cap("Light · console sheet with a logo: Choose logo (IGDB), Remove logo", framed(cs_desktop(ps5, hl=True), "light", flat=True))}'
          f'{cap("Dark · no logo yet: generated tile, Choose logo (IGDB)", framed(cs_desktop(sw2, logo=False, hl=True), "dark", flat=True))}</div>'
          f'<div class="duo">{cap("Light · white logo on the dark plate (PS4)", framed(cs_desktop(ps4), "light", flat=True))}'
          f'{cap("Dark · coloured square mark on the light plate (Switch)", framed(cs_desktop(sw), "dark", flat=True))}</div>')
    s4 = (f'<div class="duo">{cap("Light · Switch: platform logo and 2 versions, first one selected", framed(logo_dialog("l1", sw, sel=0), "light"))}'
          f'{cap("Dark · PS4: white logos, preview switched to the dark background, keyboard focus", framed(logo_dialog("l2", ps4, bg="dark", sel=1, focus=1), "dark"))}</div>'
          f'<div class="trio">{cap("Light · loading", framed(logo_dialog("l3", sw, state="loading"), "light"))}'
          f'{cap("Dark · no logo on IGDB yet (Switch 2)", framed(logo_dialog("l4", sw2, state="none"), "dark"))}'
          f'{cap("Light · IGDB down", framed(logo_dialog("l5", n3ds, state="error"), "light"))}</div>')
    phones = "".join([
        ph("Consoles grid with logos", p_consoles(), "light"),
        ph("Same grid, dark theme", p_consoles(), "dark"),
        ph("Console sheet with a white logo (dark plate)", p_console(ps4), "light"),
        ph("No logo yet: generated tile", p_console(sw2, logo=False), "dark"),
        ph("Choose logo (IGDB): bottom sheet", p_console(n3ds, logo=False, overlay=RW.psheet("pl1", "Choose logo (IGDB)", logo_body("pl1", n3ds, sel=0), logo_foot())), "light"),
        ph("Done: logo saved, toast", p_console(n3ds, toast_html=toast("Logo saved from IGDB")), "dark"),
    ])
    main = f'''<div class="page-wrap">
  <div class="page-head"><div><h1>Console logos (IGDB) · 0.10.0</h1>
    <p class="sub">ROM-156 / ADR-19. Board decision: console images are IGDB <b>platform logos only</b>. Logos are transparent PNGs of very different shapes and inks, so this page first tests them on light and dark themes, then shows cards, the sheet and the “Choose logo (IGDB)” dialog. <b>The logos here are placeholders drawn for the mockup</b> (shapes and inks like the real ones), not IGDB artwork.</p></div></div>
  {section(1, "s1", "Logo study: shapes, inks, backgrounds", "Three shapes (wide wordmark, square mark, 2:1 badge) and three inks (dark, white, colour), on four possible backgrounds, in both themes. Only a plate chosen per logo works everywhere.", s1)}
  {section(2, "s2", "Console cards", "Same card as today (ROM-82); only the media changes: the logo plate (16:10, same size and radius as the tile) when the console has a logo, the generated tile when it does not. Title, edition, condition, year, value and the games link are unchanged under it.", s2)}
  {section(3, "s3", "Console sheet", "The large plate replaces the large tile. Under Edit / Delete: <b>Choose logo (IGDB)</b> (full width) and, when there is a logo, <b>Remove logo</b> (ghost, no confirmation: it can be picked again; toast “Logo removed”). The facts get an “Image” line. Choose logo is hidden when IGDB is not configured; Remove logo stays, so a logo can always be removed.", s3)}
  {section(4, "s4", "Choose logo (IGDB)", "Candidates load at once from the console's platform: the platform logo first, then its versions (“Version: OLED Model”). Wide cards (logos are wide). Remote previews cannot be measured (other origin), so a <b>Light / Dark</b> preview switch lets you check a white logo; after saving, the card picks the plate by itself. For a platform with no IGDB mapping, or to find another logo, search IGDB platforms by name below the grid. Select, then “Use this logo”.", s4)}
  <section class="sec" aria-labelledby="s5"><div><h2 class="sec-h" id="s5"><span class="num">5</span>Phone 390 px</h2>
    <p class="sec-sub">Two cards a row with the same plates; the sheet stacks the plate, title and a 2-column action grid; the dialog is a bottom sheet with two logos a row.</p></div>
    <div class="phones">{phones}</div></section>
</div>'''
    body = main + spec(
        "Console logos from IGDB (ADR-19)",
        ["<b>Plate</b>: 16:10, light (#eef0f3) or dark (#1d2027) chosen from the logo's lightness, 4 px family-colour band at the bottom, logo <code>object-fit: contain</code>. Same in both themes. No logo → today's generated tile.",
         "<b>Cards</b> (grid, wishlist, “Your consoles” on the game sheet, statistics): plate instead of the tile when <code>imageUrl</code> is set. The small 64 px tile of the game sheet becomes a small plate.",
         "<b>Sheet</b>: large plate; Choose logo (IGDB); Remove logo (when set); “Image: Logo from IGDB / Generated tile”. Toasts “Logo saved from IGDB”, “Logo removed”.",
         "<b>Dialog</b>: context line, count, Light / Dark preview switch, logo grid (radio group): name + “Platform logo” / “Version: …”; search by platform name; loading, no logo, IGDB down; Cancel / Use this logo."],
        ["<code>GET /api/igdb/platform-logos?platform=&amp;q=</code> → <code>{ results: [{ igdbPlatformId, name, version, imageId, previewUrl }] }</code>.",
         "<code>POST /api/consoles/:id/igdb-logo</code> <code>{ imageId }</code> → <code>Console</code> with <code>imageUrl</code>, <code>imageSource: 'igdb'</code>. <code>DELETE /api/consoles/:id/image</code> → both null.",
         "<code>GET /api/consoles</code> and <code>/:id</code> now return <code>imageUrl</code> and <code>imageSource</code>; cards read <code>imageUrl</code>."],
        ["<b>Backend:</b> nothing beyond ADR-19. The downloaded logo must stay a <b>PNG with transparency</b> (ADR-19 already says so); the plate choice depends on it.",
         "<b>Frontend:</b> a <code>ConsoleMedia</code> component (plate or tile) used everywhere a console tile shows today, with the lightness check (canvas, same-origin image, cached; fallback light plate). New <code>IgdbLogoPicker</code> sharing the cover picker's shell.",
         "<b>Check for FE:</b> if <code>images.igdb.com</code> sends CORS headers, the dialog could measure previews too and drop the Light / Dark switch. Not needed for 0.10.0."],
        ("Accessibility", ["The plate is decorative (<code>aria-hidden</code>): the card and sheet already name the platform in text. The logo never carries information alone.",
                           "Contrast of the logo on its plate: the adaptive rule keeps dark and coloured ink on the light plate (dark ink about 16:1, the red marks 4.2 to 5.2:1, all above the 3:1 asked for graphics) and white ink on the dark plate (about 16:1). The plate edge is a 1 px line (light plate in light theme, dark plate in dark theme) so the shape stays visible.",
                           "Dialog: native radio group, arrow keys, each option named “Nintendo Switch, Version: OLED Model”; the preview switch is a pair of toggle buttons (<code>aria-pressed</code>). Focus starts on the first logo; Esc returns focus to “Choose logo (IGDB)”.",
                           "After Remove logo, focus stays on the sheet's “Choose logo (IGDB)” button (the removed button is gone)."]))
    return doc("igdb-logos.html", "IGDB · Console logos", body, title="IGDB images: Console logos", head_extra=css)


# ================================================================== 4 · Batch fill
# Games without a cover. kind: ok (confident) | check (uncertain, up to 3 candidates) | none | fail
B_GAMES = [
    dict(t="Bloodborne", p="PS4", k="ok", m=("Bloodborne", 2015, 220)),
    dict(t="Ghost of Tsushima", p="PS4", k="ok", m=("Ghost of Tsushima", 2020, 0)),
    dict(t="Resistance", p="PS3", k="check", c=[("Resistance: Fall of Man", 2006, 0), ("Resistance 2", 2008, 10), ("Resistance 3", 2011, 20)]),
    dict(t="Gran Turismo 5", p="PS3", k="ok", m=("Gran Turismo 5", 2010, 210)),
    dict(t="Final Fantasy VII", p="PS4", k="check", c=[("Final Fantasy VII", 1997, 200), ("Final Fantasy VII Remake", 2020, 195), ("Crisis Core: Final Fantasy VII Reunion", 2022, 30)]),
    dict(t="Metroid Prime Remastered", p="Switch", k="ok", m=("Metroid Prime Remastered", 2023, 18)),
    dict(t="Okami HD", p="Switch", k="ok", m=("Okami HD", 2017, 8)),
    dict(t="Zelda Breath of the Wild (Collector's)", p="Switch", k="check", c=[("The Legend of Zelda: Breath of the Wild", 2017, 150), ("The Legend of Zelda: Breath of the Wild - The Master Trials", 2017, 140), ("The Legend of Zelda: Breath of the Wild - The Champions' Ballad", 2017, 160)]),
    dict(t="Kirby and the Forgotten Land", p="Switch", k="ok", m=("Kirby and the Forgotten Land", 2022, 330)),
    dict(t="Pikmin 4", p="Switch", k="ok", m=("Pikmin 4", 2023, 100)),
    dict(t="Ratchet & Clank: Rift Apart", p="PS5", k="ok", m=("Ratchet & Clank: Rift Apart", 2021, 280)),
    dict(t="Shadow of the Colossus", p="PS2", k="ok", m=("Shadow of the Colossus", 2005, 40)),
    dict(t="Pokémon Prism", p="Hack", k="none"),
    dict(t="Gravity Rush 2", p="PS4", k="fail"),
]
B_CONS = [
    dict(c=con("PS5"), k="ok"), dict(c=con("Switch"), k="ok"), dict(c=con("Switch 2"), k="none"), dict(c=con("PS4"), k="ok"),
    dict(c=con("Nintendo 3DS"), k="check"), dict(c=con("SNES"), k="ok"), dict(c=con("PS5", "wishlist"), k="ok"), dict(c=con("Game Boy Advance", "wishlist"), k="ok"),
]
N_ALL = len(B_GAMES) + len(B_CONS)
N_OK = sum(1 for x in B_GAMES + B_CONS if x["k"] == "ok")
N_CHECK = sum(1 for x in B_GAMES + B_CONS if x["k"] == "check")
N_NONE = sum(1 for x in B_GAMES + B_CONS if x["k"] == "none")
N_FAIL = sum(1 for x in B_GAMES + B_CONS if x["k"] == "fail")

TAG = {"ok": ("ok", "check", "Sure match"), "check": ("check", "info", "Check: pick one"), "none": ("", "search", "No match on IGDB"), "fail": ("fail", "alert", "IGDB did not answer")}


def bdialog(key, step, body, foot, title="Find missing images"):
    return f'''<div class="dialog wide bf-dlg" role="dialog" aria-modal="true" aria-labelledby="{key}-h">
  <div class="dialog-head"><h2 id="{key}-h">{title}</h2><button class="icon-btn" type="button" aria-label="Close">{icon("x")}</button></div>
  {steps(step)}
  <div class="dialog-body">{body}</div>
  <div class="dialog-foot">{foot}</div>
</div>'''


def scope_body(games=True, consoles=True, cons_n=COUNTS[1]):
    def opt(on, ic, title, n, sub, off=False):
        return (f'<label class="scope-opt{" off" if off else ""}"><input type="checkbox"{" checked" if on else ""}{" disabled" if off else ""}>'
                f'<span class="scope-ic" aria-hidden="true">{icon(ic, "icon-lg")}</span><span><b>{title} <span class="n">({n})</span></b><small>{sub}</small></span></label>')
    return f'''<p class="ig-note">{icon("info", "icon-sm")}<span>The app looks on IGDB for each item, then shows you every match. <b>Nothing is saved before you check them</b> and press Save.</span></p>
    <fieldset class="scope" style="border:0;margin:0;padding:0"><legend class="sr-only">What to look for</legend>
      {opt(games, "library", "Games without a cover", COUNTS[0], "Collection and wishlist. Games with any cover, including the ones you uploaded, are never in the list.")}
      {opt(consoles and cons_n, "console", "Consoles without a logo", cons_n, "Owned and wished. A console that has a logo is never in the list." if cons_n else "Every console already has a logo.", off=not cons_n)}
    </fieldset>
    <p class="set-note">It takes about a second for every 4 items. Keep this screen open: leaving it stops the search.</p>'''


def scope_foot(n):
    return f'<button class="btn" type="button">Cancel</button><button class="btn btn-primary" type="button">{icon("search", "icon-sm")}Find images for {n} items</button>'


def tally(ok, chk, none, fail):
    return (f'<ul class="tally" aria-label="Found so far"><li class="k-ok">{icon("check")}{ok} sure</li><li class="k-check">{icon("info")}{chk} to check</li>'
            f'<li class="k-none">{icon("search")}{none} no match</li><li class="k-fail">{icon("alert")}{fail} failed</li></ul>')


def find_body(done=9, now=(("Metroid Prime Remastered", "Switch", 18), ("Okami HD", "Switch", 8))):
    pct = round(done * 100 / N_ALL)
    lines = "".join(f'<div class="now-line">{missing_cov("")}<span>Looking for <b>{e(t)}</b> · {p}</span><span class="spin" aria-hidden="true"></span></div>' for t, p, _ in now)
    return f'''<div class="prog"><div class="prog-top" role="status" aria-live="polite">Searching IGDB… <span>{done} of {N_ALL}</span></div>
      <div class="pbar" role="progressbar" aria-label="Searching IGDB" aria-valuemin="0" aria-valuemax="{N_ALL}" aria-valuenow="{done}"><i style="--p:{pct}%"></i></div></div>
    {tally(6, 2, 0, 1)}
    {lines}
    <p class="set-note">Two items at a time. A failure does not stop the others: you can try it again from the review.</p>'''


def find_foot():
    return f'<button class="btn left" type="button">Cancel</button><button class="btn" type="button">{icon("arrow-right", "icon-sm")}Stop and review the 9 found</button>'


def g_cover_pair(x, picked=None):
    if x["k"] == "ok" or picked:
        hue = picked[2] if picked else x["m"][2]
        right = cov(hue)
    else:
        right = f'<span class="q" aria-hidden="true">{icon("x" if x["k"] in ("none", "fail") else "info", "icon-sm")}</span>'
    return f'<div class="pair">{missing_cov("")}{icon("arrow-right", "ar")}{right}</div>'


def rv_game(key, i, x, picked=None, focus=None):
    rid = f"{key}-g{i}"
    k = x["k"]
    on = k == "ok" or picked is not None
    dis = k in ("none", "fail")
    cls, ic, label = TAG[k]
    if picked is not None:
        tag = f'<span class="mini picked">{icon("check")}Picked by you</span>'
    else:
        tag = f'<span class="mini {cls}">{icon(ic)}{label}</span>'
    if k == "ok":
        sub = f'{x["p"]} · IGDB: {e(x["m"][0])} ({x["m"][1]})'
        act = f'<button class="link-btn" type="button">{icon("image")}Other cover…</button>'
        alts = ""
    elif k == "check":
        sub = f'{x["p"]} · {len(x["c"])} possible covers'
        alts = "".join(f'<label class="alt{" is-sel" if picked == j else ""}{" is-focus" if focus == j else ""}"><input type="radio" name="{rid}"{" checked" if picked == j else ""}>{cov(h)}<span><b>{e(t)}</b><small>{y}</small></span></label>'
                       for j, (t, y, h) in enumerate(x["c"]))
        alts = f'<div class="alts" role="radiogroup" aria-label="Covers for {e(x["t"])}">{alts}</div>'
        act = f'<button class="link-btn" type="button">{icon("search")}Search IGDB…</button>'
    elif k == "none":
        sub = f'{x["p"]} · {"no IGDB platform, every platform searched" if x["p"] in ("Hack", "Emulation") else "nothing found"}'
        act = f'<button class="link-btn" type="button">{icon("search")}Search IGDB…</button>'
        alts = ""
    else:
        sub = f'{x["p"]} · the search timed out'
        act = f'<button class="link-btn" type="button">{icon("refresh")}Try again</button>'
        alts = ""
    cb = f'<input type="checkbox"{" checked" if on else ""}{" disabled" if dis else ""} aria-label="Save a cover for {e(x["t"])}" aria-describedby="{rid}-s">'
    pr = (x["c"][picked] if picked is not None else None)
    return f'''<li class="rv{" on" if on else ""}">{cb}{g_cover_pair(x, pr)}
  <div class="rv-t"><b>{e(x["t"])}</b><span class="sub" id="{rid}-s">{sub}</span><div class="rv-tags">{tag}{act}</div>{alts}</div></li>'''


def rv_console(key, i, x, picked=None):
    c = x["c"]
    p = c["platform"]
    k = x["k"]
    rid = f"{key}-c{i}"
    on = k == "ok" or picked is not None
    dis = k in ("none", "fail")
    cls, ic, label = TAG[k]
    tag = f'<span class="mini picked">{icon("check")}Picked by you</span>' if picked is not None else f'<span class="mini {cls}">{icon(ic)}{label}</span>'
    if k == "ok":
        media = plate(p, cls="sm")
        sub = f'{"Wishlist · " if c["status"] == "wishlist" else ""}IGDB platform logo'
        act = f'<button class="link-btn" type="button">{icon("image")}Other logo…</button>'
        alts = ""
    elif k == "check":
        media = plate(p, cls="sm") if picked is not None else f'<span class="q" aria-hidden="true">{icon("info", "icon-sm")}</span>'
        sub = "No platform logo: 2 version logos"
        alts = "".join(f'<label class="alt lg{" is-sel" if picked == j else ""}"><input type="radio" name="{rid}"{" checked" if picked == j else ""}>{plate("Nintendo 3DS", alt=r[0].endswith("*"), strip=False)}<span><b>{e(r[2])}</b><small>Version logo</small></span></label>'
                       for j, r in enumerate(LOGO_CANDS["Nintendo 3DS"]))
        alts = f'<div class="alts" role="radiogroup" aria-label="Logos for {e(console_name(c))}">{alts}</div>'
        act = f'<button class="link-btn" type="button">{icon("search")}Search IGDB…</button>'
    else:
        media = f'<span class="q" aria-hidden="true">{icon("x", "icon-sm")}</span>'
        sub = "No logo on IGDB yet. The generated tile stays."
        act = ""
        alts = ""
    cb = f'<input type="checkbox"{" checked" if on else ""}{" disabled" if dis else ""} aria-label="Save a logo for {e(console_name(c))}" aria-describedby="{rid}-s">'
    return f'''<li class="rv{" on" if on else ""}">{cb}<div class="pair logo">{media}</div>
  <div class="rv-t"><b>{e(p)} <span style="font-weight:500;color:var(--text-2)">{e(c["edition"])}</span></b><span class="sub" id="{rid}-s">{sub}</span><div class="rv-tags">{tag}{act}</div>{alts}</div></li>'''


def review_body(key, filt="all", picked=None, limit_g=None, limit_c=None, phone=False, sel_n=None):
    """filt: all | check. picked: {game index: candidate index} for rows the user picked."""
    picked = picked or {}
    n_sel = sel_n if sel_n is not None else N_OK + len(picked)
    chips = [("all", "All", N_ALL), ("ok", "Sure", N_OK), ("check", "To check", N_CHECK), ("none", "No match", N_NONE), ("fail", "Failed", N_FAIL)]

    def shown(k):
        return filt == "all" or k == filt or (filt == "nf" and k in ("none", "fail"))
    ch = "".join(f'<button class="chip" type="button" aria-pressed="{"true" if (k == filt or (filt == "nf" and k in ("none", "fail"))) else "false"}">{t}<span class="n">{n}</span></button>' for k, t, n in chips)
    games = [(i, x) for i, x in enumerate(B_GAMES) if shown(x["k"])]
    cons = [(i, x) for i, x in enumerate(B_CONS) if shown(x["k"])]
    more_g = ""
    if limit_g is not None and len(games) > limit_g:
        more_g = f'<li class="rv-more">… {len(games) - limit_g} more games</li>'
        games = games[:limit_g]
    more_c = ""
    if limit_c is not None and len(cons) > limit_c:
        more_c = f'<li class="rv-more">… {len(cons) - limit_c} more consoles</li>'
        cons = cons[:limit_c]
    g_html = "".join(rv_game(key, i, x, picked.get(i)) for i, x in games)
    c_html = "".join(rv_console(key, i, x, picked.get(100 + i)) for i, x in cons)
    groups = ""
    if g_html:
        groups += f'<div class="rv-group"><h3>{icon("library", "icon-sm")}Games · {len([x for x in B_GAMES if shown(x["k"])])}</h3><ul class="rows" style="list-style:none;margin:0;padding:0" aria-label="Games">{g_html}{more_g}</ul></div>'
    if c_html:
        groups += f'<div class="rv-group"><h3>{icon("console", "icon-sm")}Consoles · {len([x for x in B_CONS if shown(x["k"])])}</h3><ul style="list-style:none;margin:0;padding:0" aria-label="Consoles">{c_html}{more_c}</ul></div>'
    bar = (f'<div class="v-bar" style="display:flex;flex-wrap:wrap;gap:8px 16px;align-items:center"><span class="v-count" aria-live="polite" style="font-weight:700">{n_sel} of {N_ALL} selected</span>'
           f'<span style="display:flex;gap:6px"><button class="btn btn-sm" type="button">Select all sure</button><button class="btn btn-sm" type="button">Select none</button></span></div>')
    note = f'<div class="banner warn" role="note">{icon("info")}<span><b>Check the matches.</b> Sure matches are ticked. Rows to check stay unticked until you pick a cover.</span></div>'
    return f'{note}{bar}<div class="filt" role="group" aria-label="Show">{ch}</div>{groups}'


def review_foot(n):
    return f'<button class="btn" type="button">Cancel</button><button class="btn btn-primary" type="button">{icon("check", "icon-sm")}Save {n} images</button>'


AP = [  # (title or console, kind, state, hue or platform)
    ("Bloodborne", "g", "ok", 220), ("Ghost of Tsushima", "g", "ok", 0), ("Gran Turismo 5", "g", "ok", 210), ("Metroid Prime Remastered", "g", "skip", 18),
    ("Okami HD", "g", "ok", 8), ("Kirby and the Forgotten Land", "g", "ok", 330), ("Pikmin 4", "g", "fail", 100), ("PS5 Slim · Disc edition", "c", "ok", "PS5"),
    ("Switch OLED · White", "c", "ok", "Switch"), ("PS4 Pro · 1 TB", "c", "ok", "PS4"), ("Ratchet & Clank: Rift Apart", "g", "busy", 280), ("Shadow of the Colossus", "g", "busy", 40),
    ("Resistance 2 (picked by you)", "g", "wait", 10), ("SNES PAL", "c", "wait", "SNES"),
]


def ap_row(t, kind, st, v):
    media = plate(v, cls="sm", strip=False) if kind == "c" else cov(v)
    sts = {"ok": f'<span class="st ok">{icon("check", "icon-sm")}Saved</span>', "busy": f'<span class="st"><span class="spin" aria-hidden="true"></span>Saving…</span>',
           "wait": '<span class="st">Waiting</span>', "skip": f'<span class="st">{icon("info", "icon-sm")}Skipped: it got a cover meanwhile</span>',
           "fail": f'<span class="st ko">{icon("alert", "icon-sm")}Download failed</span>'}
    mark = {"ok": icon("check", "icon-sm"), "fail": icon("alert", "icon-sm"), "skip": icon("info", "icon-sm")}.get(st, "")
    return f'<li class="{"failed" if st == "fail" else ""}"><span aria-hidden="true" style="color:var({"--success" if st == "ok" else "--muted"})">{mark}</span>{media}<span class="t">{e(t)}</span>{sts[st]}</li>'


def apply_body(limit=None):
    done = 10
    rows = AP if limit is None else AP[:limit]
    left = (N_OK + 1) - len(rows)
    more = f'<li><span></span><span></span><span class="t" style="color:var(--muted)">… {left} more waiting</span></li>' if left > 0 else ""
    return f'''<div class="prog"><div class="prog-top" role="status" aria-live="polite">Saving images… <span>{done} of {N_OK + 1}</span></div>
      <div class="pbar" role="progressbar" aria-label="Saving images" aria-valuemin="0" aria-valuemax="{N_OK + 1}" aria-valuenow="{done}"><i style="--p:{round(done * 100 / (N_OK + 1))}%"></i></div></div>
    <ul class="ap-list" aria-label="Images">{"".join(ap_row(*r) for r in rows)}{more}</ul>
    <p class="set-note">Each image is either saved completely or not at all. Stop keeps the ones already saved; the rest stay as they are.</p>'''


def apply_foot():
    return f'<button class="btn left" type="button">{icon("x", "icon-sm")}Stop</button><button class="btn btn-primary" type="button" aria-disabled="true" style="opacity:.55">Saving…</button>'


def summary_body(fails=True):
    saved = N_OK + 1 - (2 if fails else 0)
    tiles = [("k-ok", "check", saved, "Saved"), ("k-none", "info", 1 if fails else 0, "Skipped"),
             ("k-fail", "alert", 1 if fails else 0, "Failed"), ("k-none", "search", N_ALL - (N_OK + 1), "Not changed")]
    if not fails:
        tiles[0] = ("k-ok", "check", N_OK + 1, "Saved")
    t = "".join(f'<div class="sum-tile {c}"><b>{icon(i)}{n}</b><span>{l}</span></div>' for c, i, n, l in tiles)
    failed = ""
    if fails:
        failed = (f'<div><h3 style="font-size:15px;font-weight:800;margin-bottom:8px">Failed</h3><ul class="ap-list">'
                  f'<li class="failed"><span aria-hidden="true" style="color:var(--danger)">{icon("alert", "icon-sm")}</span>{cov(100)}<span class="t">Pikmin 4<small>The cover could not be downloaded from IGDB. Nothing was changed.</small></span>'
                  f'<button class="btn btn-sm" type="button">{icon("refresh", "icon-sm")}Retry</button></li></ul></div>')
    left = (f'<details><summary style="cursor:pointer;font-weight:700;font-size:15px">Not changed ({N_ALL - (N_OK + 1)}): 3 left to check, 2 with no match, 1 failed search</summary>'
            f'<p class="set-note" style="margin-top:6px">Final Fantasy VII, Zelda Breath of the Wild (Collector’s), Nintendo 3DS, Pokémon Prism, Switch 2, Gravity Rush 2. Open a sheet and use “Choose cover (IGDB)” or “Choose logo (IGDB)”, or run this again later: only items still without an image are listed.</p></details>')
    head = (f'<div class="summary-h">{icon("check")}<div><h3>{saved} images saved</h3><p>Covers and logos are on your games and consoles now.{" One image failed; you can retry it." if fails else ""}</p></div></div>')
    return head + f'<div class="sum-grid">{t}</div>' + failed + left


def summary_foot(fails=True):
    r = f'<button class="btn" type="button">{icon("refresh", "icon-sm")}Retry 1 failed</button>' if fails else ""
    return f'{r}<button class="btn btn-primary" type="button">Done</button>'


def stop_confirm(key, inner):
    return f'''<div class="stack-c">{inner}<div class="scrim-c" aria-hidden="true"></div>
  <div class="confirm" role="alertdialog" aria-modal="true" aria-labelledby="{key}-ch" aria-describedby="{key}-cd"><div class="dialog-body">
    <h2 id="{key}-ch">Stop saving?</h2><p id="{key}-cd">8 images are already saved and stay. The 6 not saved yet are not touched: their games and consoles stay as they are.</p></div>
    <div class="dialog-foot"><button class="btn is-focus" type="button">Keep saving</button><button class="btn btn-danger" type="button">Stop</button></div></div></div>'''


def pdlg(key, step, body, foot, title="Find missing images"):
    return f'<div class="pdlg">{bdialog(key, step, body, foot, title)}</div>'


def igdb_batch():
    css = "<style>" + PHONE_CSS + RW.CSS + CONSOLE_CSS + CSS + "</style>"
    pk = {2: 1, 104: 0}  # Resistance -> Resistance 2, 3DS -> first version
    s1 = (f'<div class="duo">{cap("Light · both kinds, with their counts", framed(bdialog("a1", 1, scope_body(), scope_foot(N_ALL)), "light"))}'
          f'{cap("Dark · every console already has a logo: that choice is off", framed(bdialog("a2", 1, scope_body(cons_n=0), scope_foot(COUNTS[0])), "dark"))}</div>')
    s2 = (f'<div class="duo">{cap("Light · searching, 9 of 22, two at a time", framed(bdialog("b1", 2, find_body(), find_foot()), "light"))}'
          f'{cap("Dark · same step", framed(bdialog("b2", 2, find_body(), find_foot()), "dark"))}</div>')
    s3 = (f'{cap("Light · review, all rows (lists shortened)", framed(bdialog("r1", 3, review_body("r1", limit_g=6, limit_c=5), review_foot(N_OK)), "light"))}'
          f'<div class="duo">{cap("Dark · “To check” only: one cover and one logo picked by you", framed(bdialog("r2", 3, review_body("r2", filt="check", picked=pk), review_foot(N_OK + 2)), "dark"))}'
          f'{cap("Light · “No match” and “Failed”", framed(bdialog("r3", 3, review_body("r3", filt="nf"), review_foot(N_OK)), "light"))}</div>')
    s4 = (f'<div class="duo">{cap("Light · saving, 10 of 16 (one skipped, one failed so far)", framed(bdialog("p1", 4, apply_body(), apply_foot()), "light"))}'
          f'{cap("Dark · Stop asks first", framed(stop_confirm("p2", bdialog("p2", 4, apply_body(limit=6), apply_foot())), "dark"))}</div>')
    s5 = (f'<div class="duo">{cap("Dark · summary with one failure", framed(bdialog("z1", 5, summary_body(), summary_foot()), "dark"))}'
          f'{cap("Light · summary, everything saved", framed(bdialog("z2", 5, summary_body(fails=False), summary_foot(False)), "light"))}</div>')
    phones = "".join([
        ph("1 · Choose", pdlg("m1", 1, scope_body(), scope_foot(N_ALL).replace("Find images for", "Find for")), "light"),
        ph("2 · Find: progress, Cancel / Stop", pdlg("m2", 2, find_body(), find_foot().replace("Stop and review the 9 found", "Review 9 found")), "dark"),
        ph("3 · Review: rows stack, chips scroll", pdlg("m3", 3, review_body("m3", limit_g=3, limit_c=1), review_foot(N_OK)), "light"),
        ph("3 · Review: “To check”, one picked", pdlg("m4", 3, review_body("m4", filt="check", picked={2: 1}, sel_n=N_OK + 1), review_foot(N_OK + 1)), "dark"),
        ph("4 · Saving", pdlg("m5", 4, apply_body(limit=7), apply_foot()), "light"),
        ph("5 · Summary", pdlg("m6", 5, summary_body(), summary_foot()), "dark"),
    ])
    main = f'''<div class="page-wrap">
  <div class="page-head"><div><h1>Find missing images (IGDB batch) · 0.10.0</h1>
    <p class="sub">ROM-156 / ADR-19. One action that finds covers for games without one and logos for consoles without one, shows every match for review, then saves the ticked ones. It is opened from <b>Settings → IGDB images → Find missing images…</b> (see <code>igdb-settings.html</code>). It follows the review pattern of photo import: ticked rows are suggestions until you press Save. Driven by the browser, one item at a time: leaving the screen stops it, and nothing half-done is left behind.</p></div></div>
  {section(1, "s1", "Choose what to look for", "A wide dialog (phone: full screen) with five steps shown at the top: Choose, Find, Review, Save, Summary. Two choices with their counts, both ticked by default. A kind with nothing to fill is shown off with the reason. Items with any image, uploads included, are never listed (ADR-19).", s1)}
  {section(2, "s2", "Find: progress and Cancel", "A progress bar with “9 of 22”, a running tally (sure, to check, no match, failed) and the two items being looked up. <b>Cancel</b> closes and forgets everything (nothing was saved). <b>Stop and review the 9 found</b> ends the search early and goes to the review with what was found; the rest are not listed. A failed item does not stop the run.", s2)}
  {section(3, "s3", "Review: sure, to check, no match, failed", "Like the photo-import check step: a note, “N of M selected”, Select all sure / Select none, and filter chips with counts. Games and consoles in two groups. Each row: tick box, <b>now → after</b> (empty cover → IGDB cover; for consoles the logo plate), the item, and a tag in words. <b>Sure</b>: ticked, with “Other cover…” to open the normal picker. <b>To check</b>: not ticked, up to 3 candidates as a small radio group; picking one ticks the row (“Picked by you”). <b>No match</b> and <b>Failed</b>: no tick box, with “Search IGDB…” or “Try again”. Nothing is written before Save.", s3)}
  {section(4, "s4", "Save: progress, one item at a time", "Two at a time with <code>onlyIfEmpty: true</code>. Each row shows Waiting, Saving…, Saved, Skipped (409: it got an image meanwhile, e.g. from another device) or Failed (download failed, nothing changed). <b>Stop</b> asks first, keeps what is saved and leaves the rest untouched. Closing the dialog or leaving the page does the same, after the same question.", s4)}
  {section(5, "s5", "Summary", "Counts in words with icons: Saved, Skipped, Failed, Not changed. Failed items have Retry (one) and “Retry 1 failed” (all). “Not changed” lists the rows left to check, with no match or with a failed search, with a hint to fix them from each sheet. Done closes the dialog, back to Settings, where the counts are updated.", s5)}
  <section class="sec" aria-labelledby="s6"><div><h2 class="sec-h" id="s6"><span class="num">6</span>Phone 390 px</h2>
    <p class="sec-sub">Full-screen dialog, same steps (only the current step name is written). Review rows stack: tick, now → after, title; candidates take the full width under the row. Filter chips scroll sideways. Buttons pinned at the bottom, 48 px.</p></div>
    <div class="phones">{phones}</div></section>
</div>'''
    body = main + spec(
        "Find missing images, IGDB batch fill (ADR-19)",
        ["<b>Entry</b>: Settings → IGDB images → “Find missing images…” (only when IGDB is configured and something is missing). Route or dialog: a dialog over Settings is enough (the CTO may prefer <code>/settings/igdb-fill</code>).",
         "<b>Steps</b>: 1 Choose (two kinds with counts) → 2 Find (progress, tally, Cancel / Stop and review) → 3 Review (note, N of M selected, Select all sure / none, chips All / Sure / To check / No match / Failed, two groups, rows with now → after, tag, candidates, actions) → 4 Save (progress, per-row state, Stop with a question) → 5 Summary (Saved / Skipped / Failed / Not changed, Retry).",
         "<b>Rows to check</b> show up to 3 candidates; “Search IGDB…” and “Other cover… / Other logo…” open the normal pickers stacked over the dialog; a pick there ticks the row.",
         "Toast when the dialog closes after saving: “14 images saved from IGDB”."],
        ["List: client-side from the games and consoles already loaded (<code>coverUrl</code> / <code>imageUrl</code> null).",
         "Find: <code>GET /api/games/:id/igdb-suggestion</code> and <code>GET /api/consoles/:id/igdb-suggestion</code> → <code>{ candidates (≤ 3), confident }</code>, 2 in flight. <code>confident</code> → “Sure” (first candidate); not confident with candidates → “To check”; no candidate → “No match”; error → “Failed”.",
         "Save: <code>POST /api/games/:id/igdb-cover</code> / <code>POST /api/consoles/:id/igdb-logo</code> with <code>{ imageId, onlyIfEmpty: true }</code>, 2 in flight. 409 → Skipped, 502 / 504 → Failed, 429 → wait <code>Retry-After</code> then retry once.",
         "Nothing is kept on the server between steps: closing the dialog forgets the matches."],
        ["<b>Backend:</b> nothing beyond ADR-19.",
         "<b>Frontend:</b> new <code>IgdbBatch</code> dialog, reusing the photo-import check-step styles (rows, tick boxes, notice, counters) and the pickers of <code>igdb-cover.html</code> / <code>igdb-logos.html</code>. A small queue (2 at a time, cancel with <code>AbortController</code>), and a “leave the page?” guard while Find or Save runs.",
         "Speed: IGDB allows 4 calls a second, so 22 items take about 10 s to find; the copy says “about a second for every 4 items”."],
        ("Accessibility", ["Steps are an ordered list with <code>aria-current=\"step\"</code>; each step moves focus to the dialog body heading or the first control.",
                           "Progress: <code>role=\"progressbar\"</code> with value / max, plus a polite live line (“Searching IGDB… 9 of 22”), throttled to every 5 items so screen readers are not flooded.",
                           "Rows: the tick box is named “Save a cover for Resistance” and described by the sub line. Candidates are a radio group named after the item. Tags are words + icons (Sure match / Check: pick one / No match / IGDB did not answer / Picked by you), never colour only; disabled tick boxes for rows that cannot be saved.",
                           "Filter chips are toggle buttons (<code>aria-pressed</code>) with counts. 44 px targets on the phone. The Stop question focuses “Keep saving”."]))
    return doc("igdb-batch.html", "IGDB · Batch fill", body, title="IGDB images: Find missing images", head_extra=css)
