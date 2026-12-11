#!/usr/bin/env bash
# Usage:
#   check.sh test [subset...]        -> build (optionally a subset of scene files) and print the automated layout/error report
#   check.sh shot <scene> <step> [w] -> screenshot one scene at one step into shots/<scene>-<step>.png (uses the last build in $VAOUT)
#   Set VAOUT=dist-xyz to build into a private folder when several people run checks at once.
set -u
D="$(cd "$(dirname "$0")" && pwd)"
CHROME="/c/Program Files/Google/Chrome/Application/chrome.exe"
WIN_D="$(cygpath -m "$D")"
mode="$1"; shift
OUT="${VAOUT:-dist}"
if [ "$mode" = test ]; then
  python "$D/build.py" "--out=$OUT" "$@" >/dev/null || exit 1
  prof="$(mktemp -d)"
  "$CHROME" --headless=new --disable-gpu --no-first-run --user-data-dir="$(cygpath -w "$prof")" \
    --virtual-time-budget=4000 --window-size=1280,900 --dump-dom "file:///$WIN_D/$OUT/index.html?test=1" 2>/dev/null \
    | python -c "import sys,re,html;s=sys.stdin.read();m=re.search(r'<pre id=\"testout\">(.*?)</pre>',s,re.S);print(html.unescape(m.group(1)) if m else 'NO TEST OUTPUT')"
  rm -rf "$prof"
elif [ "$mode" = shot ]; then
  scene="$1"; step="$2"; w="${3:-1100}"
  mkdir -p "$D/shots"
  prof="$(mktemp -d)"
  "$CHROME" --headless=new --disable-gpu --no-first-run --hide-scrollbars --user-data-dir="$(cygpath -w "$prof")" \
    --virtual-time-budget=4000 --window-size="$w",900 --screenshot="$(cygpath -w "$D/shots/$scene-$step.png")" \
    "file:///$WIN_D/$OUT/index.html?shot=$scene:$step" >/dev/null 2>&1
  rm -rf "$prof"
  echo "$D/shots/$scene-$step.png"
fi
