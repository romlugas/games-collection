# OCR spike (ROM-69) - throwaway

Measurement code for ADR-15 / ROM-68. Not used by the app and not built by CI. Report: `docs/spikes/ROM-68-ocr-spike.md`.

- `manifest.json`: 10 Wikimedia Commons photos (source, licence, hand-labelled ground truth). `manifest-extra.json` adds two derived close-range crops.
- `download.py`: fetches the photos listed in a manifest (photos are never committed).
- `spike.py`: the pipeline for both engines (`rapid`, `tess`) and the scoring. `summarize.py`: tables against the go criteria.
- `Dockerfile.rapid`, `Dockerfile.tess`: spike images (Python 3.12 slim). Everything runs in containers.
- `results/`: raw JSON of the runs quoted in the report (they contain the detected text per photo, no images).

Run commands are at the end of the report. The ground truth was labelled from full-resolution images by an agent and should be spot-checked by a person.
