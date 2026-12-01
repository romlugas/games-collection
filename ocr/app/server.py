"""Stateless HTTP service: POST /analyze (raw image bytes), GET /health. Standard library only.

Privacy (ADR-15): the image lives in memory for the duration of one request. It is never written to disk and never
logged; detected text is logged at DEBUG only (off by default). Request paths are logged without a query string.
"""
import json
import logging
import os
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from . import engine, pipeline

MAX_BYTES = 15 * 1024 * 1024
RETRY_AFTER = 10
log = logging.getLogger("ocr.server")


class Service:
    def __init__(self, reader):
        self.reader = reader
        self.lock = threading.Lock()  # one analysis at a time: a second call gets 429

    def analyze(self, data: bytes):
        if not self.lock.acquire(blocking=False):
            return None
        try:
            return pipeline.analyze(self.reader, data)
        finally:
            self.lock.release()

    @property
    def busy(self) -> bool:
        return self.lock.locked()


def make_handler(service: Service):
    class Handler(BaseHTTPRequestHandler):
        protocol_version = "HTTP/1.1"
        timeout = 30  # socket read timeout: a stalled upload cannot hold a thread forever
        server_version = "ocr"
        sys_version = ""

        def log_message(self, fmt, *args):  # never the default (it would log the request line with a client address)
            path = self.path.split("?")[0]
            if path != "/health":  # the Docker healthcheck calls it every 30 s
                log.info("%s %s", self.command, path)

        def _send(self, status: int, body: dict, headers: dict = None, close: bool = False):
            raw = json.dumps(body).encode()
            self.send_response(status)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(raw)))
            self.send_header("Cache-Control", "no-store")
            for k, v in (headers or {}).items():
                self.send_header(k, v)
            if close:
                self.send_header("Connection", "close")
                self.close_connection = True
            self.end_headers()
            self.wfile.write(raw)

        def do_GET(self):
            if self.path.split("?")[0] == "/health":
                self._send(200, {"status": "ok", "busy": service.busy})
            else:
                self._send(404, {"error": "not found"})

        def do_POST(self):
            if self.path.split("?")[0] != "/analyze":
                return self._send(404, {"error": "not found"}, close=True)
            if self.headers.get("Transfer-Encoding"):
                return self._send(411, {"error": "Content-Length required"}, close=True)
            try:
                length = int(self.headers.get("Content-Length", ""))
            except ValueError:
                return self._send(411, {"error": "Content-Length required"}, close=True)
            if length <= 0:
                return self._send(400, {"error": "empty body"}, close=True)
            if length > MAX_BYTES:
                return self._send(413, {"error": "image larger than 15 MiB"}, close=True)
            if service.busy:  # cheap early answer before reading the body
                return self._send(429, {"error": "analysis already running"}, {"Retry-After": str(RETRY_AFTER)}, close=True)
            data = self.rfile.read(length)
            if len(data) != length:
                return self._send(400, {"error": "incomplete body"}, close=True)
            try:
                result = service.analyze(data)
            except engine.ImageError as e:
                return self._send(e.status, {"error": e.message}, close=True)
            except Exception:
                log.exception("analysis failed")  # no image data in the message; traceback goes to the log only
                return self._send(500, {"error": "analysis failed"}, close=True)
            finally:
                del data
            if result is None:
                return self._send(429, {"error": "analysis already running"}, {"Retry-After": str(RETRY_AFTER)}, close=True)
            self._send(200, result)

    return Handler


def main():
    logging.basicConfig(level=os.environ.get("LOG_LEVEL", "INFO").upper(), format="%(asctime)s %(levelname)s %(name)s %(message)s")
    threads = max(1, int(os.environ.get("OCR_THREADS", "1")))
    os.environ.setdefault("OMP_NUM_THREADS", str(threads))
    import cv2

    cv2.setNumThreads(threads)
    reader = engine.Reader(threads)
    port = int(os.environ.get("PORT", "8000"))
    srv = ThreadingHTTPServer(("0.0.0.0", port), make_handler(Service(reader)))
    srv.daemon_threads = True
    log.info("ocr service listening on :%d (threads=%d)", port, threads)
    srv.serve_forever()


if __name__ == "__main__":
    main()
