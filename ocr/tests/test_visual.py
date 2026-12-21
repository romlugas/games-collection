import time

import cv2
import numpy as np
import pytest

from app import catalog, visual
from tools.build_visual import signature


def hit(title="Morning Rally 3", platform="PS3", y=20, similarity=0.9):
    return visual.Hit(title, platform, np.float32([[1, 0, 0], [0, 1, y]]),
                      48, 25, 180, similarity, similarity, 0.9)


def reading(text, platform="PS3"):
    return dict(text=text, conf=0.94, box=[140, 25, 309, 52], platformHint=platform)


def merge(cs, *hits):
    return visual.merge(cs, hits, (540, 220), catalog.Catalog([("Morning Rally 3", ["PS3"])]))


def test_visual_suggestion_preserves_the_original_ocr_and_does_not_duplicate_a_case():
    c = dict(reading("Morning Rally"), originalText="MORNINC RALLY")
    rows = merge([c], hit(), hit())
    assert rows == [dict(c, text="Morning Rally 3", visualMatch=True)]
    assert c["text"] == "Morning Rally"


@pytest.mark.parametrize("old,new", [
    ("Morning Rally 2", "Morning Rally 3"),
    ("Morning Rally IV", "Morning Rally III"),
    ("Morning Rally 3 Extra", "Morning Rally 3"),
    ("Morning Rally", "Night Driver"),
    ("Morning Rally 3", "Morning Rally 3"),
])
def test_protects_numbers_subtitles_and_unrelated_ocr(old, new):
    c = reading(old)
    assert merge([c], hit(new)) == [c]


def test_short_trailing_noise_needs_strong_visual_evidence():
    c = reading("Morning RallyHR")
    assert merge([c], hit())[0]["text"] == "Morning Rally 3"
    assert merge([c], hit(similarity=0.72)) == [c]


def test_ambiguous_logo_abstains_and_two_identical_copies_stay_separate():
    assert not merge([], hit(), hit("Morning Rally 2", similarity=0.88))
    rows = merge([], hit(), hit(y=90))
    assert len(rows) == 2 and rows[0]["box"] != rows[1]["box"]
    assert all(r["visualMatch"] and "originalText" not in r for r in rows)


def test_close_edition_matches_only_identify_the_common_title():
    rows = merge([], hit("Morning Rally 3: Complete Edition"), hit(similarity=0.85))
    assert rows[0]["text"] == "Morning Rally 3"


def test_weak_or_clipped_match_does_not_create_a_reading():
    assert not merge([], hit(similarity=0.24))
    assert not merge([], hit(y=-30))


def test_shared_artwork_cannot_switch_the_detected_console():
    c = reading("Morning Rally")
    row, = merge([c], hit(platform="Xbox 360"))
    assert row["text"] == "Morning Rally 3" and row["platformHint"] == "PS3"
    assert merge([c], hit("Morning Rally 2", platform="Xbox 360")) == [c]


def test_visual_only_additions_obey_candidate_cap():
    assert len(merge([reading("Original")] * 120, hit(y=100))) == 120


def test_known_title_is_not_rewritten_as_a_sequel_or_extended_edition():
    c = reading("Morning Rally 3")
    assert merge([c], hit("Morning Rally 3: Deluxe Edition")) == [c]
    c = reading("Morning Rally")
    titles = catalog.Catalog([("Morning Rally", ["PS3"])])
    assert visual.merge([c], [hit()], (540, 220), titles) == [c]


def test_strong_text_breaks_a_tie_even_when_several_regions_share_the_same_title():
    c = reading("Morninc Rally 3")
    rows = merge([c], hit("MR 3", similarity=0.93), hit(similarity=0.90), hit(similarity=0.89))
    assert rows[0]["text"] == "Morning Rally 3"
    # Do not let a similar reading invent a new episode.
    assert merge([c], hit("MR 4"), hit("Morning Rally 4")) == [c]


def test_logo_can_remove_a_noisy_prefix_but_not_erase_a_number():
    c = dict(reading("zzzxyz Morning"), conf=0.75)
    assert merge([c], hit("Morning"))[0]["text"] == "Morning"
    numbered = dict(c, text="zzzxyz 2 Morning")
    assert merge([numbered], hit("Morning")) == [numbered]


def test_separate_subtitle_supports_a_weaker_match_only_on_the_same_spine():
    main = reading("Morning Rally 3", platform=None)
    subtitle = reading("After Sunset", platform=None)
    art = hit("Morning Rally 3: After Sunset", similarity=0.55)
    art.span = 240
    assert merge([main, subtitle], art)[0]["text"] == art.title
    shifted = dict(subtitle, box=[140, 90, 300, 115])
    assert merge([main, shifted], art)[0] == main


def test_artwork_alone_does_not_assign_a_platform_to_a_port():
    assert merge([], hit())[0]["platformHint"] is None
    assert merge([reading("Other")], hit(y=100))[1]["platformHint"] == "PS3"


def test_index_is_optional_and_deadline_prevents_loading(monkeypatch):
    im = np.zeros((128, 512, 3), np.uint8)
    cs = [reading("Original")]
    monkeypatch.setattr(visual, "local", lambda: pytest.fail("unnecessary index access"))
    assert visual.complement(im, cs, None, 0) == cs
    monkeypatch.setenv("OCR_VISUAL", "0")
    assert visual.complement(im, cs, None, time.monotonic() + 10) == cs
    monkeypatch.delenv("OCR_VISUAL")

    def missing():
        raise FileNotFoundError

    monkeypatch.setattr(visual, "local", missing)
    assert visual.complement(im, cs, None, time.monotonic() + 10) == cs


def test_recognises_rotated_illustration_with_no_text_and_rejects_unrelated_texture():
    # An artificial label of scattered shapes. Neither the catalogue nor OCR can identify it.
    rng = np.random.default_rng(42)
    strip = np.full((48, 528), 235, np.uint8)
    for x, y, radius, value in rng.integers([100, 8, 3, 0], [440, 40, 10, 200], (65, 4)):
        cv2.circle(strip, (int(x), int(y)), int(radius), int(value), -1, cv2.LINE_AA)
    height, edges, points, desc = signature(strip, cv2.SIFT_create(contrastThreshold=0.03))
    db = dict(names=np.array([["PS3", "Illustrated"]]), edges=edges[None], heights=[height],
              xy=points, descriptors=desc, offsets=np.array([0, len(points)]))
    im = np.zeros((630, 180), np.uint8)
    im[51:579, 66:114] = cv2.rotate(strip, cv2.ROTATE_90_CLOCKWISE)

    def detect(gray):
        hits = visual.find(cv2.cvtColor(gray, cv2.COLOR_GRAY2BGR), db, time.monotonic() + 10)
        return visual.merge([], hits, gray.shape[::-1], None)

    row, = detect(im)
    assert row["text"] == "Illustrated" and row["visualMatch"]
    x, y, r, b = row["box"]
    assert x < 90 < r and y < 315 < b and b - y > 5 * (r - x)
    assert detect(rng.integers(0, 256, im.shape, np.uint8)) == []
    assert detect(np.zeros_like(im)) == []

    # A hit from a second console participates in exactly the same competition.
    other = dict(db, names=np.array([["GameCube", "Different title"]]))
    both = visual.find(cv2.cvtColor(im, cv2.COLOR_GRAY2BGR), db, time.monotonic() + 10, [other])
    assert {h.platform for h in both} == {"PS3", "GameCube"}
    assert visual.merge([], both, im.shape[::-1], None) == []


@pytest.mark.parametrize("height,usable", [(130, True), (88, True), (25, True), (400, False), (14, False)])
def test_european_box_shapes(height, usable):
    strip = np.random.default_rng(42).integers(0, 256, (height, 528), np.uint8)
    assert (signature(strip, cv2.SIFT_create()) is not None) == usable


def test_shortlist_does_not_mix_adjacent_scans_or_batches():
    class Index:
        def knnSearch(self, descriptors, k, params):
            # Two distinctive points must belong to the same scan.
            return None, descriptors[:, :1] ** 2

    offsets = np.array([0, 9, 15, 60, 67, 87])
    desc = np.full((87, 128), 99, dtype=np.uint8)
    desc[[0, 1, 14, 15, 31, 60, 66, 67, 68], 0] = 0
    db = dict(descriptors=desc, offsets=offsets)
    assert list(visual._shortlist(Index(), db, 1, 4)) == [3]
    assert list(visual._shortlist(Index(), db, 4, 5)) == [4]


def test_packaged_console_extensions():
    platforms = set()
    for path in sorted(visual.SNAPSHOT.parent.glob("spines-*.npz")):
        db = visual.local(path)
        assert len(db["names"]) == len(db["edges"]) == len(db["heights"])
        assert db["offsets"][-1] == len(db["xy"]) == len(db["descriptors"])
        assert np.all(np.diff(db["offsets"]) >= 6)
        platforms.update(db["names"][:, 0])
        with np.load(path, allow_pickle=False) as archive:
            assert len(archive["regions"]) == len(db["names"])
            if path.name.startswith("spines-eu-"):
                assert "France" in archive["regions"] and "Europe" in archive["regions"]
    assert {"GameCube", "Wii", "Nintendo DS", "Mega Drive", "PS2", "PS5", "Xbox 360"} <= platforms


def test_packaged_reference_index():
    db = visual.local()
    assert {"PS3", "Xbox 360"}.issubset(db["names"][:, 0])
    assert len(db["offsets"]) == len(db["names"]) + 1
    assert db["offsets"][-1] == len(db["descriptors"]) == len(db["xy"])
    assert db["descriptors"].dtype == np.uint8
