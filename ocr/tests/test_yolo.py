import hashlib

import cv2
import numpy as np
import pytest

from app import pipeline, refine, spines, yolo
from tests.test_spines import Reader, band, image_bytes


def test_model_is_pinned_and_cpu_only():
    assert hashlib.sha256(yolo.MODEL.read_bytes()).hexdigest() == (
        "9a2311e1c028f584610163cfaa3ec879af0c8f79d4de0645c0f5157f38846f57")
    session = yolo._session()
    assert session.get_providers() == ["CPUExecutionProvider"]
    opts = session.get_session_options()
    assert opts.intra_op_num_threads == opts.inter_op_num_threads == 1


@pytest.mark.parametrize("vertical", [True, False])
def test_real_model_separates_multiple_cases(vertical, monkeypatch):
    monkeypatch.setenv("OCR_YOLO", "1")
    image = np.full((640, 768, 3), 80, np.uint8)
    centers = []
    for i, paper in enumerate([220, 30, 200, 185, 35, 210, 45, 205, 190, 80]):
        y = 55 + i * 51
        image[y:y+49, 90:670] = paper
        image[y:y+49, 90:160] = 15
        image[y+8:y+39, 100:134] = 205
        image[y+12:y+38, 598:635] = 255 - paper
        cv2.putText(image, f"RACING {i+1}", (180, y+37), cv2.FONT_HERSHEY_SIMPLEX,
                    1.15, (255-paper,)*3, 3, cv2.LINE_AA)
        centers.append((380, y+25))
    if vertical:
        image = cv2.rotate(image, cv2.ROTATE_90_CLOCKWISE)
        centers = [(640-y, x) for x, y in centers]
    boxes = yolo.detect(image)
    assert sum(sum(b.contains(point) for b in boxes) == 1 for point in centers) >= 7


@pytest.mark.parametrize("vertical", [True, False])
def test_decode_oblique_anchor_in_overview_coordinates(vertical):
    output = np.full((6, 40, 12), -6., np.float32)
    output[:, 15, 5] = [1.2, .5, .25, 0, 0, .6]
    [(score, box)] = yolo._decode(output, .5, vertical, (420, 500))
    assert score > 0 and box.length == pytest.approx(240, abs=.01)
    assert box.angle == (90 if vertical else 0)
    assert box.contains((378, 176) if vertical else (176, 122))
    delta = box.corners[1] - box.corners[0]
    assert (delta[0] < 0 and delta[1] > 0) if vertical else (delta[0] > 0 and delta[1] > 0)


def test_same_case_across_scales_and_adjacent_boxes():
    a, b = band(0), band(65)
    assert yolo._suppress([(1., a), (.9, band(5)), (.9, b)], 800) == [a, b]
    assert yolo._suppress([(1., a)], 800) == []
    assert yolo._suppress([(1., a), (.9, b)], 3000) == []
    assert yolo.iou(a.corners, b.corners) == 0
    assert yolo.iou(a.corners, a.corners) == pytest.approx(1.)


def test_missing_seam_and_duplicate_confirmation():
    a, b, c = band(0), band(65), band(130)
    assert yolo.merge([a, c], [band(4), band(1), b, band(131)]) == [a, c, b]


def test_fallback_does_not_log_image_or_error_details(monkeypatch, caplog):
    def fail():
        raise ValueError("private bytes")
    monkeypatch.setattr(yolo, "_session", fail)
    assert yolo.detect(np.zeros((192, 528, 3), np.uint8)) == []
    assert "private bytes" not in caplog.text
    assert "ValueError" in caplog.text


def test_disabled_and_expired_paths_skip_inference(monkeypatch):
    monkeypatch.setattr(yolo, "_session", lambda: pytest.fail("unexpected inference"))
    monkeypatch.setenv("OCR_YOLO", "0")
    assert not yolo.detect(np.zeros((192, 528, 3), np.uint8))
    monkeypatch.delenv("OCR_YOLO")
    monkeypatch.setattr(refine, "RETRY_UNTIL", 0)
    pipeline.analyze(Reader(), image_bytes((528, 192)))


def test_neural_only_crops_reach_ocr_when_seam_detector_fails(monkeypatch):
    def fail(img):
        raise cv2.error()
    monkeypatch.setattr(spines, "detect", fail)
    monkeypatch.setattr(yolo, "detect", lambda img: [band(0), band(64)])
    result = pipeline.analyze(Reader(), image_bytes((528, 192)))
    assert {c["text"] for c in result["candidates"]} == {"Example II", "Next title"}


def test_smaller_cases_are_not_lost_to_a_long_shelf_edge():
    big = spines.Spine(band(200).corners * 3, 0)
    assert len(refine._targets([big, band(0), band(64)], [])) == 1
    assert len(refine._targets([big, band(0), band(64)], [], individual=True, limit=2)) == 2
