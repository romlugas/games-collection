"""Image decoding and RapidOCR reading (ADR-15). Everything runs in memory: no temp files, no image on disk."""
import io
import logging
import os
from typing import Any, Dict, List, Tuple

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


def decode(data: bytes) -> Tuple[np.ndarray, Tuple[int, int]]:
    """Bytes -> BGR array, EXIF orientation applied, long side <= 2048. Returns (image, (width, height))."""
    try:
        im = Image.open(io.BytesIO(data))
        fmt = im.format
        if fmt not in ALLOWED_FORMATS:
            raise ImageError(415, "unsupported image format (JPEG, PNG or WebP only)")
        im = ImageOps.exif_transpose(im).convert("RGB")
    except ImageError:
        raise
    except Image.DecompressionBombError:
        raise ImageError(413, "image has too many pixels")
    except Exception:
        raise ImageError(415, "not a readable image")
    scale = MAX_SIDE / max(im.size)
    if scale < 1:
        im = im.resize((round(im.width * scale), round(im.height * scale)), Image.LANCZOS)
    arr = cv2.cvtColor(np.array(im), cv2.COLOR_RGB2BGR)
    return arr, (arr.shape[1], arr.shape[0])


def _warp(img: np.ndarray, box: np.ndarray):
    w = int(max(np.linalg.norm(box[0] - box[1]), np.linalg.norm(box[2] - box[3])))
    h = int(max(np.linalg.norm(box[0] - box[3]), np.linalg.norm(box[1] - box[2])))
    if w < 4 or h < 4:
        return None
    dst = np.array([[0, 0], [w, 0], [w, h], [0, h]], dtype=np.float32)
    return cv2.warpPerspective(img, cv2.getPerspectiveTransform(box, dst), (w, h), borderMode=cv2.BORDER_REPLICATE)


class Reader:
    """RapidOCR (PP-OCR mobile models on ONNX Runtime). The models ship inside the wheel: no download."""

    def __init__(self, threads: int = 1):
        from rapidocr_onnxruntime import RapidOCR

        self.engine = RapidOCR(intra_op_num_threads=threads, inter_op_num_threads=1)

    def read(self, img: np.ndarray) -> List[Dict[str, Any]]:
        """Detect text boxes on the whole photo, then read each; tall boxes are read rotated both ways."""
        res, _ = self.engine(img, use_det=True, use_cls=False, use_rec=False)
        lines: List[Dict[str, Any]] = []
        for b in res or []:
            box = np.array(b, dtype=np.float32)
            crop = _warp(img, box)
            if crop is None:
                continue
            h, w = crop.shape[:2]
            tries = [(crop, 0)]
            if h > 1.2 * w:  # tall box: a spine title. Keep the reading with the higher confidence.
                # Rotating the crop clockwise makes text that reads bottom-to-top (-90) readable.
                tries = [(cv2.rotate(crop, cv2.ROTATE_90_CLOCKWISE), -90),
                         (cv2.rotate(crop, cv2.ROTATE_90_COUNTERCLOCKWISE), 90)]
            best = None
            for c, angle in tries:
                r, _ = self.engine(c, use_det=False, use_cls=True, use_rec=True)
                if not r:
                    continue
                text, conf = r[0][0], float(r[0][1])
                if best is None or conf > best[1]:
                    best = (text, conf, angle)
            if best and best[0].strip():
                lines.append(dict(text=best[0], conf=best[1], box=box.tolist(), angle=best[2]))
        log.debug("read %d lines", len(lines))
        return lines
