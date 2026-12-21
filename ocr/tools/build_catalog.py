"""Refresh the local CC0 title index. Run manually, outside the OCR service."""
import argparse
import gzip
import http.client
import json
import re
import time
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
from collections import defaultdict
from pathlib import Path

# Wikidata items for the console labels from frontend/src/platformList.ts.
GROUPS = [
    {"Q10683": "PS3", "Q48263": "Xbox 360", "Q13361286": "Xbox One", "Q98973368": "Xbox Series X|S", "Q132020": "Xbox"},
    {"Q10677": "PS1", "Q10680": "PS2", "Q170325": "PSP", "Q188808": "PS Vita"},
    {"Q5014725": "PS4", "Q63184502": "PS5"},
    {"Q172742": "NES", "Q183259": "SNES", "Q184839": "Nintendo 64", "Q182172": "GameCube", "Q8079": "Wii", "Q56942": "Wii U"},
    {"Q186437": "Game Boy", "Q203992": "Game Boy Color", "Q188642": "Game Boy Advance", "Q170323": "Nintendo DS", "Q203597": "Nintendo 3DS"},
    {"Q209868": "Master System", "Q10676": "Mega Drive", "Q1047516": "Mega-CD", "Q1063978": "32X", "Q200912": "Saturn", "Q184198": "Dreamcast", "Q751719": "Game Gear"},
    {"Q19610114": "Switch", "Q122761124": "Switch 2"},
]
OUTPUT = Path(__file__).resolve().parents[1] / "catalog" / "titles.tsv.gz"


def fetch(systems):
    ids = " ".join("wd:" + qid for qid in systems)
    query = (
        'SELECT ?system ?game ?title WHERE { hint:Query hint:optimizer "None" . '
        f"VALUES ?system {{ {ids} }} "
        "?game wdt:P400 ?system; wdt:P31 wd:Q7889; rdfs:label ?title. "
        'FILTER (lang(?title) IN ("en","fr","mul")) }'
    )
    url = "https://query.wikidata.org/sparql?format=json&query=" + urllib.parse.quote(query)
    req = urllib.request.Request(url, headers={"User-Agent": "GamesCollectionOCR/1.0 (Wikidata title index)"})
    for attempt in range(3):
        try:
            with urllib.request.urlopen(req, timeout=100) as response:
                return json.load(response)["results"]["bindings"]
        except urllib.error.HTTPError as error:
            if attempt == 2 or error.code not in (429, 502, 503, 504):
                raise
            delay = error.headers.get("Retry-After", "120")
            time.sleep(int(delay) if delay.isdigit() else 120)
        except (http.client.IncompleteRead, TimeoutError, json.JSONDecodeError):
            if attempt == 2:
                raise
            time.sleep(20)


def build(cache=None):
    titles = defaultdict(set)
    games = set()
    for i, platforms in enumerate(GROUPS):
        if cache:
            with (cache / f"games-{i}.json").open(encoding="utf-8-sig") as source:
                rows = json.load(source)["results"]["bindings"]
        else:
            if i:
                time.sleep(2)
            rows = fetch(platforms)
        seen = set()
        for row in rows:
            system = row["system"]["value"].rsplit("/", 1)[-1]
            game = row["game"]["value"].rsplit("/", 1)[-1]
            title = " ".join(unicodedata.normalize("NFC", row["title"]["value"]).split())
            if not re.fullmatch(r"Q\d+", game) or row["title"]["xml:lang"] not in ("en", "fr", "mul"):
                raise ValueError(f"Unexpected Wikidata row in batch {i}")
            if not 4 <= len(title) <= 200 or not re.search("[A-Za-z]", title):
                continue
            titles[title].add(platforms[system])
            games.add(game)
            seen.add(system)
        if seen != platforms.keys():
            raise ValueError(f"Missing consoles in batch {i}: {platforms.keys() - seen}")
    # Stable, UTF-8 TSV. No metadata or artwork needed for spelling correction.
    text = "".join(title + "\t" + ",".join(sorted(names)) + "\n" for title, names in sorted(titles.items()))
    return text.encode("utf-8"), len(titles), len(games)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache", type=Path, help="Read games-0.json, etc. instead of fetching")
    parser.add_argument("--output", type=Path, default=OUTPUT)
    args = parser.parse_args()
    data, labels, games = build(args.cache)
    args.output.parent.mkdir(exist_ok=True, parents=True)
    args.output.write_bytes(gzip.compress(data, compresslevel=9, mtime=0))
    print(f"{labels} title labels from {games} Wikidata items")
