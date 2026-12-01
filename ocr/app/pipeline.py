"""bytes in -> {lines, candidates} out. In memory only."""
from typing import Any, Dict

from . import engine, textlogic


def _rect(box) -> list:
    x0, y0, x1, y1 = textlogic._bbox(box)
    return [round(x0), round(y0), round(x1), round(y1)]


def analyze(reader: "engine.Reader", data: bytes) -> Dict[str, Any]:
    img, (w, h) = engine.decode(data)
    del data
    lines = reader.read(img)
    del img
    cands = textlogic.candidates(lines)
    return {
        "image": {"width": w, "height": h},  # size the boxes refer to (after the 2048 px downscale)
        "lines": [
            {"text": l["text"], "confidence": round(l["conf"], 3), "box": _rect(l["box"]), "angle": l["angle"]}
            for l in lines
        ],
        "candidates": [
            {
                "text": c["text"],
                "confidence": round(c["conf"], 3),
                "box": [round(v) for v in c["box"]],
                "platformHint": c["platformHint"],
            }
            for c in cands
        ],
    }
