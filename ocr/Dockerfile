# syntax=docker/dockerfile:1
# ocr: stateless spine-photo analysis service (ADR-15). Build context: ocr/
#   docker build -t games-collection-ocr ocr
#   docker build --target test ocr          # runs the pytest suite (fails the build on a failing test)
FROM python:3.12-slim AS base
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1 PIP_DISABLE_PIP_VERSION_CHECK=1
WORKDIR /srv
COPY requirements.txt ./
RUN pip install -r requirements.txt \
 && pip install --no-deps rapidocr-onnxruntime==1.4.4 \
 # onnxruntime lists sympy/coloredlogs as dependencies, but only its quantization/profiling tools import them (~85 MB)
 && pip uninstall -y sympy mpmath coloredlogs humanfriendly
# Pinned RapidAI exports. No network access at runtime.
ADD --checksum=sha256:6f327246b50388f3c176ae304bd95767ea6dc0c9ae92153ef8cbe210b3c14884 --chmod=0444 \
    https://www.modelscope.cn/models/RapidAI/RapidOCR/resolve/v3.10.0/onnx/PP-OCRv6/rec/PP-OCRv6_rec_small.onnx \
    /srv/models/PP-OCRv6_rec_small.onnx
ADD --checksum=sha256:f42c0fbd294d95eac1a550e131b277dac97462c8025fa4b6c3cec1b7894bd3d5 --chmod=0444 \
    https://www.modelscope.cn/models/RapidAI/RapidOCR/resolve/v3.10.0/onnx/PP-OCRv6/det/PP-OCRv6_det_tiny.onnx \
    /srv/models/PP-OCRv6_det_tiny.onnx
# ADD may also set the new parent directory to 0444. Allow the service UID to traverse it.
RUN chmod 0755 /srv/models
ENV OCR_REC_MODEL=/srv/models/PP-OCRv6_rec_small.onnx \
    OCR_STRIP_DET_MODEL=/srv/models/PP-OCRv6_det_tiny.onnx
COPY app ./app
COPY models/spine-yolo.onnx ./models/
COPY catalog/titles.tsv.gz catalog/spines*.npz ./catalog/

FROM base AS test
COPY requirements-dev.txt ./
RUN pip install -r requirements-dev.txt
COPY tests ./tests
COPY tools/build_visual.py ./tools/
ENV PYTHONPATH=/srv
USER 10001:10001
RUN python -m pytest -p no:cacheprovider -q tests

FROM base AS runtime
# The app and models are read-only and root-owned.
RUN python -m compileall -q app \
 && useradd --system --uid 10001 --no-create-home --shell /usr/sbin/nologin ocr
USER 10001:10001
ENV PORT=8000 OCR_THREADS=1 LOG_LEVEL=INFO
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD ["python", "-c", "import urllib.request,sys; sys.exit(0 if urllib.request.urlopen('http://127.0.0.1:8000/health', timeout=3).status == 200 else 1)"]
CMD ["python", "-m", "app.server"]
