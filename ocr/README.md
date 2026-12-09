# ocr: spine-photo analysis service

Stateless HTTP service for the "add games from a photo" feature (ADR-15, ROM-68). The app sends it a photo of a shelf of game **spines**; it answers with the text lines it read and a list of title **candidates**. The app (not this service) matches the candidates against RAWG, and the user ticks or corrects every row. Results are suggestions, not facts.

- Engine: [RapidOCR](https://github.com/RapidAI/RapidOCR) 1.4.4 (PP-OCR mobile models on ONNX Runtime). The models ship inside the Python wheel and are baked into the image: **no download at runtime, no outbound network needed**.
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
- `lines` are every raw reading. `angle` is `0` (horizontal), `90` (vertical, reads top to bottom) or `-90` (vertical, reads bottom to top).
- `candidates` are the likely titles, **at most 60**, highest confidence first. `platformHint` is a label from the fixed platform list of ADR-12 (`PS4`, `Switch`, `Wii U`, `Game Boy Advance`, ...) or `null`. Xbox and Sega consoles give a hint too (ADR-21). For Sega only unambiguous words count (`Mega Drive`, `Sega Genesis`, `Master System`, `Mega-CD`/`Sega CD`, `32X`, `Sega Saturn`, `Dreamcast`, `Game Gear`); bare "Genesis" and "Saturn" are title words. PC is recognised as "not a title" but gives no hint, because it is not in that list.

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

1. Decode in memory, apply EXIF orientation, downscale so the long side is at most **2048 px**. No tiling.
2. RapidOCR text detection on the whole photo. Tall boxes are read rotated 90 degrees both ways and the more confident reading is kept.
3. Noise filter: age ratings (PEGI, ESRB, USK), publisher and legal lines, barcodes and serial numbers, region codes, platform words alone, short tokens, non-Latin-only lines, readings under 0.5 confidence. Real title words such as "Kinect" and "Wii Sports" are kept.
4. Merge side-by-side fragments of the **same line**. Lines stacked on top of each other are **never** merged (that fuses neighbouring spines).
5. Platform hint from the nearest platform word, duplicates collapsed, top 60 kept.

The logic of steps 3-5 is in `app/textlogic.py` (pure Python, no OCR), the OCR in `app/engine.py`, the HTTP layer in `app/server.py`.

## Configuration

| Variable | Default | Meaning |
|---|---|---|
| `PORT` | `8000` | listen port |
| `OCR_THREADS` | `1` | ONNX Runtime / OpenCV threads. One thread is about 20-25 % slower than two (see the table below) but leaves a core free for the app and DSM |
| `LOG_LEVEL` | `INFO` | `DEBUG` is the only level that may ever show more (currently nothing logs text) |

## Build, test, run

```bash
docker build -t games-collection-ocr ocr                 # runtime image
docker build --target test ocr                           # runs the pytest suite; the build fails if a test fails
docker buildx build --platform linux/amd64,linux/arm64 -t ghcr.io/romlugas/games-collection-ocr:X.Y.Z ocr   # release (add --push)

docker run -d --name ocr --read-only --tmpfs /tmp --cap-drop ALL \
  --cpus=1 --memory=1g -e OCR_THREADS=1 -p 127.0.0.1:8000:8000 games-collection-ocr
curl --data-binary @shelf.jpg http://127.0.0.1:8000/analyze
```

Tests (`ocr/tests`): the grouping, noise and platform logic on fixed OCR line fixtures, the HTTP layer (size, format and concurrency limits) with a fake reader, and one smoke test that runs the real models on a small generated image. No photos are stored in the repo.

## Limits and figures

Measured on the dev host (16 cores, amd64), container started with `--read-only --tmpfs /tmp --network none --memory=1g --cap-drop ALL`. The test photo is a **generated** 12 MP image (4000x3000 JPEG, 40 rotated text lines), so real shelves will vary. See the ROM-71 hand-off for the numbers and their caveats.

| | `--cpus=2` (`OCR_THREADS=2`) | `--cpus=1` (`OCR_THREADS=1`) |
|---|---|---|
| Time per 12 MP photo, warm | about 1.9-2.0 s (first call 2.9 s) | about 2.4-2.5 s (first call 4.0 s) |
| Peak RAM (cgroup `memory.peak`) | about 680 MB | about 680 MB |

Idle RAM is about 90 MB after model load. The NAS (DS218+, Celeron J3355) is expected to be about 4x slower than the dev host per core, so plan for roughly 8-12 s per photo there; this has not been measured on the NAS itself.

Image size (`runtime` target): amd64 **640 MB on disk**, about **164 MB compressed** (`docker save | gzip`, the pull size is about the same or less); arm64 about **137 MB compressed**.

arm64: the image builds for linux/arm64 and, run under qemu emulation on an amd64 host, gives the same result as amd64 on the test photo (40 lines, 23 candidates; 340 s, which says nothing about real speed). It has **not** been run on a real arm64 machine. The NAS is amd64, so this is not a release gate.
