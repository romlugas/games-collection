"""Direction B screens: collection grid & list, detail, add, edit, filters, wishlist."""
from common import *  # noqa: F401,F403
from common import e
import pages_photo as P


def app(active, main, side_state=None, filters=True, query="", signout=False):
    return f'''<div class="app">
{sidebar(active, filters, side_state, signout)}
<div class="main">
{topbar(query)}
<main class="content" id="main">
{main}
</main>
</div>
</div>
{bottom_nav(active)}'''


# ------------------------------------------------------------------ grid
def collection_grid():
    cards = "\n".join(card(g) for g in COLLECTION)
    main = f'''{coll_head()}
{filter_bar(view="grid")}
{now_playing()}
<hr class="divider">
<h2 class="sr-only">All games</h2>
<section class="grid" aria-label="Games">{cards}</section>'''
    body = app("collection", main) + spec(
        "Collection — grid view (Direction B “Shelf”)",
        ["<b>Now playing</b> row on top (board decision: Direction B plus the “Now playing” row from A). Games with status <i>playing</i>, most recently updated first, as landscape 16:9 cards in a horizontal scroller. Text sits under the art, as in the rest of B. “Done” marks a game completed in one click. “Hide” collapses the row (remembered in localStorage).",
         "The row only shows on the unfiltered Collection view with no search. It is hidden when there are no playing games, and when filters or search are active (see filters-search.html).",
         "Portrait cover cards (3:4) in a responsive grid: 6–7 per row on desktop, 3 on small tablets, 2 on phones.",
         "Under each cover: title (2 lines max), platform · release year, rating as 5 stars with halves (1–10 scale).",
         "Status chip on the cover (dot + text, never colour alone). Hover/focus reveals a quick-actions button (change status, edit, delete).",
         "Left sidebar: navigation only (Collection / Consoles / Wishlist / Statistics with counts). <b>ROM-112:</b> the filters moved out of the sidebar into the <b>filter bar</b> above the results: Status ▾, Platform ▾, Genre ▾, then the sort menu and Grid/List on the right (see filters-search.html for every menu open). Top bar: search (press <kbd>/</kbd>), theme toggle, Add game.",
         "“Collection” = owned + playing + completed. Wishlist items live on their own page."],
        ["<code>GET /api/games?status=owned,playing,completed&amp;sort=title&amp;order=asc</code> (all existing params).",
         "Fields: <code>id, title, platform, status, rating, releaseDate, coverUrl</code>.",
         "Now playing row: filtered client-side from the same list (<code>status = playing</code>), sorted by <code>updatedAt</code> desc. “Done” = <code>PATCH /api/games/:id { status: \"completed\" }</code>, with an Undo toast.",
         "Filter menu counts (status, platform, genre): the same facets as today, computed client-side from the unfiltered list. No API change.",
         "Cards without <code>coverUrl</code> show a neutral placeholder (see “Celeste Classic”, a manual entry)."],
        ["Now playing row: none, it uses existing fields (<code>status</code>, <code>updatedAt</code>). Check that <code>updatedAt</code> is returned by <code>GET /api/games</code>.",
         "Filter bar: none (ROM-112, frontend only). See filters-search.html.",
         "Note: RAWG images are mostly landscape key art; the 3:4 card uses <code>object-fit: cover</code> with a centre crop. The v1 cover upload (manual entries) uses the same card; uploads are centre-cropped the same way.",
         "Optional for very large collections (&gt; 1,000 games): <code>limit</code>/<code>offset</code> pagination. Not needed for v1."],
        ("Accessibility", ["Each card is one link with an accessible name: title, platform, status.",
                           "Now playing row: a labelled list that can be focused and scrolled with arrow keys; each “Done” button has a full label (“Mark Baldur’s Gate 3 as completed”). “Hide” uses <code>aria-expanded</code>.",
                           "Focus ring: 2px accent outline, 4px offset around the cover.",
                           "Body text 15–16px; muted text ≥ 4.5:1 in both themes."]))
    return doc("b-collection-grid.html", "Direction B — Collection grid", body, head_extra=FILTER_BAR_JS)


# ------------------------------------------------------------------ list
def collection_list():
    rows = []
    for g in COLLECTION:
        t, p, s, r, rel, gen = g[:6]
        added = g[7]
        rows.append(f'''<tr>
  <td><div class="title-cell"><div class="thumb">{cover(g, with_title=False, mark=False)}</div><a href="game-detail.html">{e(t)}</a></div></td>
  <td>{e(p)}</td>
  <td>{status(s)}</td>
  <td class="num">{stars(r)}</td>
  <td class="genres">{e(", ".join(gen)) if gen else "—"}</td>
  <td class="num">{year(rel)}</td>
  <td class="num">{nice_date(added)}</td>
  <td><button class="icon-btn" aria-label="Actions for {e(t)}">{icon("more")}</button></td>
</tr>''')
    main = f'''{coll_head()}
{filter_bar(view="list", uid="fl")}
<div class="table-wrap">
<table class="games">
  <caption class="sr-only">Games in your collection, sorted by title ascending</caption>
  <thead><tr>
    <th scope="col" aria-sort="ascending"><button>Title {icon("arrow-up", "icon-sm")}</button></th>
    <th scope="col"><button>Platform</button></th>
    <th scope="col"><button>Status</button></th>
    <th scope="col"><button>Rating</button></th>
    <th scope="col">Genres</th>
    <th scope="col"><button>Released</button></th>
    <th scope="col"><button>Added</button></th>
    <th scope="col"><span class="sr-only">Actions</span></th>
  </tr></thead>
  <tbody>{"".join(rows)}</tbody>
</table>
</div>'''
    body = app("collection", main) + spec(
        "Collection — list view",
        ["Dense table for large collections and quick scanning: small cover thumbnail, title, platform, status, rating, genres, release year, date added.",
         "Column headers are sort buttons (same sort fields as the API). The active column shows an arrow and <code>aria-sort</code>.",
         "Same filter bar, chips and search as the grid; the Grid/List choice is remembered (localStorage, already in the current app). Sorting by rating stays (column header and sort menu); only the Minimum rating <i>filter</i> is gone (ROM-112).",
         "On phones the list collapses to a compact row (thumb + title + platform/status line) — see mobile.html."],
        ["<code>GET /api/games</code> with <code>sort</code> ∈ title | platform | status | rating | releaseDate | createdAt and <code>order</code>.",
         "Fields: <code>title, platform, status, rating, genres, releaseDate, createdAt, coverUrl</code>."],
        ["None. Genres column is display-only (sorting by genre is not offered)."])
    return doc("b-collection-list.html", "Direction B — Collection list", body, head_extra=FILTER_BAR_JS)


# ------------------------------------------------------------------ detail
def game_detail():
    g = COLLECTION[0]
    t, p, s, r, rel, gen, hue, added, notes = g
    seg = "".join(
        f'<button type="button" aria-pressed="{"true" if k == s else "false"}"><span class="status {k}" style="border:0;background:none;padding:0">{STATUS_LABEL[k]}</span></button>'
        for k in ("owned", "playing", "completed", "wishlist"))
    main = f'''<a class="btn btn-ghost btn-sm" href="b-collection-grid.html" style="justify-self:start">{icon("chevron-left", "icon-sm")}Back to collection</a>
<article class="detail">
  <div class="detail-hero" style="--h:{hue}" aria-hidden="true"></div>
  <div class="detail-grid">
    <div class="detail-cover">{cover(g)}
      <div class="detail-actions">
        <a class="btn" href="edit-game.html">{icon("edit", "icon-sm")}Edit</a>
        <button class="btn">{icon("refresh", "icon-sm")}Refresh metadata</button>
        <button class="btn btn-danger-outline">{icon("trash", "icon-sm")}Delete</button>
      </div>
    </div>
    <div class="detail-info">
      <div class="chips"><span class="chip chip-static">{icon("gamepad", "icon-sm")}{e(p)}</span><span class="chip chip-static">{icon("calendar", "icon-sm")}{nice_date(rel)}</span></div>
      <h1 class="detail-title">{e(t)}</h1>
      <div class="chips">{"".join(f'<span class="chip chip-static">{e(x)}</span>' for x in gen)}</div>

      <section class="detail-block" aria-labelledby="st-h">
        <h2 id="st-h" class="block-h">Status</h2>
        <div class="segmented" role="group" aria-label="Status">{seg}</div>
      </section>

      <section class="detail-block" aria-labelledby="rt-h">
        <h2 id="rt-h" class="block-h">Your rating</h2>
        <div class="rating-big">{stars(r)}</div>
      </section>

      <section class="detail-block" aria-labelledby="po-h">
        <h2 id="po-h" class="block-h">Plays on your console</h2>
        {runs_on("Switch")}
        <p class="muted" style="font-size:13px">Sample: this game is on PC, so the block is hidden in the real app. Shown here with a Switch game’s data.</p>
      </section>

      <section class="detail-block" aria-labelledby="nt-h">
        <h2 id="nt-h" class="block-h">Notes <button class="btn btn-ghost btn-sm">{icon("edit", "icon-sm")}Edit</button></h2>
        <p class="notes">{e(notes)}</p>
      </section>

      <section class="detail-block" aria-labelledby="ds-h">
        <h2 id="ds-h" class="block-h">About <span class="muted" style="font-weight:500;font-size:13px">from RAWG</span></h2>
        <p class="desc">A party-based role-playing game set in the Forgotten Realms. Gather a band of companions, explore a vast world shaped by your choices, and fight in turn-based battles where every decision can lead to new paths.</p>
        <p class="desc muted" style="font-size:14px">Sample text written for the mockup. The real app shows the RAWG description.</p>
      </section>

      <dl class="meta">
        <div><dt>Added</dt><dd>{nice_date(added)}</dd></div>
        <div><dt>Last updated</dt><dd>Nov 27, 2026</dd></div>
        <div><dt>Metadata</dt><dd><a href="#" >RAWG #324997 {icon("external", "icon-sm")}</a></dd></div>
      </dl>
    </div>
  </div>
</article>'''
    css = '''<style>
.detail { position: relative; background: var(--surface); border: 1px solid var(--border); border-radius: 16px; overflow: hidden; }
.detail-hero { height: 180px; background:
  radial-gradient(80% 140% at 20% 0%, hsl(var(--h) 80% 55% / .55), transparent 60%),
  linear-gradient(120deg, hsl(var(--h) 55% 32%), hsl(calc(var(--h) + 40) 50% 18%)); }
:root[data-theme="light"] .detail-hero { opacity: .9; }
.detail-grid { display: grid; grid-template-columns: 280px 1fr; gap: 36px; padding: 0 36px 36px; margin-top: -120px; position: relative; }
.detail-cover { display: grid; gap: 16px; align-content: start; }
.detail-cover .cover { box-shadow: var(--pop-shadow); }
.detail-actions { display: grid; gap: 8px; }
.detail-info { display: grid; gap: 18px; align-content: start; padding-top: 136px; }
.detail-title { font-size: 36px; font-weight: 800; letter-spacing: -.02em; }
.detail-block { display: grid; gap: 8px; }
.block-h { display: flex; align-items: center; gap: 8px; font-size: 13px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; color: var(--muted); }
.rating-big .stars .icon { width: 26px; height: 26px; }
.rating-big .rating-num { font-size: 16px; font-weight: 700; color: var(--text); }
.notes { font-size: 16px; padding: 12px 14px; background: var(--surface-2); border-radius: var(--radius-sm); }
.desc { max-width: 70ch; font-size: 16px; color: var(--text-2); }
.meta { display: flex; flex-wrap: wrap; gap: 12px 40px; margin: 0; padding-top: 16px; border-top: 1px solid var(--border); }
.meta dt { font-size: 13px; color: var(--muted); }
.meta dd { margin: 0; font-weight: 600; }
.meta a { display: inline-flex; gap: 4px; align-items: center; }
@media (max-width: 900px) {
  .detail-grid > *, .detail-cover > * { min-width: 0; }
  .detail-info .segmented { display: grid; grid-template-columns: 1fr 1fr; }
  .detail-grid { grid-template-columns: 1fr; padding: 0 16px 24px; gap: 20px; margin-top: -110px; }
  .detail-cover { grid-template-columns: 150px 1fr; align-items: end; }
  .detail-info { padding-top: 0; }
  .detail-title { font-size: 28px; }
}
</style>'''
    body = app("collection", main, filters=False) + spec(
        "Game detail",
        ["Large cover over a colour band derived from the cover (blurred cover image in the real app — no extra data).",
         "Title, platform, release date, genres. Status is a one-tap segmented control; rating is editable in place (stars, 1–10 with halves).",
         "Personal notes, RAWG description, added / updated dates and a link to the RAWG page.",
         "Actions: Edit (opens the edit form), Refresh metadata, Delete (with confirmation, see edit-game.html).",
         "<b>Plays on your console (ROM-82):</b> the user’s owned consoles with exactly the same platform as the game, as small tiles linking to the console sheet. None: “No Switch console in your collection. Add a console”. Hidden for the PC group (Steam, Emulation, Hack) and for wishlist games without a matching console. Nothing to enter."],
        ["<code>GET /api/games/:id</code> — all fields.",
         "Status/rating/notes changes: <code>PATCH /api/games/:id</code>.",
         "<code>POST /api/games/:id/refresh-metadata</code>, <code>DELETE /api/games/:id</code>.",
         "Consoles block: <code>GET /api/consoles?status=owned</code> (cached list), filtered on <code>platform</code> client-side.",
         "Refresh is hidden when <code>rawgId</code> is null or <code>/api/health</code> says <code>metadataEnabled: false</code>."],
        ["RAWG link: the page URL uses a slug (<code>rawg.io/games/baldurs-gate-3</code>). Either store the RAWG <code>slug</code> (small schema add) or confirm that <code>rawg.io/games/&lt;id&gt;</code> redirects. Not in the board’s v1 scope: use the id redirect if it works, otherwise drop the link.",
         "Optional, not shown: developer, publisher, Metacritic score (RAWG has them, the schema does not)."],
        ("Accessibility", ["Status control is a button group with <code>aria-pressed</code>; labels are always visible.",
                           "Rating control: arrow keys change by 1 (half-star); also editable as a number in the edit form."]))
    return doc("game-detail.html", "Game detail", body, head_extra=css.replace("<style>", "<style>" + CONSOLE_CSS, 1))


# ------------------------------------------------------------------ add
RAWG_RESULTS = [
    ("Hollow Knight", "2017", ["PC", "Switch", "PS4", "Xbox One"], 212, True),
    ("Hollow Knight: Silksong", "2025", ["PC", "Switch", "Switch 2", "PS5", "PS4", "Xbox Series X"], 2, False),
    ("Hollow Knight: Voidheart Edition", "2019", ["PS4", "Xbox One"], 230, False),
    ("Hollow Knight: Godmaster", "2018", ["PC", "Switch"], 260, False),
    ("Hollow Knight: Hidden Dreams", "2017", ["PC"], 190, False),
]


def add_game():
    res = []
    for i, (t, y, plats, hue, owned) in enumerate(RAWG_RESULTS):
        sel = i == 1
        badge = f'<span class="status owned">In collection</span>' if owned else ""
        res.append(f'''<li><button class="result{" is-selected" if sel else ""}" aria-pressed="{"true" if sel else "false"}">
  <div class="thumb"><div class="cover wide" style="--h:{hue}" aria-hidden="true"></div></div>
  <div class="r-body"><span class="r-title">{e(t)}</span><span class="r-meta">{y} · {e(", ".join(plats[:4]))}{" +" + str(len(plats) - 4) if len(plats) > 4 else ""}</span></div>
  {badge}{icon("check") if sel else ""}
</button></li>''')
    plat_opts = "".join(f"<option{' selected' if p == 'Switch' else ''}>{p}</option>" for p in RAWG_RESULTS[1][2]) + "<option>Other…</option>"
    st_seg = "".join(
        f'<input type="radio" name="st" id="st-{k}"{" checked" if k == "wishlist" else ""}><label for="st-{k}">{STATUS_LABEL[k]}</label>'
        for k in ("owned", "playing", "completed", "wishlist"))
    st_seg2 = st_seg.replace('name="st" id="st-', 'name="st2" id="st2-').replace('for="st-', 'for="st2-').replace(' checked', '').replace('id="st2-owned"', 'id="st2-owned" checked')
    css = '''<style>
.p-photo, .p-rawg, .p-manual { display: none; }
#tab-photo:checked ~ .dialog .p-photo, #tab-rawg:checked ~ .dialog .p-rawg, #tab-manual:checked ~ .dialog .p-manual { display: block; }
#tab-photo:checked ~ .dialog label[for="tab-photo"], #tab-rawg:checked ~ .dialog label[for="tab-rawg"], #tab-manual:checked ~ .dialog label[for="tab-manual"] { color: var(--accent-text); border-bottom-color: var(--accent); }
#tab-photo:focus-visible ~ .dialog label[for="tab-photo"], #tab-rawg:focus-visible ~ .dialog label[for="tab-rawg"], #tab-manual:focus-visible ~ .dialog label[for="tab-manual"] { outline: 2px solid var(--accent); outline-offset: -4px; border-radius: 6px; }
.scrim .p-photo .dialog-body { max-width: 640px; margin: 0 auto; }
.open-t { width: 100%; border-collapse: collapse; font-size: 15px; background: var(--surface); border: 1px solid var(--border); border-radius: 12px; overflow: hidden; }
.open-t th, .open-t td { text-align: left; padding: 10px 14px; border-bottom: 1px solid var(--border); vertical-align: top; }
.open-t th { font-size: 13px; text-transform: uppercase; letter-spacing: .05em; color: var(--text-2); background: var(--surface-2); }
.cases { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; }
.cases .frame { padding: 18px 14px; }
.cases .dialog-body { font-size: 15px; color: var(--text-2); }
@media (max-width: 1100px) { .cases { grid-template-columns: 1fr; } }
.tab-radio { position: absolute; opacity: 0; pointer-events: none; }
.split { display: grid; grid-template-columns: 1.1fr 1fr; gap: 24px; }
.results { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; }
.result { all: unset; box-sizing: border-box; width: 100%; display: flex; align-items: center; gap: 12px; padding: 8px; border-radius: 10px; border: 1px solid transparent; cursor: pointer; }
.result:hover { background: var(--surface-2); }
.result:focus-visible { outline: 2px solid var(--accent); outline-offset: 0; }
.result.is-selected { background: var(--accent-soft); border-color: var(--accent); }
.result.is-selected > .icon { color: var(--accent-text); margin-left: auto; }
.result .status { margin-left: auto; }
.result .thumb { width: 88px; flex: none; }
.result .cover { border-radius: 6px; box-shadow: none; }
.r-body { display: grid; min-width: 0; }
.r-title { font-weight: 700; font-size: 15px; }
.r-meta { font-size: 13px; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.picked { display: grid; gap: 16px; align-content: start; padding: 16px; border-radius: 12px; background: var(--surface-2); }
.picked-head { display: grid; grid-template-columns: 96px 1fr; gap: 14px; align-items: end; }
.picked-head h3 { font-size: 19px; }
.form-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
.form-grid .full { grid-column: 1 / -1; }
.rating-input { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.rating-input .stars .icon { width: 26px; height: 26px; }
.stepper { display: inline-flex; border: 1px solid var(--border-strong); border-radius: 8px; overflow: hidden; }
.stepper button { width: 36px; height: 36px; border: 0; background: var(--surface); cursor: pointer; font-size: 18px; }
.stepper button + button { border-left: 1px solid var(--border-strong); }
.proposed { border: 1px dashed #b48a00; border-radius: 10px; padding: 12px; display: grid; gap: 12px; }
.proposed > p { font-size: 13px; color: var(--muted); }
@media (max-width: 860px) { .split, .form-grid { grid-template-columns: 1fr; } }
</style>'''
    up = P.upload("ap")
    photo_panel = up[up.index('<div class="dialog-body"'):up.rindex('</div>')].replace(' role="tabpanel" id="ap-panel" aria-labelledby="ap-tab-photo"', '')
    rating_input = f'''<div class="rating-input" role="group" aria-label="Rating">
  <span class="stars" role="slider" tabindex="0" aria-label="Rating" aria-valuemin="0" aria-valuemax="10" aria-valuenow="0" aria-valuetext="Not rated">{"".join(f'<svg class="icon empty" aria-hidden="true"><use href="#i-star"/></svg>' for _ in range(5))}</span>
  <span class="stepper"><button type="button" aria-label="Lower rating">−</button><button type="button" aria-label="Raise rating">+</button></span>
  <span class="muted" style="font-size:14px">Not rated</span>
</div>'''
    main = f'''<input class="tab-radio" type="radio" name="tab" id="tab-photo" checked>
<input class="tab-radio" type="radio" name="tab" id="tab-rawg">
<input class="tab-radio" type="radio" name="tab" id="tab-manual">
<div class="dialog" role="dialog" aria-modal="true" aria-labelledby="dlg-h">
  <div class="dialog-head"><h1 id="dlg-h">Add a game</h1><a class="icon-btn" href="b-collection-grid.html" aria-label="Close">{icon("x")}</a></div>
  <div class="tabs" role="presentation">
    <label for="tab-photo">{icon("camera", "icon-sm")}From photo</label>
    <label for="tab-rawg">{icon("search", "icon-sm")}Search RAWG</label>
    <label for="tab-manual">{icon("edit", "icon-sm")}Manual entry</label>
  </div>

  <div class="p-photo">{photo_panel}</div>

  <div class="p-rawg">
    <div class="dialog-body">
      <div class="search" role="search" style="max-width:none">{icon("search")}<label class="sr-only" for="rq">Search RAWG</label>
        <input class="input" id="rq" type="search" value="hollow knight"><button class="icon-btn clear" aria-label="Clear">{icon("x", "icon-sm")}</button></div>
      <div class="split">
        <div>
          <p class="muted" style="font-size:14px;margin-bottom:8px" aria-live="polite">5 results from RAWG</p>
          <ul class="results">{"".join(res)}</ul>
        </div>
        <form class="picked" aria-label="Selected game">
          <div class="picked-head"><div class="cover" style="--h:2" aria-hidden="true"></div>
            <div><p class="muted" style="font-size:13px">Selected</p><h3>Hollow Knight: Silksong</h3><p class="muted" style="font-size:14px">Sep 4, 2025 · Action, Platformer, Indie</p></div></div>
          <div class="form-grid">
            <div class="field full"><label for="pf">Platform <span class="req" aria-hidden="true">*</span></label><select class="select" id="pf" style="max-width:320px">{plat_opts}</select>
              <span class="hint">From RAWG’s platform list. “Other…” lets you type your own.</span></div>
            <div class="field full"><span class="label" id="stl">Status <span class="req" aria-hidden="true">*</span></span><div class="segmented" role="radiogroup" aria-labelledby="stl">{st_seg}</div>
              <span class="hint">Pre-selected as Wishlist because you came from the Wishlist page.</span></div>
            <div class="field full"><span class="label">Rating</span>{rating_input}</div>
            <div class="field full"><label for="nt">Notes</label><textarea class="textarea" id="nt" placeholder="Edition, where you bought it, who borrowed it…"></textarea></div>
          </div>
        </form>
      </div>
    </div>
    <div class="dialog-foot"><span class="left muted" style="font-size:14px;align-self:center">Cover and details are downloaded from RAWG.</span><a class="btn" href="b-collection-grid.html">Cancel</a><button class="btn btn-primary">{icon("plus", "icon-sm")}Add to wishlist</button></div>
  </div>

  <div class="p-manual">
    <div class="dialog-body">
      <form class="form-grid" aria-label="Manual entry">
        <div class="field full"><label for="mt">Title <span class="req" aria-hidden="true">*</span></label><input class="input" id="mt" value="Celeste Classic" required></div>
        <div class="field"><label for="mp">Platform <span class="req" aria-hidden="true">*</span></label><input class="input" id="mp" list="plats" value="PC"><datalist id="plats"><option>Switch</option><option>PS5</option><option>PC</option><option>PS4</option><option>Xbox Series X</option><option>Switch 2</option></datalist>
          <span class="hint">Suggestions come from platforms already in your collection.</span></div>
        <div class="field"><span class="label" id="st2l">Status <span class="req" aria-hidden="true">*</span></span><div class="segmented" role="radiogroup" aria-labelledby="st2l">{st_seg2}</div></div>
        <div class="field full"><span class="label">Rating</span>{rating_input}</div>
        <div class="field full"><label for="mn">Notes</label><textarea class="textarea" id="mn">Manual entry, no RAWG match.</textarea></div>
        <div class="field"><label for="mr">Release date</label><input class="input" id="mr" type="date">
          <span class="hint">Optional. Leave empty if unknown (shows “TBA”).</span></div>
        <div class="field"><label for="mg">Genres</label>
          <div class="tag-input"><span class="chip chip-static">Platformer<button class="icon-btn" type="button" aria-label="Remove genre Platformer" style="width:24px;height:24px;min-height:0">{icon("x", "icon-sm")}</button></span><span class="chip chip-static">Indie<button class="icon-btn" type="button" aria-label="Remove genre Indie" style="width:24px;height:24px;min-height:0">{icon("x", "icon-sm")}</button></span>
            <input id="mg" list="genres" placeholder="Add a genre…" aria-describedby="mg-h"><datalist id="genres"><option>Action</option><option>Adventure</option><option>RPG</option><option>Puzzle</option><option>Shooter</option></datalist></div>
          <span class="hint" id="mg-h">Press Enter or comma to add. Suggestions come from genres already in your collection.</span></div>
        <div class="field full"><span class="label" id="mc-l">Cover image</span>
          <div class="drop" role="group" aria-labelledby="mc-l">
            <div class="cover missing" aria-hidden="true">{icon("image", "icon-lg")}</div>
            <div><p><b>Drop an image here</b> or choose a file.</p>
              <span class="hint">JPG, PNG or WebP, up to 5 MB. Portrait (3:4) looks best; other shapes are centre-cropped.</span>
              <div class="drop-actions"><label class="btn btn-sm" for="mc">{icon("image", "icon-sm")}Choose file</label><input class="sr-only" id="mc" type="file" accept="image/jpeg,image/png,image/webp"></div></div>
          </div></div>
      </form>
    </div>
    <div class="dialog-foot"><a class="btn" href="b-collection-grid.html">Cancel</a><button class="btn btn-primary">{icon("plus", "icon-sm")}Add game</button></div>
  </div>
</div>'''
    opens = [
        ("“Add game” (desktop top bar), the + button (phone), “Add a game” on a console sheet", "<b>From photo</b>", "Search RAWG (Manual entry if RAWG is off), as today"),
        ("Empty collection: “Add your first game”", "<b>From photo</b>", "Today's two buttons: Search RAWG / Add manually"),
        ("No results: “Add “zelda””", "Search RAWG, pre-filled with the query", "Same"),
        ("Wishlist page: “Add to wishlist” and its empty state (status pre-set to Wishlist)", "<b>Search RAWG</b> (proposal, see note) · From photo stays available", "Search RAWG, as today"),
        ("Consoles page: +", "Add console (unchanged, not this dialog)", "Same"),
    ]
    open_rows = "".join(f"<tr><td>{a}</td><td>{b}</td><td>{c}</td></tr>" for a, b, c in opens)
    open_t = f'<table class="open-t"><thead><tr><th>Opened from</th><th>Photo import on</th><th>Photo import off</th></tr></thead><tbody>{open_rows}</tbody></table>'

    def case(key, theme, cap, text, **tabs):
        d = f'''<div class="dialog" role="dialog" aria-labelledby="{key}-h">{P.top(key, **tabs)}<div class="dialog-body"><p>{text}</p></div></div>'''
        return f'<div><div class="frame-cap">{cap}</div>{P.framed(d, theme)}</div>'
    cases = "".join([
        case("c1", "light", "Photo import on · RAWG on", "Opens on <b>From photo</b>. All three tabs work.", active="photo"),
        case("c2", "dark", "Photo import off · RAWG on (exactly today)", "No photo tab at all, no disabled tab, no hint: opens on <b>Search RAWG</b>.", active="rawg", photo=False),
        case("c3", "dark", "Photo import on · RAWG key missing", "Opens on <b>From photo</b>. “Search RAWG” is disabled as today; the photo tab says titles are read but not matched (<code>photo-import.html</code>, section 2).", active="photo", rawg=False),
        case("c4", "light", "Photo import off · RAWG key missing (exactly today)", "Opens on <b>Manual entry</b>; “Search RAWG” disabled with today's “Game search is turned off” banner.", active="manual", photo=False, rawg=False),
    ])

    phones = "".join([
        P.ph("+ opens “Add a game” on “From photo”", P.upload("pa1", phone=True), theme="light"),
        P.ph("“Search RAWG” tab", P.search_panel("pa2"), theme="dark"),
        P.ph("“Manual entry” tab", P.manual_panel("pa3"), theme="light"),
        P.ph("Photo import off: no photo tab, opens on “Search RAWG”", P.search_panel("pa4", photo=False), theme="dark"),
    ])

    sections = f'''<div class="content" style="max-width:1320px;margin:0 auto;width:100%">
  <section class="sec" aria-labelledby="ag1"><div><h2 class="sec-h" id="ag1">1 · Which tab opens</h2>
    <p class="sec-sub">ROM-104: one “Add a game” dialog with three tabs, <b>From photo</b> · Search RAWG · Manual entry. Title and the two existing tabs are unchanged. The photo tab is first and opens by default, <b>except</b> when the caller asks for a tab (a search query) and, as a proposal, on the Wishlist page: you photograph games you own, so a wishlist add starts on Search RAWG. The set of tabs is fixed when the dialog opens: if <code>GET /api/import/status</code> has not answered yet, the dialog opens without the photo tab and does not change under the user's hands.</p></div>
    {open_t}</section>

  <section class="sec" aria-labelledby="ag2"><div><h2 class="sec-h" id="ag2">2 · Photo import or RAWG off</h2>
    <p class="sec-sub">When photo import is off (<code>enabled: false</code>) the photo tab is <b>not rendered</b>, so the dialog is exactly today's. No disabled tab, no dead end.</p></div>
    <div class="cases">{cases}</div></section>

  <section class="sec ph-sec" aria-labelledby="ag3"><div><h2 class="sec-h" id="ag3">3 · Phone (390 px)</h2>
    <p class="sec-sub">Full screen. “Add a game”, × and the tab strip stay pinned at the top; the panel scrolls; the buttons stay pinned at the bottom. Three equal tabs, text only, 48 px high. The long check list (20 rows) is in <code>photo-import.html</code>, section 8.</p></div>
    <div class="phones">{phones}</div></section>

  <section class="sec" aria-labelledby="ag4"><div><h2 class="sec-h" id="ag4">4 · Motion (ROM-75)</h2>
    <p class="sec-sub">Tab switch = the existing “step change inside a dialog” token: 200 ms, <code>--ease-out</code>, the new panel fades in and slides 12 px, from the right when moving to a tab on the right, from the left otherwise. Reduced = fade only; Off = instant. Dialog open / close unchanged. The width change between panels (as today between Search and Manual) is not animated. Live demo in <code>motion.html</code>, section 2.</p></div></section>
</div>'''

    body = f'<div class="scrim">{main}</div>' + sections + spec(
        "Add a game — From photo, RAWG search and manual entry",
        ["Modal dialog with <b>three tabs</b> (ROM-104): <b>From photo</b> (default when photo import is on; the whole ADR-15 flow, see <code>photo-import.html</code>), <b>Search RAWG</b>, <b>Manual entry</b>. Click a tab above to switch.",
         "<b>Search RAWG</b>: type-ahead results with a landscape thumbnail, year and platforms; games you already own are marked “In collection”. Picking a result shows a short form: platform (pre-filled from RAWG’s list), status, rating, notes. One button adds it.",
         "<b>Manual entry</b>: title, platform (suggestions from your platforms), status, rating, notes, release date, genres and a cover image upload.",
         "Status defaults to Owned, or Wishlist when opened from the Wishlist page. On phones the dialog is full-screen with the title and tabs pinned.",
         "The separate “Add from photo” button and the phone choice sheet are removed."],
        ["<b>No API change.</b> <code>GET /api/import/status</code> → <code>enabled</code> (already read when the app loads) decides whether the photo tab exists.",
         "<code>GET /api/metadata/search?q=</code> (debounced ~300 ms, min. 2 characters) → <code>rawgId, title, releaseDate, coverUrl, platforms</code>.",
         "“In collection” marker: compare <code>rawgId</code> with the games already loaded (client-side).",
         "<code>POST /api/games</code> with <code>{ title, platform, status, rating?, notes?, rawgId?, releaseDate?, genres? }</code>, then the cover upload if a file was chosen.",
         "<code>GET /api/platforms</code> for manual-entry suggestions; <code>/api/health</code> → <code>metadataEnabled</code> disables the Search RAWG tab when false."],
        ["<b>Backend:</b> none.",
         "<b>Frontend (flag for estimate):</b> <code>AddGame</code> gets <code>importEnabled</code> and the photo panel (today's <code>PhotoImport</code> without its own <code>Modal</code>); <code>initialTab</code> gains <code>'photo'</code> and defaults to it when import is on and the page is not Wishlist; photo state survives tab switches and is dropped on close; remove <code>photoOpen</code>, the top-bar button and <code>AddChoice</code>; empty state “Add your first game”.",
         "<b>Proposal to confirm (Board):</b> the Wishlist page opens on Search RAWG instead of From photo.",
         "Unchanged proposals from v1 (cover upload rule on Refresh metadata, platform short names) stay as they are."],
        ("Accessibility", ["ARIA tabs pattern: <code>role=\"tablist\"</code> “How to add the game”, roving <code>tabindex</code>, Left / Right / Home / End; a disabled tab is <code>aria-disabled</code>.",
                           "On open, focus goes to the selected tab (so the user hears “From photo, tab 1 of 3”); Tab moves into the panel.",
                           "Tabs 48 px high, labels 15 px bold (14.5 px on the phone), visible focus ring; inactive tabs use <code>--muted</code> (≥ 4.5:1 in both themes)."]))
    css = css.replace("<style>", "<style>" + PHONE_CSS + P.CSS, 1)
    return doc("add-game.html", "Add a game (photo, RAWG search, manual)", body, head_extra=css)


# ------------------------------------------------------------------ edit
def edit_game():
    g = COLLECTION[0]
    st_seg = "".join(
        f'<input type="radio" name="es" id="es-{k}"{" checked" if k == "playing" else ""}><label for="es-{k}">{STATUS_LABEL[k]}</label>'
        for k in ("owned", "playing", "completed", "wishlist"))
    css = '''<style>
.edit-grid { display: grid; grid-template-columns: 200px 1fr; gap: 24px; }
.form-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
.form-grid .full { grid-column: 1 / -1; }
.rating-input { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.rating-input .stars .icon { width: 28px; height: 28px; }
.stepper { display: inline-flex; border: 1px solid var(--border-strong); border-radius: 8px; overflow: hidden; }
.stepper button { width: 38px; height: 38px; border: 0; background: var(--surface); cursor: pointer; font-size: 18px; }
.stepper button + button { border-left: 1px solid var(--border-strong); }
.linked { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; padding: 12px 14px; border-radius: 10px; background: var(--surface-2); font-size: 14px; }
.confirm { max-width: 440px; margin: 32px auto 0; }
@media (max-width: 760px) { .edit-grid, .form-grid { grid-template-columns: 1fr; } .edit-grid > .cover { width: 120px; } }
</style>'''
    main = f'''<div class="dialog" role="dialog" aria-modal="true" aria-labelledby="ed-h">
  <div class="dialog-head"><h1 id="ed-h">Edit game</h1><a class="icon-btn" href="game-detail.html" aria-label="Close">{icon("x")}</a></div>
  <div class="dialog-body">
    <div class="edit-grid">
      {cover(g)}
      <form class="form-grid">
        <div class="field full"><label for="et">Title <span class="req" aria-hidden="true">*</span></label><input class="input" id="et" value="{e(g[0])}"></div>
        <div class="field"><label for="ep">Platform <span class="req" aria-hidden="true">*</span></label><input class="input" id="ep" list="plats" value="PC"><datalist id="plats"><option>Switch</option><option>PS5</option><option>PC</option></datalist></div>
        <div class="field"><span class="label" id="esl">Status <span class="req" aria-hidden="true">*</span></span><div class="segmented" role="radiogroup" aria-labelledby="esl">{st_seg}</div></div>
        <div class="field full"><span class="label">Rating</span>
          <div class="rating-input">{stars(9)}<span class="stepper"><button type="button" aria-label="Lower rating">−</button><button type="button" aria-label="Raise rating">+</button></span><button class="btn btn-ghost btn-sm" type="button">Clear rating</button></div>
          <span class="hint">Click a star’s left half for a half star. Arrow keys change the rating by one step (0.5 star).</span></div>
        <div class="field full"><label for="en">Notes</label><textarea class="textarea" id="en">{e(g[8])}</textarea></div>
        <div class="linked full">{icon("info", "icon-sm")}<span>Linked to RAWG #324997 · release date, genres, description and cover come from RAWG.</span><button class="btn btn-sm" type="button" style="margin-left:auto">{icon("refresh", "icon-sm")}Refresh metadata</button></div>
      </form>
    </div>
  </div>
  <div class="dialog-foot"><button class="btn btn-danger-outline left">{icon("trash", "icon-sm")}Delete game</button><a class="btn" href="game-detail.html">Cancel</a><button class="btn btn-primary">Save changes</button></div>
</div>

<div class="dialog confirm" role="alertdialog" aria-modal="true" aria-labelledby="cf-h" aria-describedby="cf-d">
  <div class="dialog-body">
    <h2 id="cf-h" style="font-size:19px">Delete “{e(g[0])}”?</h2>
    <p id="cf-d" class="muted">It will be removed from your collection together with its cached cover. This cannot be undone.</p>
  </div>
  <div class="dialog-foot"><button class="btn">Cancel</button><button class="btn btn-danger">{icon("trash", "icon-sm")}Delete</button></div>
</div>
<p class="muted" style="text-align:center;font-size:14px;margin-top:10px;color:#e3e6ec">↑ Delete confirmation, shown on top of the edit dialog when “Delete game” is pressed.</p>'''
    body = f'<div class="scrim">{main}</div>' + spec(
        "Edit game + delete confirmation",
        ["Same form as manual entry, pre-filled: title, platform, status, rating (stars + −/+ stepper + clear), notes.",
         "This example is RAWG-linked, so release date, genres and cover come from RAWG. For a <b>manual</b> game (no <code>rawgId</code>) the RAWG box is replaced by the release date, genres and cover fields from add-game.html (Manual entry tab), plus “Remove cover”.",
         "RAWG link box with Refresh metadata (hidden when not linked or metadata is disabled).",
         "Delete is separated on the left in red; it always asks for confirmation (focus starts on Cancel).",
         "Save is disabled until something changes; errors show under the field."],
        ["<code>GET /api/games/:id</code>, <code>PATCH /api/games/:id</code> (only changed fields), <code>DELETE /api/games/:id</code>, <code>POST /api/games/:id/refresh-metadata</code>."],
        [f"{FLAG} Manual games only: <code>PATCH</code> with <code>releaseDate</code> / <code>genres</code>, and the cover upload/remove endpoints (same v1 items as add-game.html).",
         "Delete also removes an uploaded cover file."],
        ("Accessibility", ["Dialog traps focus and closes on Esc; focus returns to the Edit button.",
                           "Delete confirmation uses <code>role=alertdialog</code>.",
                           "The rating can be set without a mouse (stepper and arrow keys)."]))
    return doc("edit-game.html", "Edit game", body, head_extra=css)


# ------------------------------------------------------------------ filters
FB_BOARD_CSS = """<style>
.board { padding: 8px 28px 40px; display: grid; gap: 22px; }
.board > header h2 { font-size: 22px; font-weight: 800; }
.board > header p { color: var(--text-2); max-width: 900px; margin-top: 4px; }
.state { display: grid; gap: 10px; }
.state > h3 { font-size: 17px; font-weight: 800; }
.state > p { color: var(--text-2); font-size: 15px; max-width: 980px; }
.pair { display: grid; gap: 14px; }
.dwrap { overflow-x: auto; border-radius: 14px; border: 1px solid var(--border-strong); box-shadow: 0 20px 40px -24px rgb(0 0 0 / .45); }
.dwrap .cap { display: block; padding: 6px 12px; font-size: 13px; font-weight: 700; color: var(--muted); background: var(--surface-2); border-bottom: 1px solid var(--border); }
.dframe { width: 1280px; height: 640px; overflow: hidden; display: grid; grid-template-columns: var(--sidebar-w) 1fr; }
.dframe .sidebar { height: 640px; position: static; }
.dframe .main { min-width: 0; }
.dframe .topbar { position: static; }
.dframe .content { padding-bottom: 0; }
.dframe .grid { grid-template-columns: repeat(6, 1fr); }
.phones { padding: 8px 0 0; justify-content: flex-start; }
.dframe .fb-menu, .dframe .sort-pop .menu { animation: none; }
.dwrap { width: fit-content; max-width: 100%; }
@media (max-width: 1420px) { .dframe { zoom: .75; } }
@media (max-width: 1100px) { .dframe { zoom: .55; } }
</style>"""


FB_DEMO = {"statuses": {"completed", "owned"}, "platform": "Switch", "genres": {"Action"}}


def fb_hits(state):
    sts, plat, gen = state.get("statuses", set()), state.get("platform"), state.get("genres", set())
    return [g for g in COLLECTION if (not sts or g[2] in sts) and (not plat or g[1] == plat) and (not gen or set(g[5]) & gen)]


def fb_frame(caption, theme, state, uid, open_=None, active=None, count=None, extra_platform=None, sort_open=False):
    """One 1280 x 640 desktop frame (sidebar + main column), forced to one theme, inert (picture only)."""
    hits = fb_hits(state)
    only_status = state.get("statuses") and not state.get("platform") and not state.get("genres")
    n = count if count is not None else (sum(TOTALS[x] for x in state["statuses"]) if only_status else len(hits))
    filtered = any(state.get(k) for k in ("statuses", "platform", "genres"))
    cards = "".join(card(g) for g in (hits if filtered else COLLECTION)[:6])
    main = (f'{coll_head(n if filtered else None)}'
            f'{filter_bar(state, open_, uid=uid, active=active, extra_platform=extra_platform, sort_open=sort_open)}'
            f'{active_chips(state, n)}'
            f'<section class="grid" aria-label="Matching games">{cards}</section>')
    top = topbar().replace('id="q"', f'id="q-{uid}"').replace('for="q"', f'for="q-{uid}"')
    return (f'<figure class="dwrap theme-{theme}"><figcaption class="cap">{e(caption)} · {theme.capitalize()} · 1280 px</figcaption>'
            f'<div class="dframe" inert>{sidebar("collection")}<div class="main">{top}'
            f'<div class="content">{main}</div></div></div></figure>')


def fb_state(title, note, frames):
    return f'<section class="state"><h3>{title}</h3><p>{note}</p><div class="pair">{"".join(frames)}</div></section>'


def filters_search():
    state = FB_DEMO
    hits = fb_hits(state)
    cards = "\n".join(card(g) for g in hits)
    main = f"""{coll_head(len(hits))}
{filter_bar(state, view="grid", sort="Rating (high to low)", uid="live")}
{active_chips(state, len(hits))}
<section class="grid" aria-label="Matching games">{cards}</section>"""

    st_one = {"statuses": {"completed"}}
    board = f"""<div class="board">
<header><h2>States board: desktop 1280 px, light and dark</h2>
<p>Pictures of each state (not clickable). The live page above works: click a trigger, use the arrow keys, Space/Enter, Esc and Tab. Switch the page theme with the theme button in the top bar.</p></header>
{fb_state("1 · Bar idle (no filter)", "One row above the results: Status ▾, Platform ▾, Genre ▾ on the left; the sort menu and Grid / List on the right. No chips row. The sidebar holds navigation only.",
          [fb_frame("Idle", "light", {}, "i1"), fb_frame("Idle", "dark", {}, "i2")])}
{fb_state("2 · Status menu open (multi-select)", "Checkbox items with the status dot and the count; the menu stays open while you tick. With one value the trigger reads “Status: Completed”; with two or more it reads “Status” + a count badge (“Status · 2”). The chips row appears under the bar with “Clear all”; the live count is in the page head.",
          [fb_frame("Status open, Completed ticked", "light", st_one, "s1", open_="status", active="owned"),
           fb_frame("Status open, two ticked", "dark", {"statuses": {"completed", "owned"}}, "s2", open_="status", active="owned")])}
{fb_state("3 · Platform menu open (single choice)", "“All platforms” + one row per platform with counts. Picking a row applies it and closes the menu (focus back on the trigger). A platform that comes from a bookmarked URL but is not in the collection (here “GameCube”) is listed with 0 so it can be cleared.",
          [fb_frame("Platform open, Switch selected", "light", {"statuses": {"completed"}, "platform": "Switch"}, "p1", open_="platform", active="Switch"),
           fb_frame("Platform open, URL platform not in the collection", "dark", {"platform": "GameCube"}, "p2", open_="platform", active="GameCube", count=0, extra_platform="GameCube")])}
{fb_state("4 · Genre menu open (multi-select, scrolls)", "Every genre, selected ones first, then by count. The menu has a max height of 340 px and scrolls inside itself; it never pushes the page. (Deviation from the CTO note: no “Show all genres” step inside a menu, because a scrolling list is one less click and works the same with the keyboard.)",
          [fb_frame("Genre open, Action ticked", "light", state, "g1", open_="genre", active="RPG"),
           fb_frame("Genre open, Action ticked", "dark", state, "g2", open_="genre", active="RPG")])}
{fb_state("5 · Filters applied, menus closed: chips row, Clear all, count", "Each chip removes one value; “Clear all” removes every filter (search and sort stay). No “Rating 8+” chip any more. Sorting by rating is unchanged.",
          [fb_frame("Three filters active, sort by rating", "light", state, "c1"),
           fb_frame("Sort menu open (unchanged)", "dark", state, "c2", sort_open=True)])}
</div>"""

    ph_state = {"statuses": {"completed", "owned"}, "platform": "Switch"}
    ph_hits = fb_hits(ph_state)
    ph_cards = "".join(card(g) for g in ph_hits[:6])
    ph_top = '<header class="topbar"><div class="search" role="search">' + icon("search") + '<input class="input" type="search" placeholder="Search your games…" aria-label="Search games"></div>' + theme_btn() + '</header>'

    def ph_list(theme):
        return phone_frame(f"Phone · {theme}: Filters · 3 + chips (no desktop bar)",
                           f'<div class="scroll">{ph_top}<div class="content">{coll_head(len(ph_hits))}{phone_fbar(ph_state)}{active_chips(ph_state, len(ph_hits))}<section class="grid">{ph_cards}</section></div></div>', theme=theme)

    def ph_sheet(theme):
        return phone_frame(f"Phone · {theme}: Filters & sort sheet, no Minimum rating",
                           f'<div class="scroll">{ph_top}<div class="content">{coll_head(len(ph_hits))}<section class="grid">{ph_cards}</section></div></div>{filter_sheet(ph_state, len(ph_hits))}', theme=theme)

    phones = f"""<div class="board"><header><h2>Phone 390 px: unchanged except the rating control</h2>
<p>Below the 760 px breakpoint the desktop bar is not shown. The “Filters · N” button opens the existing bottom sheet. Only the “Minimum rating” group is removed from the sheet, and the badge counts status + platform + genre values only.</p></header>
<div class="phones">{ph_list("light")}{ph_sheet("light")}{ph_list("dark")}{ph_sheet("dark")}</div></div>"""

    css = FB_BOARD_CSS + "<style>" + PHONE_CSS + SHEET_CSS + ".phone .fbar .btn { flex: 1 1 auto; justify-content: flex-start; }</style>"
    body = app("collection", main) + board + phones + spec(
        "Filters, search and sort — filter bar (ROM-112)",
        ["<b>Desktop:</b> the filters moved from the sidebar to a <b>filter bar</b> right above the results: <code>Status ▾</code> <code>Platform ▾</code> <code>Genre ▾</code>, then the sort menu and Grid / List on the right. The sidebar is navigation only (Collection / Consoles / Wishlist / Statistics with counts).",
         "<b>Search stays in the top bar</b> (directly above the filter bar), as today: it is global (<kbd>/</kbd> focuses it), also used on Consoles, and on phones. Deviation from the CTO note, see README.",
         "Trigger labels: idle “Status”; one value “Status: Completed” / “Platform: Switch” / “Genre: Action” (value bold, ellipsis after 13 characters); two or more “Status” + count badge. An active trigger uses the accent-soft fill.",
         "Status = multi-select with dot + count. Platform = single choice with counts, closes on pick; a URL platform not in the collection is listed with 0. Genre = multi-select, selected first then by count, scrolls (max 340 px). Changes apply instantly (no Apply button), as today.",
         "Chips row (<code>ActiveFilters</code>, unchanged) under the bar: one chip per value, “Clear all”. The live count stays in the page head (“<b>N</b> of 126 games match”).",
         "<b>Minimum rating is gone from the UI</b>: no segmented control, no “Rating N+” chip, not in the Filters badge count, not written to the URL. Sorting by rating stays.",
         "Tablet (761–1100 px): trigger values collapse to the count badge and sort / view show icons only, so the bar stays on one row. Phone (≤ 760 px): unchanged bottom sheet, without the rating group.",
         "The “Now playing” row is hidden while any filter or search is active (unchanged)."],
        ["<code>GET /api/games?q=&amp;status=completed,owned&amp;platform=Switch&amp;genre=Action&amp;sort=rating&amp;order=desc</code>. All params exist today. The UI no longer sends <code>minRating</code>; the API still accepts it.",
         "Menu counts: the same facets as today, computed client-side from the unfiltered list.",
         "URL state: <code>minRating</code> in an old bookmark is parsed and dropped (no crash, no chip)."],
        ["<b>No API change.</b> Frontend only: replace <code>SidebarFilters</code> with three menu triggers (a small <code>FilterMenu</code> reusing the <code>SortMenu</code> listbox logic), remove <code>RatingControl</code> from <code>FilterSheet</code>, drop <code>minRating</code> from <code>url.ts</code>, <code>filterModel.ts</code>, the active count in <code>App.tsx</code>, and update the tests.",
         "Motion: today's sort menu appears without animation; the menus (and the sort menu, for consistency) use <code>--dur-fast</code> + <code>--ease-out</code>, fade + 4 px rise; Reduced = fade; Off = instant. See motion.html."],
        ("Accessibility", ["Each trigger is a <code>button</code> with <code>aria-haspopup=\"listbox\"</code>, <code>aria-expanded</code>, <code>aria-controls</code>. With several values its name includes them (“Status, 2 selected: Owned, Completed”).",
                           "Menu = <code>role=listbox</code> (<code>aria-multiselectable</code> for Status and Genre), focus on the list with <code>aria-activedescendant</code>. <kbd>↑</kbd>/<kbd>↓</kbd> move, <kbd>Space</kbd>/<kbd>Enter</kbd> toggle, <kbd>Esc</kbd> closes and returns focus to the trigger, <kbd>Tab</kbd> closes and moves on. Outside click closes.",
                           "Selected state is a filled checkbox / check mark plus bold text, never colour alone. Active option: 2 px accent outline.",
                           "Result count is <code>aria-live=polite</code> (unchanged). Chips are labelled “Remove filter Platform: Switch”.",
                           "Option rows are 40 px high, text 15 px; counts 13 px muted (≥ 4.5:1 in both themes). No horizontal scroll at 1280 px or 390 px."]))
    return doc("filters-search.html", "Filters, search & sort", body, head_extra=css + FILTER_BAR_JS)


# ------------------------------------------------------------------ wishlist
def wishlist():
    rows = []
    for g in WISHLIST:
        t, p, s, r, rel, gen, hue, added, notes = g
        released = rel is not None and rel <= "2026-11-29"
        avail = ('<span class="avail out">Out now</span>' if released else '<span class="avail tba">Not released yet</span>')
        note = f'<p class="w-note">“{e(notes)}”</p>' if notes else ""
        rows.append(f'''<article class="w-card">
  <a class="card-link" href="game-detail.html" aria-label="{e(t)}, {e(p)}"></a>
  {cover(g)}
  <div class="w-body">
    <h3 class="card-title">{e(t)}</h3>
    <div class="card-meta"><span>{e(p)}</span><span class="sep" aria-hidden="true">·</span><span>{nice_date(rel)}</span></div>
    {avail}{note}
    <div class="w-actions"><button class="btn btn-sm">{icon("box", "icon-sm")}I got it</button><button class="icon-btn" aria-label="Remove {e(t)} from wishlist">{icon("trash", "icon-sm")}</button></div>
  </div>
</article>''')
    css = '''<style>
.w-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(340px, 1fr)); gap: 16px; }
.w-card { position: relative; display: grid; grid-template-columns: 112px 1fr; gap: 16px; padding: 12px; background: var(--surface); border: 1px solid var(--border); border-radius: 14px; }
.w-card:hover { border-color: var(--border-strong); }
.w-card .cover .cover-title { font-size: 12px; }
.w-card .cover .cover-mark { display: none; }
.w-body { display: grid; gap: 6px; align-content: start; }
.w-actions { position: relative; z-index: 3; display: flex; gap: 6px; align-items: center; margin-top: 4px; }
.w-note { font-size: 14px; color: var(--text-2); font-style: italic; }
.avail { justify-self: start; font-size: 12px; font-weight: 700; padding: 2px 8px; border-radius: 6px; }
.avail.out { background: color-mix(in srgb, var(--completed) 18%, var(--surface)); color: var(--success); }
.avail.tba { background: var(--surface-2); color: var(--text-2); }
.w-card.is-console { grid-template-columns: 168px 1fr; }
.wt-radio { position: absolute; opacity: 0; pointer-events: none; }
.wtabs { display: inline-flex; }
#wt-games:checked ~ .wt-cons, #wt-cons:checked ~ .wt-games { display: none; }
#wt-cons:checked ~ .page-head .tools { display: none; }
#wt-games:checked ~ .wtabs label[for="wt-games"], #wt-cons:checked ~ .wtabs label[for="wt-cons"] { background: var(--surface); color: var(--text); box-shadow: 0 1px 2px rgb(0 0 0 / .15); font-weight: 700; }
#wt-games:focus-visible ~ .wtabs label[for="wt-games"], #wt-cons:focus-visible ~ .wtabs label[for="wt-cons"] { outline: 2px solid var(--accent); outline-offset: 1px; }
.wtabs .n { font-weight: 600; color: var(--muted); margin-left: 4px; }
@media (max-width: 760px) { .w-grid { grid-template-columns: 1fr; } .w-card { grid-template-columns: 88px 1fr; } .w-card.is-console { grid-template-columns: 120px 1fr; } .wtabs { display: grid; grid-template-columns: 1fr 1fr; } }
</style><script>if (location.hash === '#consoles') document.addEventListener('DOMContentLoaded', function () { document.getElementById('wt-cons').checked = true; });</script>'''
    crow = "".join(f'''<article class="w-card is-console">
  <a class="card-link" href="console-detail.html" aria-label="{e(console_name(c))}, wishlist"></a>
  {console_tile(c)}
  <div class="w-body">
    <h3 class="card-title">{e(c["platform"])} <span style="font-weight:500;color:var(--text-2)">{e(c["edition"])}</span></h3>
    <div class="card-meta"><span>Expected {eur(c["value"])}</span><span class="sep" aria-hidden="true">·</span><span>{plural(c["games"])} you own for it</span></div>
    <p class="w-note">“{e(c["notes"])}”</p>
    <div class="w-actions"><button class="btn btn-sm">{icon("box", "icon-sm")}I got it</button><button class="icon-btn" aria-label="Remove {e(console_name(c))} from wishlist">{icon("trash", "icon-sm")}</button></div>
  </div>
</article>''' for c in WISH_CONSOLES)
    main = f'''<input class="wt-radio" type="radio" name="wt" id="wt-games" checked><input class="wt-radio" type="radio" name="wt" id="wt-cons">
<div class="page-head">
  <div><h1>Wishlist</h1><p class="sub">{TOTALS["wishlist"]} games and {len(WISH_CONSOLES)} consoles you want</p></div>
  <div class="tools">
    <div class="segmented" role="group" aria-label="Show"><button aria-pressed="true">All</button><button aria-pressed="false">Out now</button><button aria-pressed="false">Not released</button></div>
    <label class="sort"><span class="desktop-only">Sort</span><select class="select" aria-label="Sort by"><option selected>Recently added</option><option>Release date</option><option>Title (A–Z)</option><option>Platform</option></select></label>
    <a class="btn btn-primary" href="add-game.html">{icon("plus", "icon-sm")}Add to wishlist</a>
  </div>
</div>
<div class="segmented wtabs" role="radiogroup" aria-label="Show on the wishlist"><label for="wt-games">{icon("library", "icon-sm")}Games<span class="n">{TOTALS["wishlist"]}</span></label><label for="wt-cons">{icon("console", "icon-sm")}Consoles<span class="n">{len(WISH_CONSOLES)}</span></label></div>
<section class="w-grid wt-games" aria-label="Wished games">{"".join(rows)}</section>
<div class="wt-cons" style="display:grid;gap:14px"><div style="display:flex;justify-content:flex-end"><a class="btn btn-primary" href="console-edit.html">{icon("plus", "icon-sm")}Add a console to the wishlist</a></div>
<section class="w-grid" aria-label="Wished consoles">{crow}</section></div>'''
    main = main  # noqa
    body = app("wishlist", main, filters=False) + spec(
        "Wishlist",
        ["Games with status <i>wishlist</i>, as horizontal cards: cover, title, platform, release date, an “Out now / Not released yet” tag and the personal note (e.g. “Wait for a sale”).",
         "“I got it” moves the game to the collection (status → owned) with an undo toast. Trash removes it.",
         "Quick toggle All / Out now / Not released; sort by recently added (default), release date, title, platform.",
         "“Add to wishlist” opens the Add dialog with status pre-set to Wishlist.",
         "<b>Consoles (ROM-82):</b> a <b>Games | Consoles</b> switch under the title (click “Consoles”, or open <code>wishlist.html#consoles</code>). Console cards use the generated tile, the expected price, how many of your games already run on it, the note, and “I got it” / remove. “I got it” sets status to owned and shows a toast with <b>Add details</b> (opens Edit on the purchase section) and Undo. The Games filters and sort apply to the Games tab only. The sidebar count is games + consoles (24)."],
        ["<code>GET /api/games?status=wishlist&amp;sort=createdAt&amp;order=desc</code>. Consoles tab: <code>GET /api/consoles?status=wishlist</code> (or filter the full list client-side); “I got it” → <code>PATCH /api/consoles/:id { status: \"owned\" }</code>.",
         "“Out now”: <code>releaseDate</code> ≤ today, computed client-side; <code>null</code> → “Not released yet / TBA”.",
         "“I got it”: <code>PATCH /api/games/:id { status: \"owned\" }</code>. Remove: <code>DELETE</code>."],
        ["None.",
         "Ideas for later (not designed, not needed now): priority, target price, store links. Each would be a new field."])
    return doc("wishlist.html", "Wishlist", body, head_extra=css.replace("<style>", "<style>" + CONSOLE_CSS, 1))
