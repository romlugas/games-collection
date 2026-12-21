import io
import json

import cv2
import numpy as np
import pytest
from PIL import Image

from app import engine, pipeline, refine, spines, textlogic
from tests.helpers import line


def image_bytes(size, orientation=1):
    buffer = io.BytesIO()
    exif = Image.Exif()
    exif[274] = orientation
    Image.new("RGB", size, "white").save(buffer, "JPEG", exif=exif)
    return buffer.getvalue()


def test_native_source_and_overview_share_exif_orientation():
    overview, source = engine.decode(image_bytes((3200, 1600), 6))
    assert overview.shape == (2048, 1024, 3)
    assert source.size == (1600, 3200)


def test_pixel_limit_is_checked_before_resizing(monkeypatch):
    monkeypatch.setattr(engine, "MAX_PIXELS", 5000)
    with pytest.raises(engine.ImageError) as err:
        engine.decode(image_bytes((100, 100)))
    assert err.value.status == 413


@pytest.mark.parametrize("vertical", [True, False])
def test_separate_stacks_with_tilt_and_a_missing_seam(vertical):
    img = np.zeros((480, 1200, 3), np.uint8)
    for x in (20, 650):
        for y in (40, 90, 140, 240, 290):
            cv2.line(img, (x, y), (x + 500, y + 30), (255, 255, 255), 3)
    if vertical:
        img = cv2.transpose(img)
    bands = spines.detect(img)
    assert len(bands) == 10
    for x in (270, 900):
        for y in (80, 130, 180, 230, 280):
            matches = [s for s in bands if s.contains((y, x) if vertical else (x, y))]
            assert len(matches) == 1
            assert matches[0].angle == (90 if vertical else 0)


def test_blank_and_single_border_are_not_stacks():
    img = np.zeros((360, 640, 3), np.uint8)
    assert not spines.detect(img)
    cv2.rectangle(img, (10, 10), (600, 80), (255, 255, 255), 2)
    assert not spines.detect(img)


def band(y):
    return spines.Spine(np.float32([[0, y], [528, y], [528, y + 64], [0, y + 64]]), 0)


def test_native_pixels_and_inverse_projection():
    source = Image.new("RGB", (1056, 384), "black")
    source.putpixel((200, 202), (255, 0, 0))
    strip = np.zeros((128, 1056, 3), np.uint8)
    inverse = band(64).rectify(source, np.float32([2, 2]), strip)
    assert strip[74, 200].tolist() == [0, 0, 255]
    assert refine._project([[200, 74]], inverse, (528, 192)) == [[100, 101]]


def test_excluded_box_never_reaches_recognition():
    reader = engine.Reader.__new__(engine.Reader)

    def detect_only(img, **options):
        assert options["use_det"] and not options["use_rec"]
        return [line("Logo", 5, 5, w=60)["box"]], None

    reader.engine = detect_only
    assert reader.read(np.zeros((120, 400, 3), np.uint8), accept_box=lambda box: False) == []


class Reader:
    def __init__(self, fail=False):
        self.calls = 0
        self.fail = fail

    def read(self, img, *, strips=False, accept_box=None, both_directions=False):
        if both_directions:
            return []  # This fixture exercises only the initial and geometric passes.
        self.calls += 1
        assert strips == (self.calls > 1)
        if self.calls == 1:
            return [line("Example", 120, 26, w=160, h=20), line("PS4", 10, 26, w=60, h=20)]
        if self.fail:
            raise RuntimeError("sensitive image text")
        assert not accept_box(np.float32(line("Margin", 10, 20, w=60)["box"]))
        assert not accept_box(np.float32(line("Gutter", 240, 115, h=65)["box"]))
        assert accept_box(np.float32(line("Example II", 240, 62)["box"]))
        return [
            line("Example II", 240, 62, w=320, h=40, conf=0.98),
            line("Through the gutter", 240, 115, w=320, h=65),
            line("Next title", 240, 210, w=320, h=40),
        ]


def test_pipeline_restores_boxes_keeps_hints_and_ignores_gutters(monkeypatch):
    monkeypatch.setattr(spines, "detect", lambda img: [band(0), band(64)])
    reader = Reader()
    result = pipeline.analyze(reader, image_bytes((528, 192)))
    assert reader.calls == 2
    assert json.loads(json.dumps(result)) == result
    by_name = {c["text"]: c for c in result["candidates"]}
    assert set(by_name) == {"Example II", "Next title"}
    assert by_name["Example II"]["box"] == [120, 26, 280, 46]
    assert by_name["Example II"]["platformHint"] == "PS4"
    assert by_name["Next title"]["box"] == [120, 90, 280, 110]
    assert len(result["lines"]) == 4


def test_second_pass_failure_preserves_first_pass_and_privacy(monkeypatch, caplog):
    monkeypatch.setattr(spines, "detect", lambda img: [band(0), band(64)])
    reader = Reader(fail=True)
    result = pipeline.analyze(reader, image_bytes((528, 192)))
    assert reader.calls == 2
    assert [c["text"] for c in result["candidates"]] == ["Example"]
    assert "sensitive image text" not in caplog.text


def test_no_retry_after_deadline(monkeypatch):
    monkeypatch.setattr(refine, "RETRY_UNTIL", 0)
    monkeypatch.setattr(spines, "detect", lambda img: pytest.fail("late detection"))
    reader = Reader()
    result = pipeline.analyze(reader, image_bytes((528, 192)))
    assert reader.calls == 1
    assert result["candidates"][0]["text"] == "Example"


def test_bounded_retries_and_independent_copies():
    bands = [band(i * 64) for i in range(100)]
    assert len(refine._targets(bands, [])) == refine.MAX_RETRIES
    titles = textlogic.candidates([line("Example", 100, i * 64) for i in range(2)])
    assert len(refine._targets(bands[:2], titles)) == 2


def test_vertical_reading_projects_back_in_the_correct_direction():
    vertical = spines.Spine(np.float32([[64, 0], [64, 528], [0, 528], [0, 0]]), 90)
    old = textlogic.candidates([line("Example", 10, 90, w=220, h=40, angle=-90)])
    _, selected, _ = refine._targets([vertical], old)[0]
    assert selected.angle == -90
    strip = np.zeros((128, 1056, 3), np.uint8)
    inverse = selected.rectify(Image.new("RGB", (192, 528)), np.ones(2, np.float32), strip)
    assert refine._project([[200, 64], [800, 64]], inverse, (192, 528)) == [[32, 428], [32, 128]]


def test_isolated_strip_can_supply_small_subtitle_across_a_gap():
    lines = [line("First words", 100, 8, w=400, h=60), line("Subtitle", 180, 75, w=240, h=30)]
    assert len(textlogic.candidates(lines)) == 2
    assert textlogic.candidates(lines, isolated=True)[0]["text"] == "First words Subtitle"


@pytest.mark.parametrize("old,new,accept", [
    ("Racing 2", "Racing 3", False),
    ("Racing 2", "Racing 21", False),
    ("Racing 2", "Racing HD", False),
    ("Racing II", "Racing III", False),
    ("Racing II", "Racing II HD", True),
    ("Racing", "Publisher", False),
    ("Racing", "Racing 2", True),
    ("NHL1", "NHL19", True),
    ("Fantasy XI1-2", "Fantasy XIII-2", True),
    ("Fantasy XI1-2", "Fantasy XIII-3", False),
])
def test_protect_episodes(old, new, accept):
    assert refine._better(dict(text=new, conf=0.98), dict(text=old, conf=0.90)) is accept


def test_bilingual_label_only_collapses_the_same_number():
    assert textlogic.clean("Title3最後-3 ODST") == "Title3 ODST"
    assert textlogic.clean("Title3最後-4") == "Title3 -4"
    assert textlogic.clean("Title 3-3") == "Title 3-3"
