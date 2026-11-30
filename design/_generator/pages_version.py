"""App version and "update available" badge (ADR-14, ROM-60 / ROM-61)."""
from common import *  # noqa: F401,F403
from common import e
from pages_login import MENU_CSS

RUNNING = "0.3.0"
LATEST = "0.3.1"
# Same shape as the html_url GitHub returns; the backend validates the prefix (ADR-14).
RELEASE_URL = f"https://github.com/romlugas/games-collection/releases/tag/v{LATEST}"

VERSION_CSS = '''
/* ---- Version footer and update badge (ADR-14) ---- */
.vfoot { display: grid; gap: 6px; }
.app-version { padding: 2px 12px 0; font-size: 13px; color: var(--muted); font-variant-numeric: tabular-nums; }
.app-version:focus-visible { outline-offset: 0; }
.update-badge { display: grid; grid-template-columns: auto 1fr auto; gap: 6px; align-items: start; padding: 6px 2px 6px 8px;
  border-radius: var(--radius-sm); background: var(--accent-soft); border: 1px solid color-mix(in srgb, var(--accent) 45%, transparent); }
.update-badge > .icon { margin-top: 3px; color: var(--accent-text); }
.update-link { align-self: center; padding: 2px 0; font-size: 14px; font-weight: 700; line-height: 1.35; color: var(--accent-text);
  text-decoration: underline; text-decoration-thickness: 1px; text-underline-offset: 3px; }
.update-link:hover { text-decoration-thickness: 2px; }
.update-link .icon { display: inline-block; width: 14px; height: 14px; vertical-align: -2px; margin-left: 3px; }
.update-link .nw { white-space: nowrap; }
.update-x { width: 32px; height: 32px; margin-top: -1px; color: var(--text-2); }
.update-x:hover { background: color-mix(in srgb, var(--accent) 14%, transparent); }
/* Static "keyboard focus" states for the mockup only (same look as :focus-visible) */
.is-focus { outline: 2px solid var(--accent); outline-offset: 2px; border-radius: 6px; }
.update-x.is-focus { border-radius: 999px; }

/* Phone "More" panel: a disclosure (not role=menu) so it can hold a link, a dismiss button and plain text */
.more-btn.has-update { position: relative; }
.more-btn .upd-dot { position: absolute; top: 7px; right: 7px; width: 10px; height: 10px; border-radius: 50%; background: var(--accent); box-shadow: 0 0 0 2px var(--surface); }
.more-menu.more-panel { width: 272px; gap: 2px; }
.more-panel .update-badge { margin: 2px 2px 4px; padding: 6px 2px 6px 12px; align-items: center; }
.more-panel .update-badge > .icon { margin-top: 0; }
.more-panel .update-link { font-size: 15px; padding: 10px 0; }
.more-panel .update-x { width: 44px; height: 44px; }
.more-panel .app-version { padding: 8px 12px 6px; }
'''

PAGE_CSS = '''
[hidden] { display: none !important; }
.sec-h { font-size: 22px; font-weight: 800; }
.sec-sub { color: var(--text-2); margin-top: 2px; max-width: 85ch; }
.shell-frame { display: grid; grid-template-columns: var(--sidebar-w) 1fr; height: 640px; overflow: hidden; border: 1px solid var(--border); border-radius: 16px; background: var(--bg); }
.shell-frame .sidebar { position: relative; height: 640px; }
.shell-frame .main { overflow: hidden; }
.shell-frame .topbar { position: relative; }
.shell-frame .grid { grid-template-columns: repeat(4, 1fr); }
.shell-frame .sidebar-foot { outline: 2px dashed #f5c518; outline-offset: -4px; }
.duo { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; }
.frame-cap { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; margin-bottom: 8px; font-size: 13px; font-weight: 700; color: var(--muted); letter-spacing: .04em; text-transform: uppercase; }
.frame-cap .btn { text-transform: none; letter-spacing: 0; }
.states { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 18px; }
.state { display: grid; gap: 8px; align-content: start; }
.state-cap { font-size: 13px; font-weight: 700; color: var(--text-2); }
.state-cap small { display: block; font-weight: 500; color: var(--muted); font-size: 13px; margin-top: 2px; }
.foot-frame { width: var(--sidebar-w); max-width: 100%; border: 1px solid var(--border); border-radius: 12px; overflow: hidden; background: var(--surface); color: var(--text); }
.foot-frame .fake-filters { padding: 14px 16px 10px; display: grid; gap: 6px; }
.foot-frame .fake-filters span { height: 10px; border-radius: 4px; background: var(--surface-3); }
.foot-frame .sidebar-foot { margin: 0; position: static; }
.theme-row { display: grid; gap: 10px; }
.theme-row h3 { font-size: 15px; font-weight: 800; }
@media (max-width: 1100px) { .duo { grid-template-columns: 1fr; } .shell-frame { grid-template-columns: 224px 1fr; } .shell-frame .grid { grid-template-columns: repeat(3, 1fr); } }
@media (max-width: 760px) { .shell-frame, .ph-sec { display: none; } }
'''

DEMO_JS = '''<script>
/* Mockup only: "Dismiss" hides the badge and moves focus to the version text; "Reset" brings it back. */
document.addEventListener('click', function (ev) {
  var x = ev.target.closest('[data-dismiss]');
  if (x) {
    var foot = x.closest('.vfoot'); var badge = foot.querySelector('.update-badge');
    badge.hidden = true; foot.querySelector('.app-version').focus();
    var b = document.querySelector('[data-reset="' + foot.id + '"]'); if (b) b.hidden = false;
    return;
  }
  var r = ev.target.closest('[data-reset]');
  if (r) {
    var f = document.getElementById(r.getAttribute('data-reset'));
    f.querySelector('.update-badge').hidden = false; r.hidden = true; f.querySelector('.update-link').focus();
  }
});
</script>'''


def version_line(version=RUNNING, key="x", prefix=""):
    # tabindex=-1: focus lands here after "Dismiss", so keyboard users keep their place.
    return f'<p class="app-version" id="ver-{key}" tabindex="-1"><span class="sr-only">App version </span>{e(prefix)}v{e(version)}</p>'


def update_badge(latest=LATEST, focus=None, demo=False):
    lf = " is-focus" if focus == "link" else ""
    xf = " is-focus" if focus == "dismiss" else ""
    dm = " data-dismiss" if demo else ""
    return f'''<div class="update-badge">{icon("arrow-up-circle", "icon-sm")}
    <a class="update-link{lf}" href="{RELEASE_URL}" target="_blank" rel="noopener noreferrer">Update {e(latest)} <span class="nw">available{icon("external")}</span><span class="sr-only"> (release notes, opens in a new tab)</span></a>
    <button class="icon-btn update-x{xf}" type="button" aria-label="Dismiss update {e(latest)}"{dm}>{icon("x", "icon-sm")}</button></div>'''


def version_foot(update=True, signout=False, version=RUNNING, focus=None, key="x", demo=False):
    """Bottom of the desktop sidebar. Always rendered now (version), not only when a password is set."""
    badge = update_badge(focus=focus, demo=demo) if update else ""
    so = f'<button class="nav-btn" type="button">{icon("logout")}Sign out</button>' if signout else ""
    return f'''
  <div class="sidebar-foot vfoot" id="foot-{key}">{badge}{so}{version_line(version, key)}</div>'''


def shell(update=True, signout=False, key="x", demo=False, label="", theme="light"):
    side = sidebar("collection", filters=True)
    side = side.replace("\n</aside>", version_foot(update, signout, key=key, demo=demo) + "\n</aside>")
    cards = "".join(card(g) for g in COLLECTION[:8])
    return f'''<div class="shell-frame theme-{theme}" aria-label="{e(label)}" role="group">{side}
  <div class="main">{topbar()}<div class="content"><div class="page-head"><div><h1>Collection</h1><p class="sub">126 games</p></div></div>
  <section class="grid">{cards}</section></div></div></div>'''


def foot_state(n, title, sub, theme, **kw):
    fake = '<div class="fake-filters" aria-hidden="true"><span style="width:60%"></span><span style="width:80%"></span><span style="width:45%"></span></div>'
    return f'''<div class="state"><div class="state-cap">{n} · {e(title)}<small>{sub}</small></div>
  <div class="foot-frame theme-{theme}">{fake}{version_foot(**kw)}</div></div>'''


def phone_more(update=True, signout=False, open_menu=True, key="p"):
    label = "More, update available" if update else "More"
    dot = '<span class="upd-dot" aria-hidden="true"></span>' if update else ""
    cls = " has-update" if update else ""
    panel = ""
    if open_menu:
        badge = update_badge() if update else ""
        so = f'<button type="button">{icon("logout")}Sign out</button>' if signout else ""
        panel = f'''<div class="more-menu more-panel" id="more-{key}">{badge}
      <button type="button">{icon("monitor")}Theme<span class="val">System</span></button>{so}
      <hr>{version_line(key=key, prefix="Games Collection ")}</div>'''
    return f'''<header class="topbar"><div class="search" role="search">{icon("search")}<input class="input" type="search" placeholder="Search your games…" aria-label="Search games"></div>
    <div class="more-wrap"><button class="icon-btn more-btn{cls}" type="button" aria-label="{label}" aria-expanded="{"true" if open_menu else "false"}" aria-controls="more-{key}">{icon("more")}{dot}</button>{panel}</div></header>'''


def phone(caption, theme, **kw):
    cards = "".join(card(g) for g in COLLECTION[:6])
    inner = f'''<div class="scroll">{phone_more(**kw)}<div class="content">
  <div class="page-head"><div><h1>Collection</h1><p class="sub">126 games</p></div></div>
  <section class="grid">{cards}</section></div></div>'''
    return phone_frame(caption, inner, theme=theme)


def version():
    css = "<style>" + PHONE_CSS + MENU_CSS + VERSION_CSS + PAGE_CSS + "</style>" + DEMO_JS

    states_cfg = [
        ("Version only", "Check off (no token or <code>UPDATE_CHECK=false</code>), check failed, up to date, or dismissed.", dict(update=False)),
        ("Update available", "Login off: badge above the version.", dict(update=True)),
        ("Update available + Sign out", "Login on: badge, Sign out, version.", dict(update=True, signout=True)),
        ("Keyboard focus on the link", "Tab order: link, then Dismiss.", dict(update=True, focus="link")),
        ("Keyboard focus on Dismiss", "Accessible name “Dismiss update 0.3.1”.", dict(update=True, focus="dismiss")),
        ("Local development", "<code>npm run dev</code> reports <code>-dev</code>.", dict(update=False, version=RUNNING + "-dev")),
    ]
    rows = ""
    for theme in ("light", "dark"):
        frames = "".join(foot_state(i, t, s, theme, key=f"{theme}-{i}", **kw) for i, (t, s, kw) in enumerate(states_cfg, 1))
        rows += f'<div class="theme-row"><h3>{theme.title()} theme</h3><div class="states">{frames}</div></div>'

    shell_light = shell(update=True, signout=False, key="demo", demo=True, label="Desktop, light theme, login off, update available")
    shell_dark = shell(update=True, signout=True, key="demo-dark", demo=True, label="Desktop, dark theme, login on, update available", theme="dark")

    phones = "".join([
        phone("Menu closed: dot on the “More” button", "light", update=True, open_menu=False, key="p1"),
        phone("“More” open, login off, update available", "light", update=True, key="p2"),
        phone("“More” open, login on, update available", "dark", update=True, signout=True, key="p3"),
        phone("“More” open, no update (or dismissed)", "dark", update=False, signout=True, key="p4"),
    ])

    main = f'''<div class="content" style="max-width:1280px;margin:0 auto;width:100%">
  <div class="page-head"><div><h1>App version and “update available”</h1>
    <p class="sub">ADR-14. The running version sits quietly at the bottom of the sidebar (desktop) and of the “More” menu (phone). When a newer GitHub release exists, a small badge links to its release notes and can be dismissed. No modal, no banner across the page, no automatic update. Running version in these samples: <b>{RUNNING}</b>; latest release: <b>{LATEST}</b>.</p></div></div>

  <section aria-labelledby="desk-h" style="display:grid;gap:12px"><div><h2 class="sec-h" id="desk-h">Desktop: sidebar footer</h2>
    <p class="sec-sub">The footer (dashed outline) is pinned to the bottom of the sidebar and stays visible while the filter list scrolls. It is now always there, because the version is always shown; “Sign out” is still added only when a password is set. Try it: press the × button (focus moves to the version text), then “Reset”.</p></div>
    <div class="duo">
      <div><div class="frame-cap">Light · login off <button class="btn btn-sm" type="button" data-reset="foot-demo" hidden>Reset</button></div>{shell_light}</div>
      <div><div class="frame-cap">Dark · login on <button class="btn btn-sm" type="button" data-reset="foot-demo-dark" hidden>Reset</button></div>{shell_dark}</div>
    </div></section>

  <section aria-labelledby="states-h" style="display:grid;gap:16px"><div><h2 class="sec-h" id="states-h">Footer states</h2>
    <p class="sec-sub">Crops of the sidebar footer, 256 px wide (224 px below 1100 px, where the badge text wraps onto two lines: that is expected). The badge is never colour-only: an arrow icon, the words “Update … available”, an underlined link and an external-link icon carry the meaning.</p></div>
    {rows}</section>

  <section class="ph-sec" aria-labelledby="ph-h"><div><h2 class="sec-h" id="ph-h">Phone (390 px): the “More” menu</h2>
    <p class="sec-sub">The “More” (⋯) button in the top bar is now <b>always present</b>, also when the login is off (today it only exists with a password). It holds the update badge at the top, Theme, Sign out (login on only) and the version at the bottom. When an update is available and not dismissed, a small dot on the button hints at it; the button's name says it too (“More, update available”).</p></div>
    <div class="phones">{phones}</div></section>
</div>'''

    body = main + spec(
        "App version and update badge (ADR-14)",
        [f"<b>Version:</b> “v{RUNNING}” in 13 px muted text, last line of the sidebar footer (desktop) and of the “More” panel (phone, as “Games Collection v{RUNNING}”). Not a link. Local dev builds show the <code>-dev</code> suffix as returned.",
         f"<b>Badge</b> (only when <code>updateAvailable</code> and not dismissed): soft accent box with an arrow icon, the link “Update {LATEST} available ↗” to <code>url</code> (<code>target=\"_blank\" rel=\"noopener noreferrer\"</code>) and a × Dismiss button. Desktop: above Sign out / version. Phone: first row of the “More” panel.",
         "<b>Dismiss:</b> hides the badge, stores the dismissed version in <code>localStorage</code> <code>gc.update.dismissed</code> = <code>latest</code>, and moves focus to the version text (<code>tabindex=\"-1\"</code>). The badge comes back only when <code>latest</code> differs from the stored value (a newer release). Opening the link does not dismiss it.",
         "<b>Phone “More” button:</b> always rendered. With a visible badge it shows a 10 px accent dot and its name becomes “More, update available”. The dot goes away after Dismiss.",
         "Nothing else changes: no toast, no modal, no banner, no repeated prompt."],
        ["<code>GET /api/version</code> → <code>{ version, updateCheck, latest, url, updateAvailable }</code>, called once when the app shell loads (after sign-in when the login is on; the route is behind the login, so the sign-in screen shows no version).",
         "Show the badge only if <code>updateAvailable && latest && url && localStorage['gc.update.dismissed'] !== latest</code>. <code>updateCheck: false</code>, <code>latest: null</code> or a failed check all look the same: version only. The UI never shows a check error.",
         "If the request itself fails (network, 5xx), hide the version line too. Do not show “unknown”. A <code>401</code> follows the existing session-ended flow (login.html).",
         "No polling: the backend caches the check for 24 h; the frontend fetches once per page load."],
        ["<b>Backend:</b> none beyond ADR-14 as specified in <code>ARCHITECTURE.md</code>.",
         "<b>Frontend (flag for estimate):</b> the phone “More” menu must exist when the login is off, and it holds Theme in both cases. Change it from an ARIA <code>role=\"menu\"</code> to a <b>disclosure</b> (button with <code>aria-expanded</code>/<code>aria-controls</code> + a plain panel of buttons and links): a menu cannot hold a link with its own Dismiss button or static version text. Esc and an outside tap close it; focus returns to the button.",
         "<b>Frontend:</b> the desktop <code>.sidebar-foot</code> is now always rendered (it held only Sign out before). New icon <code>arrow-up-circle</code> in the mockup sprite (<code>assets/mockup.js</code>)."],
        ("Accessibility", [f"<b>Announced once:</b> a visually hidden <code>role=\"status\"</code> (polite) region in the app shell, empty on load, gets “Update {LATEST} available.” when the badge first appears in that page load. Not repeated on route changes; not announced after Dismiss.",
                           f"Link name: “Update {LATEST} available (release notes, opens in a new tab)” (the last part visually hidden). Dismiss: icon button named “Dismiss update {LATEST}”, 32 × 32 px on desktop, 44 × 44 px on the phone. Tab order: link, then Dismiss.",
                           "Visible 2 px accent focus ring on the link and Dismiss (accent on the badge background: 5.5:1 light, 5.9:1 dark).",
                           "Contrast: link text 7.1:1 (light) and 7.7:1 (dark) on the badge; version text 6.2:1 (light) and 7.3:1 (dark) on the sidebar. Text 13–15 px; the badge wraps instead of truncating, and works at 200% zoom and in forced-colours mode (the link is underlined and the box has a real border)."]))
    return doc("version.html", "App version and update badge", body, head_extra=css)
