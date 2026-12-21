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


def test_only_overlapping_readings_collapse_and_repeated_copies_do_not_displace_other_games():
    lines = [line("Halo Reach", 100, 100), line("HALO REACH", 103, 102),
             line("Halo Reach", 100, 2000), line("Halo 3", 100, 400)]
    assert texts(t.candidates(lines)) == ["Halo Reach", "Halo 3", "Halo Reach"]
    assert texts(t.candidates(lines, limit=2)) == ["Halo Reach", "Halo 3"]


@pytest.mark.parametrize("first,second", [
    ("Gran Turismo 5", "Gran Turismo 6"), ("RESISTANCE2", "RESISTANCE3"),
    ("KILLZONE2", "KILLZONE3"), ("Final Fantasy XIII", "Final Fantasy XIII-2"),
    ("FIFA 18", "FIFA 19"), ("Dark Souls II", "Dark Souls III"),
])
def test_adjacent_games_remain_distinct(first, second):
    assert set(texts(t.candidates([line(first, 0, 0), line(second, 0, 42)]))) == {first, second}


@pytest.mark.parametrize("title,part", [
    ("Resident Evil", "5"), ("FIFA", "18"), ("Dark Souls", "II"), ("Final Fantasy", "IX"),
    ("Zelda", "HD"), ("F1", "22"), ("Wii", "Sports"), ("Kinect", "Sports"),
])
def test_adjacent_qualifier_survives_filtering(title, part):
    lines = [line(title, 0, 0), line(part, 311, 7, w=40, h=26)]
    assert texts(t.candidates(lines)) == [title + " " + part]


@pytest.mark.parametrize("angle,y", [(90, 313), (-90, -43)])
def test_square_digit_on_vertical_spine(angle, y):
    lines = [line("3", 3, y, w=32, h=32), line("Killzone", 0, 0, angle=angle)]
    assert texts(t.candidates(lines)) == ["Killzone 3"]


def test_unrelated_numbers_do_not_get_attached():
    lines = [line("Resident Evil", 0, 0), line("5", 310, 0, w=24, conf=0.4),
             line("12", 310, 50, w=25), line("18", 650, 0), line("30546", 310, 0)]
    assert texts(t.candidates(lines)) == ["Resident Evil"]


@pytest.mark.parametrize("logo", ["SPORTS", "EA Sports", "2K Sports", "Ubisoft", "ATLUS'", "Capcom",
                                  "NFL PLAYERS", "FLPLAYERS", "Electronic Arts", "Konami", "BPS4"])
def test_isolated_logos_are_not_games(logo):
    assert not t.candidates([line(logo, 0, 0)])


@pytest.mark.parametrize("title", ["Wii Sports", "Kinect Sports", "EA Sports FC 24", "FIFA 2023",
                                   "Capcom vs. SNK", "Sega Rally", "F1 22", "NHL 19"])
def test_real_titles_with_brand_or_year_survive(title):
    assert texts(t.candidates([line(title, 0, 0)])) == [title]


def test_ocr_year_confusions_are_corrected_only_in_a_year():
    assert texts(t.candidates([line("2O1O FIFA WORLD CUP", 0, 0)])) == ["2010 FIFA WORLD CUP"]
    assert texts(t.candidates([line("IO Interactive", 0, 0)])) == ["IO Interactive"]


def test_overlapping_subtitle_merges_in_reading_order_even_if_detected_first():
    lines = [line("UNDERCOVER", 936, 800, w=365, h=38), line("NEEDFOR SPEED", 973, 782, w=200, h=23)]
    assert texts(t.candidates(lines)) == ["NEEDFOR SPEED UNDERCOVER"]
    assert t.candidates(lines)[0]["box"] == [936, 782, 1301, 838]


@pytest.mark.parametrize("isolated", [False, True])
def test_different_numbers_keep_overlapping_titles_separate(isolated):
    lines = [line("Racing 2024", 100, 10, w=310, h=40), line("Quest 3", 140, 45, w=180, h=35)]
    assert set(texts(t.candidates(lines, isolated=isolated))) == {"Racing 2024", "Quest 3"}


@pytest.mark.parametrize("angle,x", [(90, 65), (-90, 140)])
def test_vertical_subtitle(angle, x):
    lines = [line("Drakes Deception", x, 20, w=200, h=40, angle=angle),
             line("Uncharted", 100, 0, w=260, h=45, angle=angle)]
    assert texts(t.candidates(lines)) == ["Uncharted Drakes Deception"]


def test_cap_is_120_highest_first():
    rnd = random.Random(1)
    names = ["".join(rnd.choice("bcdfghklmnprstvz") + rnd.choice("aeiou") for _ in range(5)).title() for _ in range(140)]
    lines = [line(n, 100, 100 + i * 60, w=300, h=40, conf=0.5 + i / 300) for i, n in enumerate(names)]
    out = t.candidates(lines)
    assert len(out) == t.MAX_CANDIDATES == 120
    assert names[-1] in texts(out) and names[0] not in texts(out)
    scores = [c["conf"] for c in out]
    assert scores == sorted(scores, reverse=True)
