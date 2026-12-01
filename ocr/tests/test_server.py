import http.client
import io
import json
import threading
import urllib.error
import urllib.request
from http.server import ThreadingHTTPServer

import pytest
from PIL import Image

from app import server
from tests.helpers import line


class FakeReader:
    def __init__(self):
        self.gate = None

    def read(self, img):
        if self.gate:
            self.gate.wait(5)
        return [line("Super Mario Odyssey", 10, 10), line("Switch", 10, 60, w=100)]


@pytest.fixture()
def svc():
    reader = FakeReader()
    service = server.Service(reader)
    srv = ThreadingHTTPServer(("127.0.0.1", 0), server.make_handler(service))
    srv.daemon_threads = True
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    yield f"http://127.0.0.1:{srv.server_address[1]}", reader
    srv.shutdown()


def png(w=64, h=48):
    b = io.BytesIO()
    Image.new("RGB", (w, h), "white").save(b, "PNG")
    return b.getvalue()


def post(url, data, headers=None):
    req = urllib.request.Request(url + "/analyze", data=data, method="POST", headers=headers or {})
    try:
        with urllib.request.urlopen(req, timeout=10) as r:
            return r.status, json.loads(r.read()), r.headers
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read()), e.headers


def test_health(svc):
    with urllib.request.urlopen(svc[0] + "/health") as r:
        assert json.loads(r.read()) == {"status": "ok", "busy": False}


def test_analyze_shape(svc):
    status, body, _ = post(svc[0], png())
    assert status == 200
    assert body["lines"][0] == {"text": "Super Mario Odyssey", "confidence": 0.9, "box": [10, 10, 310, 50], "angle": 0}
    assert body["candidates"][0]["text"] == "Super Mario Odyssey"
    assert body["candidates"][0]["platformHint"] == "Switch"
    assert set(body["candidates"][0]) == {"text", "confidence", "box", "platformHint"}


def test_not_an_image_is_415(svc):
    assert post(svc[0], b"not an image")[0] == 415


def test_gif_is_415(svc):
    b = io.BytesIO()
    Image.new("RGB", (8, 8)).save(b, "GIF")
    assert post(svc[0], b.getvalue())[0] == 415


def test_empty_body_is_400(svc):
    assert post(svc[0], b"")[0] == 400


def test_over_15_mib_is_413_without_reading_it(svc):
    conn = http.client.HTTPConnection("127.0.0.1", int(svc[0].rsplit(":", 1)[1]), timeout=10)
    conn.putrequest("POST", "/analyze")
    conn.putheader("Content-Length", str(server.MAX_BYTES + 1))
    conn.endheaders()  # headers only: the service must answer before the body is sent
    r = conn.getresponse()
    assert r.status == 413 and "error" in json.loads(r.read())


def test_unknown_path_is_404(svc):
    req = urllib.request.Request(svc[0] + "/nope", method="GET")
    with pytest.raises(urllib.error.HTTPError) as e:
        urllib.request.urlopen(req)
    assert e.value.code == 404


def test_second_analysis_gets_429(svc):
    url, reader = svc
    reader.gate = threading.Event()
    first = {}
    th = threading.Thread(target=lambda: first.update(r=post(url, png())))
    th.start()
    for _ in range(100):
        with urllib.request.urlopen(url + "/health") as r:
            if json.loads(r.read())["busy"]:
                break
        threading.Event().wait(0.05)
    status, body, headers = post(url, png())
    assert status == 429 and headers["Retry-After"] and "error" in body
    reader.gate.set()
    th.join()
    assert first["r"][0] == 200
