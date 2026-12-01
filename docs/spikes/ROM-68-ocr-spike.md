# ROM-69 / ROM-68 S1: OCR spike on photos of game boxes

Measurement for ADR-15 (add games from a photo). No change to `backend/`, `frontend/`, compose files or the app API. Code, manifest and raw results are in `spike/ocr/` (throwaway, kept for reference).

## Verdict

**No-go on the ADR-15 criteria as written.** On this test set RapidOCR clearly beats Tesseract, but:

- **Fronts miss the 70 % criterion by a wide margin** (11-12 % with the ADR settings, 26 % at best with tiling, against 70 %).
- **Noise misses the "at most 1 wrong per 3 correct" criterion in every configuration** (best 0.5-0.8 wrong per correct).
- **Spines can reach the 50 % criterion**, but only after changing two ADR-15 design choices (see "Recommendation").
- Cost criteria (RAM, time, image size) are met, with caveats on arm64 (below).

Two things are **not measured** and could change the picture: (1) the end-to-end RAWG match (no `RAWG_API_KEY` in my environment, so I used a fuzzy-match proxy, see "Method"); (2) photos taken by the board at home, which are probably easier than my shop and museum photos.

## Method

**Test set: 10 freely licensed photos** from Wikimedia Commons, listed with URL, licence and ground truth in `spike/ocr/manifest.json` (photos are not committed; `spike/ocr/download.py` fetches them). 153 labelled games: 66 fronts, 87 spines.

| Kind | Photos |
|---|---|
| Fronts only (3) | `ps4-shelf` (34 fronts behind glass, price stickers), `switch-shop` (21, shrink-wrapped, glare), `famicom-stack` (4, Japanese boxes) |
| Spines only (4) | `x360-spines` (8, CJK editions), `fifa-spines` (1, vertical text), `ffxiii-spines` (1), `ps3-shelf` (72, logo fonts) |
| Mixed (3) | `madden-mixed` (1 game, 2 platforms), `nes-mixed` (6, upside-down text, loose cartridges), `nhl-mixed` (1 front + 4 spines) |

**Ground truth** was labelled by me by looking at the full-resolution images: only titles a human can read are listed, so the lists are not exhaustive on the busy shelves (`complete: false` in the manifest). A person should spot-check them.

**Pipeline** (`spike/ocr/spike.py`, Python in Docker, nothing on the host): EXIF orientation, long side at most 2048 px, text detection, tall boxes read rotated 90° both ways (best kept), lines grouped into title candidates, noise dropped (ratings, publishers, region codes, platform words, non-Latin script), platform hint from the nearest platform word. RapidOCR 1.4.4 (PP-OCR mobile models on ONNX Runtime) and Tesseract 5 (`tesseract-ocr` + `eng`/`fra`, `--psm 11`, run on 0°/90°/270° because Tesseract has no detector).

**Metric.** `RAWG_API_KEY` is not in my environment, so the RAWG step was **not** run (`--rawg` is implemented but untested). Candidates are matched to the ground truth by fuzzy string match instead, in two variants that bracket the real result:

- **strict**: whole-candidate similarity ≥ 80 % to the title (space-insensitive). A lower bound: RAWG search is more forgiving of partial titles.
- **lenient**: also accepts a fragment of the title (≥ 50 % of it, candidate at most 1.5× the title length). An upper bound: a fragment such as "RESISTANCE" does not tell RAWG which game.

"Wrong per correct" = candidates matching no labelled game / candidates matching one. It is inflated on busy shelves where I did not label every game, so I also give it on the 4 fully labelled photos.

**Caveat:** the grouping rules and noise list were tuned while looking at output from this same set, so the numbers are optimistic. Differences of a few points between configurations mean nothing; 10 photos is small.

## Results against the ADR-15 go criteria

Recall = labelled games for which a candidate matched, over all labelled games (per game, not per photo). Best RapidOCR settings are "no stacking" (each detected line is its own candidate, see below).

| Criterion (ADR-15) | RapidOCR, ADR settings (cap 20, stacked lines merged) | RapidOCR, no stacking, cap 20 | RapidOCR, no stacking, cap 200 | RapidOCR, no stacking, 2×2 tiles, cap 60 | Tesseract, ADR settings | Met? |
|---|---|---|---|---|---|---|
| Recall fronts, need ≥ 70 % (strict / lenient) | 8 % / 15 % (5/66) | 11 % / 18 % | 12 % / 20 % | 26 % / 39 % | 0 % / 0 % | **No** |
| Recall spines, need ≥ 50 % (strict / lenient) | 18 % / 21 % (16/87) | 33 % / 37 % | 69 % / 75 % | 63 % / 75 % | 20 % / 24 % | Only with cap ≥ 60 |
| Noise, need ≤ 0.33 wrong per correct (strict / lenient), all photos | 4.1 / 2.4 | 1.7 / 1.2 | 1.5 / 1.1 | 2.3 / 1.6 | 3.3 / 2.3 | **No** |
| Noise on the 4 fully labelled photos | 1.2 / 0.8 | 0.8 / 0.5 | 0.8 / 0.5 | 1.3 / 0.6 | 2.5 / 1.8 | **No** |
| Platform hint correct when the candidate is right | 20/36 | 47/63 | 87/106 | 79/121 | 11/23 | no target in ADR |
| Peak RAM ≤ 1 GB | 670 MB (cgroup `memory.peak`, container limited to 1 GB, no OOM) | 694 MB | 690 MB | 190 MB | **Yes** |
| 12 MP photo ≤ 20 s on dev host | 1.1-2.5 s (pinned to 4 cores) | same | 0.8-1.8 s (4 threads) | 2.7-6.5 s (4 threads) | 1.9-4.2 s | **Yes** |
| NAS estimate ≤ 20 s (J4125 / RTD1619B) | 4-9 s / 8-18 s | same | same | 10-23 s / 19-47 s (fails) | 7-15 s / 14-30 s | OK, but RTD1619B is an assumption |
| arm64 image builds | Yes (build OK; **runtime not verified**, see "Cost") | | | | Yes, runs under qemu | Partly |

Per-photo detail for the "no stacking, cap 200" run (strict): `ps4-shelf` 2/34, `switch-shop` 0/21, `famicom-stack` 3/4, `x360-spines` 6/8, `fifa-spines` 1/1, `ffxiii-spines` 1/1, `madden-mixed` 1/1, `nes-mixed` 2/6, `ps3-shelf` 47/72, `nhl-mixed` 5/5. The spine figure is dominated by one photo (`ps3-shelf`, 72 of 87 spines); averaged per photo the spine recall is 90 %, but that includes three single-game photos. Fronts: the two realistic shelf photos give 2/34 and 0/21; 2×2 tiling lifts them to 9/34 and 1/21.

**Close-range test (not part of the criteria).** To check whether "the user zooms in" would rescue fronts, I cropped the same two shelf photos at full resolution to ~15-19 boxes each (`manifest-extra.json`). RapidOCR found 4/19 (PS4) and 0/15 (Switch) strict, 6/19 and 3/15 lenient. Resolution alone is not the problem: glare through glass, shrink-wrap and stylised logos are.

## Failure examples

1. **`ps4-shelf` (fronts, 2/34 found).** At 2048 px each cover is about 75 px wide, so title text is ~6 px high. What gets read is signage and accessories: `PLAY HAS NO LIMITS`, `LVL50 AVEC FIL`, `WIRELESS`, `ZERO HOUR`. The 4 titles that do come out are the ones with large, plain type (`SPIDER-MAN`, `WATCHDOGS`, `FORTNITE`, `FIFA22`).
2. **`switch-shop` (fronts, 0/21).** Shrink-wrap glare and stylised logos: `PoKeNe OLET` for *Pokémon Violet*, `FIREEMBLE TRREE HOU` for *Fire Emblem: Three Houses*, `EIMLFANAST`. Only *Sniper Elite V2 Remastered* matches. A full-resolution crop does not fix it (0/15).
3. **`x360-spines`, ADR grouping.** The grouping rule merges neighbouring spines: `DANCE CENTRAL FIFA1 FuTAR HeRO WORLD TOUR` is one candidate for three games, and RAWG cannot resolve that. Not merging stacked lines raises this photo from 3/8 to 6/8. Remaining misses: *Kinect Adventures!* (my noise list wrongly drops "kinect") and *FIFA 11* (the "11" is a separate box).
4. **`madden-mixed`.** The NFL shield sits between "MADDEN" and "11", so one game produces four candidates (`MADDEN NFL11`, `MADDENNE`, `MADDEN11`, `NFL11`) plus junk (`FLPLAYERS`, `VXEOK`, `EVERYON`). Text-only deduplication cannot merge them.
5. **`nes-mixed`.** Rotated and upside-down text in clear cases among other products: 2/6 found (*Dragon Warrior IV*, *Wheel of Fortune*); `RetroDuo`, `RETRON`, `retro-bit.` (other brands) become wrong candidates. PP-OCR also drops spaces in tight capitals (`WHEELOFFORTUNE`, `DRAGON WARRIORIV`).
6. **Tesseract everywhere on fronts and logos:** 0 of 66 fronts. Even on `ps3-shelf` it finds 15 of 72 against 47 for RapidOCR, because it has no real text detector and handles decorative fonts badly.

## Cost

| | RapidOCR | Tesseract |
|---|---|---|
| Image, amd64 / arm64, **pull size** (compressed) | 185 / 156 MB | 177 / 152 MB |
| Image, amd64 / arm64, unpacked on disk | 519 / 439 MB | 502 / 439 MB |
| Peak RAM, whole run of 10 photos (cgroup, `docker stats` peak 597 MB) | 665-672 MB | 186-196 MB |
| Time per 12 MP photo, dev host, 16 threads | median 1.6 s, max 3.2 s | median 2.6 s, max 4.3 s |
| Same, pinned to 4 cores (ONNX/OMP threads = 4) | median 1.5 s, max 2.5 s | median 2.5 s, max 4.2 s |
| Same, pinned to 2 cores | median 1.9 s, max 2.7 s | median 2.7 s, max 4.3 s |

The sizes are for the whole spike image, which includes OpenCV, NumPy, Pillow and RapidFuzz (about 250 MB); the Tesseract binary, libraries and `eng`+`fra` data add only about 22 MB over that, so a Tesseract-only image would be much smaller than shown, but it is not usable on fronts anyway. The image is 440-520 MB unpacked, at the top of ADR-15's 350-500 MB estimate. Timings cover detection, recognition and grouping, not JPEG decoding and resizing (a few hundred ms) and not RAWG.

**NAS estimate.** Dev host: AMD Ryzen 7 7700X (PassMark single-thread 4175). Celeron J4125: PassMark single-thread 1151 ([cpubenchmark.net](https://www.cpubenchmark.net/cpu.php?id=3667)), so about **3.6× slower per core**. Time barely changes between 2 and 16 threads (the pipeline is dominated by single-threaded work and many small model calls), so I scale by the single-thread ratio: RapidOCR on a J4125 is **about 4-9 s** for a 12 MP photo (1.1-2.5 s × 3.6), and about 10-23 s with 2×2 tiling, which would break the 20 s limit. For the **Realtek RTD1619B** (4× Cortex-A55) I found no benchmark; I assume a core about 2× slower than the J4125, which gives **about 8-18 s** (19-47 s tiled). This is an assumption, not a measurement, and the real figure could be worse.

**arm64.** Both images **build** for linux/arm64 with `docker buildx` (`rapidocr-onnxruntime`, `onnxruntime` and `opencv-python-headless` all publish aarch64 wheels). Tesseract ran under qemu with the same candidates as amd64. **RapidOCR could not be run under qemu on this host**: `import onnxruntime` hangs and a full run segfaults, which looks like an emulation problem but I could not confirm that without real arm64 hardware. So RapidOCR on arm64 is **unverified**; it needs a run on a real arm64 machine (a NAS, an arm64 CI runner or a Raspberry Pi) before any commitment.

## Recommendation

1. **Engine: RapidOCR, not Tesseract**, if the feature goes ahead in any form. It is 3× better on spines, finds some fronts where Tesseract finds none, and costs the same per photo; its price is ~700 MB RAM and a Python image of ~500 MB.
2. **Do not build "fronts and spines, several games per photo" as specified.** Fronts at shelf distance are out of reach for this class of OCR (26 % at best, and tiling is too slow for a NAS). Noise would also stay at 0.5-1.5 wrong rows per correct one.
3. **If the board wants something, the supportable scope is "photo of a shelf of spines, results are suggestions".** Settings that worked best here, and that differ from ADR-15:
   - RapidOCR, long side 2048, rotate tall boxes both ways (as in the ADR);
   - **do not merge stacked lines into one candidate** (it fuses neighbouring spines); merge only side-by-side fragments on the same line;
   - **raise the candidate cap from 20 to about 60**: a 70-spine shelf cannot be recovered with a cap of 20 (33 % → 69 % on this set);
   - the user ticks the rows to add; low-confidence rows (RAWG top result far from the text, or no result) unticked by default. This is what makes 1-1.5 wrong rows per correct one acceptable, but it **does not meet the ADR noise criterion**: the board should either accept that or tighten the filter after the RAWG run.
4. **Other options, in order of how much I would trust them:** (a) **do not build the feature** and keep the Add dialog with RAWG search; (b) one game per photo (a box held up to the camera): not measured, I have no such photos in the set; (c) the user crops one box per game in the browser: the close-range test (0-4 of 15-19) suggests cropping alone does not help on shrink-wrapped or glass-covered fronts.
5. **Before the board decides, three cheap checks would remove most of the uncertainty:**
   - 5-10 of the board's own photos of its real shelf (attach to ROM-69; adding them to the manifest is enough to re-run everything);
   - a `RAWG_API_KEY` in the run environment to replace the strict/lenient bracket with the real top-3 result (`spike.py ... --rawg`);
   - a RapidOCR run on real arm64 hardware.

## Reproduce

```bash
cd spike/ocr
python3 -I download.py manifest.json /tmp/photos          # slow on purpose: Commons returns 429 to anonymous clients
docker build -t ocrspike-rapid -f Dockerfile.rapid . && docker build -t ocrspike-tess -f Dockerfile.tess .
docker run --rm -e OCR_THREADS=4 -e STACK_GAP=0 -v "$PWD":/spike:ro -v /tmp/photos:/p:ro -v /tmp/out:/o \
  --entrypoint python ocrspike-rapid /spike/spike.py rapid /p /spike/manifest.json /o/run.json --limit=60
python3 summarize.py manifest.json /tmp/out/run.json
```

Options: `--limit=N` candidate cap, `--tiles=N` N×N tiling, `--rawg` (needs `RAWG_API_KEY` in the environment, never written anywhere), `STACK_GAP` (0 = no stacking, 0.6 = the ADR-style grouping used in the baseline), `OCR_THREADS`. Raw results of the runs quoted above are in `spike/ocr/results/`.
