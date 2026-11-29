"""Login screen for the optional built-in password (ADR-5, ROM-32), plus where "Sign out" goes."""
from common import *  # noqa: F401,F403
from common import e

# Rules for the compact (phone) login layout. Used twice: in a media query for real
# narrow screens, and scoped to .phone for the phone frames on wide screens.
_COMPACT = '''
{p}.login {{ place-items: start stretch; padding: 56px 0 24px; }}
{p}.login-main {{ width: 100%; padding: 0 20px; }}
{p}.login-card {{ border: 0; box-shadow: none; background: transparent; padding: 0; }}
{p}.login-art span {{ width: 46px; }} {p}.login-art span:nth-child(2) {{ width: 56px; }}
{p}.login-theme {{ top: 12px; right: 12px; }}'''

LOGIN_CSS = '''
.login { position: relative; display: grid; place-items: center; min-height: 100%; padding: 48px 20px; background: var(--bg); }
.login-theme { position: absolute; top: 16px; right: 16px; width: 44px; height: 44px; border: 1px solid var(--border-strong); }
.login-main { width: min(400px, 100%); display: grid; gap: 22px; justify-items: center; }
.login-art { display: flex; gap: 10px; align-items: flex-end; height: 84px; }
.login-art span { width: 52px; aspect-ratio: 3/4; border-radius: 8px; box-shadow: var(--cover-shadow);
  background: linear-gradient(150deg, hsl(var(--h) 62% 58%), hsl(calc(var(--h) + 30) 55% 30%)); }
.login-art span:nth-child(1) { rotate: -8deg; translate: 4px 4px; } .login-art span:nth-child(3) { rotate: 8deg; translate: -4px 4px; }
.login-art span:nth-child(2) { width: 62px; z-index: 1; }
.login-card { width: 100%; display: grid; gap: 18px; padding: 28px; background: var(--surface); border: 1px solid var(--border); border-radius: 16px; box-shadow: var(--pop-shadow); }
.login-card .brand { padding: 0; font-size: 17px; }
.login-card .login-h { font-size: 26px; font-weight: 800; letter-spacing: -.02em; }
.login-sub { color: var(--text-2); margin-top: 4px; }
.login-form { display: grid; gap: 16px; }
.pw { position: relative; }
.pw .input { width: 100%; min-height: 48px; padding-right: 52px; letter-spacing: .04em; }
.pw .pw-toggle { position: absolute; top: 2px; right: 2px; width: 44px; height: 44px; }
.input[aria-invalid="true"] { border-color: var(--danger); box-shadow: inset 0 0 0 1px var(--danger); }
.input[readonly] { background: var(--surface-2); }
.field-error { display: flex; gap: 6px; align-items: flex-start; color: var(--danger); font-size: 14px; font-weight: 600; }
.field-error:empty { display: none; }
.field-error .icon { margin-top: 2px; }
.btn-block { width: 100%; min-height: 48px; font-size: 16px; }
.btn[aria-disabled="true"] { opacity: .72; cursor: not-allowed; }
.btn-primary[aria-disabled="true"]:hover { background: var(--accent); }
.spinner { width: 18px; height: 18px; border-radius: 50%; border: 2.5px solid currentColor; border-right-color: transparent; animation: spin .8s linear infinite; }
@keyframes spin { to { rotate: 360deg; } }
@media (prefers-reduced-motion: reduce) { .spinner { animation-duration: 2.4s; } }
.login-banner { font-size: 14px; }
.login-banner .btn { margin-top: 8px; }
.login-hint { display: flex; gap: 8px; align-items: flex-start; font-size: 14px; color: var(--muted); border-top: 1px solid var(--border); padding-top: 16px; }
.login-hint .icon { margin-top: 1px; }
.login-hint code { font-size: 13px; background: var(--surface-2); padding: 1px 5px; border-radius: 4px; color: var(--text-2); }
@media (max-width: 760px) {''' + _COMPACT.format(p="") + '''
}''' + _COMPACT.format(p=".phone ") + '''
.phone .login { position: absolute; inset: 0; overflow-y: auto; padding-top: 72px; }
'''

STATES = {
    "default": "Default",
    "busy": "Signing in (busy)",
    "wrong": "Wrong password (401)",
    "limited": "Too many attempts (429)",
    "offline": "Server unreachable",
    "signedout": "After “Sign out”",
    "expired": "Session ended (401 in the app)",
}


def login_screen(state="default", key="x", heading="h2", live=False):
    """One login screen. key keeps ids unique when several screens share a page."""
    pid, eid, hid = f"pw-{key}", f"pw-err-{key}", f"pw-hint-{key}"
    filled = state in ("busy", "wrong", "limited", "offline")
    # Mockup only: the value is a placeholder string, never a real password.
    val = ' value="sample-text"' if filled else ""
    invalid = ' aria-invalid="true"' if state == "wrong" else ""
    ro = ' readonly' if state == "busy" else ""
    err = (f'{icon("alert", "icon-sm")}<span>Wrong password. Try again.</span>' if state == "wrong" else "")
    banner = ""
    if state == "limited":
        banner = (f'<div class="banner warn login-banner">{icon("clock")}<div><b>Too many attempts.</b> '
                  'Try again in a minute.</div></div>')
    elif state == "offline":
        banner = (f'<div class="banner warn login-banner">{icon("cloud-off")}<div><b>Can’t reach the server.</b> '
                  'Check that the container is running on the NAS, then try again.</div></div>')
    elif state == "signedout":
        banner = f'<div class="banner login-banner">{icon("check")}<div>You’re signed out on this device.</div></div>'
    elif state == "expired":
        banner = f'<div class="banner login-banner">{icon("info")}<div>Your session has ended. Sign in again.</div></div>'
    # The alert region is always in the DOM; the app fills it, so screen readers announce the change.
    alert = f'<div class="sr-only" role="alert" id="alert-{key}">{_alert_text(state)}</div>'
    if state == "busy":
        btn = (f'<button class="btn btn-primary btn-block" type="submit" aria-disabled="true">'
               f'<span class="spinner" aria-hidden="true"></span>Signing in…</button>')
    elif state == "limited":
        btn = '<button class="btn btn-primary btn-block" type="submit" aria-disabled="true">Try again in <span class="tnum">0:48</span></button>'
    elif state == "offline":
        btn = f'<button class="btn btn-primary btn-block" type="submit">{icon("refresh", "icon-sm")}Try again</button>'
    else:
        btn = '<button class="btn btn-primary btn-block" type="submit">Sign in</button>'
    described = " ".join(x for x in (eid if state == "wrong" else "", hid) if x)
    busy = ' aria-busy="true"' if state == "busy" else ""
    form_id = ' id="live-form"' if live else ""
    return f'''<div class="login">
  {theme_btn().replace('class="icon-btn"', 'class="icon-btn login-theme"')}
  <div class="login-main">
    <div class="login-art" aria-hidden="true"><span style="--h:25"></span><span style="--h:222"></span><span style="--h:150"></span></div>
    <section class="login-card" aria-labelledby="lh-{key}">
      <div class="brand"><span class="logo">{icon("gamepad")}</span>Games Collection</div>
      <div><{heading} class="login-h" id="lh-{key}">Sign in</{heading}>
        <p class="login-sub">Enter the password for this collection.</p></div>
      {banner}{alert}
      <form class="login-form" method="post" action="#"{form_id}{busy} novalidate>
        <div class="field"><label for="{pid}">Password</label>
          <div class="pw"><input class="input" id="{pid}" name="password" type="password" autocomplete="current-password" required
            spellcheck="false" autocapitalize="off" aria-describedby="{described}"{val}{invalid}{ro}{" autofocus" if live else ""}>
            <button class="icon-btn pw-toggle" type="button" data-pw-toggle aria-controls="{pid}" aria-pressed="false" aria-label="Show password">{icon("eye")}</button></div>
          <p class="field-error" id="{eid}">{err}</p>
        </div>
        {btn}
      </form>
      <p class="login-hint" id="{hid}">{icon("info", "icon-sm")}<span>Forgot it? The password is set by the NAS owner in the container settings (<code>APP_PASSWORD</code>). It can’t be reset from here.</span></p>
    </section>
  </div>
</div>'''


def _alert_text(state):
    return {"wrong": "Wrong password. Try again.",
            "limited": "Too many attempts. Try again in a minute.",
            "offline": "Can’t reach the server. Check that the container is running on the NAS, then try again.",
            "signedout": "You’re signed out on this device.",
            "expired": "Your session has ended. Sign in again.",
            "busy": "Signing in…"}.get(state, "")


def phone_top_menu(open_menu=True):
    """Phone top bar when a password is set: the theme button becomes a "More" menu (Theme, Sign out)."""
    menu = ""
    if open_menu:
        menu = f'''<div class="more-menu" role="menu" aria-label="More">
      <button role="menuitem" type="button">{icon("monitor")}Theme<span class="val">System</span></button>
      <hr>
      <button role="menuitem" type="button">{icon("logout")}Sign out</button></div>'''
    return f'''<header class="topbar"><div class="search" role="search">{icon("search")}<input class="input" type="search" placeholder="Search your games…" aria-label="Search games"></div>
    <div class="more-wrap"><button class="icon-btn more-btn" type="button" aria-label="More" aria-haspopup="menu" aria-expanded="{"true" if open_menu else "false"}">{icon("more")}</button>{menu}</div></header>'''


MENU_CSS = '''
.more-wrap { position: relative; }
.more-btn { width: 44px; height: 44px; }
.more-btn[aria-expanded="true"] { background: var(--surface-2); color: var(--text); }
.more-menu { position: absolute; right: 0; top: calc(100% + 6px); z-index: 45; width: 220px; padding: 6px; background: var(--surface); border: 1px solid var(--border); border-radius: 12px; box-shadow: var(--pop-shadow); display: grid; }
.more-menu button { display: flex; align-items: center; gap: 12px; min-height: 48px; padding: 8px 12px; border: 0; border-radius: 8px; background: transparent; color: var(--text); font-size: 15px; font-weight: 600; text-align: left; cursor: pointer; }
.more-menu button:hover { background: var(--surface-2); }
.more-menu .val { margin-left: auto; font-weight: 500; color: var(--muted); font-size: 14px; }
.more-menu hr { border: 0; border-top: 1px solid var(--border); margin: 4px 6px; }
'''


def phone_login_screens(theme_wrong="", theme_menu=""):
    """The two phone frames reused by login.html and mobile.html: sign in, and Sign out in the More menu."""
    p_login = phone_frame("Sign in — wrong password", login_screen("wrong", key=f"ph-{theme_wrong or 'x'}"), nav=None, theme=theme_wrong)
    grid_cards = "".join(card(g) for g in COLLECTION[:6])
    inner = f'''<div class="scroll">{phone_top_menu()}<div class="content">
  <div class="page-head"><div><h1>Collection</h1><p class="sub">126 games</p></div></div>
  <section class="grid">{grid_cards}</section></div></div>'''
    p_menu = phone_frame("Sign out in the “More” menu", inner, theme=theme_menu)
    return p_login, p_menu


def login():
    css = '<style>' + PHONE_CSS + LOGIN_CSS + MENU_CSS + '''
.stage { border: 1px solid var(--border); border-radius: 16px; overflow: hidden; }
.stage.big { height: 720px; }
.stage.big .login { height: 100%; }
.sec-h { font-size: 22px; font-weight: 800; }
.sec-sub { color: var(--text-2); margin-top: 2px; max-width: 80ch; }
.states { display: grid; grid-template-columns: repeat(auto-fit, minmax(440px, 1fr)); gap: 20px; }
.state-frame { border: 1px solid var(--border); border-radius: 16px; overflow: hidden; background: var(--bg); }
.state-cap { padding: 10px 16px; font-size: 13px; font-weight: 700; color: var(--muted); border-bottom: 1px solid var(--border); background: var(--surface-2); letter-spacing: .04em; text-transform: uppercase; }
.state-frame .login { padding: 28px 20px 32px; }
.state-frame .login-theme, .duo .login-theme { display: none; }
.duo { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; }
.duo .state-frame .login { padding: 32px 20px 40px; }
.shell-frame { display: grid; grid-template-columns: var(--sidebar-w) 1fr; height: 620px; overflow: hidden; border: 1px solid var(--border); border-radius: 16px; background: var(--bg); }
.shell-frame .sidebar { position: relative; height: 620px; }
.shell-frame .main { overflow: hidden; }
.shell-frame .topbar { position: relative; }
.shell-frame .grid { grid-template-columns: repeat(4, 1fr); }
.shell-frame .sidebar-foot { outline: 2px dashed #f5c518; outline-offset: -4px; }
.callout { display: inline-block; margin-top: 6px; padding: 2px 8px; border-radius: 4px; background: #f5c518; color: #1b1530; font-size: 12px; font-weight: 800; letter-spacing: .04em; text-transform: uppercase; }
@media (max-width: 1100px) { .duo { grid-template-columns: 1fr; } .shell-frame { grid-template-columns: 224px 1fr; } .shell-frame .grid { grid-template-columns: repeat(3, 1fr); } }
@media (max-width: 760px) { .states { grid-template-columns: 1fr; } .shell-frame, .ph-sec { display: none; } .stage.big { height: auto; } }
</style>
<script>
/* Mockup only: pressing "Sign in" shows the busy state, then the wrong-password state. */
document.addEventListener('DOMContentLoaded', function () {
  var f = document.getElementById('live-form'); if (!f) return;
  f.addEventListener('submit', function (ev) {
    ev.preventDefault();
    var input = f.querySelector('input'), btn = f.querySelector('[type=submit]'), err = f.querySelector('.field-error');
    var alert = document.getElementById('alert-live');
    if (btn.getAttribute('aria-disabled') === 'true') return;
    err.textContent = ''; input.removeAttribute('aria-invalid');
    input.readOnly = true; btn.setAttribute('aria-disabled', 'true');
    btn.innerHTML = '<span class="spinner" aria-hidden="true"></span>Signing in…';
    setTimeout(function () {
      input.readOnly = false; btn.removeAttribute('aria-disabled'); btn.textContent = 'Sign in';
      input.setAttribute('aria-invalid', 'true');
      input.setAttribute('aria-describedby', 'pw-err-live pw-hint-live');
      err.innerHTML = '<svg class="icon icon-sm" aria-hidden="true"><use href="#i-alert"/></svg><span>Wrong password. Try again.</span>';
      alert.textContent = 'Wrong password. Try again.';
      input.focus(); input.select();
    }, 1200);
  });
});
</script>'''

    frames = "".join(
        f'<section class="state-frame" aria-label="State: {e(lbl)}"><div class="state-cap">{i} · {e(lbl)}</div>{login_screen(k, key=k, heading="h3")}</section>'
        for i, (k, lbl) in enumerate(STATES.items(), 1))
    duo = "".join(
        f'<section class="state-frame theme-{t}" aria-label="{t.title()} theme"><div class="state-cap">{t.title()} theme</div>{login_screen("default", key="duo-" + t, heading="h3")}</section>'
        for t in ("light", "dark"))
    shell_side = sidebar("collection", filters=True, signout=True)
    shell_cards = "".join(card(g) for g in COLLECTION[:8])
    shell = f'''<div class="shell-frame" role="img" aria-label="Desktop app shell with Sign out at the bottom of the sidebar">{shell_side}
  <div class="main">{topbar()}<div class="content"><div class="page-head"><div><h1>Collection</h1><p class="sub">126 games</p></div></div>
  <section class="grid">{shell_cards}</section></div></div></div>'''
    p_login, p_menu = phone_login_screens(theme_wrong="light", theme_menu="dark")
    p_limited = phone_frame("Sign in — too many attempts", login_screen("limited", key="ph-lim"), nav=None, theme="dark")

    main = f'''<div class="content" style="max-width:1280px;margin:0 auto;width:100%">
  <div class="page-head"><div><h1>Sign in (built-in password)</h1>
    <p class="sub">Shown only when the NAS owner sets <code>APP_PASSWORD</code>. One password, no user name. Try the screen below: type anything and press “Sign in”, or use the eye button to show the password.</p></div></div>

  <section aria-labelledby="live-h" style="display:grid;gap:12px"><h2 class="sec-h" id="live-h">The screen</h2>
    <div class="stage big">{login_screen("default", key="live", heading="h2", live=True)}</div></section>

  <section aria-labelledby="states-h" style="display:grid;gap:12px"><div><h2 class="sec-h" id="states-h">States</h2>
    <p class="sec-sub">Errors appear in the card, under the field or above it. The page never reloads and the typed text is kept (except after a wrong password, where it is selected so the next keystroke replaces it).</p></div>
    <div class="states">{frames}</div></section>

  <section aria-labelledby="duo-h" style="display:grid;gap:12px"><h2 class="sec-h" id="duo-h">Light and dark</h2>
    <div class="duo">{duo}</div></section>

  <section aria-labelledby="shell-h" style="display:grid;gap:12px"><div><h2 class="sec-h" id="shell-h">Where “Sign out” goes</h2>
    <p class="sec-sub"><b>Desktop:</b> pinned to the bottom of the sidebar, always visible even when the filter list scrolls (dashed outline). <b>Phone:</b> the theme button in the top bar becomes a “More” menu with Theme and Sign out. Both only appear when a password is set; without one, the app looks exactly like the other mockups.</p></div>
    {shell}</section>

  <section class="ph-sec" aria-labelledby="ph-h"><h2 class="sec-h" id="ph-h">Phone</h2>
    <div class="phones">{p_login}{p_limited}{p_menu}</div></section>
</div>'''

    body = main + spec(
        "Sign in (built-in password)",
        ["Full-page screen outside the app shell: app logo and name, one password field (16 px, show/hide button, <code>autocomplete=\"current-password\"</code>), a full-width “Sign in” button and a short hint that the password is set by the NAS owner. No user name, no “forgot password”, no “remember me” (the session already lasts 30 days).",
         "States: default; signing in (field read-only, button shows a spinner and ignores clicks); wrong password (red border + message under the field, focus back in the field with the text selected); too many attempts (banner, button counts down and re-enables itself); server unreachable (banner, button becomes “Try again”, typed text kept); signed out (confirmation banner); session ended (banner, after any <code>401</code> while the app is open).",
         "“Sign out”: bottom of the sidebar on desktop; “More” menu (⋯) in the phone top bar, which also holds the theme switch. No confirmation dialog: signing in again only takes a few seconds.",
         "After signing in, the app opens the page the user asked for (keep the URL, including filters). On phones the layout drops the card border and starts near the top so the keyboard does not cover the button."],
        ["<code>GET /api/session</code> → <code>{ authRequired, authenticated }</code> on app start. <code>authRequired: false</code> → no login screen and no Sign out. <code>authRequired && !authenticated</code> → login screen. Show a blank page (no flash of the login) while this request runs.",
         "<code>POST /api/login</code> <code>{ password }</code> → <code>204</code> + cookie: go to the app. <code>401</code> → wrong password. <code>429</code> → too many attempts; count down from the <code>Retry-After</code> header (sent by <code>@fastify/rate-limit</code>), or 60 s without it. Network error or <code>5xx</code> → server unreachable.",
         "<code>POST /api/logout</code> → <code>204</code>: show the login screen with the “signed out” banner.",
         "Any other request answering <code>401</code> while the app is open (session expired, or the password was changed, which logs everyone out) → login screen with the banner “Your session has ended. Sign in again.”",
         "If <code>GET /api/session</code> itself fails, show the existing “Can’t reach the server” state (empty-states.html, state 8) instead of the form."],
        ["None beyond B4 as specified in <code>ARCHITECTURE.md</code>. Check that the login rate limit sends <code>Retry-After</code> (the plugin's default).",
         "Never put a real password in the mockups, tests or fixtures: the filled fields here contain the placeholder text “sample-text”."],
        ("Accessibility", ["Real <code>&lt;form&gt;</code> with a visible <code>&lt;label&gt;</code>, so Enter submits and password managers fill it. Optional: a visually hidden <code>autocomplete=\"username\"</code> field with a fixed value, so managers file the entry under “Games Collection”.",
                           "Errors are announced: one <code>role=\"alert\"</code> region stays in the DOM and gets the message text; the field gets <code>aria-invalid</code> and <code>aria-describedby</code> pointing to the message. Busy and countdown use <code>aria-disabled</code> (not <code>disabled</code>) so focus is not lost; the countdown itself is not announced every second.",
                           "Show/hide is a 44 × 44 px toggle button with <code>aria-pressed</code> and a fixed label “Show password”; switch the field back to hidden before submitting.",
                           "AA contrast in both themes (error text 5.5:1 light, 6.9:1 dark), 2 px focus ring, 48 px field and button, 44 px “More” button, 48 px menu rows. Optional: a “Caps Lock is on” hint under the field."]))
    return doc("login.html", "Sign in", body, head_extra=css)
