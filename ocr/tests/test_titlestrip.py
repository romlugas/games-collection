import time

import cv2
import numpy as np
import pytest
from PIL import Image

from app import catalog, engine, spines, titlestrip as ts
from tests.helpers import line


def case(y=0):
    return spines.Spine(np.float32([[0, y], [960, y], [960, y + 96], [0, y + 96]]), 0)


def old(text, x=210, y=20, **extra):
    return dict(text=text, conf=.96, angle=0, box=[x, y, x + 250, y + 50],
                platformHint="PS2", **extra)


def games(*names):
    return catalog.Catalog((name, ["PS2"]) for name in names)


def test_mask_only_projected_ends_and_barcode():
    img = np.full((96, 960, 3), 205, np.uint8)
    img[:, 810:955:4] = 0
    img[:, 380:400] = 0
    transform = np.float32([[.5, 0, 100], [0, .5, 200], [0, 0, 1]])
    result = ts._prepare(img, transform, [
        line("PS2", 112, 205, w=95, h=20),
        line("Wii", 280, 205, w=20, h=20),  # centre of another title
        line("PlayStation", 197, 308, w=60),  # on a different case
    ])
    assert (result[:, :215] == 128).all()
    assert (result[:, 800:] == 128).all()
    assert result[48, 390] < result[48, 420]
    assert result[48, 255] != 128


def test_local_contrast_on_bright_strip():
    image = np.full((96, 960, 3), 246, np.uint8)
    image[30:66, 420:460] = 229
    adjusted = ts._prepare(image, np.eye(3), [])
    assert adjusted.dtype == np.uint8
    assert int(adjusted[46, 462]) - int(adjusted[46, 458]) > 17


def test_reader_recognizes_both_directions_without_implicit_rotation():
    reader = engine.Reader.__new__(engine.Reader)
    crops = []

    def read(img, **kw):
        if kw["use_det"]:
            return [line("box", 5, 6, w=70, h=23)["box"]], None
        assert not kw["use_cls"]
        crops.append(img)
        return [("inverse", .96) if len(crops) == 2 else ("other", .84)], None

    reader.strip_engine = read
    img = np.zeros((96, 96, 3), np.uint8)
    img[:, :33] = 255
    [out] = reader.read(img, strips=True, both_directions=True)
    assert out["text"] == "inverse" and out["angle"] == 180
    np.testing.assert_array_equal(crops[1], cv2.rotate(crops[0], cv2.ROTATE_180))


def test_reverse_fragments_stay_in_one_direction():
    left = dict(line("Forest", 200, 18), angle=180)
    right = dict(line("Deep", 580, 18), angle=180)
    normal = line("Rally", 300, 53)
    words = [raw for raw, _, _ in ts._phrases([left, normal, right])]
    assert "Deep Forest" in words and "Forest Deep" not in words
    assert all("Rally" not in text or text == "Rally" for text in words)


def test_corroboration_requires_unique_matching_platform_and_episode():
    data = games("Road 4", "Road 5")
    assert data.strip_title("Roax4", .94, "PS2", corroborated=True) == "Road 4"
    assert not data.strip_title("Roax4", .94, "PS2")
    assert not data.strip_title("Roax4", .94, None, corroborated=True)
    assert not data.strip_title("Roax6", .94, "PS2", corroborated=True)
    ambiguous = games("Road 4", "Roam 4")
    assert not ambiguous.strip_title("Roax4", .94, "PS2", corroborated=True)


def test_preserve_printed_edition_and_assemble_fragments():
    data = games("Speed 3")
    result = ts._select(data, "PS2", [old("Complete")], [
        line("Edition", 620, 12, 150), line("Speed3", 180, 12, 185), line("Complete", 370, 12, 240)])
    assert result[0] == "Speed 3 Complete Edition"
    assert data.strip_title("Speed 3", .97, "PS2") == "Speed 3"


@pytest.mark.parametrize("prev,read", [
    ("Rally 2", "Rally 3"), ("Rally IV", "Rally VI"), ("RallyI", "Rally"),
    ("Rally Championship", "Rally"), ("Summer", "Winter"),
    ("Night Rally Championship", "Championship"), ("Night Rally Championship", "Rally"),
])
def test_protect_number_and_subtitle(prev, read):
    assert not ts._select(games(read), "PS2", [old(prev)], [line(read, 310, 5)])


def test_numeric_o_requires_an_adjacent_digit():
    assert ts._numeric("TEAM OOO 1O OO7 OIL") == "TEAM OOO 10 007 OIL"


def test_platform_mark_requires_proximity_and_protects_real_numbers():
    data = games("Deep Forest", "Rally", "Rally 15")
    labels = [line("PlayStation.", 120, 310, w=60, h=16), line("15", 132, 265, w=34, h=31)]
    near = dict(old("Network"), box=[120, 324, 180, 341])
    far = old("Network", y=500)
    title = dict(old("Deep Forest 15"), box=[125, 22, 175, 300], angle=90)
    sequel = dict(title, text="Rally 15")
    assert list(ts._remove_labels([near, far], labels, data)) == [far]
    assert list(ts._remove_labels([near, title], [], data)) == [near, title]
    assert list(ts._remove_labels([title], labels[:1], data)) == [title]
    fixed, protected = ts._remove_labels([title, sequel], labels, data)
    assert fixed["text"] == "Deep Forest" and fixed["originalText"] == "Deep Forest 15"
    assert protected == sequel


def test_shared_artwork_does_not_invent_an_edition():
    data = games("Deep Forest")
    row = old("Deep Forest: Gold Edition", visualMatch=True, originalText="Deep Forest")
    different = dict(row, originalText="Deep")
    fixed, unchanged = ts._remove_labels([row, different], [], data)
    assert fixed["text"] == "Deep Forest" and "visualMatch" not in fixed
    assert "originalText" not in fixed and unchanged == different


def test_new_single_word_needs_long_exact_confident_reading():
    data = games("Deepforest", "Forest")
    for word, conf in [("Forest", .99), ("Deepforest", .93), ("Deepfores", .99)]:
        assert not ts._select(data, "PS2", [], [dict(line(word, 120, 12), conf=conf)])
    result = ts._select(data, "PS2", [], [dict(line("Deepforest", 120, 12), conf=.99)])
    assert result[0] == "Deepforest"


def test_skip_visual_and_complete_titles_and_cap_jobs():
    data = games("Known Game")
    visual = dict(text="Visual", visualMatch=True, box=[10, 5, 310, 83])
    assert not ts._jobs([case()], [visual], data)
    assert not ts._jobs([case()], [old("Known Game")], data)
    assert len(ts._jobs([case(y*105) for y in range(90)], [], data)) == ts.MAX_CASES


def test_batch_respects_boundaries_and_original_reading():
    class Reader:
        def read(self, img, **kw):
            assert kw["both_directions"] and kw["strips"]
            return [line("Deep", 190, 18), line("Forest", 500, 18),
                    line("Crossing", 200, 91, h=55), line("Rally", 200, 145)]

    data = games("Deep Forest", "Rally Crossing")
    original = [old("Deep", originalText="Dep"), old("Rally", y=123)]
    result = ts.review(Reader(), Image.new("RGB", (960, 192)), (960, 192), [], [case(), case(96)],
                       original, data, time.monotonic() + 10)
    assert [r["text"] for r in result] == ["Deep Forest", "Rally"]
    assert result[0]["originalText"] == "Dep"
    assert 0 <= result[0]["box"][1] < result[0]["box"][3] <= 96
    assert original[0]["text"] == "Deep"


def test_disabled_and_timeout_and_private_fallback(monkeypatch, caplog):
    class Reader:
        calls = 0

        def read(self, img, **kw):
            self.calls += 1
            raise RuntimeError("sensitive image data")

    reader = Reader()
    rows = [old("Unknown")]
    args = (reader, Image.new("RGB", (960, 96)), (960, 96), [], [case()], rows, games("Known"))
    deadline = time.monotonic() + 20
    monkeypatch.setenv("OCR_TITLE_STRIPS", "0")
    assert ts.review(*args, deadline) == rows
    monkeypatch.delenv("OCR_TITLE_STRIPS")
    assert ts.review(*args, 0) == rows
    assert reader.calls == 0
    assert ts.review(*args, deadline) == rows
    assert reader.calls == 1
    assert "sensitive image data" not in caplog.text
