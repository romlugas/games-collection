import random

import pytest

from app import textlogic as t
from tests.helpers import line


def texts(cands):
    return [c["text"] for c in cands]


@pytest.mark.parametrize("text", ["PEGI 18", "PEGI 7 Online", "www.nintendo.com", "5 030931 111234", "BLUS30591", "NTSC",
                                  "EA SPORTS", "PS4", "PlayStation 4", "Nintendo Switch", "XBOX 360", "Essentials",
                                  "Xbox Series X|S", "Sega Mega Drive", "Sega Genesis 32X", "SEGA Dreamcast",
                                  "© 2014 Sony Interactive", "ab", "日本語のタイトル"])
def test_noise_is_dropped(text):
    assert not t.usable(line(text, 0, 0))


@pytest.mark.parametrize("text", ["Kinect Sports", "Kinect Adventures", "Wii Sports", "Super Mario Odyssey", "Halo 3",
                                  "The Legend of Zelda: Breath of the Wild", "FIFA 18"])
def test_real_titles_are_kept(text):
    assert t.usable(line(text, 0, 0))


@pytest.mark.parametrize("text", ["Genesis", "Saturn", "Phantasy Star Genesis", "Saturn Bomberman"])
def test_bare_genesis_and_saturn_are_title_words(text):
    assert t.platform_of(text) is None
    assert t.usable(line(text, 0, 0))


def test_low_confidence_is_dropped():
    assert not t.usable(line("Super Mario Odyssey", 0, 0, conf=0.3))


@pytest.mark.parametrize("text,expected", [
    ("PlayStation 5", "PS5"), ("PS4", "PS4"), ("PLAYSTATION 3", "PS3"), ("PS2", "PS2"), ("PSone", "PS1"),
    ("PS Vita", "PS Vita"), ("PSP", "PSP"), ("Nintendo Switch", "Switch"), ("Switch 2", "Switch 2"),
    ("Wii U", "Wii U"), ("Wii", "Wii"), ("GameCube", "GameCube"), ("Nintendo 64", "Nintendo 64"),
    ("Super Nintendo", "SNES"), ("NES", "NES"), ("Game Boy Advance", "Game Boy Advance"),
    ("Game Boy Color", "Game Boy Color"), ("Game Boy", "Game Boy"), ("Nintendo 3DS", "Nintendo 3DS"),
    ("Nintendo DS", "Nintendo DS"), ("PC", None), ("Super Mario Odyssey", None),
    ("XBOX", "Xbox"), ("Xbox 360", "Xbox 360"), ("XBOX360", "Xbox 360"), ("Xbox One", "Xbox One"),
    ("XBOX SERIES X", "Xbox Series X|S"), ("Series X|S", "Xbox Series X|S"), ("Xbox Series S", "Xbox Series X|S"),
    ("Master System", "Master System"), ("MEGA DRIVE", "Mega Drive"), ("Megadrive", "Mega Drive"),
    ("Sega Genesis", "Mega Drive"), ("Mega-CD", "Mega-CD"), ("MegaCD", "Mega-CD"), ("Sega CD", "Mega-CD"),
    ("32X", "32X"), ("Mega Drive 32X", "32X"), ("Sega Saturn", "Saturn"), ("Dreamcast", "Dreamcast"),
    ("Game Gear", "Game Gear"), ("GameGear", "Game Gear"),
    ("Genesis", None), ("Saturn", None), ("Metal Gear Solid", None),
])
def test_platform_of(text, expected):
    assert t.platform_of(text) == expected


def test_platform_hint_is_nearest_platform_line():
    lines = [
        line("Gran Turismo", 100, 100, w=300, h=50),
        line("PS4", 100, 160, w=60, h=30),
        line("Zelda Breath", 1500, 100, w=300, h=50),
        line("Nintendo Switch", 1500, 160, w=200, h=30),
    ]
    by = {c["text"]: c["platformHint"] for c in t.candidates(lines)}
    assert by == {"Gran Turismo": "PS4", "Zelda Breath": "Switch"}


def test_no_hint_when_platform_is_far():
    lines = [line("Gran Turismo", 100, 100, w=300, h=50), line("PS4", 3000, 3000, w=60, h=30)]
    assert t.candidates(lines)[0]["platformHint"] is None


def test_side_by_side_fragments_are_merged():
    lines = [line("Super Mario", 100, 100, w=250, h=40), line("Odyssey", 370, 102, w=180, h=40)]
    assert texts(t.candidates(lines)) == ["Super Mario Odyssey"]


def test_stacked_lines_are_not_merged():
    lines = [line("Super Mario", 100, 100, w=250, h=40), line("Odyssey", 100, 145, w=250, h=40)]
    assert sorted(texts(t.candidates(lines))) == ["Odyssey", "Super Mario"]


def test_far_apart_same_row_lines_are_not_merged():
    lines = [line("Halo Reach", 100, 100, w=250, h=40), line("Gears of War", 1500, 100, w=250, h=40)]
    assert sorted(texts(t.candidates(lines))) == ["Gears of War", "Halo Reach"]


def test_vertical_fragments_follow_reading_direction():
    # Bottom-to-top text (-90): the first word is lower on the page.
    lines = [line("Dark", 100, 600, w=200, h=40, angle=-90), line("Souls", 102, 370, w=200, h=40, angle=-90)]
    assert texts(t.candidates(lines)) == ["Dark Souls"]
    # Top-to-bottom text (90): the first word is higher on the page.
    lines = [line("Dark", 100, 100, w=200, h=40, angle=90), line("Souls", 102, 330, w=200, h=40, angle=90)]
    assert texts(t.candidates(lines)) == ["Dark Souls"]


def test_horizontal_and_vertical_are_not_merged():
    lines = [line("Halo Reach", 100, 100, w=250, h=40), line("Gears War", 360, 100, w=250, h=40, angle=90)]
    assert len(t.candidates(lines)) == 2


def test_duplicates_collapse():
    lines = [line("Halo Reach", 100, 100), line("HALO REACH", 100, 1000), line("Halo Reach", 100, 2000)]
    assert len(t.candidates(lines)) == 1


def test_cap_is_60_highest_first():
    rnd = random.Random(1)
    names = ["".join(rnd.choice("bcdfghklmnprstvz") + rnd.choice("aeiou") for _ in range(5)).title() for _ in range(80)]
    lines = [line(n, 100, 100 + i * 60, w=300, h=40, conf=0.5 + i / 200) for i, n in enumerate(names)]
    out = t.candidates(lines)
    assert len(out) == t.MAX_CANDIDATES == 60
    assert names[79] in texts(out) and names[0] not in texts(out)
    scores = [c["conf"] for c in out]
    assert scores == sorted(scores, reverse=True)
