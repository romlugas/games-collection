#!/bin/sh
# ROM-135 helpers. Layout used: a working folder /tmp/qa135 with scripts/, out/, pw/ (npm i playwright@1.65.1) and
# fonts/ (verdana*.ttf copied from the host; not committed). Usage: pwrun.sh <script> [-e NAME=value ...]
# pwrun.sh <script> [docker -e args...]
S=$1; shift
exec docker run --rm --init --network host --user $(id -u):$(id -g) -e HOME=/tmp -v /tmp/qa135/pw:/pw:ro -v /tmp/qa135/scripts:/s:ro -v /tmp/qa135/out:/out -v /tmp/qa135/fonts:/usr/share/fonts/truetype/qa-verdana:ro -e PW_FROM=/pw/package.json -e OUT=/out "$@" mcr.microsoft.com/playwright:v1.65.1-noble sh -c "fc-cache -f >/dev/null 2>&1; node /s/$S"
