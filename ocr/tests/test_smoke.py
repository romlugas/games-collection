"""Smoke test with the real RapidOCR models on a small generated image (no photos in the repo)."""
import io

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
