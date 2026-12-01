#!/usr/bin/env python3
"""ROM-69 OCR spike (throwaway). One script, two engines: rapid | tess.

Pipeline (ADR-15): EXIF orientation -> long side <= 2048 -> text detection ->
tall boxes read rotated both ways (best kept) -> group lines into title candidates ->
drop noise -> platform hints. Then score candidates against the manifest ground truth.

Usage: spike.py ENGINE PHOTO_DIR MANIFEST OUT.json [--rawg]
RAWG_API_KEY is read from the environment only when --rawg is given; it is never printed or stored.
"""
import json, os, re, resource, subprocess, sys, tempfile, time, urllib.parse, urllib.request
import numpy as np, cv2
from PIL import Image, ImageOps
from rapidfuzz import fuzz

MAX_SIDE = 2048
GAP = float(os.environ.get("STACK_GAP", "0.6"))   # stacked lines join one title when the gap < GAP x text height
TILES = 1      # --tiles N: split the (resized) photo into an N x N grid of overlapping tiles
LIMIT = 20     # --limit N: max candidates per photo (ADR-15: 20)

# ---------------------------------------------------------------- preprocessing
def load(path, crop=None):
    im = Image.open(path)
    im = ImageOps.exif_transpose(im).convert("RGB")
    if crop: im = im.crop(tuple(crop))   # derived "close-range" photo: a crop of the full-resolution original
    mp = im.width * im.height / 1e6
    s = MAX_SIDE * (TILES if TILES > 1 else 1) / max(im.size)
    if s < 1: im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
    return cv2.cvtColor(np.array(im), cv2.COLOR_RGB2BGR), mp

# A "line" = {text, conf, box: 4x2 float array in image coords, vert: bool}

def box_geom(box):
    b = np.asarray(box, dtype=float)
    x0, y0 = b.min(0); x1, y1 = b.max(0)
    return x0, y0, x1, y1

# ---------------------------------------------------------------- engines
class Rapid:
    name = "rapidocr"
    def __init__(self):
        from rapidocr_onnxruntime import RapidOCR
        n = os.environ.get("OCR_THREADS")   # match ONNX Runtime threads to the cores really available (cpuset / NAS)
        if n:
            import rapidocr_onnxruntime as r
            cfg = open(os.path.join(os.path.dirname(r.__file__), "config.yaml")).read()
            cfg = re.sub(r"(intra_op_num_threads: &intra_nums) -1", rf"\1 {n}", cfg)
            p = os.path.join(tempfile.gettempdir(), "rapid-threads.yaml"); open(p, "w").write(cfg)
            self.e = RapidOCR(config_path=p)
        else: self.e = RapidOCR()
    def read(self, img):
        res, _ = self.e(img, use_det=True, use_cls=False, use_rec=False)
        boxes = [np.array(b, dtype=np.float32) for b in (res or [])]
        lines = []
        for b in boxes:
            crop = warp(img, b)
            if crop is None: continue
            h, w = crop.shape[:2]
            cands = [(crop, False)]
            if h > 1.2 * w:  # tall box: read both 90 deg rotations, keep the better
                cands = [(cv2.rotate(crop, cv2.ROTATE_90_CLOCKWISE), True),
                         (cv2.rotate(crop, cv2.ROTATE_90_COUNTERCLOCKWISE), True)]
            best = None
            for k, (c, vert) in enumerate(cands):
                r, _ = self.e(c, use_det=False, use_cls=True, use_rec=True)
                if not r: continue
                text, conf = r[0][0], float(r[0][1])
                if best is None or conf > best[1]: best = (text, conf, vert, -1 if k == 0 else 1)
            if best and best[0].strip():
                # dir: +1 = text reads in increasing page coordinate along its axis (top->bottom for vertical)
                lines.append(dict(text=best[0], conf=best[1], box=b, vert=best[2], dir=best[3] if best[2] else 1))
        return lines

def warp(img, box):
    b = np.asarray(box, dtype=np.float32)
    w = int(max(np.linalg.norm(b[0]-b[1]), np.linalg.norm(b[2]-b[3])))
    h = int(max(np.linalg.norm(b[0]-b[3]), np.linalg.norm(b[1]-b[2])))
    if w < 4 or h < 4: return None
    dst = np.array([[0,0],[w,0],[w,h],[0,h]], dtype=np.float32)
    return cv2.warpPerspective(img, cv2.getPerspectiveTransform(b, dst), (w, h), borderMode=cv2.BORDER_REPLICATE)

class Tess:
    name = "tesseract"
    def __init__(self): pass
    def _tsv(self, img, psm):
        with tempfile.TemporaryDirectory() as d:  # throwaway spike: temp file is fine here
            p = os.path.join(d, "i.png"); cv2.imwrite(p, img)
            out = subprocess.run(["tesseract", p, "stdout", "--psm", str(psm), "-l", "eng+fra", "tsv"],
                                 capture_output=True, text=True).stdout
        rows = [l.split("\t") for l in out.splitlines()[1:]]
        return [r for r in rows if len(r) == 12 and r[11].strip() and float(r[10]) >= 0]
    def read(self, img):
        lines = []
        H, W = img.shape[:2]
        for rot in (0, 90, 270):
            im = img if rot == 0 else cv2.rotate(img, cv2.ROTATE_90_CLOCKWISE if rot == 90 else cv2.ROTATE_90_COUNTERCLOCKWISE)
            rows = self._tsv(im, 11)  # sparse text: closest thing to "find text anywhere"
            # group words into lines by (block, par, line)
            groups = {}
            for r in rows: groups.setdefault(tuple(r[2:5]), []).append(r)
            for g in groups.values():
                txt = " ".join(r[11] for r in g)
                conf = np.mean([float(r[10]) for r in g]) / 100
                x0 = min(int(r[6]) for r in g); y0 = min(int(r[7]) for r in g)
                x1 = max(int(r[6])+int(r[8]) for r in g); y1 = max(int(r[7])+int(r[9]) for r in g)
                pts = np.array([[x0,y0],[x1,y0],[x1,y1],[x0,y1]], dtype=float)
                if rot == 90:    # (x,y) in rotated-cw image -> original (y, H-1-x)... map back
                    pts = np.array([[y, H-1-x] for x, y in pts])
                elif rot == 270:
                    pts = np.array([[W-1-y, x] for x, y in pts])
                lines.append(dict(text=txt, conf=conf, box=pts, vert=rot != 0, dir=(-1 if rot == 90 else 1)))
        return dedupe(lines)

def read_tiled(eng, img):
    """TILES x TILES grid with 15 % overlap, each tile read at its own resolution (<= MAX_SIDE per tile side)."""
    if TILES <= 1: return eng.read(img)
    H, W = img.shape[:2]; out = []
    th, tw = H / TILES, W / TILES
    for i in range(TILES):
        for j in range(TILES):
            y0, y1 = int(max(0, i*th - 0.15*th)), int(min(H, (i+1)*th + 0.15*th))
            x0, x1 = int(max(0, j*tw - 0.15*tw)), int(min(W, (j+1)*tw + 0.15*tw))
            for l in eng.read(img[y0:y1, x0:x1]):
                l["box"] = np.asarray(l["box"], dtype=float) + np.array([x0, y0]); out.append(l)
    return dedupe(out)

def dedupe(lines):
    """Same region read in several orientations: keep the highest-confidence reading."""
    lines = sorted(lines, key=lambda l: -l["conf"]); keep = []
    for l in lines:
        a = box_geom(l["box"])
        if all(iou(a, box_geom(k["box"])) < 0.3 for k in keep): keep.append(l)
    return keep

def iou(a, b):
    ix = max(0, min(a[2], b[2]) - max(a[0], b[0])); iy = max(0, min(a[3], b[3]) - max(a[1], b[1]))
    i = ix * iy; u = (a[2]-a[0])*(a[3]-a[1]) + (b[2]-b[0])*(b[3]-b[1]) - i
    return i / u if u else 0

# ---------------------------------------------------------------- noise, platforms, grouping
PLATFORMS = [  # (regex, ADR-12 style name)
    (r"play ?station ?5|\bps ?5\b", "PlayStation 5"), (r"play ?station ?4|\bps ?4\b", "PlayStation 4"),
    (r"play ?station ?3|\bps ?3\b", "PlayStation 3"), (r"play ?station ?2|\bps ?2\b", "PlayStation 2"),
    (r"xbox series|series ?[xs]\b", "Xbox Series X|S"), (r"xbox one", "Xbox One"), (r"xbox ?360", "Xbox 360"),
    (r"nintendo switch|\bswitch\b", "Nintendo Switch"), (r"\bwii ?u\b", "Wii U"), (r"\bwii\b", "Wii"),
    (r"nintendo 3ds|\b3ds\b", "Nintendo 3DS"), (r"nintendo ds\b|\bnds\b", "Nintendo DS"), (r"\bpsp\b", "PSP"),
    (r"\bpc\b|windows", "PC"),
]
NOISE = re.compile(r"\b(pegi|esrb|only on|exclusive|www\.|\.com|©|™|®|all rights|licensed|sony interactive|"
                   r"nintendo of|microsoft game|published by|developed by|rated|everyone|teen|mature|"
                   r"online|multiplayer|players?|dolby|hdr|4k|vr|essentials|greatest hits|platinum|classics|"
                   r"collector|edition|playstation|nintendo|xbox|switch|sports|ntsc\w*|pal|blus\w*|nfl ?players|hvc|made in|"
                   r"for ages|compatible|kinect)\b", re.I)

def platform_of(text):
    t = text.lower()
    for rx, name in PLATFORMS:
        if re.search(rx, t): return name
    return None

def clean(text):
    text = re.sub(r"[^\x00-\u024f]", " ", text)  # CJK etc.: not searchable on RAWG with a Latin query
    return re.sub(r"\s+", " ", re.sub(r"[^\w\s:'&!.\-]", " ", text)).strip()

def usable(l):
    t = clean(l["text"]); alnum = re.sub(r"\W", "", t)
    if l["conf"] < 0.5 or len(alnum) < 3: return False
    if not re.search(r"[A-Za-z]{2}", t): return False
    if platform_of(t) and len(alnum) < 18: return False
    if NOISE.search(t) and len(alnum) < 18: return False
    return True

def stats(l):
    x0, y0, x1, y1 = box_geom(l["box"])
    if l["vert"]: return dict(h=x1-x0, along=(y0, y1), cross=(x0, x1))
    return dict(h=y1-y0, along=(x0, x1), cross=(y0, y1))

def group(lines):
    items = [dict(l, s=stats(l)) for l in lines]
    parent = list(range(len(items)))
    def f(i):
        while parent[i] != i: parent[i] = parent[parent[i]]; i = parent[i]
        return i
    def ov(p, q): return min(p[1], q[1]) - max(p[0], q[0])
    for i, a in enumerate(items):
        for j in range(i+1, len(items)):
            b = items[j]
            if a["vert"] != b["vert"]: continue
            ha, hb = a["s"]["h"], b["s"]["h"]
            if not 0.6 <= ha / max(hb, 1e-6) <= 1.67: continue
            hm = max(ha, hb)
            la = a["s"]["along"][1] - a["s"]["along"][0]; lb = b["s"]["along"][1] - b["s"]["along"][0]
            cross_ov = ov(a["s"]["cross"], b["s"]["cross"]); along_ov = ov(a["s"]["along"], b["s"]["along"])
            if cross_ov > 0.6 * min(ha, hb) and -along_ov < 1.0 * hm:
                parent[f(i)] = f(j); continue          # same line, split by the detector (word gap)
            gap = -cross_ov
            if 0 <= gap < GAP * hm and along_ov > 0.3 * min(la, lb):
                parent[f(i)] = f(j)                    # stacked lines of one title
    comps = {}
    for i, it in enumerate(items): comps.setdefault(f(i), []).append(it)
    out = []
    for comp in comps.values():
        hm = max(it["s"]["h"] for it in comp); d = comp[0].get("dir", 1); vert = comp[0]["vert"]
        def key(it):
            c = (it["s"]["cross"][0] + it["s"]["cross"][1]) / 2
            return (round(c / (0.8 * hm)) * (-d if vert else 1), it["s"]["along"][0] * d)
        comp.sort(key=key)
        text = clean(" ".join(it["text"] for it in comp))
        pts = np.vstack([it["box"] for it in comp])
        x0, y0, x1, y1 = box_geom(pts)
        out.append(dict(text=text, conf=float(np.mean([it["conf"] for it in comp])), box=[x0, y0, x1, y1],
                        h=float(np.mean([it["s"]["h"] for it in comp])), n=len(comp), vert=comp[0]["vert"]))
    return out

def candidates(lines, limit=20):
    good = [l for l in lines if usable(l)]
    cands = [c for c in group(good) if len(re.sub(r"\W", "", c["text"])) >= 4]
    # platform hint: nearest platform line within 3x the candidate size
    plat_lines = [(platform_of(l["text"]), box_geom(l["box"])) for l in lines if platform_of(l["text"])]
    for c in cands:
        cx, cy = (c["box"][0]+c["box"][2])/2, (c["box"][1]+c["box"][3])/2
        size = max(c["box"][2]-c["box"][0], c["box"][3]-c["box"][1])
        best = None
        for name, b in plat_lines:
            d = np.hypot((b[0]+b[2])/2-cx, (b[1]+b[3])/2-cy)
            if d < 3*size and (best is None or d < best[0]): best = (d, name)
        c["platformHint"] = best[1] if best else None
    cands.sort(key=lambda c: -(c["h"] * min(len(c["text"]), 30) * c["conf"]))
    uniq = []
    for c in cands:  # the same title seen on several copies/spines is one candidate for the user
        if all(fuzz.ratio(norm(c["text"]), norm(u["text"])) < 85 for u in uniq): uniq.append(c)
    return uniq[:limit]

# ---------------------------------------------------------------- scoring
def norm(s):
    s = s.lower().replace("&", "and")
    return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9 ]", " ", s)).strip()

def strict_match(c, title): return fuzz.ratio(norm(c).replace(" ", ""), norm(title).replace(" ", "")) >= 80
def lenient_match(c, title):  # approximates "a RAWG top-3 result is the right game" when the candidate is a fragment
    c, t = norm(c).replace(" ", ""), norm(title).replace(" ", "")
    if len(c) < 4 or len(c) > 1.5 * len(t) + 3: return False   # a candidate that merges several spines would not resolve on RAWG
    return fuzz.ratio(c, t) >= 80 or (fuzz.partial_ratio(c, t) >= 90 and len(c) >= 0.5 * len(t))

def rawg_top3(q, key):
    url = "https://api.rawg.io/api/games?" + urllib.parse.urlencode({"key": key, "search": q, "page_size": 3, "search_precise": "true"})
    try: return [r["name"] for r in json.load(urllib.request.urlopen(url, timeout=20))["results"]]
    except Exception: return []

def score(photo, cands, use_rawg, key):
    gt = photo["games"]; hits = {"strict": set(), "lenient": set(), "rawg": set()}
    correct = {"strict": 0, "lenient": 0, "rawg": 0}; plat_ok = plat_tot = 0
    for c in cands:
        m = {"strict": [i for i, g in enumerate(gt) if strict_match(c["text"], g["title"])],
             "lenient": [i for i, g in enumerate(gt) if lenient_match(c["text"], g["title"])]}
        if use_rawg:
            res = rawg_top3(c["text"], key)
            m["rawg"] = [i for i, g in enumerate(gt) if any(strict_match(r, g["title"]) for r in res)]
        else: m["rawg"] = []
        for k in m:
            if m[k]: correct[k] += 1; hits[k].update(m[k])
        ref = m["rawg"] if use_rawg else m["lenient"]
        c["matched_gt"] = [gt[i]["title"] for i in ref]
        for i in ref:
            if gt[i].get("platform"):
                plat_tot += 1; plat_ok += int(c["platformHint"] in gt[i]["platform"])
    return hits, correct, plat_ok, plat_tot

def main():
    global TILES, LIMIT
    engine, pdir, manifest, out = sys.argv[1:5]; use_rawg = "--rawg" in sys.argv
    for a in sys.argv[5:]:
        if a.startswith("--tiles="): TILES = int(a.split("=")[1])
        if a.startswith("--limit="): LIMIT = int(a.split("=")[1])
    key = os.environ.get("RAWG_API_KEY") if use_rawg else None
    if use_rawg and not key: sys.exit("--rawg needs RAWG_API_KEY in the environment")
    t0 = time.time(); eng = Rapid() if engine == "rapid" else Tess(); t_load = time.time() - t0
    photos = json.load(open(manifest))["photos"]; results = []; agg = {}
    for p in photos:
        path = os.path.join(pdir, p.get("crop_of", p["file"]))
        if not os.path.exists(path): print("missing", p["file"]); continue
        img, mp = load(path, p.get("crop"))
        t0 = time.time(); lines = read_tiled(eng, img); t_ocr = time.time() - t0
        cands = candidates(lines, LIMIT)
        hits, correct, pok, ptot = score(p, cands, use_rawg, key)
        r = dict(id=p["id"], kind=p["kind"], mp=round(mp, 1), seconds=round(t_ocr, 2), lines=len(lines),
                 candidates=[dict(text=c["text"], conf=round(c["conf"], 2), platformHint=c["platformHint"],
                                  matched=c.get("matched_gt")) for c in cands],
                 gt=[g["title"] for g in p["games"]],
                 per_game={g["title"]: {k: (i in hits[k]) for k in hits} for i, g in enumerate(p["games"])},
                 correct=correct, platform_ok=pok, platform_total=ptot)
        results.append(r)
        print(f'{p["id"]:<12}{p["kind"]:<7}{mp:5.1f}MP {t_ocr:6.1f}s lines={len(lines):3} cands={len(cands):2} '
              f'strict={correct["strict"]} lenient={correct["lenient"]} gt={len(p["games"])}', flush=True)
    peak = resource.getrusage(resource.RUSAGE_SELF).ru_maxrss / 1024
    json.dump(dict(engine=eng.name, model_load_s=round(t_load, 2), peak_rss_mb=round(peak), rawg=use_rawg, photos=results),
              open(out, "w"), indent=1)
    try: cg = int(open("/sys/fs/cgroup/memory.peak").read()) / 1048576   # whole container incl. tesseract child processes
    except Exception: cg = -1
    print(f"model load {t_load:.1f}s, peak RSS (python) {peak:.0f} MB, container memory.peak {cg:.0f} MB")

if __name__ == "__main__": main()
