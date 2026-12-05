#!/usr/bin/env bash
# ROM-146: RAWG key checks on games-collection:qa-090. All keys and passwords are fake.
L="${L:-/tmp/qa-rom-145}"; mkdir -p "$L"
: "${WT:?set WT to a worktree of the tested commit}"
T=$(mktemp -d /tmp/qa146.XXXXXX); mkdir $T/real $T/fake; chmod 777 $T/real $T/fake
PASSW=fake-qa-password
BAD=invalidinvalidinvalidinvalid0000      # obviously invalid, the only key sent to the real RAWG
SAVED=fakefakefakefakefakefakefakeSAVE
ENVK=fakefakefakefakefakefakefakeENVK
n=0; f=0
ok(){ n=$((n+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else f=$((f+1)); echo "FAIL $1 -- $3"; fi; }
has(){ case "$1" in *"$2"*) echo 1;; *) echo 0;; esac; }
hasnt(){ case "$1" in *"$2"*) echo 0;; *) echo 1;; esac; }
run(){ docker run -d --name "$1" -p 127.0.0.1:$2:8080 -e DATA_DIR=/data -v $3:/data -e UPDATE_CHECK=false -e APP_PASSWORD=$PASSW "${@:4}" games-collection:qa-090 >/dev/null || exit 2
  for _ in $(seq 60); do curl -fs 127.0.0.1:$2/api/health >/dev/null && return; sleep 1; done; docker logs $1 | tail; exit 2; }
trap 'docker rm -f qa146-real qa146-fake >/dev/null 2>&1; docker run --rm --user root -v $T:/t --entrypoint rm games-collection:qa-090 -rf /t/real /t/fake; rmdir $T' EXIT
run qa146-real 18146 $T/real
run qa146-fake 18147 $T/fake -e RAWG_API_KEY=$ENVK -e NODE_OPTIONS=--import=/qa/fake-upstreams.mjs -v "$WT/qa/fake-upstreams.mjs:/qa/fake-upstreams.mjs:ro"
R=http://127.0.0.1:18146; F=http://127.0.0.1:18147
req(){ curl -s -m 20 --path-as-is -w ' [%{http_code}]' "$@"; }
J=(-H 'content-type: application/json')

echo "== unauthenticated"
for p in /api/settings/rawg /api/%73ettings/rawg /%61pi/settings/rawg /api/settings/%72awg /api//settings/rawg /api/settings/rawg/ /API/settings/rawg '/api/settings/rawg?x=1'; do
  for m in GET PUT DELETE; do
    o=$(req -X $m "${J[@]}" -d "{\"key\":\"$BAD\"}" "$R$p")
    case "$o" in *'[401]'|*'[404]') r=1;; *'[200]') case "$o" in *configured*) r=0;; *'<!doctype'*|*'<!DOCTYPE'*) r=1;; *) r=0;; esac;; *) r=0;; esac
    ok "$m $p rejected" $r "${o:0:150}"; echo "     -> ${o: -5}"
  done
done
o=$(req -I $R/api/settings/rawg); ok "HEAD unauthenticated 401" $(has "$o" '[401]') "$o"
o=$(req -H 'cookie: session=authenticated' $R/api/settings/rawg); ok "forged cookie 401" $(has "$o" '[401]') "$o"
ok "nothing saved by unauthenticated calls" $([ -e $T/real/rawg-key ] && echo 0 || echo 1) file

for u in $R $F; do p=${u##*:}; o=$(curl -s -o /dev/null -w '%{http_code}' -c $T/j$p "${J[@]}" -d "{\"password\":\"$PASSW\"}" $u/api/login); ok "login $p 204" $([ $o = 204 ] && echo 1||echo 0) $o; done
AR=(-b $T/j18146); AF=(-b $T/j18147)

echo "== real RAWG, invalid key"
o=$(req "${AR[@]}" $R/api/settings/rawg); echo "$o"; ok "status none" $(has "$o" '"configured":false,"source":"none","hint":null') "$o"
o=$(req "${AR[@]}" -X PUT "${J[@]}" -d "{\"key\":\"$BAD\"}" $R/api/settings/rawg); echo "$o"
ok "invalid key refused" $(has "$o" 'RAWG rejected this key"} [400]') "$o"; ok "refusal does not echo key" $(hasnt "$o" $BAD) "$o"
o=$(req "${AR[@]}" -X PUT "${J[@]}" -d '{"key":"bad key!"}' $R/api/settings/rawg); ok "malformed refused 400" $(has "$o" '[400]') "$o"; ok "malformed not echoed" $(hasnt "$o" 'bad key!') "$o"
o=$(req "${AR[@]}" -X PUT "${J[@]}" -d "{\"key\":\"$BAD\"" $R/api/settings/rawg); echo "$o"; ok "broken JSON 400, no echo" $([ $(has "$o" '[400]')$(hasnt "$o" $BAD) = 11 ] && echo 1||echo 0) "$o"
ok "nothing saved" $([ -z "$(ls $T/real | grep rawg)" ] && echo 1||echo 0) "$(ls $T/real)"
o=$(req "${AR[@]}" $R/api/settings/rawg); ok "still none" $(has "$o" '"source":"none"') "$o"
o=$(req "${AR[@]}" "$R/api/metadata/search?q=x"); ok "metadata 503" $(has "$o" '[503]') "$o"

echo "== save/remove without restart (fake upstreams)"
st=$(docker inspect -f '{{.State.StartedAt}}' qa146-fake)
o=$(req "${AF[@]}" $F/api/settings/rawg); echo "$o"; ok "env source" $(has "$o" '"source":"env","hint":"ENVK"') "$o"; ok "env key not returned" $(hasnt "$o" $ENVK) "$o"
o=$(curl -s -i "${AF[@]}" -X PUT "${J[@]}" -d "{\"key\":\"$SAVED\"}" $F/api/settings/rawg); echo "$o" | tail -1; echo
ok "save: source saved, hint last 4" $(has "$o" '"source":"saved","hint":"SAVE"') "$o"; ok "PUT does not return key" $(hasnt "$o" $SAVED) ""; ok "PUT no-store" $(has "${o,,}" 'cache-control: no-store') ""
o=$(curl -s -i "${AF[@]}" $F/api/settings/rawg); ok "GET never returns key" $([ $(hasnt "$o" $SAVED)$(hasnt "$o" $ENVK) = 11 ] && echo 1||echo 0) "$o"; ok "GET no-store" $(has "${o,,}" 'cache-control: no-store') ""
m=$(docker exec qa146-fake stat -c '%a %U %s' /data/rawg-key); echo "stat: $m"; ok "rawg-key mode 600" $(has "$m" '600 ') "$m"
ok "no tmp file left" $([ -e $T/fake/rawg-key.tmp ] && echo 0||echo 1) tmp
o=$(req "${AF[@]}" "$F/api/metadata/search?q=x"); ok "search 200 with saved key" $(has "$o" '[200]') "${o: -100}"; ok "search body without key" $([ $(hasnt "$o" $SAVED)$(hasnt "$o" $ENVK) = 11 ] && echo 1||echo 0) ""

echo "== key file not served"
for p in /rawg-key /data/rawg-key /covers/rawg-key /covers/../rawg-key /covers/%2e%2e/rawg-key /covers/..%2frawg-key /covers/%2e%2e%2frawg-key /covers/..%5crawg-key /covers//../rawg-key /covers/%252e%252e/rawg-key /../rawg-key /%2e%2e/rawg-key /..%2f..%2fdata%2frawg-key /assets/../../data/rawg-key /assets/..%2f..%2f..%2fdata/rawg-key /assets/%2e%2e/%2e%2e/%2e%2e/data/rawg-key //data/rawg-key /rawg-key%00 /RAWG-KEY /api/settings/rawg-key /data/rawg-key.tmp; do
  for a in anon auth; do
    if [ $a = auth ]; then o=$(req "${AF[@]}" "$F$p"); else o=$(req "$F$p"); fi
    ok "$a $p" $([ $(hasnt "$o" $SAVED)$(hasnt "$o" $ENVK) = 11 ] && echo 1||echo 0) "key leaked"
  done
  echo "     $p -> ${o: -5}"
done

echo "== restart, remove"
docker exec qa146-fake true; ok "no restart so far" $([ "$st" = "$(docker inspect -f '{{.State.StartedAt}}' qa146-fake)" ] && echo 1||echo 0) ""
docker restart qa146-fake >/dev/null; for _ in $(seq 60); do curl -fs $F/api/health >/dev/null && break; sleep 1; done
o=$(req "${AF[@]}" $F/api/settings/rawg); ok "saved key survives restart" $(has "$o" '"source":"saved"') "$o"
st=$(docker inspect -f '{{.State.StartedAt}}' qa146-fake)
o=$(req "${AF[@]}" -X DELETE $F/api/settings/rawg); echo "$o"; ok "remove falls back to env at once" $(has "$o" '"source":"env","hint":"ENVK"') "$o"
ok "file removed" $([ -e $T/fake/rawg-key ] && echo 0||echo 1) ""
o=$(req "${AF[@]}" "$F/api/metadata/search?q=x"); ok "search 200 after fallback" $(has "$o" '[200]') ""
ok "no restart on remove" $([ "$st" = "$(docker inspect -f '{{.State.StartedAt}}' qa146-fake)" ] && echo 1||echo 0) ""

echo "== rate limit"
c=""; for i in $(seq 12); do c="$c $(curl -s -o /dev/null -w '%{http_code}' "${AF[@]}" -X PUT "${J[@]}" -d '{"key":"short"}' $F/api/settings/rawg)"; done; echo "$c"; ok "PUT rate limited" $(has "$c" 429) "$c"

echo "== logs"
docker logs qa146-real >$L/rawg-real.log 2>&1; docker logs qa146-fake >$L/rawg-fake.log 2>&1
wc -l $L/rawg-real.log $L/rawg-fake.log
for k in $BAD $SAVED $ENVK $PASSW; do c=$(cat $L/rawg-real.log $L/rawg-fake.log | grep -c -F $k); ok "logs free of ${k: -8}" $([ $c = 0 ] && echo 1||echo 0) "$c lines"; done
echo "TOTAL $n checks, $f failed"
