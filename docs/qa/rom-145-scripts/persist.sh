#!/usr/bin/env bash
# ROM-148: checklist section 2 on games-collection:qa-090. Throw-away data only.
set -uo pipefail
C=qa148-persist-$$; B=http://127.0.0.1:18148; T=$(mktemp -d /tmp/qa148.XXXXXX); mkdir "$T/data" "$T/f"; chmod 777 "$T/data"
trap 'docker rm -f $C >/dev/null 2>&1; docker run --rm --user root -v "$T:/t" --entrypoint rm games-collection:qa-090 -rf /t/data >/dev/null 2>&1; rm -rf "$T"' EXIT
docker run -d --name $C -p 127.0.0.1:18148:8080 -e DATA_DIR=/data -e UPDATE_CHECK=false -v "$T/data:/data" games-collection:qa-090 >/dev/null || exit 2
healthy(){ for _ in $(seq 60); do [ "$(docker inspect -f '{{.State.Health.Status}}' $C)" = healthy ] && return 0; sleep 2; done; return 1; }
healthy && echo "PASS healthy" || { echo "FAIL healthy"; exit 1; }
echo "health: $(curl -s $B/api/health)"; echo "version: $(curl -s $B/api/version)"
for p in / /stats /settings /wishlist /consoles; do echo "GET $p $(curl -s -o /dev/null -w '%{http_code}' $B$p)"; done
g=$(curl -s -H 'content-type: application/json' -d '{"title":"QA persist game","platform":"PC","status":"owned"}' $B/api/games); echo "create: ${g:0:200}"
id=$(echo "$g" | python3 -I -c 'import sys,json;print(json.load(sys.stdin)["id"])')
[ -n "$id" ] || { echo "FAIL create"; exit 1; }
echo 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==' | base64 -d > "$T/f/c.png"
u=$(curl -s -w ' [%{http_code}]' -F "file=@$T/f/c.png;type=image/png" $B/api/games/$id/cover); echo "upload: ${u: -250}"
url=$(echo "${u% \[*}" | python3 -I -c 'import sys,json;print(json.load(sys.stdin)["coverUrl"])')
[ -n "$url" ] || { echo "FAIL upload"; exit 1; }
before=$(curl -s $B$url | sha256sum)
docker restart $C >/dev/null; sleep 2; healthy && echo "PASS healthy after restart" || echo "FAIL healthy after restart"
a=$(curl -s $B/api/games/$id); [[ $a == *"QA persist game"* && $a == *"$url"* ]] && echo "PASS game survives restart" || echo "FAIL game: $a"
[ "$(curl -s $B$url | sha256sum)" = "$before" ] && [ "$(curl -s -o /dev/null -w '%{http_code}' $B$url)" = 200 ] && echo "PASS uploaded cover survives restart" || echo "FAIL cover"
