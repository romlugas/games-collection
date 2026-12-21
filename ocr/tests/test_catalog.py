import pytest

from app import catalog


def item(text, platform="PS3", conf=0.96):
    return dict(text=text, conf=conf, platformHint=platform, box=[1, 2, 100, 25])


@pytest.fixture
def titles():
    return catalog.Catalog([
        ("Morning Rally", ["PS3", "Xbox 360"]),
        ("Morning Rally 2", ["PS3"]),
        ("Evening Run: Forest Race", ["PS3"]),
        ("Evening Run: Forest Rage", ["PS3"]),
        ("Another Day IV", ["PS3"]),
        ("World Racing 20", ["PS3"]),
        ("The River 2: Winter Festival", ["PS3"]),
        ("The River 3: Summer Festival", ["PS3"]),
        ("Projet Éclipse", ["PS3"]),
        ("Night Driver", ["Xbox 360"]),
    ])


def test_fix_keeps_evidence_and_coordinates(titles):
    original = item("MORNINC RALLY", "Xbox 360")
    fixed = titles.correct(original)
    assert fixed == dict(original, originalText="MORNINC RALLY", text="Morning Rally")
    assert original == item("MORNINC RALLY", "Xbox 360")


def test_close_sequel_in_the_same_catalogue_prevents_a_guess(titles):
    row = item("MORNINC RALLY", "PS3")
    assert titles.correct(row) is row


def test_spacing_accents_and_missing_hint(titles):
    assert titles.correct(item("PROJET ECLIPSE"))["text"] == "Projet Éclipse"
    assert titles.correct(item("NIGHTDRIVER", None))["text"] == "Night Driver"


@pytest.mark.parametrize("text,platform", [
    ("NIGHTDRIVER", "PS3"), ("MORNINGRALLY", "Unknown"),
    ("MORNING RALLY 3", "PS3"), ("Another Day VI", "PS3"),
    ("Another Day", "PS3"), ("World Racing 21", "PS3"),
    ("Evening Run Forest Rabe", "PS3"), ("The River", "PS3"),
    ("The River 3 Winter Festival", "PS3"), ("Morning", "PS3"),
    ("Morning Rally F", "PS3"), ("Morning Rally VR", "PS3"),
    ("Unknown Title", "PS3"), ("Rain", "PS3"),
])
def test_never_choose_wrong_console_episode_or_tie(titles, text, platform):
    row = item(text, platform)
    assert titles.correct(row) is row


def test_low_confidence_does_not_trigger_a_guess(titles):
    row = item("Morninc Rally", conf=0.60)
    assert titles.correct(row) is row


def test_only_a_distinctive_subtitle_can_restore_a_missing_episode(titles):
    row = item("The River Winter Festival", None)
    assert titles.correct(row)["text"] == "The River 2: Winter Festival"
    ambiguous = catalog.Catalog([("The River 2: Winter Festival", ["PS3"]), ("The River 3: Winter Festival", ["PS3"])])
    assert ambiguous.correct(row) is row


def test_an_ambiguous_suffix_is_not_expanded():
    cat = catalog.Catalog([("Race Championship", ["PS3"]), ("Kayak Championship", ["PS3"])])
    row = item("Championship")
    assert cat.correct(row) is row


def test_unique_truncated_word_needs_a_platform_and_no_competing_title():
    cat = catalog.Catalog([("Racing Adventure", ["PS3"]), ("Racing Academy", ["Xbox"])])
    assert cat.correct(item("RACING A"))["text"] == "Racing Adventure"
    assert cat.correct(item("RACING A", None))["text"] == "RACING A"
    cat = catalog.Catalog([("Racing Adventure", ["PS3"]), ("Racing Academy", ["PS3"])])
    assert cat.correct(item("RACING A"))["text"] == "RACING A"


def test_recover_a_distinctive_ending_only_with_the_matching_number():
    cat = catalog.Catalog([("The Lost Worlds IV: Starfall", ["PS3"])])
    assert cat.correct(item("LST WOD IV STARFALL"))["text"] == "The Lost Worlds IV: Starfall"
    assert cat.correct(item("LST WOD VI STARFALL"))["text"] == "LST WOD VI STARFALL"
    assert cat.correct(item("Starfall"))["text"] == "Starfall"


def test_packaged_catalogue_is_available_offline():
    data = catalog.local()
    assert len(data.platforms) == 32  # 31 consoles and the index without a platform
    assert len(data.platforms[None]) > 10000
    assert "Super Mario Odyssey" in data.platforms["Switch"]
