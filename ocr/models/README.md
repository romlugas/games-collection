# Oriented spine detector

`spine-yolo.onnx` is a custom single-class, anchor-based YOLO variant. It uses the grid and anchor approach described in [YOLO9000](https://arxiv.org/abs/1612.08242) with a small asymmetric convolutional network for long, narrow objects. It was trained from random initial weights. It has no third-party checkpoint, OCR vocabulary or game-specific templates.

The model was trained for 6,000 steps with batches of eight synthetic scenes at 192 × 160 pixels, seed 601. The generator draws randomized cases with text, bands, seams, varying alignment and thickness, partial glare, blur and noise. Some frames are rotated through 90° to serve as negatives. No photographs, reference scans or benchmark labels enter training. The evaluation photos are used for pipeline development and measurement as described in the [benchmark notes](../../spike/ocr/README.md).

## Inference

- Single grayscale input in the range from −1 to 1. The six output channels give an objectness logit, two offsets from a cell origin, log width and height relative to a 120 × 11 anchor, and angle in units of 10°. The grid stride is 16 × 4 pixels.
- The service runs ONNX Runtime sequentially at up to six scales and in both reading orientations. It keeps at most 240 proposals after rotated non-maximum suppression. A nearby case with similar alignment is required. Small detections need three neighbours to reduce false detections on front covers.
- A polygon overlap of 0.42 or more with a compatible seam fit selects that fit for rectification. A case already retried with overlap above 0.85 is skipped. The normal OCR comparison and episode checks still apply to accepted crops. There is no new HTTP field.
- The detector is designed for rows and stacks. Isolated cases, oblique viewpoints, boxes with very different thicknesses, reflections and parallel text on flat covers can still cause errors. The service keeps the first OCR pass and seam-based retries when inference fails. Set `OCR_YOLO=0` to skip this step.

## Rebuilding the weights

The runtime image contains only the 356,214-byte ONNX export. Its SHA-256 digest is `9a2311e1c028f584610163cfaa3ec879af0c8f79d4de0645c0f5157f38846f57`. A test checks the digest and runs inference on generated stacks. Train separately from the service. In a disposable Python 3.12 environment with the OCR requirements, run the following from the repository root.

```sh
pip install torch==2.6.0+cpu --index-url https://download.pytorch.org/whl/cpu
pip install onnx==1.17.0
OMP_NUM_THREADS=1 MKL_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 \
  python ocr/tools/train_yolo.py /tmp/spine-yolo.onnx
```

The measured training run used a Docker CPU quota of one, a 4 GiB memory limit and no swap. Retraining can produce different weights across CPU and library versions. Re-run the regression suite and benchmark before replacing the pinned export.
