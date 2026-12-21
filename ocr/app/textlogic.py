"""Pure text logic of the spine pipeline (ADR-15): noise filter, platform hints, grouping, candidates.

No OCR engine and no image code in here, so it is tested with fixed line fixtures.

A "line" is a dict: {text: str, conf: float 0..1, box: [[x, y] x4], angle: 0 | 90 | -90}.
angle 0 = horizontal text; 90 = vertical text reading top to bottom; -90 = vertical, bottom to top.
"""
import re
from typing import Any, Dict, List, Optional, Sequence

from rapidfuzz import fuzz

MAX_CANDIDATES = 120
MIN_CONFIDENCE = 0.5

# Platform words -> label of the fixed list in ADR-12 (frontend/src/platformList.ts). More specific patterns first.
# "PC" has no entry in that list: it is noise (not a title) but gives no hint.
# Sega (ADR-21): only unambiguous words. Bare "Genesis" and "Saturn" are title words. An optional "sega" is part
# of each match, so that a line such as "Sega Mega Drive" leaves no leftover title.
PLATFORMS = [
    (r"\bxbox ?series( ?[xs]\b)*|\bseries ?[xs]\b( ?[|/]? ?[xs]\b)?", "Xbox Series X|S"),
    (r"\bxbox ?one\b", "Xbox One"),
    (r"\bxbox ?360\b", "Xbox 360"),
    (r"\bxbox\b", "Xbox"),
    (r"\b(sega )?32x\b", "32X"),  # before Mega Drive and Mega-CD: "Mega Drive 32X" is a 32X game
    (r"\b(sega )?mega[ -]?cd\b|\bsega[ -]?cd\b", "Mega-CD"),
    (r"\b(sega )?mega[ -]?drive\b|\bsega genesis\b", "Mega Drive"),
    (r"\b(sega )?master ?system\b", "Master System"),
    (r"\bsega saturn\b", "Saturn"),
    (r"\b(sega )?dreamcast\b", "Dreamcast"),
    (r"\b(sega )?game[ -]?gear\b", "Game Gear"),
    (r"switch ?2", "Switch 2"),
    (r"nintendo switch|\bswitch\b", "Switch"),
    (r"play ?station ?5|\bps ?5\b", "PS5"),
    (r"play ?station ?4|\bps ?4\b", "PS4"),
    (r"play ?station ?3|\bps ?3\b", "PS3"),
    (r"play ?station ?2|\bps ?2\b", "PS2"),
    (r"play ?station ?(1|one)\b|\bps ?(1|one)\b|\bpsx\b", "PS1"),
    (r"ps ?vita|play ?station vita", "PS Vita"),
    (r"\bpsp\b|play ?station portable", "PSP"),
    (r"\bwii ?u\b", "Wii U"),
    (r"\bwii\b", "Wii"),
    (r"game ?cube", "GameCube"),
    (r"nintendo 64|\bn64\b", "Nintendo 64"),
    (r"super nintendo|super nes|\bsnes\b", "SNES"),
    (r"\bnes\b", "NES"),
    (r"game ?boy ?advance|\bgba\b", "Game Boy Advance"),
    (r"game ?boy ?color|\bgbc\b", "Game Boy Color"),
    (r"game ?boy", "Game Boy"),
    (r"nintendo 3 ?ds|\b3ds\b", "Nintendo 3DS"),
    (r"nintendo ds\b|\bnds\b", "Nintendo DS"),
]
_PLATFORM_RX = [(re.compile(rx), name) for rx, name in PLATFORMS]
# Platform words that give no hint (not in ADR-12) but are still not titles.
_OTHER_PLATFORM_RX = re.compile(r"\bpc\b|\bwindows\b|\bplay ?station\b|\bnintendo\b")

# Hard noise: a short line containing one of these is dropped (age ratings, publishers, legal text, regions, serials).
HARD_NOISE = re.compile(
    r"\b(pegi|esrb|usk|cero|acb|www|only on|exclusive|all rights|licensed|sony interactive|nintendo of|"
    r"microsoft game|published by|developed by|rated|for ages|ntsc\w*|pal|hvc|made in|nfl ?players|"
    r"sles|slus|scus|sces|bles|blus|bcus|bces|npub)\b"
    r"|\.com\b|[©™®]|\b[a-z]{4}[- ]?\d{4,5}\b",
    re.I,
)
# Only match entire labels. "Wii Sports", "EA Sports FC 24" and "Capcom vs. SNK" are games.
LOGO = re.compile(
    r"(?:ea|2k)?sports|[ni]?flplayers|electronicarts|ubisoft|activision|c?apcom|atlus|"
    r"bandainamco|namcobandai|konami|squareenix|rockstargames|bethesda|sega|sony|microsoft|"
    r"b?ps[1-5]|[vx]?box360|veryone?",
    re.I,
)
NUMBERED_TITLE = re.compile(r"(?:f1|fifa|nhl|nba|nfl|madden(?: nfl)?|pes|wwe|motogp) ?(?:2k)?\d{2,4}", re.I)
# Never issue a standalone search for a detached number or qualifier.
FRAGMENT = re.compile(r"(?:\d{1,2}|(?:19|20)\d{2}|x{0,2}(?:ix|iv|v?i{0,3})|hd|dx|vr|2k\d\d|sports|wii|f1)", re.I)
# Soft noise: dropped only when nothing else is left in the line, so "Kinect Sports" and "Wii Sports" stay.
SOFT_NOISE = re.compile(
    r"\b(everyone|teen|mature|online|multiplayer|players?|dolby|hdr|4k|vr|essentials|greatest hits|platinum|"
    r"classics|collector'?s?|edition|compatible|only|the|and|game|games|video|kids?)\b",
    re.I,
)

_CJK = re.compile(r"[^\x00-ɏ]")
_PUNCT = re.compile(r"[^\w\s:'&!.\-]")


def platform_of(text: str) -> Optional[str]:
    t = text.lower()
    for rx, name in _PLATFORM_RX:
        if rx.search(t):
            return name
    return None


def _is_platform_word(text: str) -> bool:
    t = text.lower()
    return platform_of(t) is not None or bool(_OTHER_PLATFORM_RX.search(t))


def clean(text: str) -> str:
    """Drop non-Latin characters (not searchable on RAWG with a Latin query) and stray punctuation."""
    # Bilingual titles may print the same episode twice, once in each script.
    text = re.sub(r"(?<!\d)(\d{1,2})\s*[\u3400-\u9fff]+[ -]*\1(?!\d)", r"\1", text)
    text = _CJK.sub(" ", text)
    return re.sub(r"\s+", " ", _PUNCT.sub(" ", text)).strip()


def _alnum(text: str) -> str:
    return re.sub(r"\W", "", text)


def _strip_platform_and_soft(text: str) -> str:
    t = text.lower()
    for rx, _ in _PLATFORM_RX:
        t = rx.sub(" ", t)
    t = _OTHER_PLATFORM_RX.sub(" ", t)
    return SOFT_NOISE.sub(" ", t)


def usable(line: Dict[str, Any]) -> bool:
    """True when a read line can be (part of) a title."""
    t = clean(line["text"])
    alnum = _alnum(t)
    if line["conf"] < MIN_CONFIDENCE or len(alnum) < 3 or LOGO.fullmatch(alnum):
        return False
    if NUMBERED_TITLE.fullmatch(t):
        return True
    if not re.search(r"[A-Za-z]{2}", t):
        return False
    # Keep serials and prices out. Recognisable sports seasons were handled above.
    if sum(c.isdigit() for c in alnum) > 0.4 * len(alnum):
        return False
    if HARD_NOISE.search(t) and len(alnum) < 28:  # legal/publisher lines are short; a long line may hold a title
        return False
    if platform_of(t) and re.search(r"\bgames? collection$", t, re.I):
        return False
    # Nothing but platform names / generic words left: not a title ("PS4", "Nintendo Switch", "Essentials").
    rest = re.sub(r"[^a-z]", "", _strip_platform_and_soft(t))
    return len(rest) >= 3


def _bbox(box: Sequence[Sequence[float]]):
    xs = [p[0] for p in box]
    ys = [p[1] for p in box]
    return min(xs), min(ys), max(xs), max(ys)


def _stats(line: Dict[str, Any], angle: int) -> Dict[str, Any]:
    x0, y0, x1, y1 = _bbox(line["box"])
    if angle != 0:
        return dict(h=x1 - x0, along=(y0, y1), cross=(x0, x1))
    return dict(h=y1 - y0, along=(x0, x1), cross=(y0, y1))


def _overlap(p, q) -> float:
    return min(p[1], q[1]) - max(p[0], q[0])


def _parts(lines):
    for line in lines:
        text = clean(line["text"])
        if not text:
            continue
        # OCR often reads a printed season as 2O1O. Limit substitutions to four-digit years.
        text = re.sub(r"\b(?:19|2[0O])[0-9OI]{2}\b",
                      lambda m: m[0].replace("O", "0").replace("I", "1"), text)
        fragment = bool(FRAGMENT.fullmatch(text))
        part = dict(line, text=text, fragment=fragment, s=_stats(line, line["angle"]))
        if (fragment and line["conf"] >= 0.75) or (not fragment and usable(part)):
            yield part


def group(lines: List[Dict[str, Any]], isolated=False) -> List[Dict[str, Any]]:
    """Join fragments along the reading axis. Short qualifiers can extend one title only."""
    items = list(_parts(lines))
    parent = list(range(len(items)))

    def find(i: int) -> int:
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i

    attachments = {}
    for i, a in enumerate(items):
        for j in range(i + 1, len(items)):
            b = items[j]
            sa, sb = a["s"], b["s"]
            if a["angle"] != b["angle"]:
                # The detector labels a near-square digit as horizontal even on a vertical spine.
                if a["fragment"] and not b["fragment"] and a["angle"] == 0:
                    sa = _stats(a, b["angle"])
                elif b["fragment"] and not a["fragment"] and b["angle"] == 0:
                    sb = _stats(b, a["angle"])
                else:
                    continue
            ha, hb = sa["h"], sb["h"]
            hm = max(ha, hb)
            cross_ov = _overlap(sa["cross"], sb["cross"])
            along_ov = _overlap(sa["along"], sb["along"])
            max_gap = 2.5 * hm if isolated else hm
            if cross_ov <= 0.6 * min(ha, hb) or not -max_gap < along_ov < 0.5 * hm:
                continue
            if a["fragment"] or b["fragment"]:
                if min(ha, hb) < 0.4 * hm:
                    continue
                if a["fragment"] and b["fragment"]:
                    words = {a["text"].lower(), b["text"].lower()}
                    if words == {"wii", "sports"} or ("f1" in words and any(w.isdigit() for w in words)):
                        parent[find(i)] = find(j)
                    continue
                part, title = (i, j) if a["fragment"] else (j, i)
                if items[part]["text"].lower() in ("wii", "f1"):
                    continue
                if items[part]["text"].lower() == "sports" and items[title]["text"].lower() != "kinect":
                    continue
                if part not in attachments or along_ov > attachments[part][0]:
                    attachments[part] = (along_ov, title)
            elif min(ha, hb) >= (0.4 if isolated else 0.55) * hm:
                parent[find(i)] = find(j)

    for part, (_, title) in attachments.items():
        items[part]["angle"] = items[title]["angle"]
        items[part]["s"] = _stats(items[part], items[title]["angle"])
        parent[find(part)] = find(title)
    comps: Dict[int, List[Dict[str, Any]]] = {}
    for i, it in enumerate(items):
        comps.setdefault(find(i), []).append(it)

    out = []
    for comp in comps.values():
        angle = comp[0]["angle"]
        d = -1 if angle == -90 else 1
        comp.sort(key=lambda it: it["s"]["along"][0] * d)  # reading order along the line
        text = clean(" ".join(it["text"] for it in comp))
        if all(it["fragment"] for it in comp) and (len(comp) == 1 or not usable(dict(comp[0], text=text))):
            continue
        x0, y0, x1, y1 = _bbox([p for it in comp for p in it["box"]])
        out.append(
            dict(
                text=text,
                angle=angle,
                conf=sum(it["conf"] for it in comp) / len(comp),
                box=[x0, y0, x1, y1],
                h=sum(it["s"]["h"] for it in comp) / len(comp),
            )
        )
    return out


def _reading_box(group):
    """Bounds after rotating the spine upright, for comparing title and subtitle baselines."""
    x, y, right, bottom = group["box"]
    if group["angle"] == 90:
        return y, -right, bottom, -x
    if group["angle"] == -90:
        return -bottom, x, -y, right
    return x, y, right, bottom


def _with_subtitles(groups, isolated=False):
    """Join only a touching, narrower second line. A visible gap can be a different case."""
    groups.sort(key=lambda g: _reading_box(g)[1])
    boxes = [_reading_box(g) for g in groups]
    used = set()
    for i, a in enumerate(groups):
        if i in used:
            continue
        left, _, right, bottom = boxes[i]
        best = None
        for j in range(i + 1, len(groups)):
            start, top, end, _ = boxes[j]
            gap = top - bottom
            if gap > (a["h"] if isolated else 1):
                break
            b = groups[j]
            if j in used or a["angle"] != b["angle"]:
                continue
            if gap < -0.5 * min(a["h"], b["h"]):
                continue
            if not 0.4 <= a["h"] / max(b["h"], 1) <= 2.5:
                continue
            if not isolated and gap >= 0 and b["h"] > 0.75 * a["h"]:
                continue
            short, long = sorted((right - left, end - start))
            if (not isolated and short > 0.9 * long) or _overlap((left, right), (start, end)) < 0.8 * short:
                continue
            if abs(left + right - start - end) > 0.5 * long:
                continue
            # Neighbouring numbered games can overlap slightly in the overview.
            # Keep conflicting episode or season numbers on separate rows.
            numbers = re.findall(r"\d+", a["text"])
            other_numbers = re.findall(r"\d+", b["text"])
            if numbers and other_numbers and numbers != other_numbers:
                continue
            if fuzz.ratio(_norm(a["text"]), _norm(b["text"])) >= 85:
                continue  # Two similar lines on top of each other may be different episodes.
            if best is None or abs(gap) < best[0]:
                best = (abs(gap), j)
        if best is None:
            yield a
            continue
        j = best[1]
        used.add(j)
        b = groups[j]
        x, y, right, bottom = a["box"]
        u, v, r, s = b["box"]
        yield dict(a, text=a["text"] + " " + b["text"], conf=(a["conf"] + b["conf"]) / 2,
                   box=[min(x, u), min(y, v), max(right, r), max(bottom, s)])


def _norm(s: str) -> str:
    s = s.lower().replace("&", "and")
    return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9 ]", " ", s)).strip()


def _same_reading(a, b):
    # Text alone cannot distinguish neighbouring sequels. Compare area before strings.
    x, y, r, s = a["box"]
    u, v, w, h = b["box"]
    overlap = max(0, min(r, w) - max(x, u)) * max(0, min(s, h) - max(y, v))
    union = (r - x) * (s - y) + (w - u) * (h - v) - overlap
    return overlap > 0 and overlap >= 0.3 * union and fuzz.ratio(_norm(a["text"]), _norm(b["text"])) >= 85


def candidates(lines: List[Dict[str, Any]], limit: int = MAX_CANDIDATES, *, isolated=False) -> List[Dict[str, Any]]:
    """Title candidates, highest confidence first, at most `limit`."""
    cands = [c for c in _with_subtitles(group(lines, isolated), isolated) if len(_alnum(c["text"])) >= 4]

    plat = [(platform_of(l["text"]), _bbox(l["box"])) for l in lines if platform_of(l["text"])]
    for c in cands:
        cx, cy = (c["box"][0] + c["box"][2]) / 2, (c["box"][1] + c["box"][3]) / 2
        size = max(c["box"][2] - c["box"][0], c["box"][3] - c["box"][1])
        best = None
        for name, b in plat:
            d = ((b[0] + b[2]) / 2 - cx) ** 2 + ((b[1] + b[3]) / 2 - cy) ** 2
            if d < (3 * size) ** 2 and (best is None or d < best[0]):
                best = (d, name)
        c["platformHint"] = best[1] if best else None

    return ranked(cands, limit)


def ranked(cands, limit=MAX_CANDIDATES):
    """Apply the shared ranking and cap after all passes are in overview coordinates."""
    def score(c):
        # A large logo or a long garbled reading should not displace a short title
        # supported by both passes. Keep the actual OCR confidence in the response.
        support = 1.3 if c.get("corroborated") else 1
        return c["h"] ** 0.5 * min(len(c["text"]), 24) * c["conf"] ** 4 * support

    cands.sort(key=score, reverse=True)
    uniq: List[Dict[str, Any]] = []
    repeated = []
    queries = set()
    seen = []
    for c in cands:
        if any(_same_reading(c, u) for u in seen):
            continue
        seen.append(c)
        # Preserve physical copies, but never let repeated labels crowd out a distinct title.
        key = (_norm(c["text"]).replace(" ", ""), c["platformHint"])
        if key in queries:
            repeated.append(c)
        else:
            queries.add(key)
            uniq.append(c)
            if len(uniq) >= limit:
                break
    return (uniq + repeated)[:limit]
