"""ROM-92 / ROM-93, release 0.6.0: "Search something else" in the photo-import check step,
and "Link to RAWG" / "Fix RAWG link" on a game sheet, with a before/after confirmation step."""
from common import *  # noqa: F401,F403
from common import e
import pages_photo as P

# ------------------------------------------------------------------ sample data
# RAWG search results: (title, year, platforms, hue, note) - note: None | "now" (current link) | "dup:<text>"
RES_MADDEN = [
    ("Madden NFL 25", 2013, ["PS4", "PS3", "Xbox One", "Xbox 360"], 100, None),
    ("Madden NFL 13", 2012, ["PS3", "Xbox 360", "Wii U", "PS Vita"], 104, None),
    ("Madden NFL 12", 2011, ["PS3", "Xbox 360", "Wii"], 96, None),
    ("Madden NFL 11", 2010, ["PS3", "Xbox 360", "Wii", "PSP"], 95, None),
    ("Madden NFL 10", 2009, ["PS3", "Xbox 360", "Wii", "PS2"], 90, None),
]
RES_PERSONA = [
    ("Persona 5", 2016, ["PS4", "PS3"], 352, "now"),
    ("Persona 5 Royal", 2019, ["PS4", "PS5", "Switch", "PC", "Xbox One"], 345, None),
    ("Persona 5 Strikers", 2020, ["PS4", "Switch", "PC"], 330, None),
    ("Persona 5 Tactica", 2023, ["PS5", "Switch", "PC", "Xbox Series X"], 320, None),
    ("Persona 5: Dancing in Starlight", 2018, ["PS4", "PS Vita"], 300, None),
]
RES_ZELDA = [
    ("The Legend of Zelda: Breath of the Wild", 2017, ["Switch", "Wii U"], 150, "dup:Wii U"),
    ("The Legend of Zelda: Tears of the Kingdom", 2023, ["Switch"], 150, "dup:Switch"),
    ("The Legend of Zelda: Breath of the Wild - The Champions' Ballad", 2017, ["Switch", "Wii U"], 160, None),
    ("Hyrule Warriors: Age of Calamity", 2020, ["Switch"], 30, None),
]

ZELDA_DESC = "Forget everything you know about The Legend of Zelda games. Step into a world of discovery, exploration and adventure, where you climb, glide and cook your way across a vast open Hyrule."
P5_DESC_OLD = "Persona 5 is a role-playing game where high-school students lead double lives as Phantom Thieves, stealing the hearts of corrupt adults in modern Tokyo."
P5_DESC_NEW = "Persona 5 Royal adds a new character, a new semester, a new area of Tokyo and new story content to the original Phantom Thieves adventure."

CSS = '''
.sec { display: grid; gap: 14px; }
.sec-h { font-size: 22px; font-weight: 800; display: flex; align-items: center; gap: 10px; }
.sec-h .num { display: inline-grid; place-items: center; width: 30px; height: 30px; border-radius: 50%; background: var(--accent-soft); color: var(--accent-text); font-size: 15px; }
.sec-sub { color: var(--text-2); margin-top: 2px; max-width: 92ch; }
.trio { display: grid; grid-template-columns: repeat(3, 1fr); gap: 20px; align-items: start; }
.frame.flat { padding: 20px; background: var(--bg); border: 1px solid var(--border); }
.frame.flat > .frame-inner { max-width: 100%; }
.var-tag { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; font-weight: 800; letter-spacing: .06em; text-transform: uppercase; padding: 3px 10px; border-radius: 999px; background: var(--surface-3); color: var(--text-2); }
.var-tag.rec { background: var(--accent); color: var(--on-accent); }
.stack { position: relative; }
.stack > .dialog.under { opacity: .55; filter: saturate(.6); pointer-events: none; }
.stack > .scrim { position: absolute; inset: 0; background: rgb(5 7 12 / .45); border-radius: 16px; }
.stack > .over { position: absolute; left: 50%; top: 54px; translate: -50% 0; width: min(560px, calc(100% - 32px)); z-index: 3; }

/* ---- Row action in the check step ---- */
.link-btn { all: unset; box-sizing: border-box; display: inline-flex; align-items: center; gap: 6px; min-height: 32px; padding: 4px 8px 4px 6px; margin-left: -6px; border-radius: 8px;
  font-size: 14px; font-weight: 700; color: var(--accent-text); cursor: pointer; justify-self: start; white-space: nowrap; }
.link-btn:hover { background: var(--accent-soft); }
.link-btn:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
.link-btn .icon { width: 16px; height: 16px; }
.t-actions { display: flex; flex-wrap: wrap; gap: 2px 12px; align-items: center; }
.mini.picked { border-color: color-mix(in srgb, var(--accent) 60%, transparent); background: var(--accent-soft); color: var(--accent-text); }
.row.flash { box-shadow: inset 0 0 0 2px var(--accent); }
.ba { display: grid; grid-template-columns: 1fr; gap: 6px; }
.ba > .arrow { color: var(--muted); justify-self: center; rotate: 90deg; }
.ba .rows { border: 1px solid var(--border); border-radius: 12px; overflow: hidden; background: var(--surface); }
.ba .row { border-bottom: 0; }
.ba-cap { font-size: 13px; font-weight: 700; color: var(--muted); margin-bottom: 6px; text-transform: uppercase; letter-spacing: .04em; }

/* ---- Inline candidates (variant B) ---- */
.cands { display: flex; flex-wrap: wrap; gap: 6px; }
.cand { all: unset; box-sizing: border-box; display: grid; grid-template-columns: 30px minmax(0, 1fr); gap: 8px; align-items: center; padding: 4px 10px 4px 4px; min-height: 44px; max-width: 220px;
  border-radius: 10px; border: 1px solid var(--border); background: var(--surface); cursor: pointer; font-size: 13px; line-height: 1.25; }
.cand .cover { width: 30px; border-radius: 3px; box-shadow: none; } .cand .cover .cover-title { display: none; }
.cand b { display: block; font-size: 13px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .cand small { color: var(--muted); font-size: 12.5px; }
.cand[aria-pressed="true"] { border-color: var(--accent); background: var(--accent-soft); box-shadow: inset 0 0 0 1px var(--accent); }
.cand:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.cand.more { grid-template-columns: auto; padding: 4px 12px; color: var(--accent-text); font-weight: 700; display: inline-flex; gap: 6px; }
.row.vb { grid-template-columns: 28px 48px minmax(0, 1fr) 160px 140px; }

/* ---- Search dialog ---- */
.sd { max-width: 560px; }
.sd .dialog-head { padding: 14px 20px; }
.sd .dialog-head h2 { font-size: 18px; }
.sd .dialog-body { padding: 16px 20px; gap: 12px; }
.sd .dialog-foot { padding: 12px 20px; }
.sd-for { font-size: 14px; color: var(--text-2); }
.sd-for q { font-family: ui-monospace, "Cascadia Mono", Consolas, monospace; font-size: 13px; }
.sd-form { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 8px; }
.sd-form .search .input { padding-right: 12px; }
.sd-label { font-size: 14px; font-weight: 700; }
.sd-count { font-size: 13px; color: var(--muted); }
.rl { list-style: none; margin: 0; padding: 0; display: grid; gap: 4px; max-height: 360px; overflow: auto; }
.rr { all: unset; box-sizing: border-box; width: 100%; display: grid; grid-template-columns: 72px minmax(0, 1fr) auto; gap: 12px; align-items: center; padding: 6px 8px; min-height: 56px; border-radius: 10px; border: 1px solid transparent; cursor: pointer; }
.rr:hover { background: var(--surface-2); }
.rr:focus-visible { outline: 2px solid var(--accent); outline-offset: 0; }
.rr.is-focus { outline: 2px solid var(--accent); outline-offset: 0; }
.rr .cover { border-radius: 6px; box-shadow: none; } .rr .cover .cover-title { display: none; }
.rr b { display: block; font-size: 15px; line-height: 1.3; }
.rr small { display: block; font-size: 13px; color: var(--muted); }
.rr .tag { font-size: 12px; font-weight: 700; padding: 2px 8px; border-radius: 999px; border: 1px solid var(--border-strong); color: var(--text-2); white-space: nowrap; }
.rr .tag.now { border-color: color-mix(in srgb, var(--accent) 60%, transparent); color: var(--accent-text); background: var(--accent-soft); }
.rr .tag.dup { border-color: color-mix(in srgb, #f5a623 70%, transparent); background: color-mix(in srgb, #f5a623 14%, var(--surface)); color: var(--text); }
.rr[aria-disabled="true"] { cursor: default; opacity: .7; }
.rr[aria-disabled="true"]:hover { background: transparent; }
.sk { display: grid; grid-template-columns: 72px 1fr; gap: 12px; align-items: center; padding: 6px 8px; }
.sk i { display: block; border-radius: 6px; background: var(--surface-3); }
.sk i:first-child { aspect-ratio: 16 / 9; }
.sk span { display: grid; gap: 6px; } .sk span i { height: 12px; } .sk span i + i { width: 55%; height: 10px; }
@keyframes rl-shimmer { 0%, 100% { opacity: 1; } 50% { opacity: .5; } }
.sk i { animation: rl-shimmer 1.4s linear infinite; }
:root[data-motion="reduced"] .sk i { animation: none; } :root[data-motion="off"] .sk i { animation: none; }
@media (prefers-reduced-motion: reduce) { .sk i { animation: none; } }
.sd .empty { padding: 14px 8px; }
.sd .banner p { font-size: 14px; color: var(--text-2); margin-top: 2px; }
.sd .banner b { display: block; }

/* ---- Confirmation (before / after) ---- */
.cf { max-width: 680px; }
.cf .dialog-head .icon-btn.back { margin-left: 0; }
.cf .dialog-head .icon-btn:last-child { margin-left: auto; }
.picked-line { display: grid; grid-template-columns: 72px minmax(0, 1fr); gap: 12px; align-items: center; padding: 8px; border-radius: 10px; background: var(--surface-2); }
.picked-line .cover { border-radius: 6px; box-shadow: none; } .picked-line .cover .cover-title { display: none; }
.picked-line small { display: block; font-size: 13px; color: var(--muted); }
table.ba-t { width: 100%; border-collapse: collapse; font-size: 15px; }
table.ba-t th, table.ba-t td { text-align: left; vertical-align: top; padding: 10px 8px; border-bottom: 1px solid var(--border); }
table.ba-t thead th { font-size: 12px; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; color: var(--muted); padding-top: 0; }
table.ba-t tbody th { font-weight: 700; width: 112px; color: var(--text-2); font-size: 14px; }
table.ba-t td.now { color: var(--text-2); width: 40%; }
table.ba-t td.after { font-weight: 600; }
table.ba-t .same { font-weight: 500; color: var(--muted); font-size: 14px; display: inline-flex; gap: 6px; align-items: center; }
table.ba-t .kept { font-weight: 600; color: var(--success); display: inline-flex; gap: 6px; align-items: center; font-size: 14px; }
table.ba-t .none { color: var(--muted); font-style: italic; font-weight: 500; }
table.ba-t .chg { display: inline-block; font-size: 11.5px; font-weight: 800; letter-spacing: .05em; text-transform: uppercase; color: var(--accent-text); margin-bottom: 2px; }
table.ba-t .clamp { display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; font-size: 14px; line-height: 1.45; }
table.ba-t td.after .clamp { font-weight: 500; }
table.ba-t .chips { gap: 4px; } table.ba-t .chip { font-size: 13px; min-height: 26px; padding: 2px 10px; }
.cv { display: flex; gap: 10px; align-items: center; }
.cv .cover { width: 52px; border-radius: 5px; box-shadow: none; flex: none; } .cv .cover .cover-title { display: none; }
.cover.upl { background: repeating-linear-gradient(135deg, hsl(var(--h) 30% 42%) 0 8px, hsl(var(--h) 30% 36%) 8px 16px); }
.upl-badge { font-size: 12px; font-weight: 700; color: var(--text-2); }
.keep { display: flex; gap: 8px; align-items: center; margin-top: 8px; font-size: 14px; font-weight: 600; color: var(--text); cursor: pointer; min-height: 32px; }
.keep input { width: 18px; height: 18px; margin: 0; accent-color: var(--accent); }
.struck { text-decoration: line-through; text-decoration-thickness: 1px; color: var(--muted); font-weight: 500; }
.untouched { font-size: 14px; color: var(--text-2); display: flex; gap: 8px; align-items: flex-start; }
.untouched .icon { color: var(--success); margin-top: 2px; flex: none; }
.cf .banner p { font-size: 14px; color: var(--text-2); margin-top: 2px; }
.cf .banner b { display: block; }

/* ---- Game sheet crops ---- */
.gs { background: var(--surface); border: 1px solid var(--border); border-radius: 16px; overflow: hidden; }
.gs-hero { height: 84px; background: radial-gradient(80% 140% at 20% 0%, hsl(var(--h) 80% 55% / .55), transparent 60%), linear-gradient(120deg, hsl(var(--h) 55% 32%), hsl(calc(var(--h) + 40) 50% 18%)); }
.gs-grid { display: grid; grid-template-columns: 200px minmax(0, 1fr); gap: 28px; padding: 0 28px 24px; margin-top: -56px; }
.gs-cover { display: grid; gap: 12px; align-content: start; }
.gs-cover .cover { box-shadow: var(--pop-shadow); }
.gs-actions { display: grid; gap: 8px; }
.gs-actions .btn { justify-content: flex-start; }
.gs-info { display: grid; gap: 12px; align-content: start; padding-top: 70px; }
.gs-info h3 { font-size: 26px; font-weight: 800; letter-spacing: -.01em; line-height: 1.2; }
.gs .meta { display: flex; flex-wrap: wrap; gap: 10px 32px; margin: 4px 0 0; padding-top: 12px; border-top: 1px solid var(--border); }
.gs .meta dt { font-size: 13px; color: var(--muted); } .gs .meta dd { margin: 0; font-weight: 600; font-size: 15px; }
.gs .meta .off { font-weight: 500; color: var(--text-2); font-size: 14px; }
.btn .new-dot { width: 8px; height: 8px; border-radius: 50%; background: var(--accent); margin-left: auto; }
.hl { position: relative; display: grid; }
.hl > .btn { justify-content: flex-start; }
.hl::after { content: ""; position: absolute; inset: -4px; border: 2px dashed var(--accent); border-radius: 12px; pointer-events: none; }
.callout { font-size: 13px; font-weight: 700; color: var(--accent-text); display: flex; gap: 6px; align-items: center; }
.desc-s { font-size: 14px; color: var(--text-2); max-width: 62ch; }

/* ---- Phone ---- */
.phone .m-detail .head .cover.upl { box-shadow: var(--pop-shadow); }
.phone .m-detail .band { height: 150px; background: radial-gradient(80% 140% at 20% 0%, hsl(var(--h) 80% 55% / .55), transparent 60%), linear-gradient(120deg, hsl(var(--h) 55% 32%), hsl(calc(var(--h) + 40) 50% 18%)); }
.phone .m-detail .head { display: grid; grid-template-columns: 120px 1fr; gap: 14px; align-items: end; padding: 0 16px; margin-top: -90px; }
.phone .m-detail .head h1 { font-size: 21px; font-weight: 800; line-height: 1.2; }
.phone .m-detail .body { display: grid; gap: 14px; padding: 16px; }
.phone .m-detail .segmented { display: grid; grid-template-columns: repeat(4, 1fr); }
.phone .m-detail .segmented button { justify-content: center; padding: 6px 4px; font-size: 13px; }
.phone .m-detail .actions { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.phone .m-detail .actions .btn { min-height: 46px; justify-content: center; }
.phone .m-detail .meta-m { font-size: 14px; color: var(--muted); border-top: 1px solid var(--border); padding-top: 12px; }
.m-back { position: absolute; top: 52px; left: 12px; z-index: 5; background: rgb(0 0 0 / .45); color: #fff; }
.psheet-scrim { position: absolute; inset: 0; background: rgb(5 7 12 / .55); z-index: 45; }
.psheet { position: absolute; inset: auto 0 0 0; z-index: 46; background: var(--surface); border-radius: 20px 20px 0 0; display: grid; grid-template-rows: auto auto minmax(0, 1fr) auto; max-height: 92%; }
.psheet.full { height: 92%; }
.psheet .grab { width: 40px; height: 5px; border-radius: 9px; background: var(--surface-3); justify-self: center; margin: 8px 0 2px; }
.psheet .ph-head { display: flex; align-items: center; gap: 8px; padding: 4px 12px 8px 16px; }
.psheet .ph-head h2 { font-size: 17px; font-weight: 800; }
.psheet .ph-head .icon-btn:last-child { margin-left: auto; }
.psheet .ph-body { overflow: auto; padding: 4px 16px 16px; display: grid; gap: 12px; align-content: start; }
.psheet .ph-foot { display: grid; grid-template-columns: 1fr 1.4fr; gap: 10px; padding: 12px 16px 28px; border-top: 1px solid var(--border); background: var(--surface-2); }
.psheet .ph-foot.one { grid-template-columns: 1fr; }
.psheet .ph-foot .btn { min-height: 48px; justify-content: center; }
.psheet .rl { max-height: none; }
.psheet .rr { grid-template-columns: 64px minmax(0, 1fr); min-height: 60px; }
.psheet .rr .tag { grid-column: 2; justify-self: start; }
.psheet .sd-form { grid-template-columns: minmax(0, 1fr) 48px; }
.psheet .sd-form .btn { min-height: 44px; padding: 0; justify-content: center; }
.psheet .btn-text-wide { display: none; }
.psheet .search .input { min-height: 44px; }
.bf { display: grid; gap: 4px; padding: 10px 12px; border: 1px solid var(--border); border-radius: 12px; }
.bf > b { font-size: 12px; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; color: var(--muted); }
.bf .l { display: grid; grid-template-columns: 46px minmax(0, 1fr); gap: 8px; font-size: 14px; align-items: start; }
.bf .l > span:first-child { font-size: 12.5px; color: var(--muted); padding-top: 1px; }
.bf .l .v-now { color: var(--text-2); } .bf .l .v-new { font-weight: 700; }
.bf.same { grid-template-columns: auto 1fr; display: grid; align-items: center; }
.bf.same > span { justify-self: end; font-size: 13px; color: var(--muted); }
.bf .clamp { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.bf .cv .cover { width: 40px; }
.phone .row .t-actions .link-btn { min-height: 44px; }
.phone .ba-crop { padding: 0; }
.phone-cap-note { font-size: 13px; color: var(--muted); font-weight: 500; }

/* ---- Toast ---- */
.toast-s { display: inline-flex; align-items: center; gap: 12px; padding: 8px 8px 8px 18px; min-height: 48px; background: var(--text); color: var(--bg); border-radius: 999px; box-shadow: var(--pop-shadow); font-size: 15px; font-weight: 600; }
.toast-s .icon { color: var(--bg); }
.phone .toast-s { position: absolute; left: 50%; translate: -50% 0; bottom: 104px; z-index: 50; white-space: nowrap; font-size: 14px; }

/* ---- Motion table ---- */
table.spec-t { width: 100%; border-collapse: collapse; font-size: 14px; background: var(--surface); border: 1px solid var(--border); border-radius: 12px; overflow: hidden; }
table.spec-t th, table.spec-t td { text-align: left; padding: 9px 12px; border-bottom: 1px solid var(--border); vertical-align: top; }
table.spec-t thead th { background: var(--surface-2); font-size: 12px; text-transform: uppercase; letter-spacing: .05em; color: var(--muted); }
table.spec-t td:nth-child(2), table.spec-t td:nth-child(3) { white-space: nowrap; font-variant-numeric: tabular-nums; }

/* ---- Live motion demo ---- */
.demo-bar { display: flex; flex-wrap: wrap; gap: 10px 20px; align-items: center; }
.demo-bar .lbl { font-size: 13px; font-weight: 700; color: var(--muted); text-transform: uppercase; letter-spacing: .05em; }
.demo-stage { position: relative; overflow: hidden; border: 1px solid var(--border); border-radius: 16px; background: var(--bg); min-height: 460px; margin: 0 auto; max-width: 1100px; width: 100%; container-type: inline-size; }
.demo-stage.narrow { max-width: 390px; border: 10px solid #0c0d10; border-radius: 28px; }
.demo-in { padding: 18px; display: grid; gap: 16px; }
.demo-in .rows { border: 1px solid var(--border); border-radius: 12px; overflow: hidden; background: var(--surface); }
.demo-in .row:last-child { border-bottom: 0; }
.demo-scrim { position: absolute; inset: 0; background: rgb(5 7 12 / .5); z-index: 20; }
.demo-dlg { position: absolute; z-index: 21; left: 50%; top: 40px; translate: -50% 0; width: min(560px, calc(100% - 32px)); }
.demo-dlg .dialog { max-width: none; }
@container (max-width: 480px) {
  .demo-dlg { left: 0; right: 0; top: auto; bottom: 0; translate: none; width: auto; }
  .demo-dlg .dialog { border-radius: 20px 20px 0 0; border: 0; }
  .demo-in .row { grid-template-columns: 24px 44px minmax(0, 1fr); }
  .demo-in .row .ps { grid-column: 2 / -1; display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  .demo-in .rows-head { display: none; }
  .demo-gs .gs-grid { grid-template-columns: 1fr; margin-top: -40px; padding: 0 14px 16px; }
  .demo-gs .gs-cover { grid-template-columns: 110px 1fr; align-items: end; }
  .demo-gs .gs-info { padding-top: 0; }
  table.ba-t thead { display: none; }
  table.ba-t tr { display: grid; grid-template-columns: 1fr 1fr; }
  table.ba-t tbody th { grid-column: 1 / -1; width: auto; padding-bottom: 0; border: 0; }
  table.ba-t td.now { width: auto; }
}
.demo-toast { position: absolute; left: 50%; translate: -50% 0; bottom: 16px; z-index: 30; }
.demo-note { font-size: 14px; color: var(--muted); }
.demo-dlg h2[tabindex="-1"]:focus { outline: none; }

@media (max-width: 1100px) { .trio { grid-template-columns: 1fr; } .stack > .over { position: relative; left: auto; top: auto; translate: none; margin: -40% auto 0; } }
@media (max-width: 760px) { .gs-grid { grid-template-columns: 1fr; margin-top: -40px; } .gs-info { padding-top: 0; } table.ba-t tbody th { width: 80px; } }
'''


# ------------------------------------------------------------------ helpers
def thumb(hue, cls="wide"):
    return f'<div class="cover {cls}" style="--h:{hue}" aria-hidden="true"></div>'


def plats(ps, n=4):
    return ", ".join(ps[:n]) + (f" +{len(ps) - n}" if len(ps) > n else "")


def result_item(r, key, i, focus=False, mode="photo"):
    t, y, ps, hue, note = r
    tag = ""
    if note == "now":
        tag = '<span class="tag now">Linked now</span>'
    elif note and note.startswith("dup:"):
        tag = f'<span class="tag dup">In your collection ({e(note[4:])})</span>'
    dis = ' aria-disabled="true"' if note == "now" else ""
    label = f"{t}, {y}, {plats(ps, 9)}" + (", linked now" if note == "now" else "")
    return (f'<li><button class="rr{" is-focus" if focus else ""}" type="button" id="{key}-o{i}"{dis} aria-label="{e(label)}">'
            f'{thumb(hue)}<span><b>{e(t)}</b><small>{y} · {e(plats(ps))}</small></span>{tag}</button></li>')


def search_body(key, query, results=None, state="results", focus=None, mode="photo", spine=None, err=None):
    """state: results | loading | none | error | ratelimit"""
    if spine:
        sub = f'<p class="sd-for">Row: read on the spine <q>{e(spine)}</q></p>'
    else:
        sub = f'<p class="sd-for">Pick the RAWG game that matches <b>{e(query)}</b>. Nothing changes until you confirm.</p>' if mode == "game" else ""
    form = f'''<form class="sd-form" role="search" onsubmit="return false">
      <div class="search">{icon("search")}<label class="sr-only" for="{key}-q">Search RAWG</label><input class="input" id="{key}-q" type="search" value="{e(query)}" autocomplete="off"></div>
      <button class="btn" type="submit" aria-label="Search">{icon("search", "icon-sm")}<span class="btn-text-wide">Search</span></button></form>'''
    if state == "loading":
        sk = "".join('<div class="sk" aria-hidden="true"><i></i><span><i></i><i></i></span></div>' for _ in range(3))
        out = f'<p class="sd-count" role="status">Searching RAWG…</p>{sk}'
    elif state == "none":
        out = f'''<div class="empty" role="status">{icon("search", "icon-lg")}<h3>No game found for “{e(query)}”</h3>
      <p>Check the spelling, or try fewer words (for example only the main title).</p></div>'''
    elif state == "error":
        out = f'''<div class="banner err" role="alert">{icon("cloud-off")}<div><b>RAWG is not responding</b><p>{err or "The search took too long or RAWG is down. Nothing was changed."} Try again in a moment.</p>
      <button class="btn btn-sm" type="button" style="margin-top:8px">{icon("refresh", "icon-sm")}Try again</button></div></div>'''
    elif state == "ratelimit":
        out = f'''<div class="banner warn" role="alert">{icon("clock")}<div><b>Too many searches in a short time</b><p>Wait a few seconds, then search again. Nothing was changed.</p></div></div>'''
    else:
        items = "".join(result_item(r, key, i, focus == i, mode) for i, r in enumerate(results))
        out = f'<p class="sd-count" role="status">{len(results)} results from RAWG</p><ul class="rl" aria-label="RAWG results">{items}</ul>'
    return f'{sub}{form}{out}'


def search_dialog(key, query, results=None, state="results", focus=None, mode="photo", spine=None, title=None, err=None):
    title = title or ("Search something else" if mode == "photo" else "Link to RAWG")
    return f'''<div class="dialog sd" role="dialog" aria-modal="true" aria-labelledby="{key}-h">
  <div class="dialog-head"><h2 id="{key}-h">{e(title)}</h2><button class="icon-btn" type="button" aria-label="Close">{icon("x")}</button></div>
  <div class="dialog-body">{search_body(key, query, results, state, focus, mode, spine, err)}</div>
  <div class="dialog-foot"><button class="btn" type="button">Cancel</button></div>
</div>'''


def psheet(key, title, body, foot, full=True, back=False):
    b = f'<button class="icon-btn" type="button" aria-label="Back to results">{icon("chevron-left")}</button>' if back else ""
    return f'''<div class="psheet-scrim" aria-hidden="true"></div>
<div class="psheet{" full" if full else ""}" role="dialog" aria-modal="true" aria-labelledby="{key}-h"><span class="grab" aria-hidden="true"></span>
  <div class="ph-head">{b}<h2 id="{key}-h">{e(title)}</h2><button class="icon-btn" type="button" aria-label="Close">{icon("x")}</button></div>
  <div class="ph-body">{body}</div>{foot}
</div>'''


# ------------------------------------------------------------------ check-step rows
def prow(i, r, key, picked=None, action=True, flash=False, variant=None, cand_sel=0, apply_all=None):
    """Photo-import row (same as photo-import.html) + the new "Search something else" action.
    picked: (title, year, hue) chosen in the search dialog -> becomes the selected title, row ticked."""
    det, hint, pre, matches, dup = r
    rid = f"{key}-r{i}"
    on = P.ticked(r) or bool(picked)
    platform = apply_all or hint
    if picked:
        opts = f'<option selected>{e(picked[0])} ({picked[1]})</option>' + "".join(f'<option>{e(t)} ({y})</option>' for t, y, _ in matches)
        name = picked[0]
    else:
        opts = "".join(f'<option{" selected" if j == 0 else ""}>{e(t)} ({y})</option>' for j, (t, y, _) in enumerate(matches))
        name = matches[0][0] if matches else "this row"
    if picked or matches:
        title = (f'<label class="sr-only" for="{rid}-t">Title</label><select class="select" id="{rid}-t">{opts}'
                 f'<option value="type">Type a title…</option></select>')
        cov = P.thumb_cover(picked[2] if picked else matches[0][2])
    else:
        title = f'<label class="sr-only" for="{rid}-t">Title</label><input class="input" id="{rid}-t" placeholder="No match. Type the title">'
        cov = P.thumb_cover(missing=True)
    if variant == "B" and matches and not picked:
        cs = "".join(
            f'<button class="cand" type="button" aria-pressed="{"true" if j == cand_sel else "false"}" aria-label="{e(t)}, {y}">{P.thumb_cover(h)}<span><b>{e(t)}</b><small>{y}</small></span></button>'
            for j, (t, y, h) in enumerate(matches[:3]))
        cs += f'<button class="cand more" type="button">{icon("search", "icon-sm")}Search something else</button>'
        title = f'<div class="cands" role="group" aria-label="Matches for {e(det)}">{cs}</div>'
        action = False
    tags = []
    if dup:
        tags.append(f'<span class="mini dup">{icon("alert")}Already in your collection ({e(hint)})</span>')
    if picked:
        tags.append(f'<span class="mini picked">{icon("check")}Picked by you</span>')
    elif matches and not pre:
        tags.append(f'<span class="mini">{icon("info")}Unsure match</span>')
    invalid = on and not platform
    if invalid:
        tags.append(f'<span class="mini err" id="{rid}-perr">{icon("alert")}Choose a platform</span>')
    act = (f'<button class="link-btn" type="button" aria-describedby="{rid}-read">{icon("search")}Search something else</button>' if action else "")
    tag_html = "".join(tags)
    line = f'<div class="t-actions">{act}{tag_html}</div>' if (act or tag_html) else ""
    p_hint = '<span class="p-hint">Read on the spine</span>' if hint and not apply_all else ""
    return f'''<li class="row{" on" if on else ""}{" flash" if flash else ""}">
  <input type="checkbox"{" checked" if on else ""} aria-label="Add {e(name)}" aria-describedby="{rid}-read">
  {cov}
  <div class="t-cell">{title}<span class="read" id="{rid}-read">Read: <q>{e(det)}</q></span>{line}</div>
  <div class="ps"><div class="p-cell">{P.plat_select(platform, rid, invalid)}{p_hint}</div><div class="s-cell">{P.status_select(rid)}</div></div>
</li>'''


R = {r[0]: r for r in P.ROWS}
SAMPLE = [R["BLOODBORNE"], R["RESISTANCE"], R["MADDENNE"], R["DEATH STRANDING"], R["FLPLAYERS"]]
MADDEN13 = ("Madden NFL 13", 2012, 104)


def check_dialog(key, rows_html, n_sel, total, phone=False, variant=None):
    head = "" if phone else '<div class="rows-head" aria-hidden="true"><span>Title</span><span>Platform</span><span>Status</span></div>'
    return f'''<div class="dialog wide" role="dialog" aria-modal="true" aria-labelledby="{key}-h">
  <div class="dialog-head"><h1 id="{key}-h">Check the suggestions</h1><button class="icon-btn" type="button" aria-label="Close">{icon("x")}</button></div>
  <div class="dialog-body">
    <div class="banner warn notice" role="note">{icon("info")}<span>These are suggestions. Check every row before adding.</span></div>
    <div class="v-bar"><span class="v-count" aria-live="polite">{n_sel} of {total} selected</span>
      <span class="btn-group"><button class="btn btn-sm" type="button">Select all</button><button class="btn btn-sm" type="button">Select none</button></span></div>
    <div>{head}<ul class="rows" aria-label="Suggested games">{rows_html}<li class="more-rows">… {total - 5} more rows</li></ul></div>
  </div>
  <div class="dialog-foot"><button class="btn" type="button">Cancel</button><button class="btn btn-primary" type="button">{icon("plus", "icon-sm")}<span>Add {n_sel} games</span></button></div>
</div>'''


def sample_rows(key, picked_madden=False, flash=False, variant=None):
    out = ""
    for i, r in enumerate(SAMPLE, 1):
        pk = MADDEN13 if (picked_madden and r[0] == "MADDENNE") else None
        out += prow(i, r, key, picked=pk, flash=flash and pk is not None, variant=variant)
    return out


# ------------------------------------------------------------------ game sheet crops
def gs_desktop(kind, key, hl=False, metadata=True):
    """kind: 'unlinked' (manual Zelda with uploaded cover) | 'linked' (Persona 5, linked to the wrong RAWG game)."""
    if kind == "unlinked":
        t, plat, hue, date, genres, desc = "Zelda Breath of the Wild (Collector's)", "Switch", 150, None, ["Adventure"], None
        cov = f'<div class="cover upl" style="--h:{hue}" aria-hidden="true"><span class="cover-title">Your photo</span></div>'
        acts = [("edit", "Edit", False)]
        if metadata:
            acts.append(("link", "Link to RAWG", True))
        acts.append(("trash", "Delete", False))
        meta = ('<div><dt>Metadata</dt><dd class="off">Not linked to RAWG</dd></div>' if metadata else
                '<div><dt>Metadata</dt><dd class="off">Not linked · RAWG search is off on this server</dd></div>')
    else:
        t, plat, hue, date, genres, desc = "Persona 5", "PS4", 352, "2016-09-15", ["RPG"], P5_DESC_OLD
        cov = cover(("Persona 5", plat, "owned", None, date, genres, hue))
        acts = [("edit", "Edit", False)]
        if metadata:
            acts += [("refresh", "Refresh metadata", False), ("link", "Fix RAWG link", True)]
        acts.append(("trash", "Delete", False))
        meta = '<div><dt>Metadata</dt><dd>RAWG #3070</dd></div>'
    btns = ""
    for ic, lbl, new in acts:
        cls = "btn btn-danger-outline" if ic == "trash" else "btn"
        b = f'<button class="{cls}" type="button">{icon(ic, "icon-sm")}{lbl}</button>'
        if new and hl:
            b = f'<div class="hl">{b}</div>'
        btns += b
    date_chip = f'<span class="chip chip-static">{icon("calendar", "icon-sm")}{nice_date(date)}</span>' if date else ""
    d = f'<p class="desc-s">{e(desc)}</p>' if desc else ""
    return f'''<article class="gs" aria-label="Game sheet, {e(t)}"><div class="gs-hero" style="--h:{hue}" aria-hidden="true"></div>
  <div class="gs-grid"><div class="gs-cover">{cov}<div class="gs-actions">{btns}</div></div>
  <div class="gs-info"><div class="chips"><span class="chip chip-static">{icon("gamepad", "icon-sm")}{plat}</span>{date_chip}</div>
    <h3>{e(t)}</h3><div class="chips">{"".join(f'<span class="chip chip-static">{g}</span>' for g in genres)}</div>
    {d}
    <dl class="meta"><div><dt>Added</dt><dd>{"Nov 2, 2026" if kind == "unlinked" else "Nov 28, 2025"}</dd></div>{meta}</dl></div></div>
</article>'''


def gs_phone(kind, overlay="", metadata=True, toast=""):
    if kind == "unlinked":
        t, plat, hue, sub, genres = "Zelda Breath of the Wild (Collector's)", "Switch", 150, "Switch · no release date", ["Adventure"]
        cov = f'<div class="cover upl" style="--h:{hue}" aria-hidden="true"><span class="cover-title">Your photo</span></div>'
        acts = f'<button class="btn" type="button">{icon("edit", "icon-sm")}Edit</button>'
        acts += (f'<button class="btn" type="button">{icon("link", "icon-sm")}Link to RAWG</button>' if metadata else "")
        acts += f'<button class="btn btn-danger-outline" type="button"{"" if metadata else ""}>{icon("trash", "icon-sm")}Delete</button>'
        meta = "Not linked to RAWG" if metadata else "Not linked · RAWG search is off on this server"
        desc = ""
    elif kind == "fixed":
        t, plat, hue, sub, genres = "Persona 5 Royal", "PS4", 345, "PS4 · Oct 31, 2019", ["RPG", "Adventure"]
        cov = cover(("Persona 5 Royal", plat, "owned", None, None, [], hue))
        acts = (f'<button class="btn" type="button">{icon("edit", "icon-sm")}Edit</button><button class="btn" type="button">{icon("refresh", "icon-sm")}Refresh</button>'
                f'<button class="btn" type="button">{icon("link", "icon-sm")}Fix RAWG link</button><button class="btn btn-danger-outline" type="button">{icon("trash", "icon-sm")}Delete</button>')
        meta = "RAWG #58779 · updated just now"
        desc = f'<p class="muted" style="font-size:14px">{e(P5_DESC_NEW)}</p>'
    else:
        t, plat, hue, sub, genres = "Persona 5", "PS4", 352, "PS4 · Sep 15, 2016", ["RPG"]
        cov = cover(("Persona 5", plat, "owned", None, None, [], hue))
        acts = f'<button class="btn" type="button">{icon("edit", "icon-sm")}Edit</button>'
        if metadata:
            acts += (f'<button class="btn" type="button">{icon("refresh", "icon-sm")}Refresh</button>'
                     f'<button class="btn" type="button">{icon("link", "icon-sm")}Fix RAWG link</button>')
        acts += f'<button class="btn btn-danger-outline" type="button">{icon("trash", "icon-sm")}Delete</button>'
        meta = "RAWG #3070"
        desc = f'<p class="muted" style="font-size:14px">{e(P5_DESC_OLD)}</p>'
    seg = "".join(f'<button aria-pressed="{"true" if k == "owned" else "false"}">{STATUS_LABEL[k]}</button>' for k in ("owned", "playing", "completed", "wishlist"))
    inner = f'''<div class="scroll m-detail" style="padding-top:0"><button class="icon-btn m-back" aria-label="Back">{icon("chevron-left")}</button>
  <div class="band" style="--h:{hue}"></div>
  <div class="head">{cov}<div><h1>{e(t)}</h1><p class="muted" style="font-size:14px">{sub}</p></div></div>
  <div class="body">
    <div class="chips">{"".join(f'<span class="chip chip-static">{g}</span>' for g in genres)}</div>
    <div class="segmented" role="group" aria-label="Status">{seg}</div>
    {desc}
    <div class="actions">{acts}</div>
    <p class="meta-m">Metadata: {meta}</p>
  </div></div>{toast}{overlay}'''
    return inner


# ------------------------------------------------------------------ confirmation
def confirm_zelda(key, keep=False, err=None, loading=False):
    picked = RES_ZELDA[0]
    after_title = (f'<span class="struck">{e(picked[0])}</span>' if keep else f'<span class="chg">Replaced</span><br>{e(picked[0])}')
    now_title = ("Zelda Breath of the Wild (Collector's)" + (' <span class="kept">' + icon("check", "icon-sm") + 'Kept</span>' if keep else ""))
    rows = [
        ("Title", now_title, after_title + f'<label class="keep"><input type="checkbox"{" checked" if keep else ""}>Keep my title</label>'),
        ("Cover", f'<div class="cv"><div class="cover upl" style="--h:150" aria-hidden="true"></div><span class="upl-badge">Uploaded by you</span></div>',
         f'<span class="kept">{icon("lock", "icon-sm")}Your cover is kept</span>'),
        ("Release date", '<span class="none">None</span>', f'<span class="chg">Added</span><br>{nice_date("2017-03-03")}'),
        ("Genres", '<div class="chips"><span class="chip chip-static">Adventure</span></div>',
         '<span class="chg">Replaced</span><div class="chips"><span class="chip chip-static">Action</span><span class="chip chip-static">Adventure</span></div>'),
        ("Description", '<span class="none">None</span>', f'<span class="chg">Added</span><span class="clamp">{e(ZELDA_DESC)}</span>'),
    ]
    dup = f'''<div class="banner warn" role="note">{icon("info")}<div><b>Already in your collection as “The Legend of Zelda: Breath of the Wild” on Wii U</b>
      <p>That is fine if you own it on two platforms: both games keep their own platform, status and notes.</p></div></div>'''
    return confirm_dialog(key, "Link to RAWG", picked, rows, dup, err=err, loading=loading)


def confirm_persona(key):
    picked = RES_PERSONA[1]
    rows = [
        ("Title", "Persona 5", f'<span class="chg">Replaced</span><br>Persona 5 Royal<label class="keep"><input type="checkbox">Keep my title</label>'),
        ("Cover", f'<div class="cv">{thumb(352, "")}<span class="upl-badge">From RAWG</span></div>', f'<span class="chg">Replaced</span><div class="cv">{thumb(345, "")}</div>'),
        ("Release date", nice_date("2016-09-15"), f'<span class="chg">Replaced</span><br>{nice_date("2019-10-31")}'),
        ("Genres", '<div class="chips"><span class="chip chip-static">RPG</span></div>',
         '<span class="chg">Replaced</span><div class="chips"><span class="chip chip-static">RPG</span><span class="chip chip-static">Adventure</span></div>'),
        ("Description", f'<span class="clamp">{e(P5_DESC_OLD)}</span>', f'<span class="chg">Replaced</span><span class="clamp">{e(P5_DESC_NEW)}</span>'),
    ]
    return confirm_dialog(key, "Fix RAWG link", picked, rows, "")


def confirm_same(key):
    """Same values on both sides: shown as 'No change' rows."""
    picked = ("Hades", 2020, ["PC", "Switch", "PS5", "PS4", "Xbox One"], 355, None)
    same = f'<span class="same">{icon("check", "icon-sm")}No change</span>'
    rows = [("Title", "Hades", same), ("Cover", f'<div class="cv">{thumb(355, "")}<span class="upl-badge">From RAWG</span></div>', same),
            ("Release date", nice_date("2020-09-17"), same), ("Genres", "Action, Indie, RPG", same),
            ("Description", '<span class="none">None</span>', f'<span class="chg">Added</span><span class="clamp">A god-like rogue-like dungeon crawler where you defy the god of the dead as you hack and slash out of the Underworld.</span>')]
    return confirm_dialog(key, "Link to RAWG", picked, rows, "")


def confirm_dialog(key, title, picked, rows, dup, err=None, loading=False):
    t, y, ps, hue, _ = picked
    if loading:
        table = ('<p class="sd-count" role="status">Loading the details from RAWG…</p>' +
                 "".join('<div class="sk" aria-hidden="true" style="grid-template-columns:110px 1fr 1fr"><i style="aspect-ratio:auto;height:12px"></i><i style="aspect-ratio:auto;height:12px"></i><i style="aspect-ratio:auto;height:12px"></i></div>' for _ in range(5)))
    else:
        trs = "".join(f'<tr><th scope="row">{h}</th><td class="now">{a}</td><td class="after">{b}</td></tr>' for h, a, b in rows)
        table = f'''<table class="ba-t"><caption class="sr-only">What will be replaced</caption>
      <thead><tr><th scope="col">Field</th><th scope="col">Now</th><th scope="col">After</th></tr></thead><tbody>{trs}</tbody></table>'''
    error = ""
    if err:
        error = f'''<div class="banner err" role="alert">{icon("cloud-off")}<div><b>{err[0]}</b><p>{err[1]}</p></div></div>'''
    btn = (f'<button class="btn btn-primary" type="button">{icon("refresh", "icon-sm")}Try again</button>' if err else
           f'<button class="btn btn-primary" type="button"{" aria-disabled=\"true\" style=\"opacity:.55\"" if loading else ""}>{icon("check", "icon-sm")}Replace</button>')
    return f'''<div class="dialog cf" role="dialog" aria-modal="true" aria-labelledby="{key}-h">
  <div class="dialog-head"><button class="icon-btn back" type="button" aria-label="Back to results">{icon("chevron-left")}</button><h2 id="{key}-h">{title}: replace the game data?</h2><button class="icon-btn" type="button" aria-label="Close">{icon("x")}</button></div>
  <div class="dialog-body">
    {error}
    <div class="picked-line">{thumb(hue)}<div><b>{e(t)}</b><small>From RAWG · {y} · {e(plats(ps))}</small></div></div>
    {dup}
    {table}
    <p class="untouched">{icon("lock", "icon-sm")}<span>Not changed: platform, status, rating, notes, console link and dates added.</span></p>
  </div>
  <div class="dialog-foot"><button class="btn" type="button">Cancel</button>{btn}</div>
</div>'''


def confirm_phone_body(keep=False, kind="zelda"):
    if kind == "zelda":
        t, y, ps, hue, _ = RES_ZELDA[0]
        title_now = "Zelda Breath of the Wild (Collector's)"
        title_new = f'<span class="struck">{e(t)}</span>' if keep else e(t)
        fields = f'''
    <div class="bf"><b>Title</b><div class="l"><span>Now</span><span class="v-now">{e(title_now)}</span></div><div class="l"><span>After</span><span class="v-new">{title_new}</span></div>
      <label class="keep"><input type="checkbox"{" checked" if keep else ""}>Keep my title</label></div>
    <div class="bf"><b>Cover</b><div class="l"><span>Now</span><span class="cv"><span class="cover upl" style="--h:150;width:40px" aria-hidden="true"></span><span class="upl-badge">Uploaded by you</span></span></div>
      <div class="l"><span>After</span><span class="kept" style="color:var(--success);font-weight:700;display:inline-flex;gap:6px;align-items:center">{icon("lock", "icon-sm")}Your cover is kept</span></div></div>
    <div class="bf"><b>Release date</b><div class="l"><span>Now</span><span class="v-now">None</span></div><div class="l"><span>After</span><span class="v-new">Mar 3, 2017</span></div></div>
    <div class="bf"><b>Genres</b><div class="l"><span>Now</span><span class="v-now">Adventure</span></div><div class="l"><span>After</span><span class="v-new">Action, Adventure</span></div></div>
    <div class="bf"><b>Description</b><div class="l"><span>Now</span><span class="v-now">None</span></div><div class="l"><span>After</span><span class="v-new clamp" style="font-weight:500">{e(ZELDA_DESC)}</span></div></div>'''
        dup = f'<div class="banner warn" role="note" style="font-size:14px">{icon("info")}<span><b>Already in your collection</b> as “The Legend of Zelda: Breath of the Wild” on Wii U. Fine if you own both.</span></div>'
    else:
        t, y, ps, hue, _ = RES_PERSONA[1]
        fields = f'''
    <div class="bf"><b>Title</b><div class="l"><span>Now</span><span class="v-now">Persona 5</span></div><div class="l"><span>After</span><span class="v-new">Persona 5 Royal</span></div>
      <label class="keep"><input type="checkbox">Keep my title</label></div>
    <div class="bf"><b>Cover</b><div class="l"><span>Now</span><span class="cv">{thumb(352, "")}</span></div><div class="l"><span>After</span><span class="cv">{thumb(345, "")}</span></div></div>
    <div class="bf"><b>Release date</b><div class="l"><span>Now</span><span class="v-now">Sep 15, 2016</span></div><div class="l"><span>After</span><span class="v-new">Oct 31, 2019</span></div></div>
    <div class="bf"><b>Genres</b><div class="l"><span>Now</span><span class="v-now">RPG</span></div><div class="l"><span>After</span><span class="v-new">RPG, Adventure</span></div></div>
    <div class="bf"><b>Description</b><div class="l"><span>Now</span><span class="v-now clamp">{e(P5_DESC_OLD)}</span></div><div class="l"><span>After</span><span class="v-new clamp" style="font-weight:500">{e(P5_DESC_NEW)}</span></div></div>'''
        dup = ""
    return f'''<div class="picked-line">{thumb(hue)}<div><b>{e(t)}</b><small>From RAWG · {y} · {e(plats(ps, 3))}</small></div></div>{dup}{fields}
    <p class="untouched">{icon("lock", "icon-sm")}<span>Not changed: platform, status, rating, notes, console link, dates added.</span></p>'''


CF_FOOT = f'<div class="ph-foot"><button class="btn" type="button">Cancel</button><button class="btn btn-primary" type="button">{icon("check", "icon-sm")}Replace</button></div>'
SD_FOOT = '<div class="ph-foot one"><button class="btn" type="button">Cancel</button></div>'


# ------------------------------------------------------------------ helpers for frames
def framed(inner, theme=None, flat=False):
    cls = f" theme-{theme}" if theme else ""
    return f'<div class="frame{" flat" if flat else ""}{cls}">{inner}</div>'


def cap(c, inner):
    return f'<div><div class="frame-cap">{c}</div>{inner}</div>'


def duo(a, b):
    return f'<div class="duo">{a}{b}</div>'


def ph(caption, inner, theme="light", nav=None):
    return phone_frame(caption, inner, nav=nav, fab=False, theme=theme)


def phone_check(key, picked=False, overlay="", toast=""):
    rows = ""
    for i, r in enumerate(SAMPLE[1:4], 1):
        pk = MADDEN13 if (picked and r[0] == "MADDENNE") else None
        rows += prow(i, r, key, picked=pk, flash=picked and pk is not None)
    rows += prow(4, R["FLPLAYERS"], key)
    n = P.N_SEL + (1 if picked else 0)
    return f'''<div class="scroll dlg"><div class="dialog wide" role="dialog" aria-modal="true" aria-labelledby="{key}-h">
  <div class="dialog-head"><h1 id="{key}-h">Check the suggestions</h1><button class="icon-btn" type="button" aria-label="Close">{icon("x")}</button></div>
  <div class="dialog-body"><div class="banner warn notice" role="note">{icon("info")}<span>These are suggestions. Check every row before adding.</span></div>
    <span class="v-count">{n} of {P.M} selected</span>
    <ul class="rows" aria-label="Suggested games">{rows}</ul></div>
  <div class="dialog-foot"><button class="btn" type="button">Cancel</button><button class="btn btn-primary" type="button">{icon("plus", "icon-sm")}Add {n} games</button></div>
</div></div>{toast}{overlay}'''


# ------------------------------------------------------------------ motion
MOTION_ROWS = [
    ("Search dialog open (desktop, over the check step or the game sheet)", "220 ms", "out",
     "Same as every dialog: backdrop fades, dialog fades in and rises 8 px from 98 %. Over the check step the second backdrop dims the first dialog", "Fade only", "Instant"),
    ("Search sheet open (phone)", "280 ms", "out", "Bottom sheet slides up from the bottom edge, backdrop fades (same as the filter sheet)", "Fade only", "Instant"),
    ("Search dialog / sheet close", "150 ms / 200 ms", "in", "Fade + 98 % (phone: sheet slides down)", "Fade only", "Instant"),
    ("Results arrive", "150 ms", "out", "The list fades in as a whole, no stagger. Skeleton rows while loading", "Fade only; no shimmer", "Instant; plain skeleton"),
    ("Search → confirmation step (game sheet)", "200 ms", "out", "Step change: new step fades in and slides 12 px from the right; Back slides from the left (same as photo import)", "Fade only", "Instant"),
    ("Keep my title ticked / unticked", "120 ms", "out", "The “After” title cross-fades to struck-through", "Fade only", "Instant"),
    ("Row updated after a pick (check step)", "180 ms + ring 1.6 s", "out", "New cover and title cross-fade; the checkbox ticks; a 2 px accent ring around the row fades out (like “Game added”)", "Cross-fade; ring fades", "Instant, no ring"),
    ("Game sheet updated after Replace", "180 ms", "out", "Changed fields (title, cover, date, genres, description) cross-fade in place, no layout jump; “Done” toast", "Fade only", "Instant; toast still shown"),
]


def motion_table():
    trs = "".join(f"<tr><td>{a}</td><td>{b}</td><td><code>{c}</code></td><td>{d}</td><td>{f}</td><td>{g}</td></tr>" for a, b, c, d, f, g in MOTION_ROWS)
    return f'''<table class="spec-t"><thead><tr><th scope="col">What</th><th scope="col">Duration</th><th scope="col">Easing</th><th scope="col">Full (default)</th><th scope="col">Reduced</th><th scope="col">Off</th></tr></thead><tbody>{trs}</tbody></table>'''


DEMO_JS = r'''<script>
/* Mockup only. Live demo of the motion rules (ROM-75 tokens): Full / Reduced / Off, desktop / phone 390. */
(function () {
  var level = 'full';
  try { level = document.documentElement.getAttribute('data-motion') || (matchMedia('(prefers-reduced-motion: reduce)').matches ? 'reduced' : 'full'); } catch (e) {}
  function play(el, frames, dur, ease) {
    if (level === 'off' || !el.animate) return null;
    if (level === 'reduced') frames = frames.map(function (f) { var g = {}; for (var k in f) if (k !== 'transform') g[k] = f[k]; return g; });
    return el.animate(frames, { duration: dur, easing: ease || 'cubic-bezier(.2,.8,.2,1)', fill: 'both' });
  }
  var OUT = 'cubic-bezier(.2,.8,.2,1)', IN = 'cubic-bezier(.4,0,1,1)';
  function narrow(st) { return st.classList.contains('narrow'); }
  function open(st, id, opener) {
    var scrim = st.querySelector('.demo-scrim'), d = st.querySelector('#' + id);
    st._opener = opener; scrim.hidden = false; d.hidden = false;
    d.querySelectorAll('[data-step]').forEach(function (s) { s.hidden = s.getAttribute('data-step') !== '1'; });
    play(scrim, [{ opacity: 0 }, { opacity: 1 }], 220, OUT);
    if (narrow(st)) play(d, [{ opacity: 0, transform: 'translateY(100%)' }, { opacity: 1, transform: 'none' }], 280, OUT);
    else play(d, [{ opacity: 0, transform: 'translateY(8px) scale(.98)' }, { opacity: 1, transform: 'none' }], 220, OUT);
    var list = d.querySelector('.rl'); if (list) play(list, [{ opacity: 0 }, { opacity: 1 }], 150, OUT);
    var q = d.querySelector('input[type=search]'); if (q) q.focus();
  }
  function close(st, then) {
    var scrim = st.querySelector('.demo-scrim'), d = st.querySelector('.demo-dlg:not([hidden])');
    if (!d) return;
    var a = narrow(st) ? play(d, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(100%)' }], 200, IN)
                       : play(d, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.98)' }], 150, IN);
    play(scrim, [{ opacity: 1 }, { opacity: 0 }], 150, IN);
    function done() { d.hidden = true; scrim.hidden = true; if (st._opener) st._opener.focus(); if (then) then(); }
    if (a) a.onfinish = done; else done();
  }
  function step(d, n, back) {
    d.querySelectorAll('[data-step]').forEach(function (s) { s.hidden = s.getAttribute('data-step') !== String(n); });
    var s = d.querySelector('[data-step="' + n + '"]');
    play(s, [{ opacity: 0, transform: 'translateX(' + (back ? -12 : 12) + 'px)' }, { opacity: 1, transform: 'none' }], 200, OUT);
    var h = s.querySelector('h2'); if (h) { h.setAttribute('tabindex', '-1'); h.focus(); }
  }
  function toast(st, text) {
    var t = st.querySelector('.demo-toast'); t.querySelector('span').textContent = text; t.hidden = false;
    play(t, [{ opacity: 0, transform: 'translateY(12px)' }, { opacity: 1, transform: 'none' }], 200, OUT);
    clearTimeout(t._h); t._h = setTimeout(function () { var a = play(t, [{ opacity: 1 }, { opacity: 0, transform: 'translateY(8px)' }], 150, IN); if (a) a.onfinish = function () { t.hidden = true; }; else t.hidden = true; }, 2600);
  }
  function xfade(el, apply) { var a = play(el, [{ opacity: 1 }, { opacity: 0 }], 90, IN); function go() { apply(); play(el, [{ opacity: 0 }, { opacity: 1 }], 180, OUT); } if (a) a.onfinish = go; else go(); }
  document.addEventListener('change', function (ev) {
    var r = ev.target.closest('[data-level]'); if (r) { level = r.value; document.querySelectorAll('.demo-note b').forEach(function (b) { b.textContent = r.value[0].toUpperCase() + r.value.slice(1); }); }
    var w = ev.target.closest('[data-width]'); if (w) document.querySelectorAll('.demo-stage').forEach(function (s) { s.classList.toggle('narrow', w.value === 'phone'); });
    var k = ev.target.closest('[data-keep]'); if (k) { var tgt = k.closest('td,.bf').querySelector('[data-after-title]'); xfade(tgt, function () { tgt.classList.toggle('struck', k.checked); }); }
  });
  document.addEventListener('click', function (ev) {
    var st = ev.target.closest('.demo-stage'); if (!st) return;
    var o = ev.target.closest('[data-open]'); if (o) { open(st, o.getAttribute('data-open'), o); return; }
    if (ev.target.closest('[data-close]') || ev.target.classList.contains('demo-scrim')) { close(st); return; }
    var b = ev.target.closest('[data-back]'); if (b) { step(b.closest('.demo-dlg'), 1, true); return; }
    var pk = ev.target.closest('[data-pick]');
    if (pk) {
      var d = pk.closest('.demo-dlg');
      if (d.id === 'dd-photo') {
        var row = st.querySelector('[data-target-row]');
        close(st, function () {
          xfade(row.querySelector('.t-cell'), function () {
            row.querySelector('select').options[0].text = pk.getAttribute('data-pick');
            row.querySelector('.cover').style.setProperty('--h', pk.getAttribute('data-hue'));
            row.querySelector('.cover').classList.remove('missing'); row.querySelector('.cover').innerHTML = '';
            var tg = row.querySelector('.mini.u'); if (tg) tg.outerHTML = '<span class="mini picked">Picked by you</span>';
          });
          var cb = row.querySelector('input[type=checkbox]'); cb.checked = true; row.classList.add('on');
          if (level !== 'off') { row.classList.add('flash'); var a = play(row, [{ boxShadow: 'inset 0 0 0 2px var(--accent)' }, { boxShadow: 'inset 0 0 0 2px transparent' }], 1600, 'linear'); if (a) a.onfinish = function () { row.classList.remove('flash'); a.cancel(); }; else row.classList.remove('flash'); }
        });
      } else { step(d, 2); }
      return;
    }
    if (ev.target.closest('[data-replace]')) {
      var keep = st.querySelector('[data-keep]').checked;
      close(st, function () {
        var gs = st.querySelector('.demo-gs');
        ['[data-f-title]', '[data-f-date]', '[data-f-genres]', '[data-f-desc]', '.gs-cover .cover', '[data-f-meta]'].forEach(function (sel) {
          var el = gs.querySelector(sel);
          xfade(el, function () {
            if (sel === '[data-f-title]' && !keep) el.textContent = 'Persona 5 Royal';
            if (sel === '[data-f-date]') el.lastChild.textContent = 'Oct 31, 2019';
            if (sel === '[data-f-genres]') el.innerHTML = '<span class="chip chip-static">RPG</span><span class="chip chip-static">Adventure</span>';
            if (sel === '[data-f-desc]') el.textContent = el.getAttribute('data-new');
            if (sel === '.gs-cover .cover') { el.style.setProperty('--h', 345); var ct = el.querySelector('.cover-title'); if (ct) ct.textContent = 'Persona 5 Royal'; }
            if (sel === '[data-f-meta]') el.textContent = 'RAWG #58779';
          });
        });
        toast(st, 'Game data replaced from RAWG');
      });
    }
    if (ev.target.closest('[data-reset]')) location.reload();
  });
  document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape') document.querySelectorAll('.demo-stage').forEach(function (s) { close(s); }); });
})();
</script>'''


def demo():
    lv = "".join(f'<label class="check"><input type="radio" name="dlv" value="{v}" data-level{" checked" if v == "full" else ""}>{t}</label>' for v, t in (("full", "Full"), ("reduced", "Reduced"), ("off", "Off")))
    wd = "".join(f'<label class="check"><input type="radio" name="dwd" value="{v}" data-width{" checked" if v == "desktop" else ""}>{t}</label>' for v, t in (("desktop", "Desktop"), ("phone", "Phone 390")))
    madden_results = "".join(
        f'<li><button class="rr" type="button" data-pick="{e(t)} ({y})" data-hue="{h}" aria-label="{e(t)}, {y}">{thumb(h)}<span><b>{e(t)}</b><small>{y} · {e(plats(ps))}</small></span></button></li>'
        for t, y, ps, h, _ in RES_MADDEN)
    p5_results = "".join(
        f'<li><button class="rr" type="button" {"aria-disabled=\"true\"" if n == "now" else "data-pick=\"x\""} aria-label="{e(t)}, {y}">{thumb(h)}<span><b>{e(t)}</b><small>{y} · {e(plats(ps))}</small></span>{"<span class=\"tag now\">Linked now</span>" if n == "now" else ""}</button></li>'
        for t, y, ps, h, n in RES_PERSONA)
    row = prow(1, R["MADDENNE"], "dm", action=False).replace('<li class="row', '<li data-target-row class="row', 1)
    row = row.replace('<span class="mini">', '<span class="mini u">', 1)
    row = row.replace('</q></span>', f'</q></span><div class="t-actions"><button class="link-btn" type="button" data-open="dd-photo">{icon("search")}Search something else</button></div>', 1)
    other = prow(2, R["DEATH STRANDING"], "dm")
    photo_stage = f'''<div class="demo-stage"><div class="demo-in">
    <p class="demo-note">Check step (two rows shown). Motion: <b>Full</b>. Press “Search something else” on the Madden row, then pick “Madden NFL 13”.</p>
    <ul class="rows" aria-label="Suggested games">{row}{other}</ul></div>
  <div class="demo-scrim" hidden></div>
  <div class="demo-dlg" id="dd-photo" hidden><div class="dialog sd" role="dialog" aria-modal="true" aria-labelledby="dd-photo-h" data-step="1">
    <div class="dialog-head"><h2 id="dd-photo-h">Search something else</h2><button class="icon-btn" type="button" aria-label="Close" data-close>{icon("x")}</button></div>
    <div class="dialog-body"><p class="sd-for">Row: read on the spine <q>MADDENNE</q></p>
      <form class="sd-form" role="search" onsubmit="return false"><div class="search">{icon("search")}<label class="sr-only" for="dd-q1">Search RAWG</label><input class="input" id="dd-q1" type="search" value="MADDENNE"></div><button class="btn" type="submit">Search</button></form>
      <p class="sd-count" role="status">5 results from RAWG</p><ul class="rl" aria-label="RAWG results">{madden_results}</ul></div>
    <div class="dialog-foot"><button class="btn" type="button" data-close>Cancel</button></div></div></div>
  <div class="demo-toast toast-s" hidden role="status">{icon("check")}<span></span></div>
</div>'''
    gs_stage = f'''<div class="demo-stage"><div class="demo-in">
    <p class="demo-note">Game sheet. Motion: <b>Full</b>. Press “Fix RAWG link”, pick “Persona 5 Royal”, try “Keep my title”, then Replace. <button class="btn btn-ghost btn-sm" type="button" data-reset>{icon("refresh", "icon-sm")}Reset</button></p>
    <article class="gs demo-gs"><div class="gs-hero" style="--h:352" aria-hidden="true"></div>
      <div class="gs-grid"><div class="gs-cover">{cover(("Persona 5", "PS4", "owned", None, None, [], 352))}
        <div class="gs-actions"><button class="btn" type="button">{icon("edit", "icon-sm")}Edit</button><button class="btn" type="button" data-open="dd-game">{icon("link", "icon-sm")}Fix RAWG link</button></div></div>
      <div class="gs-info"><div class="chips"><span class="chip chip-static">{icon("gamepad", "icon-sm")}PS4</span><span class="chip chip-static" data-f-date>{icon("calendar", "icon-sm")}<span>Sep 15, 2016</span></span></div>
        <h3 data-f-title>Persona 5</h3><div class="chips" data-f-genres><span class="chip chip-static">RPG</span></div>
        <p class="desc-s" data-f-desc data-new="{e(P5_DESC_NEW)}">{e(P5_DESC_OLD)}</p>
        <dl class="meta"><div><dt>Metadata</dt><dd data-f-meta>RAWG #3070</dd></div></dl></div></div></article></div>
  <div class="demo-scrim" hidden></div>
  <div class="demo-dlg" id="dd-game" hidden>
    <div class="dialog sd" role="dialog" aria-modal="true" aria-labelledby="dd-g1-h" data-step="1">
      <div class="dialog-head"><h2 id="dd-g1-h">Fix RAWG link</h2><button class="icon-btn" type="button" aria-label="Close" data-close>{icon("x")}</button></div>
      <div class="dialog-body"><form class="sd-form" role="search" onsubmit="return false"><div class="search">{icon("search")}<label class="sr-only" for="dd-q2">Search RAWG</label><input class="input" id="dd-q2" type="search" value="Persona 5"></div><button class="btn" type="submit">Search</button></form>
        <p class="sd-count" role="status">5 results from RAWG</p><ul class="rl" aria-label="RAWG results">{p5_results}</ul></div>
      <div class="dialog-foot"><button class="btn" type="button" data-close>Cancel</button></div></div>
    <div class="dialog sd cf" role="dialog" aria-modal="true" aria-labelledby="dd-g2-h" data-step="2" hidden>
      <div class="dialog-head"><button class="icon-btn back" type="button" aria-label="Back to results" data-back>{icon("chevron-left")}</button><h2 id="dd-g2-h">Replace the game data?</h2><button class="icon-btn" type="button" aria-label="Close" data-close>{icon("x")}</button></div>
      <div class="dialog-body"><table class="ba-t"><caption class="sr-only">What will be replaced</caption><thead><tr><th scope="col">Field</th><th scope="col">Now</th><th scope="col">After</th></tr></thead><tbody>
        <tr><th scope="row">Title</th><td class="now">Persona 5</td><td class="after"><span data-after-title>Persona 5 Royal</span><label class="keep"><input type="checkbox" data-keep>Keep my title</label></td></tr>
        <tr><th scope="row">Cover</th><td class="now"><div class="cv">{thumb(352, "")}</div></td><td class="after"><div class="cv">{thumb(345, "")}</div></td></tr>
        <tr><th scope="row">Release date</th><td class="now">Sep 15, 2016</td><td class="after">Oct 31, 2019</td></tr>
        <tr><th scope="row">Genres</th><td class="now">RPG</td><td class="after">RPG, Adventure</td></tr></tbody></table>
        <p class="untouched">{icon("lock", "icon-sm")}<span>Not changed: platform, status, rating, notes, console link, dates added.</span></p></div>
      <div class="dialog-foot"><button class="btn" type="button" data-close>Cancel</button><button class="btn btn-primary" type="button" data-replace>{icon("check", "icon-sm")}Replace</button></div></div>
  </div>
  <div class="demo-toast toast-s" hidden role="status">{icon("check")}<span></span></div>
</div>'''
    return f'''<div class="demo-bar"><fieldset class="pv-group" style="display:flex;gap:6px;border:0;padding:0;margin:0"><legend class="lbl" style="float:left;margin-right:8px">Animations</legend>{lv}</fieldset>
  <fieldset class="pv-group" style="display:flex;gap:6px;border:0;padding:0;margin:0"><legend class="lbl" style="float:left;margin-right:8px">Width</legend>{wd}</fieldset></div>
  {photo_stage}{gs_stage}'''


# ------------------------------------------------------------------ page
def rawg_link():
    css = "<style>" + PHONE_CSS + P.CSS + CSS + "</style>" + DEMO_JS

    # 1 · check step: before / after
    before = f'<ul class="rows" aria-label="Before">{prow(3, R["MADDENNE"], "b1")}</ul>'
    after = f'<ul class="rows" aria-label="After">{prow(3, R["MADDENNE"], "b2", picked=MADDEN13, flash=True)}</ul>'
    no_before = f'<ul class="rows" aria-label="Before">{prow(5, R["FLPLAYERS"], "b3")}</ul>'
    no_after = f'<ul class="rows" aria-label="After">{prow(5, R["FLPLAYERS"], "b4", picked=("FIFA 14", 2013, 120))}</ul>'

    stacked = f'''<div class="stack">{check_dialog("c1", sample_rows("c1"), P.N_SEL, P.M).replace('class="dialog wide"', 'class="dialog wide under"', 1)}<div class="scrim" aria-hidden="true"></div>
      <div class="over">{search_dialog("s1", "MADDENNE", RES_MADDEN, focus=1, spine="MADDENNE")}</div></div>'''

    states = "".join([
        cap("Light · loading", framed(search_dialog("s2", "MADDENNE", state="loading", spine="MADDENNE"), "light")),
        cap("Dark · no results (pre-filled with the OCR text “FLPLAYERS”)", framed(search_dialog("s3", "FLPLAYERS", state="none", spine="FLPLAYERS"), "dark")),
        cap("Light · RAWG down or timeout (nothing changed)", framed(search_dialog("s4", "MADDENNE", state="error", spine="MADDENNE"), "light")),
    ])

    var_b_rows = "".join(prow(i, r, "vb", variant="B") for i, r in enumerate(SAMPLE[:4], 1))
    var_b = f'''<div class="dialog wide" role="dialog" aria-labelledby="vb-h"><div class="dialog-head"><h1 id="vb-h">Check the suggestions</h1></div>
  <div class="dialog-body"><div><div class="rows-head" aria-hidden="true"><span>Title</span><span>Platform</span><span>Status</span></div><ul class="rows">{var_b_rows}</ul></div></div></div>'''

    phones1 = "".join([
        ph("Check step: “Search something else” is a small text button in every row, also “No match”", phone_check("pc1"), "light"),
        ph("Bottom sheet, pre-filled with the OCR text", phone_check("pc2", overlay=psheet("ps1", "Search something else", search_body("ps1", "MADDENNE", RES_MADDEN, spine="MADDENNE"), SD_FOOT)), "dark"),
        ph("Loading", phone_check("pc3", overlay=psheet("ps2", "Search something else", search_body("ps2", "MADDENNE", state="loading", spine="MADDENNE"), SD_FOOT, full=False)), "light"),
        ph("RAWG down: inline, nothing changed", phone_check("pc4", overlay=psheet("ps3", "Search something else", search_body("ps3", "MADDENNE", state="error", spine="MADDENNE"), SD_FOOT, full=False)), "dark"),
        ph("After the pick: row updated and ticked", phone_check("pc5", picked=True), "light"),
    ])

    # 2 · game sheet
    gs_unl = duo(cap("Light · not linked (manual game, uploaded cover): “Link to RAWG”", framed(gs_desktop("unlinked", "g1", hl=True), "light", flat=True)),
                 cap("Dark · linked: “Fix RAWG link” under “Refresh metadata”", framed(gs_desktop("linked", "g2", hl=True), "dark", flat=True)))
    gs_search = duo(cap("Light · Link to RAWG, pre-filled with the game’s title", framed(search_dialog("g3", "Zelda Breath of the Wild (Collector's)", RES_ZELDA, mode="game", title="Link to RAWG"), "light")),
                    cap("Dark · Fix RAWG link: the current link is marked and cannot be picked", framed(search_dialog("g4", "Persona 5", RES_PERSONA, mode="game", title="Fix RAWG link", focus=1), "dark")))

    # 3 · confirmation
    cf = "".join([
        cap("Light · Link to RAWG: uploaded cover kept, already in the collection on Wii U", framed(confirm_zelda("cf1"), "light")),
        cap("Dark · Fix RAWG link: everything from RAWG is replaced", framed(confirm_persona("cf2"), "dark")),
        cap("Dark · “Keep my title” ticked", framed(confirm_zelda("cf3", keep=True), "dark")),
        cap("Light · fields that do not change say “No change”", framed(confirm_same("cf4"), "light")),
    ])
    cf_load = duo(cap("Light · loading the details of the chosen game", framed(confirm_zelda("cf5", loading=True), "light")),
                  cap("Dark · RAWG down on Replace: nothing changed, the dialog stays open", framed(confirm_zelda("cf6", err=("Could not get the data from RAWG", "RAWG did not answer in time. Your game was not changed. Try again, or Cancel.")), "dark")))

    phones2 = "".join([
        ph("Game sheet, not linked: “Link to RAWG”", gs_phone("unlinked"), "light"),
        ph("Game sheet, linked: “Fix RAWG link”", gs_phone("linked"), "dark"),
        ph("Search sheet, pre-filled with the title", gs_phone("linked", overlay=psheet("gp1", "Fix RAWG link", search_body("gp1", "Persona 5", RES_PERSONA, mode="game"), SD_FOOT)), "light"),
        ph("Confirmation: uploaded cover kept, duplicate warning", gs_phone("unlinked", overlay=psheet("gp2", "Replace the game data?", confirm_phone_body(), CF_FOOT, back=True)), "dark"),
        ph("Confirmation: Fix RAWG link", gs_phone("linked", overlay=psheet("gp3", "Replace the game data?", confirm_phone_body(kind="p5"), CF_FOOT, back=True)), "light"),
        ph("Done: sheet updated, toast", gs_phone("fixed", toast=f'<div class="toast-s" role="status">{icon("check")}Game data replaced from RAWG</div>'), "dark"),
    ])

    # 4 · errors
    err_row = duo(cap("Light · no RAWG key: game sheet without Link / Fix (reason in the Metadata line)", framed(gs_desktop("unlinked", "e1", metadata=False), "light", flat=True)),
                  cap("Dark · no RAWG key: linked game, only Edit and Delete", framed(gs_desktop("linked", "e2", metadata=False), "dark", flat=True)))
    phones3 = "".join([
        ph("No RAWG key: not linked, reason under the actions", gs_phone("unlinked", metadata=False), "light"),
        ph("Too many searches (429)", gs_phone("linked", overlay=psheet("gr1", "Fix RAWG link", search_body("gr1", "Persona 5", state="ratelimit", mode="game"), SD_FOOT, full=False)), "dark"),
    ])

    main = f'''<div class="content" style="max-width:1320px;margin:0 auto;width:100%">
  <div class="page-head"><div><h1>RAWG search &amp; link (0.6.0)</h1>
    <p class="sub">ROM-92 / ROM-93. Two features that share <b>one search dialog</b> (a bottom sheet on the phone): “Search something else” on a photo-import row, and “Link to RAWG” / “Fix RAWG link” on a game sheet, followed by a before/after confirmation. Built on <code>photo-import.html</code> and <code>game-detail.html</code>; frames are forced light or dark, the page theme button switches the rest. Motion follows <code>motion.html</code> (section 5 has a live demo).</p></div></div>

  <section class="sec" aria-labelledby="s1"><div><h2 class="sec-h" id="s1"><span class="num">1</span>Photo import: “Search something else”</h2>
    <p class="sec-sub">Every row of the check step gets a small text button <b>“Search something else”</b> under the detected text, including rows with no match. It opens the search dialog over the check step, pre-filled with the OCR text. Picking a result <b>applies at once</b> (no confirmation: the row is still only a suggestion until “Add N games”): the row gets the new title, cover and year, it is ticked, and a “Picked by you” tag replaces “Unsure match”. The earlier matches stay in the title list. The platform and status of the row are kept.</p></div>
    <div class="frame-cap">Light · desktop: search dialog over the check step (focus on the 2nd result)</div>{framed(stacked, "light")}
    <div class="ba"><div><div class="ba-cap">Before · unsure match</div>{framed(before, "light", flat=True)}</div><span class="arrow">{icon("arrow-right", "icon-lg")}</span><div><div class="ba-cap">After · picked “Madden NFL 13”, ticked</div>{framed(after, "light", flat=True)}</div></div>
    <div class="ba"><div><div class="ba-cap">Before · no match (dark)</div>{framed(no_before, "dark", flat=True)}</div><span class="arrow">{icon("arrow-right", "icon-lg")}</span><div><div class="ba-cap">After · searched “fifa 14” (dark)</div>{framed(no_after, "dark", flat=True)}</div></div>
    <p class="sec-sub">The “After” rows still ask for a platform when the spine had none (“Choose a platform”), exactly as today.</p>
    <div class="trio">{states}</div>

    <div><h3 style="font-size:18px;font-weight:800;display:flex;gap:10px;align-items:center">Optional: up to 3 candidates inline <span class="var-tag">Variant B · for the ADR</span></h3>
      <p class="sec-sub">Instead of the title list, the row shows up to 3 matches as small cover chips; the 4th chip opens the same search. It shows covers without opening anything, but rows get about twice as tall (on a phone, 60 rows become a very long list) and the chips wrap badly with long titles. <b>Recommendation: keep the title list (variant A, sections above) for 0.6.0</b>; the search dialog already shows covers when the list is not enough.</p></div>
    {framed(var_b, "dark")}
    <div class="phones">{phones1}</div>
  </section>

  <section class="sec" aria-labelledby="s2"><div><h2 class="sec-h" id="s2"><span class="num">2</span>Game sheet: “Link to RAWG” and “Fix RAWG link”</h2>
    <p class="sec-sub">One action, two labels, in the action column under the cover (desktop) and in the actions grid (phone), marked with a dashed outline below. <b>Not linked</b> (<code>rawgId</code> null): “Link to RAWG” after Edit. <b>Linked</b>: “Fix RAWG link” after “Refresh metadata”. Both use the link icon and open the search pre-filled with the game’s <b>title</b>. In “Fix”, the current RAWG game is marked “Linked now” and cannot be picked. A result already in the collection gets an amber tag with its platform.</p></div>
    {gs_unl}{gs_search}
  </section>

  <section class="sec" aria-labelledby="s3"><div><h2 class="sec-h" id="s3"><span class="num">3</span>Confirmation: what will be replaced</h2>
    <p class="sec-sub">Picking a result on the game sheet moves the dialog to a second step (Back returns to the results with the query kept). A table lists the five RAWG fields, <b>Now</b> and <b>After</b>, with a small “Replaced / Added” label so changes do not rely on colour. <b>Cover:</b> an uploaded cover says “Your cover is kept” (ADR-3). <b>Keep my title</b> is unticked by default. <b>Already in your collection as X on PS4</b> is an amber note, never a blocker. The line under the table lists the user data that is never touched. Buttons: Cancel and <b>Replace</b> (primary, not red: nothing is lost that RAWG cannot give back, and the user data is untouched).</p></div>
    <div class="duo">{cf}</div>
    {cf_load}
    <div class="phones">{phones2}</div>
  </section>

  <section class="sec" aria-labelledby="s4"><div><h2 class="sec-h" id="s4"><span class="num">4</span>Errors</h2>
    <p class="sec-sub"><b>No RAWG key</b> (<code>/api/health</code> → <code>metadataEnabled: false</code>): Link / Fix are <b>hidden</b>, like “Refresh metadata” today, and the Metadata line gives the reason. In photo import nothing is matched without a key, so the rows have no “Search something else” either (the existing “nothing matched” state of <code>photo-import.html</code> stays). <b>RAWG down or timeout</b>: an inline message in the dialog with “Try again”; the query, the row and the game stay as they were (section 1 and 3 frames). <b>429</b> (30 searches a minute): a short “wait a few seconds” note.</p></div>
    {err_row}
    <div class="phones">{phones3}</div>
  </section>

  <section class="sec" aria-labelledby="s5"><div><h2 class="sec-h" id="s5"><span class="num">5</span>Motion (ROM-75: Full / Reduced / Off)</h2>
    <p class="sec-sub">No new animation type: the dialog, bottom sheet, step change, toast and “game added” ring of <code>motion.html</code> are reused with the same tokens. Switch the level and the width below and try both flows.</p></div>
    {demo()}
    {motion_table()}
  </section>
</div>'''

    body = main + spec(
        "RAWG search & link (ROM-92, 0.6.0)",
        ["<b>Shared search dialog</b> (desktop 560 px dialog, phone bottom sheet up to 92 % high): title, context line (spine text or game title), search field pre-filled (OCR text or game title) with a Search button (Enter works), result count, results (16:9 cover, title, year, up to 4 platforms “+N”), tags “Linked now” and “In your collection (PS4)”; states loading (3 skeleton rows), no results, RAWG down / timeout with Try again, 429.",
         "<b>Photo import</b>: “Search something else” text button (search icon) under the detected text of every row. A pick updates title (added as first option of the list), cover, year, ticks the row, “Picked by you” tag. Platform / status kept.",
         "<b>Game sheet</b>: “Link to RAWG” (rawgId null) or “Fix RAWG link” (rawgId set), link icon, in the action column / phone grid. Search pre-filled with the title.",
         "<b>Confirmation</b>: chosen game line, optional duplicate note, table Field / Now / After for title, cover, release date, genres, description; “Keep my title” (unticked); “Your cover is kept” for uploaded covers; “No change” when equal; “Not changed: platform, status, rating, notes, console link, dates added”; Cancel / Replace. Loading and error states. After Replace: sheet updated, toast “Game data replaced from RAWG”.",
         "<b>Hidden</b> when <code>metadataEnabled</code> is false; reason shown in the Metadata line."],
        ["Search: existing <code>GET /api/metadata/search?q=</code> → <code>results[{ rawgId, title, releaseDate, coverUrl, platforms }]</code> (year = first 4 chars of <code>releaseDate</code>). 503 without a key, 429 over 30/min.",
         "Photo pick: nothing new; the row keeps <code>rawgId</code> + title, added by the existing <code>POST /api/games</code> (which already fetches the details).",
         "“In your collection (PS4)” and “Linked now”: client-side, from <code>rawgId</code> of the games already loaded (<code>GET /api/games</code>) and of the current game.",
         "Confirmation needs <b>release date, genres and description</b> of the chosen game <b>before</b> saving: the search results do not have genres or description.",
         "Replace: one call that sets <code>rawgId</code>, the title (unless kept), release date, genres, description, and the cover unless <code>coverSource = upload</code> (same code path as <code>refresh-metadata</code>)."],
        ["<b>New, for the ADR:</b> <code>GET /api/metadata/games/:rawgId</code> → <code>{ rawgId, title, releaseDate, genres, description, coverUrl }</code> (preview, read only; 404 / 503 / 504).",
         "<b>New:</b> <code>POST /api/games/:id/rawg-link</code> <code>{ rawgId, keepTitle }</code> → updated game. Reuses <code>applyMetadata</code>; never touches platform, status, rating, notes, console link, <code>createdAt</code>; keeps an uploaded cover; on RAWG error returns 502/504 and changes nothing (no partial update). Alternative: <code>refresh-metadata</code> with a body; CTO to choose.",
         "Optional, not designed: Undo in the toast (would need the previous values); a “Link to RAWG” entry in the Edit dialog (kept to one place on purpose).",
         "<b>Frontend:</b> new <code>link</code> icon; one <code>RawgSearch</code> component used by PhotoImport and GameDetail; the confirmation is step 2 of the same dialog. Stacked dialog over the photo-import dialog (focus trap and Esc close only the top one)."],
        ("Accessibility", ["Search dialog: <code>role=\"dialog\"</code> labelled by its title; focus goes to the search field (text selected); Esc / Cancel close it and focus returns to the button that opened it (the row’s “Search something else”, or Link / Fix).",
                           "Results are real buttons named “Title, year, platforms” (+ “linked now”, which is <code>aria-disabled</code>); the count and the states use <code>role=\"status\"</code>, errors <code>role=\"alert\"</code>. Arrow keys are not needed: Tab moves through the results.",
                           "The row action is described by the detected text (“Search something else” + “Read: MADDENNE”). “Picked by you” and “Replaced / Added / No change / Kept” are words with icons, never colour only.",
                           "Confirmation: a real table with row and column headers (phone: one labelled block per field). Focus goes to the step heading; Back keeps the query and the scroll position.",
                           "Contrast: text ≥ 4.5:1 in both themes (labels reuse <code>--accent-text</code>, <code>--success</code>, <code>--muted</code>); the dashed outline on the sheet is a mockup annotation only. Text ≥ 13 px; 44 px touch targets on the phone (row action 44 px high on the phone)."]))
    return doc("rawg-link.html", "RAWG search & link (0.6.0)", body, head_extra=css)
