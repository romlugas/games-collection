# ocr: spine-photo analysis service

Stateless HTTP service for the "add games from a photo" feature (ADR-15, ROM-68). The app sends it a photo of a shelf of game **spines**; it answers with the text lines it read and a list of title **candidates**. The app (not this service) matches the candidates against RAWG, and the user ticks or corrects every row. Results are suggestions, not facts.

- [RapidOCR](https://github.com/RapidAI/RapidOCR) 1.4.4 runs the ONNX models. The image uses the bundled PP-OCRv4 detector for the overview, PP-OCRv6 Tiny for rectified sheets and PP-OCRv6 Small for text recognition on both. Docker downloads the two additional files at build time and checks their SHA-256 digests against the [RapidAI catalogue](https://github.com/RapidAI/RapidOCR/blob/main/python/rapidocr/default_models.yaml). Inference runs offline.
- Python 3.12, standard-library HTTP server, no secrets, no volume, no database.
- Multi-arch: linux/amd64 (the NAS) and linux/arm64 (dev machines).

## Privacy

The image is processed **in memory only**: it is never written to disk and never logged. No bytes are logged and detected text is never logged (the code has no log line for it). Request logs hold the method and path only. The container runs with a **read-only root filesystem** and nothing in `/tmp` is used (a `tmpfs` there is harmless). It runs as uid 10001 and needs no capabilities and no network except the one from the app.

## API

### `POST /analyze`
Body: the raw image bytes (JPEG, PNG or WebP, not multipart). `Content-Length` is required.

```json
{
  "image": { "width": 2048, "height": 1536 },
  "lines": [
    { "text": "THE LAST OF US", "confidence": 0.97, "box": [120, 40, 980, 110], "angle": 0 }
  ],
  "candidates": [
    { "text": "THE LAST OF US", "confidence": 0.97, "box": [120, 40, 980, 110], "platformHint": "PS4" }
  ]
}
```

- `box` is `[x0, y0, x1, y1]` in pixels of the analysed image (`image` gives its size: EXIF orientation applied, long side at most 2048).
- `lines` includes the overview readings and the lines from accepted retries. `angle` is `0` (horizontal), `90` (vertical, reads top to bottom) or `-90` (vertical, reads bottom to top).
- If a local title replaces an OCR reading, `text` contains the suggested spelling and `originalText` preserves the earlier reading. A spelling correction keeps the OCR box and confidence. A successful title-area retry can update both from the new evidence. The title-area pass leaves `lines` unchanged.
- `visualMatch: true` identifies a suggestion made from the printed artwork. When `originalText` is absent, OCR found no candidate there. In that case the box comes from the projected reference. The console hint stays empty unless OCR also identified that platform in the photo. The visual `confidence` score measures similarity and is not calibrated as a probability. The review screen leaves these suggestions unchecked even with an exact RAWG result.
- `candidates` are the likely titles, **at most 120**, ranked by confidence, size and agreement between passes. `platformHint` is a label from the fixed platform list of ADR-12 (`PS4`, `Switch`, `Wii U`, `Game Boy Advance`, ...) or `null`. Xbox and Sega consoles give a hint too (ADR-21). For Sega only unambiguous words count (`Mega Drive`, `Sega Genesis`, `Master System`, `Mega-CD`/`Sega CD`, `32X`, `Sega Saturn`, `Dreamcast`, `Game Gear`); bare "Genesis" and "Saturn" are title words. PC is recognised as "not a title" but gives no hint, because it is not in that list.

Errors are JSON `{ "error": "..." }`:

| Status | When |
|---|---|
| 400 | empty or incomplete body |
| 411 | no `Content-Length` (chunked uploads are not accepted) |
| 413 | body larger than **15 MiB**, or more than 120 million decoded pixels. The body of an oversized request is not read |
| 415 | not a readable JPEG, PNG or WebP |
| 429 | another analysis is running (one at a time). `Retry-After: 10` |
| 500 | analysis failed (no details in the response) |

### `GET /health`
`200 {"status":"ok","busy":false}`. `busy` is true while an analysis runs. The image has a Docker `HEALTHCHECK` on it.

## Pipeline

1. Decode in memory, apply EXIF orientation and retain the original pixels for crops. Downscale the overview to at most **2048 px** on its long side.
2. RapidOCR text detection on the whole photo. Tall boxes are read rotated 90 degrees both ways and the more confident reading is kept.
3. Filter ratings, standalone logos, serial numbers and low-confidence readings. Keep short numbers, Roman numerals and edition markers for nearby titles. Normalize likely OCR substitutions in four-digit years.
4. Merge fragments along the reading axis. A touching, centered second line with a different width can supply a subtitle. Repeated titles and lines with a visible gap stay separate.
5. Estimate the platform from the nearest platform word. Detect stacks of parallel case edges in either orientation and interpolate short gaps between regular edges.
6. Rectify up to 60 cases selected from the seams. The [local YOLO detector](models/README.md) then proposes individual oriented cases at multiple scales. Fit predictions to matching seams first, discard repeated crops and allow smaller stacks that the first pass skipped. Both passes share a ceiling of 120 crops, in batches of 12. Read each batch together and group words separately within each strip. Start no new batch after 42 seconds from the start of analysis. A running batch may finish later. Ambiguous geometry, a failed batch or the time budget leave earlier results available.
7. Compare each new reading with the original title and its episode numbers. Project accepted boxes into the overview. Collapse similar readings only if the boxes overlap by at least 30% of their union. Prioritize distinct readings over repeated copies within the 120-candidate budget.
8. Check candidates against the bundled [Wikidata title snapshot](catalog/README.md). With a console hint, restrict matching to that platform. Without one, use the whole catalogue with a higher similarity threshold. Leave ambiguous readings unchanged. A distinctive full subtitle can restore a missing number. The app searches RAWG with the suggested title when available and leaves substantive corrections unticked.

9. Match SIFT features of logos and illustrations against the [local spine index](catalog/README.md#visual-references). The base index is searched exhaustively. For extensions, at least two of up to 16 sampled keypoints must have a nearby descriptor in the photo before the full strip is compared. A geometric fit locates each case even when no text was read. Check the edges of the aligned artwork over both the logo and the wider strip. Preserve complete titles known on the detected console. Resolve close visual matches only when the text clearly distinguishes them or the editions share a common base title. Conflicting episode numbers and weak visual evidence leave the OCR result unchanged. Shared artwork from a different console can only complete an existing reading if the title catalogue also lists that release on the detected console. The visual pass stops starting new batches after 50 seconds from the start of analysis and discards incomplete searches.

10. Check labels against their neighbours. A PlayStation wordmark can identify a nearby Network logo or a separate age badge attached to a vertical title. Preserve numbered games found in the catalogue. If visual matching only adds a special edition to a complete catalogue title, keep the printed title.
11. Revisit up to 36 uncertain cases in batches of 12 using the existing geometry and the original pixels. Skip visual matches and leading suggestions already known to the catalogue. Mask detected platform banners, serials and barcodes at the ends. Even out illumination and enhance local contrast with CLAHE. Fully saturated reflections still hide text. Read each text box at 0° and 180°, retain the stronger direction and combine neighbouring fragments on the same case. Check the title, platform, episode and agreement with earlier readings against the local catalogue. Keep earlier suggestions if the match is ambiguous or a batch fails. These extra crops share the 50-second deadline with visual matching. A running batch may finish later. The response still contains at most 120 candidates.

`app/spines.py` handles geometry. `app/refine.py` selects and compares retries. `app/titlestrip.py` handles title-area retries. `app/textlogic.py` covers filtering, grouping and ranking. `app/catalog.py` indexes public titles. `app/visual.py` caches only reference signatures and metadata. The OCR engine is in `app/engine.py` and the HTTP layer in `app/server.py`.

## Configuration

| Variable | Default | Meaning |
|---|---|---|
| `PORT` | `8000` | listen port |
| `OCR_THREADS` | `1` | ONNX Runtime / OpenCV threads. One thread is about 20-25 % slower than two (see the table below) but leaves a core free for the app and DSM |
| `OCR_REC_MODEL` | `/srv/models/PP-OCRv6_rec_small.onnx` | Local recognition model for both passes. An empty value selects the bundled PP-OCRv4 recognizer. |
| `OCR_STRIP_DET_MODEL` | `/srv/models/PP-OCRv6_det_tiny.onnx` | Local detector for rectified sheets. An empty value reuses the overview engine. |
| `OCR_YOLO` | `1` | Set to `0` to use only seam detection for geometry. YOLO runs offline with one ONNX Runtime thread. |
| `OCR_TITLE_STRIPS` | `1` | Set to `0` to disable steps 10 and 11 and reproduce P6 with default settings. |
| `OCR_VISUAL` | `1` | Set to `0` to skip visual matching and keep both OCR passes and title correction. |
| `LOG_LEVEL` | `INFO` | `DEBUG` is the only level that may ever show more (currently nothing logs text) |

## Build, test, run

```bash
docker build -t games-collection-ocr ocr                 # runtime image
docker build --target test ocr                           # runs the pytest suite; the build fails if a test fails
docker buildx build --platform linux/amd64,linux/arm64 -t ghcr.io/romlugas/games-collection-ocr:X.Y.Z ocr   # release (add --push)

docker run -d --name ocr --read-only --tmpfs /tmp --cap-drop ALL \
  --cpus=1 --memory=4g --memory-swap=4g -e OCR_THREADS=1 -p 127.0.0.1:8000:8000 games-collection-ocr
curl --data-binary @shelf.jpg http://127.0.0.1:8000/analyze
```

Tests in `ocr/tests` cover grouping, noise, platform hints, stack geometry, reprojection, HTTP limits, detector selection and recognition with the real models on generated text. Test photos stay outside the repository.

## Limits and figures

The Compose configurations allow up to 4 GiB and one CPU. The [spine regression benchmark](../spike/ocr/README.md#p7-title-area-retries) covers 15 historical photos, ten small groups with readable titles, three further photos of mixed shelves and three negative controls for physical detection. It runs offline against a built image.

### Historical single-pass measurements

The original ROM-71 measurements used a dev host (16 cores, amd64) with `--read-only --tmpfs /tmp --network none --memory=1g --cap-drop ALL`. The test photo was a **generated** 12 MP image (4000x3000 JPEG, 40 rotated text lines). The figures below predate spine detection and retries.

| | `--cpus=2` (`OCR_THREADS=2`) | `--cpus=1` (`OCR_THREADS=1`) |
|---|---|---|
| Time per 12 MP photo, warm | about 1.9-2.0 s (first call 2.9 s) | about 2.4-2.5 s (first call 4.0 s) |
| Peak RAM (cgroup `memory.peak`) | about 680 MB | about 680 MB |

Idle RAM is about 90 MB after model load. The NAS (DS218+, Celeron J3355) is expected to be about 4x slower than the dev host per core, so plan for roughly 8-12 s per photo there; this has not been measured on the NAS itself.

Image size (`runtime` target): amd64 **640 MB on disk**, about **164 MB compressed** (`docker save | gzip`, the pull size is about the same or less); arm64 about **137 MB compressed**.

arm64: the image builds for linux/arm64 and, run under qemu emulation on an amd64 host, gives the same result as amd64 on the test photo (40 lines, 23 candidates; 340 s, which says nothing about real speed). It has **not** been run on a real arm64 machine. The NAS is amd64, so this is not a release gate.
