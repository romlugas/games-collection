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
COPY app ./app

FROM base AS test
COPY requirements-dev.txt ./
RUN pip install -r requirements-dev.txt
COPY tests ./tests
ENV PYTHONPATH=/srv
RUN python -m pytest -q tests

FROM base AS runtime
# Models are inside the rapidocr wheel (baked in): no download at runtime. The app is read-only and root-owned.
RUN python -m compileall -q app \
 && useradd --system --uid 10001 --no-create-home --shell /usr/sbin/nologin ocr
USER 10001:10001
ENV PORT=8000 OCR_THREADS=1 LOG_LEVEL=INFO
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD ["python", "-c", "import urllib.request,sys; sys.exit(0 if urllib.request.urlopen('http://127.0.0.1:8000/health', timeout=3).status == 200 else 1)"]
CMD ["python", "-m", "app.server"]
