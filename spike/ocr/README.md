# OCR spike (ROM-69) - throwaway

Measurement code for ADR-15 / ROM-68. Not used by the app and not built by CI. Report: `docs/spikes/ROM-68-ocr-spike.md`.

- `manifest.json`: 10 Wikimedia Commons photos (source, licence, hand-labelled ground truth). `manifest-extra.json` adds two derived close-range crops.
- `download.py`: fetches the photos listed in a manifest (photos are never committed).
- `spike.py`: the pipeline for both engines (`rapid`, `tess`) and the scoring. `summarize.py`: tables against the go criteria.
- `Dockerfile.rapid`, `Dockerfile.tess`: spike images (Python 3.12 slim). Everything runs in containers.
- `results/`: raw JSON of the runs quoted in the report (they contain the detected text per photo, no images).

Run commands are at the end of the report. The ground truth was labelled from full-resolution images by an agent and should be spot-checked by a person.

## Production pipeline regression

`bench_spines.py` runs the production OCR pipeline in the image under test. It uses the six photographs in `manifest.json` with at least one annotated spine. All measurements use the same local JPEGs, one CPU, a 4 GiB memory ceiling and no external network. The original, P0 and P1 images returned up to 60 candidates per photo. P2 returns up to 120 and the script also scores the first 60 to isolate the effect of this limit.

From the repository root, set `PHOTOS` to an absolute directory containing the public test files. The existing `download.py` can populate it. Run the same command with each image.

```sh
docker build -t games-collection-ocr:bench ocr
docker run --rm --network none --read-only --cap-drop ALL --security-opt no-new-privileges \
  --cpus=1 --memory=4g -e OMP_NUM_THREADS=1 -e PYTHONPATH=/srv \
  -v "$PWD/spike/ocr:/spike:ro" -v "$PHOTOS:/bench:ro" \
  games-collection-ocr:bench python -B /spike/bench_spines.py /bench --details
```

### Results on 21 December 2026

The baseline uses the OCR code at `787287a`. The P0 changes run on the same development PC. Times include image decoding and OCR after the models load.

| Photo | Labels | Matched before | Matched after | Exact before | Exact after | Seconds before | Seconds after |
|---|---:|---:|---:|---:|---:|---:|---:|
| x360-spines | 8 | 4 | 5 | 2 | 3 | 3.575 | 3.702 |
| fifa-spines | 1 | 0 | 1 | 0 | 1 | 2.839 | 2.918 |
| ffxiii-spines | 1 | 1 | 1 | 1 | 1 | 2.208 | 2.279 |
| madden-mixed | 1 | 1 | 1 | 1 | 1 | 2.900 | 2.815 |
| ps3-shelf | 72 | 31 | 38 | 17 | 22 | 5.822 | 5.772 |
| nhl-mixed | 4 | 3 | 4 | 3 | 4 | 2.362 | 2.258 |
| **Total** | **87** | **40** | **50** | **24** | **32** | **19.706** | **19.744** |

- A match requires a RapidFuzz ratio of at least 80 after lowercasing, replacing ampersands with "and" and removing spaces and punctuation. The sequences of decimal numbers must match. Exact means the normalized strings are identical. Roman numerals contribute to text similarity.
- Each label counts once. On multi-title photos, the candidate centre must fall on that case. The regions in the script refer to the resized photos in manifest order. The three single-title photos contain repeated copies.
- Peak cgroup memory rose from 651 to 665 MiB. The raw OCR candidate count went from 93 to 115 because separate physical copies survive the spatial filter. The backend consolidates identical readings and confident same-platform matches.
- This is a regression set used during development. The PS3 shelf accounts for 72 of 87 labels. Some labels are incomplete. One timing run per image gives only an indication of cost. The benchmark measures text recovery only. RAWG ranking is covered separately in `backend/test/import.test.ts` with simulated search results.

### Automatic spine detection and rereading (P1)

The local Docker images for P0 and P1 each ran twice on the same six JPEGs with the settings above. The times below are means of the two runs in seconds, including decoding. Each version returned the same match and exact counts on both runs.

| Photo | Labels | Matched P0 → P1 | Exact P0 → P1 | Seconds P0 | Seconds P1 |
|---|---:|---:|---:|---:|---:|
| x360-spines | 8 | 5 → 7 | 3 → 6 | 3.641 | 5.104 |
| fifa-spines | 1 | 1 → 1 | 1 → 1 | 2.751 | 3.074 |
| ffxiii-spines | 1 | 1 → 1 | 1 → 1 | 2.225 | 2.591 |
| madden-mixed | 1 | 1 → 1 | 1 → 1 | 2.742 | 5.187 |
| ps3-shelf | 72 | 38 → 45 | 22 → 24 | 5.846 | 11.144 |
| nhl-mixed | 4 | 4 → 4 | 4 → 4 | 2.188 | 2.679 |
| **Total** | 87 | 50 → 59 | 32 → 37 | 19.392 | 29.777 |

The P1 readings retained all 50 P0 matches. The newly matched labels were FIFA 11, Halo 3: ODST, Street Fighter X Tekken, God of War: Origins Collection, Final Fantasy XIII-2, Marvel vs. Capcom 3, Rayman Origins, Metal Gear Solid HD Collection and Ridge Racer 7. The number of OCR candidates went from 115 to 114 across all photos. The two P0 runs peaked at 649 and 684 MiB. The two P1 runs peaked at 752 and 717 MiB.

The P1 limit of 60 candidates capped recall on the 72-label PS3 shelf. The images were used to tune the detector and do not estimate accuracy on unseen shelves. No live RAWG requests were made. The measurements are from the development PC. A slower host can stop starting new batches after 42 seconds and return fewer improved titles.

### P2 model comparison and 120 candidates

These runs use the same six files, label regions and score threshold as P1. Times include image decoding and retries on one CPU after model loading. The initial comparison kept the PP-OCRv4 detector and P1 grouping rules while varying only the output limit and the recognizer. Each comparison configuration ran once. The last row uses the final Docker image and reports the mean time and larger memory peak from two runs.

| Recognizer | Cap | Matches / 87 | Exact / 87 | Seconds | Peak MiB |
|---|---:|---:|---:|---:|---:|
| PP-OCRv4 (P1) | 60 | 59 | 37 | 29.617 | 712 |
| PP-OCRv4 | 120 | 60 | 37 | 29.694 | 719 |
| PP-OCRv5 English mobile | 120 | 58 | 40 | 28.079 | 705 |
| PP-OCRv5 Latin mobile | 120 | 57 | 36 | 28.239 | 713 |
| PP-OCRv6 Small | 120 | 62 | 45 | 38.115 | 726 |
| PP-OCRv6 Medium | 120 | 64 | 44 | 81.638 | 794 |
| **PP-OCRv6 Small with Tiny strip detection (P2)** | **120** | **64** | **45** | **30.808** | **774** |

P2 retains PP-OCRv4 detection on the overview and uses PP-OCRv6 Tiny on the rectified sheets. Two overlapping lines with conflicting numbers stay separate. Both P2 runs matched the same labels. The number of retries remains bounded at 60. The new limit of 120 applies to returned candidates, backend rows and frontend review.

| Photo | Matched P1 → P2 | Exact P1 → P2 | P2 matches in first 60 | P2 candidates | P2 mean seconds |
|---|---:|---:|---:|---:|---:|
| x360-spines | 7 → 7 | 6 → 5 | 7 | 8 | 5.186 |
| fifa-spines | 1 → 1 | 1 → 1 | 1 | 7 | 3.107 |
| ffxiii-spines | 1 → 1 | 1 → 1 | 1 | 12 | 3.871 |
| madden-mixed | 1 → 1 | 1 → 1 | 1 | 18 | 4.212 |
| ps3-shelf | 45 → 50 | 24 → 33 | 44 | 79 | 11.595 |
| nhl-mixed | 4 → 4 | 4 → 4 | 4 | 14 | 2.838 |
| **Total** | **59 → 64** | **37 → 45** | **58** | **138** | **30.808** |

Compared with P1, the additional matches are Vanquish, Cross Edge, Soulcalibur V, Madden NFL 09, Catherine and Grid. Ridge Racer 7 lost its episode number. Six P2 matches on the PS3 shelf rank beyond the first 60 entries. The extra rows may also increase review time and RAWG requests. The existing 45-second search budget and three-worker limit still apply.

The [RapidAI catalogue](https://github.com/RapidAI/RapidOCR/blob/main/python/rapidocr/default_models.yaml) lists model files and hashes. Both selected files are pinned in `ocr/Dockerfile`. To test the bundled models with the new grouping rules, add `-e OCR_REC_MODEL= -e OCR_STRIP_DET_MODEL=` before the image name in the command above. To compare a different compatible recognizer, mount its directory read-only and set `OCR_REC_MODEL` to its path inside the container. `--details` lists matching manifest labels to make regressions visible.

### P3 local catalogue

The [offline title snapshot](../../ocr/catalog/README.md) contains 31,089 distinct labels from 28,354 Wikidata items across 31 consoles. The import script uses platform identifiers and public labels only. The test manifest and photo readings are never used to build the catalogue.

The P2 image was run again on the same local JPEGs. Three runs of the P3 runtime image returned the same match and exact counts. The first two runs also verified all 138 candidate boxes, original texts and confidence values against P2. The benchmark now scores each result both before and after the catalogue step, using `originalText` when present. Run it with `--details` to see gains and losses.

| Photo | Matched P2 → P3 | Exact P2 → P3 | Candidates | Mean P3 seconds |
|---|---:|---:|---:|---:|
| x360-spines | 7 → 8 | 5 → 7 | 8 | 5.185 |
| fifa-spines | 1 → 1 | 1 → 1 | 7 | 3.147 |
| ffxiii-spines | 1 → 1 | 1 → 1 | 12 | 3.755 |
| madden-mixed | 1 → 1 | 1 → 1 | 18 | 4.109 |
| ps3-shelf | 50 → 53 | 33 → 42 | 79 | 10.739 |
| nhl-mixed | 4 → 4 | 4 → 4 | 14 | 2.525 |
| **Total** | **64 → 68** | **45 → 56** | **138** | **29.461** |

P3 recovered Kinect Adventures!, The Elder Scrolls V: Skyrim, Uncharted 2: Among Thieves and Uncharted 3: Drake's Deception. No previously matched or exact label was lost. Of 73 changed readings, 14 differed after benchmark normalization. The rest were formatting changes. The additional episodes are inferred from distinctive subtitles and require review in the app.

P2 took 30.908 seconds with a peak of 761 MiB. P3 took 30.277, 29.552, 28.554 seconds with peaks of 765, 791, 841 MiB. Differences of this size should not be read as a speedup. All runs used one CPU and a 4 GiB memory ceiling on the development PC.

These scores measure normalized text recovery, including proposed corrections that remain unchecked. RAWG was offline. The set is dominated by the PS3 shelf, and some labels omit subtitles that are printed on the case. An ambiguous fragment such as “Gran Turismo” cannot establish an episode number.

### P4 visual recognition

The [local spine index](../../ocr/catalog/README.md#visual-references) has 926 PS3 scans and 575 Xbox 360 scans. These come from a separate collection. No benchmark photos or annotations were used as references. The visual pass runs after P3 and compares logo keypoints and the edges of the printed artwork. It can return a title even if there is no OCR candidate for that case.

The P3 and P4 runtime images each ran twice on the same six JPEGs with one CPU, no external network, a 4 GiB ceiling and a 120-candidate limit per photo. Both runs for each version agreed on all matched and exact labels. Times are means in seconds for the production pipeline, including image decoding. The visual pass left the OCR lines unchanged.

| Photo | Labels | Matched P3 → P4 | Exact P3 → P4 | Visual suggestions | P3 seconds | P4 seconds |
|---|---:|---:|---:|---:|---:|---:|
| x360-spines | 8 | 8 → 8 | 7 → 8 | 1 | 5.086 | 7.155 |
| fifa-spines | 1 | 1 → 1 | 1 → 1 | 0 | 3.004 | 4.794 |
| ffxiii-spines | 1 | 1 → 1 | 1 → 1 | 0 | 3.743 | 4.982 |
| madden-mixed | 1 | 1 → 1 | 1 → 1 | 0 | 4.102 | 5.631 |
| ps3-shelf | 72 | 53 → 61 | 42 → 55 | 15 | 11.036 | 12.499 |
| nhl-mixed | 4 | 4 → 4 | 4 → 4 | 0 | 2.626 | 3.771 |
| **Total** | **87** | **68 → 76** | **56 → 70** | **16** | **29.595** | **38.831** |

P4 recovered God of War III, Midnight Club: Los Angeles, Dead Space 2, Gran Turismo 5, Virtua Fighter 5, Burnout Paradise, Tekken 6 and Ridge Racer 7. No matched or exact label was lost. Virtua Fighter 5 was detected from the artwork alone. The 15 other suggestions replaced incomplete or noisy OCR readings, bringing the overall candidate count from 138 to 139. P3 peaked at 813 and 769 MiB. P4 peaked at 852 and 856 MiB.

Of the 16 visual suggestions, 14 match their annotated title exactly after normalization. The full title of Metal Gear Solid 4 includes the subtitle Guns of the Patriots and falls below the threshold for the abbreviated label. Sonic's Ultimate Genesis Collection is visible on the bottom middle case but has no annotation. Neither counts as a gain. The similarly styled Mass Effect 2 and 3 references remain too close to pick an episode. Manual review remains necessary.

To repeat the comparison with one image build, run the command above with `-e OCR_VISUAL=0` before the image name and save its `--details` output to `$PHOTOS/p3.jsonl`. Run again with visual recognition enabled and append `--baseline /bench/p3.jsonl` after `--details`. The output lists matched and exact gains and losses against that run. It excludes purely visual additions when computing scores for the original OCR.

A separate check of the comparison script reproduced all eight gains, 70 exact labels and no losses. This third run took 37.603 seconds and recorded the highest cgroup peak of the checks at 887 MiB.

The benchmark measures suggestions before RAWG. It does not measure precision on unseen shelves. Thresholds were developed on this set and all eight gains come from one PS3 shelf. The single-photo HTTP check against P4 returned 80 candidates, 61 matches and 55 exact titles on that shelf.

### P5 European editions and additional consoles

The [visual index](../../ocr/catalog/README.md#visual-references) grew from 1,501 to 12,359 spine scans, including 7,639 European scans, 333 specifically tagged France. It covers 31 consoles. A strict distance screen samples up to 16 points across the contrast range of each additional scan. The base catalogue keeps its exhaustive search. All proposed titles compete in the same image coordinates. Established catalogue titles are protected from sequel guesses.

We ran the P4 and P5 runtime images on identical files with one CPU, no external network, a 4 GiB cgroup limit and 120 candidates per photo. The numbers below are one timed run per image build and set, including decoding. Each set started in a fresh container. [P4 results](results/spines-p4.jsonl) and [P5 results](results/spines-p5.jsonl) include SHA-256 digests, individual scores, suggested titles and memory peaks.

| Set | Labels | Matched P4 → P5 | Exact P4 → P5 | P4 seconds | P5 seconds | Peak MiB P4 → P5 |
|---|---:|---:|---:|---:|---:|---:|
| Original six | 87 | 76 → 76 | 70 → 70 | 40.508 | 43.436 | 848 → 964 |
| European development set, six photos | 132 | 79 → 82 | 72 → 77 | 38.797 | 44.122 | 855 → 991 |
| GameCube holdout, three photos | 42 | 33 → 33 | 26 → 27 | 13.447 | 17.703 | 487 → 515 |
| **Nine new photos** | **174** | **112 → 115** | **98 → 104** | **52.244** | **61.825** | **855 → 991** |
| **All 15 photos** | **261** | **188 → 191** | **168 → 174** | **92.752** | **105.261** | **855 → 991** |

| Photo | Labels | Matched P4 → P5 | Exact P4 → P5 | P4 seconds | P5 seconds |
|---|---:|---:|---:|---:|---:|
| x360-spines | 8 | 8 → 8 | 8 → 8 | 7.039 | 8.513 |
| fifa-spines | 1 | 1 → 1 | 1 → 1 | 4.755 | 5.677 |
| ffxiii-spines | 1 | 1 → 1 | 1 → 1 | 5.187 | 5.595 |
| madden-mixed | 1 | 1 → 1 | 1 → 1 | 5.712 | 6.144 |
| ps3-shelf | 72 | 61 → 61 | 55 → 55 | 13.285 | 13.389 |
| nhl-mixed | 4 | 4 → 4 | 4 → 4 | 4.530 | 4.118 |
| gamecube-italy | 14 | 11 → 11 | 11 → 11 | 4.403 | 5.927 |
| gamecube-uk | 24 | 20 → 22 | 18 → 21 | 8.916 | 9.340 |
| wii-uk | 25 | 21 → 21 | 18 → 19 | 8.677 | 8.345 |
| megadrive-york | 36 | 3 → 3 | 2 → 2 | 6.443 | 7.305 |
| ds-uk | 9 | 3 → 4 | 3 → 4 | 4.578 | 6.287 |
| wii-uk-tower | 24 | 21 → 21 | 20 → 20 | 5.780 | 6.918 |
| gamecube-bond | 4 | 2 → 1 | 0 → 0 | 3.012 | 4.245 |
| gamecube-pal | 22 | 18 → 19 | 15 → 16 | 5.519 | 7.035 |
| gamecube-mixed | 16 | 13 → 13 | 11 → 11 | 4.916 | 6.423 |

The six new development photos were annotated before comparison. The first implementation returned 78/132 and lost two previously correct GameCube readings. We used these six photos to improve screening, preserve confirmed titles and resolve conflicting references. The final version gained Pikmin, Star Wars Rogue Squadron III: Rebel Strike and LEGO Batman 2: DC Super Heroes. The [Nintendo Life GameCube shelf](https://www.nintendolife.com/features/poll-budget-line-box-art-is-it-fine-or-a-sin-against-all-that-is-good-and-pure) and [Doncaster handheld stack](https://dac-ltd.com/auction/264-another-great-auction/lot-332-a-collection-6/) account for all three gains. The original 87 labels retained all their matches.

The [York shop photo](https://www.timeextension.com/features/retail-therapy-sore-thumb-retro-games-york-united-kingdom) contains more cases than the candidate cap. Both images analysed the full photograph and scored just 3/36 on the annotated tier. Both returned fewer than 120 candidates. Small print, glare and stickers remain difficult. Two new visual suggestions outside that tier, PGA Tour Golf and NBA Live '95, are excluded from the gains. The five other development photos went from 76/96 to 79/96.

The last three GameCube photos were withheld during tuning. On these, LEGO Star Wars II: The Original Trilogy became an exact match, while From Russia with Love no longer passed the strict digit check because the catalogue adds 007 to the title. No labels or thresholds were changed to compensate. The net gain in matches on these three photos is zero. This narrow sample does not establish accuracy on unseen consoles or French editions. These scores cover title suggestions before RAWG, including unchecked suggestions. They do not measure platform accuracy or false positives across unlabelled cases.

A second P5 run using the saved P4 baseline reproduced every per-case score and every visual suggestion across all 15 photos. It peaked at 993 MiB. An offline HTTP smoke test on the UK GameCube and handheld stacks also reproduced both scores and peaked at 1,000 MiB.

#### Reproduce P5

The [European manifest](manifest-pal.json) and [holdout manifest](manifest-holdout.json) identify the source pages, URLs, per-case regions and file digests. The files are independent of the LaunchBox reference scans. No photos are redistributed. External links can expire, and the script rejects a changed file. Pass a directory containing the original JPEGs and the nine new photos via `PHOTOS`.

```sh
python spike/ocr/download.py spike/ocr/manifest-pal.json "$PHOTOS"
python spike/ocr/download.py spike/ocr/manifest-holdout.json "$PHOTOS"
docker build -t games-collection-ocr:bench ocr
for manifest in manifest.json manifest-pal.json manifest-holdout.json; do
  docker run --rm --network none --read-only --cap-drop ALL --security-opt no-new-privileges \
    --cpus=1 --memory=4g -e OMP_NUM_THREADS=1 -e PYTHONPATH=/srv \
    -v "$PWD/spike/ocr:/spike:ro" -v "$PHOTOS:/bench:ro" \
    games-collection-ocr:bench python -B /spike/bench_spines.py /bench \
      --manifest "/spike/$manifest" --baseline /spike/results/spines-p4.jsonl --details
done
```

### Backend replay (P0)

The six sets of OCR readings were replayed through the import route with a simulated metadata provider. Ten distinct queries received a wrong match first and the intended game second. The other queries received empty results. The intended titles were Dark Souls, Need for Speed Undercover, Killzone 2 and 3, Resistance 2 and 3, and NHL 16 through 19. The backend returned 91 review rows and preselected each of those ten games once. The second NHL 18 reading lacked a platform and stayed unticked. This exercise checks the ordering and duplicate rules only. No live RAWG key was available for the run.
