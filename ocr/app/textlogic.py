"""Pure text logic of the spine pipeline (ADR-15): noise filter, platform hints, grouping, candidates.

No OCR engine and no image code in here, so it is tested with fixed line fixtures.

A "line" is a dict: {text: str, conf: float 0..1, box: [[x, y] x4], angle: 0 | 90 | -90}.
angle 0 = horizontal text; 90 = vertical text reading top to bottom; -90 = vertical, bottom to top.
"""
import re
from typing import Any, Dict, List, Optional, Sequence

from rapidfuzz import fuzz

MAX_CANDIDATES = 60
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
    r"ea sports|sles|slus|scus|sces|bles|blus|bcus|bces|npub)\b"
    r"|\.com\b|[©™®]|\b[a-z]{4}[- ]?\d{4,5}\b",
    re.I,
)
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
    if line["conf"] < MIN_CONFIDENCE or len(alnum) < 3:
        return False
    if not re.search(r"[A-Za-z]{2}", t):
        return False
    # Barcodes, serial numbers, prices. Trade-off: this is one digit-ratio cut for many serial formats.
    # Serials with more letters than digits pass as noise rows (the user unticks them, ADR-15), and titles
    # that are mostly digits ("2K24", "F1 22") are lost. A lower cut would lose more titles, a higher one
    # would let more serials through.
    if sum(c.isdigit() for c in alnum) > 0.4 * len(alnum):
        return False
    if HARD_NOISE.search(t) and len(alnum) < 28:  # legal/publisher lines are short; a long line may hold a title
        return False
    # Nothing but platform names / generic words left: not a title ("PS4", "Nintendo Switch", "Essentials").
    rest = re.sub(r"[^a-z]", "", _strip_platform_and_soft(t))
    return len(rest) >= 3


def _bbox(box: Sequence[Sequence[float]]):
    xs = [p[0] for p in box]
    ys = [p[1] for p in box]
    return min(xs), min(ys), max(xs), max(ys)


def _stats(line: Dict[str, Any]) -> Dict[str, Any]:
    x0, y0, x1, y1 = _bbox(line["box"])
    if line["angle"] != 0:
        return dict(h=x1 - x0, along=(y0, y1), cross=(x0, x1))
    return dict(h=y1 - y0, along=(x0, x1), cross=(y0, y1))


def _overlap(p, q) -> float:
    return min(p[1], q[1]) - max(p[0], q[0])


def group(lines: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """Merge side-by-side fragments of the same line (the detector splits at word gaps).

    No stacking: lines above each other are never merged, because that fuses neighbouring spines (ADR-15).
    """
    items = [dict(l, s=_stats(l)) for l in lines]
    parent = list(range(len(items)))

    def find(i: int) -> int:
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i

    for i, a in enumerate(items):
        for j in range(i + 1, len(items)):
            b = items[j]
            if (a["angle"] != 0) != (b["angle"] != 0):
                continue
            ha, hb = a["s"]["h"], b["s"]["h"]
            if not 0.6 <= ha / max(hb, 1e-6) <= 1.67:
                continue
            hm = max(ha, hb)
            cross_ov = _overlap(a["s"]["cross"], b["s"]["cross"])
            along_ov = _overlap(a["s"]["along"], b["s"]["along"])
            if cross_ov > 0.6 * min(ha, hb) and -along_ov < 1.0 * hm:
                parent[find(i)] = find(j)

    comps: Dict[int, List[Dict[str, Any]]] = {}
    for i, it in enumerate(items):
        comps.setdefault(find(i), []).append(it)

    out = []
    for comp in comps.values():
        d = -1 if comp[0]["angle"] == -90 else 1
        comp.sort(key=lambda it: it["s"]["along"][0] * d)  # reading order along the line
        text = clean(" ".join(it["text"] for it in comp))
        x0, y0, x1, y1 = _bbox([p for it in comp for p in it["box"]])
        out.append(
            dict(
                text=text,
                conf=sum(it["conf"] for it in comp) / len(comp),
                box=[x0, y0, x1, y1],
                h=sum(it["s"]["h"] for it in comp) / len(comp),
            )
        )
    return out


def _norm(s: str) -> str:
    s = s.lower().replace("&", "and")
    return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9 ]", " ", s)).strip()


def candidates(lines: List[Dict[str, Any]], limit: int = MAX_CANDIDATES) -> List[Dict[str, Any]]:
    """Title candidates, highest confidence first, at most `limit`."""
    cands = [c for c in group([l for l in lines if usable(l)]) if len(_alnum(c["text"])) >= 4]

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

    # "Highest confidence" blends detector confidence with text size and length, as in the spike's best configuration.
    cands.sort(key=lambda c: -(c["h"] * min(len(c["text"]), 30) * c["conf"]))
    uniq: List[Dict[str, Any]] = []
    for c in cands:  # the same title on several copies/spines is one candidate for the user
        if all(fuzz.ratio(_norm(c["text"]), _norm(u["text"])) < 85 for u in uniq):
            uniq.append(c)
    return uniq[:limit]
