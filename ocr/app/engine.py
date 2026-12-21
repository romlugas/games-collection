"""Image decoding and RapidOCR reading (ADR-15). Everything runs in memory: no temp files, no image on disk."""
import io
import logging
import os
from typing import Any, Callable, Dict, List, Tuple

import cv2
import numpy as np
from PIL import Image, ImageOps

MAX_SIDE = 2048
MAX_PIXELS = 120_000_000  # decompression-bomb guard on the decoded size, before any resize
ALLOWED_FORMATS = {"JPEG", "PNG", "WEBP"}

Image.MAX_IMAGE_PIXELS = MAX_PIXELS

log = logging.getLogger("ocr.engine")


class ImageError(Exception):
    """Bad input. `status` is the HTTP status the server answers with."""

    def __init__(self, status: int, message: str):
        super().__init__(message)
        self.status = status
        self.message = message


def decode(data: bytes) -> Tuple[np.ndarray, Image.Image]:
    """Return a BGR overview and the oriented source for native-resolution crops."""
    try:
        im = Image.open(io.BytesIO(data))
        fmt = im.format
        if fmt not in ALLOWED_FORMATS:
            raise ImageError(415, "unsupported image format (JPEG, PNG or WebP only)")
        if im.width * im.height > MAX_PIXELS:
            raise ImageError(413, "image has too many pixels")
        im = ImageOps.exif_transpose(im).convert("RGB")
    except ImageError:
        raise
    except Image.DecompressionBombError:
        raise ImageError(413, "image has too many pixels")
    except Exception:
        raise ImageError(415, "not a readable image")
    scale = MAX_SIDE / max(im.size)
    overview = im
    if scale < 1:
        overview = im.resize(tuple(max(1, round(d * scale)) for d in im.size), Image.LANCZOS)
    return cv2.cvtColor(np.array(overview), cv2.COLOR_RGB2BGR), im


def _warp(img: np.ndarray, box: np.ndarray):
    w = int(max(np.linalg.norm(box[0] - box[1]), np.linalg.norm(box[2] - box[3])))
    h = int(max(np.linalg.norm(box[0] - box[3]), np.linalg.norm(box[1] - box[2])))
    if w < 4 or h < 4:
        return None
    dst = np.array([[0, 0], [w, 0], [w, h], [0, h]], dtype=np.float32)
    return cv2.warpPerspective(img, cv2.getPerspectiveTransform(box, dst), (w, h), borderMode=cv2.BORDER_REPLICATE)


class Reader:
    """RapidOCR with local ONNX models. Empty overrides select the models in the wheel."""

    def __init__(self, threads: int = 1):
        from rapidocr_onnxruntime import RapidOCR

        options = dict(intra_op_num_threads=threads, inter_op_num_threads=1)
        if path := os.environ.get("OCR_REC_MODEL"):
            options["rec_model_path"] = path
        self.engine = RapidOCR(**options)
        # A rectified sheet contains only horizontal strips. Use a smaller detector
        # for these regular layouts and keep the overview detector for the shelf.
        self.strip_engine = self.engine
        if path := os.environ.get("OCR_STRIP_DET_MODEL"):
            self.strip_engine = RapidOCR(**options, det_model_path=path)

    def read(self, img: np.ndarray, *, strips: bool = False, both_directions: bool = False,
             accept_box: Callable[[np.ndarray], bool] | None = None) -> List[Dict[str, Any]]:
        """Detect text, then recognize selected boxes. Tall boxes are read rotated both ways."""
        ocr = self.strip_engine if strips else self.engine
        res, _ = ocr(img, use_det=True, use_cls=False, use_rec=False)
        lines: List[Dict[str, Any]] = []
        for b in res or []:
            box = np.array(b, dtype=np.float32)
            if accept_box is not None and not accept_box(box):
                continue
            crop = _warp(img, box)
            if crop is None:
                continue
            h, w = crop.shape[:2]
            tries = [(crop, 0)]
            if both_directions:
                # Already rectified. Keep the chosen direction for fragment ordering.
                tries.append((cv2.rotate(crop, cv2.ROTATE_180), 180))
            elif h > 1.2 * w:  # tall box: a spine title. Keep the reading with the higher confidence.
                # Rotating the crop clockwise makes text that reads bottom-to-top (-90) readable.
                tries = [(cv2.rotate(crop, cv2.ROTATE_90_CLOCKWISE), -90),
                         (cv2.rotate(crop, cv2.ROTATE_90_COUNTERCLOCKWISE), 90)]
            best = None
            for c, angle in tries:
                # The orientation classifier can silently flip a crop by 180 degrees. For
                # vertical fragments we already try both directions and need the actual angle.
                r, _ = ocr(c, use_det=False, use_cls=(angle == 0 and not both_directions), use_rec=True)
                if not r:
                    continue
                text, conf = r[0][0], float(r[0][1])
                if best is None or conf > best[1]:
                    best = (text, conf, angle)
            if best and best[0].strip():
                lines.append(dict(text=best[0], conf=best[1], box=box.tolist(), angle=best[2]))
        log.debug("read %d lines", len(lines))
        return lines
