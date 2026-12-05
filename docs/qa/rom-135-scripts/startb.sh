#!/bin/sh
# fresh stack B (fake RAWG + fake ocr, empty data)
docker rm -f rom135-b >/dev/null 2>&1; rm -rf /tmp/qa135/data-rom135-b; mkdir -p /tmp/qa135/data-rom135-b
docker run -d --name rom135-b -p 127.0.0.1:18136:8080 --user $(id -u):$(id -g) -v /tmp/qa135/data-rom135-b:/data -v /tmp/qa135/scripts/fake.mjs:/qa/fake.mjs:ro -e NODE_OPTIONS=--import=/qa/fake.mjs -e OCR_URL=http://fake-ocr.invalid -e RAWG_API_KEY=fake-qa-key -e UPDATE_CHECK=false -e TRUST_PROXY=true games-collection:rom135 >/dev/null
for i in $(seq 1 30); do curl -sf http://127.0.0.1:18136/api/health >/dev/null && break; sleep 1; done
