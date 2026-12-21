"""Smoke test with the real RapidOCR models on a small generated image (no photos in the repo)."""
import io

import numpy as np
from PIL import Image, ImageDraw, ImageFont

from app import engine, pipeline


def test_real_engine_reads_generated_text():
    im = Image.new("RGB", (900, 300), "white")
    ImageDraw.Draw(im).text((40, 100), "ZELDA TWILIGHT", fill="black", font=ImageFont.load_default(size=90))
    buf = io.BytesIO()
    im.save(buf, "JPEG")
    out = pipeline.analyze(engine.Reader(1), buf.getvalue())
    assert out["image"] == {"width": 900, "height": 300}
    assert isinstance(out["lines"], list) and isinstance(out["candidates"], list)
    joined = " ".join(l["text"] for l in out["lines"]).upper().replace(" ", "")
    assert "ZELDA" in joined


def test_real_strip_engine_reads_number():
    sheet = Image.new("RGB", (1056, 888), "white")
    ImageDraw.Draw(sheet).text((125, 45), "RACING 24", fill="black", font=ImageFont.load_default(size=76))
    lines = engine.Reader(1).read(np.array(sheet), strips=True)
    assert "RACING24" in "".join(l["text"] for l in lines).upper().replace(" ", "")


def test_local_recognizer_and_detector_paths(monkeypatch):
    import rapidocr_onnxruntime

    monkeypatch.setattr(rapidocr_onnxruntime, "RapidOCR", lambda **kwargs: kwargs)
    monkeypatch.setenv("OCR_REC_MODEL", "/models/rec.onnx")
    monkeypatch.setenv("OCR_STRIP_DET_MODEL", "/models/det.onnx")
    reader = engine.Reader(1)
    assert "det_model_path" not in reader.engine
    assert reader.strip_engine["det_model_path"] == "/models/det.onnx"
    assert reader.engine["rec_model_path"] == reader.strip_engine["rec_model_path"] == "/models/rec.onnx"
    monkeypatch.setenv("OCR_REC_MODEL", "")
    monkeypatch.setenv("OCR_STRIP_DET_MODEL", "")
    reader = engine.Reader(1)
    assert "rec_model_path" not in reader.engine
    assert reader.strip_engine is reader.engine
