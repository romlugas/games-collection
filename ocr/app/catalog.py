"""Conservative title correction from a local, platform-specific index."""
import gzip
import re
import unicodedata
from functools import lru_cache
from pathlib import Path

from rapidfuzz import fuzz, process

SNAPSHOT = Path(__file__).resolve().parents[1] / "catalog" / "titles.tsv.gz"
ROMAN = re.compile(r"\b(?:x{1,2}|x?(?:ix|iv|v?i{1,3}|v))\b")


def _words(text):
    text = unicodedata.normalize("NFKD", text.casefold().replace("&", " and "))
    text = "".join(c for c in text if not unicodedata.combining(c))
    return re.findall("[a-z0-9]+", text)


def _key(text):
    return "".join(_words(text))


def _without_article(text):
    words = _words(text)
    if words and words[0] in ("the", "a", "an", "le", "la", "les"):
        words = words[1:]
    return "".join(words)


def _episodes(text):
    """Keep printed years, episode numbers and separate Roman numerals intact."""
    plain = " ".join(_words(text))
    return re.findall(r"\d+", plain), ROMAN.findall(plain)


def _unique(mapping, key, title):
    if key not in mapping:
        mapping[key] = title
    elif mapping[key] and _key(mapping[key]) != _key(title):
        mapping[key] = None


class Index:
    def __init__(self, titles, platform):
        self.by_key = {}
        self.subtitles = {}
        self.endings = {}
        for title in titles:
            key = _key(title)
            if len(key) < 4:
                continue
            self.by_key.setdefault(key, title)
            # A full, distinctive subtitle can identify an episode whose digit
            # was missed. A bare series name never justifies selecting a number.
            match = re.fullmatch(r"(.+?)\s+\d{1,2}\s*:\s*(.+)", title)
            if match:
                series, subtitle = map(_key, match.groups())
                if len(series) >= 5 and len(subtitle) >= 7:
                    _unique(self.subtitles, series + subtitle, title)
            if platform:
                words = _words(title)
                if len(words) >= 2 and len(words[-1]) >= 6:
                    _unique(self.endings, words[-1], title)
        self.keys = list(self.by_key)

    def match(self, text, confidence, platform):
        key = _key(text)
        if len(key) < 4 or len(key) > 160 or confidence < 0.70:
            return None
        if key in self.by_key:
            return self.by_key[key]
        episodes = _episodes(text)
        if confidence >= 0.90 and episodes == ([], []) and self.subtitles.get(key):
            return self.subtitles[key]
        if len(key) < 7 or confidence < 0.75:
            return None
        words = _words(text)
        if platform:
            ending = self.endings.get(words[-1])
            # A unique final word plus a matching episode supports recovery of
            # a badly printed first line. A shared suffix alone is insufficient.
            if ending and episodes != ([], []) and _episodes(ending) == episodes:
                if fuzz.ratio(_without_article(text), _without_article(ending)) >= 65:
                    return ending
            # A truncated second word must lead to a single possible game.
            if len(words) >= 2 and len(words[-1]) <= 3 and not episodes[0]:
                prefixes = [k for k in self.keys if k.startswith(key)]
                if len(prefixes) == 1:
                    title = self.by_key[prefixes[0]]
                    if _episodes(title) == episodes and len(prefixes[0]) <= 2.5 * len(key):
                        return title

        minimum = 90 if len(key) < 9 else 85
        if not platform:
            minimum = max(90, minimum)
        hits = process.extract(key, self.keys, scorer=fuzz.ratio, limit=2, score_cutoff=minimum - 6)
        if not hits or hits[0][1] < minimum:
            return None
        if len(hits) > 1 and hits[0][1] - hits[1][1] < 6:
            return None
        best_key = hits[0][0]
        # A regional edition or remaster can add a suffix omitted by Wikidata.
        if key.startswith(best_key):
            return None
        title = self.by_key[best_key]
        return title if _episodes(title) == episodes else None

    def corroborated(self, text):
        """A repeated short logo misread needs one unique, same-episode title."""
        key = _key(text)
        if not 5 <= len(key) <= 64:
            return None
        # A dropped short linking word is common in stylised logos. Never use
        # this to infer an episode or a year, even when only one sequel exists.
        digits = _episodes(text)
        if len(key) < 8 and not digits[0]:
            return None
        nearby = process.extract(key, self.keys, scorer=fuzz.ratio, limit=8,
                                 score_cutoff=80 if len(key) < 8 else 88)
        choices = []
        for normalized, score, _ in nearby:
            title = self.by_key[normalized]
            if _episodes(title) != digits:
                continue
            if len(key) < 8 and (len(normalized) != len(key) or normalized[:2] != key[:2]):
                continue
            if normalized.startswith(key) or key.startswith(normalized):
                continue
            choices.append((title, score))
        if not choices or (len(choices) > 1 and choices[0][1] - choices[1][1] < 6):
            return None
        return choices[0][0]


class Catalog:
    def __init__(self, records):
        self.platforms = {None: []}
        self.indexes = {}
        for title, platforms in records:
            self.platforms[None].append(title)
            for name in platforms:
                self.platforms.setdefault(name, []).append(title)

    def _index(self, platform):
        if platform not in self.platforms:
            return None
        if platform not in self.indexes:
            self.indexes[platform] = Index(self.platforms[platform], platform)
        return self.indexes[platform]

    def has_title(self, platform, title):
        index = self._index(platform)
        return index is not None and _key(title) in index.by_key

    def strip_title(self, raw, confidence, platform, *, corroborated=False):
        index = self._index(platform)
        if not index:
            return None
        # Retain the printed edition even where the catalogue lists only the base game.
        edition = re.fullmatch(r"(.+?)\s+((?:complete|special|gold|limited|deluxe|ultimate|game of the year) edition)", raw, re.I)
        if edition and (base := index.by_key.get(_key(edition[1]))):
            return base + " " + edition[2].title()
        title = index.match(raw, confidence, platform)
        if not title and platform and corroborated:
            title = index.corroborated(raw)
        return title

    def correct(self, candidate):
        platform = candidate["platformHint"]
        index = self._index(platform)
        if index is None:
            return candidate
        original = candidate["text"]
        title = index.match(original, candidate["conf"], platform)
        if not title or title == original:
            return candidate
        return dict(candidate, originalText=original, text=title)


@lru_cache(maxsize=1)
def local():
    # Only public catalogue data is cached. No requests or OCR readings survive.
    with gzip.open(SNAPSHOT, "rt", encoding="utf-8") as source:
        rows = (line.rstrip("\n").split("\t") for line in source)
        return Catalog((title, platforms.split(",")) for title, platforms in rows)
