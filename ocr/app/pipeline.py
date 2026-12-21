"""bytes in -> {lines, candidates} out. In memory only."""
import time
from typing import Any, Dict

from . import catalog, engine, refine, textlogic, titlestrip, visual


def _rect(box) -> list:
    x0, y0, x1, y1 = textlogic._bbox(box)
    return [round(x0), round(y0), round(x1), round(y1)]


def analyze(reader: "engine.Reader", data: bytes) -> Dict[str, Any]:
    deadline = time.monotonic() + refine.RETRY_UNTIL
    img, source = engine.decode(data)
    h, w = img.shape[:2]
    del data
    lines = reader.read(img)
    first = textlogic.candidates(lines, limit=len(lines))
    cases = []
    combined = refine.refine(reader, source, img, lines, first, deadline, cases=cases)
    cands = textlogic.ranked(combined)
    titles = catalog.local()
    cands = [titles.correct(c) for c in cands]
    cands = visual.complement(img, cands, titles, deadline + 8)
    cands = titlestrip.review(reader, source, (w, h), lines, cases, cands, titles, deadline + 8)
    del source
    return {
        "image": {"width": w, "height": h},  # size the boxes refer to (after the 2048 px downscale)
        "lines": [
            {"text": l["text"], "confidence": round(l["conf"], 3), "box": _rect(l["box"]), "angle": l["angle"]}
            for l in lines
        ],
        "candidates": [
            {
                "text": c["text"],
                **({"originalText": c["originalText"]} if "originalText" in c else {}),
                **({"visualMatch": True} if c.get("visualMatch") else {}),
                "confidence": round(c["conf"], 3),
                "box": [round(v) for v in c["box"]],
                "platformHint": c["platformHint"],
            }
            for c in cands
        ],
    }
