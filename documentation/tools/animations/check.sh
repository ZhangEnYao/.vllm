#!/usr/bin/env bash
# Usage:
#   check.sh test [subset...]                   -> build (optionally a subset of scene files) and print the automated layout/error report
#   check.sh screenshot <scene> <step> [width]  -> screenshot one scene at one step into screenshots/<scene>-<step>.png (uses the last build in $ANIMATIONS_OUTPUT)
#   Set ANIMATIONS_OUTPUT=distribution-xyz to build into a private folder when several people run checks at once.
set -u
TOOL_DIRECTORY="$(cd "$(dirname "$0")" && pwd)"
CHROME="/c/Program Files/Google/Chrome/Application/chrome.exe"
WINDOWS_TOOL_DIRECTORY="$(cygpath -m "$TOOL_DIRECTORY")"
mode="$1"; shift
OUTPUT="${ANIMATIONS_OUTPUT:-distribution}"
if [ "$mode" = test ]; then
  python "$TOOL_DIRECTORY/build.py" "--output=$OUTPUT" "$@" >/dev/null || exit 1
  profile="$(mktemp -d)"
  "$CHROME" --headless=new --disable-gpu --no-first-run --user-data-dir="$(cygpath -w "$profile")" \
    --virtual-time-budget=4000 --window-size=1280,900 --dump-dom "file:///$WINDOWS_TOOL_DIRECTORY/$OUTPUT/index.html?test=1" 2>/dev/null \
    | python -c "import sys,re,html;page=sys.stdin.read();match=re.search(r'<pre id=\"test-output\">(.*?)</pre>',page,re.S);print(html.unescape(match.group(1)) if match else 'NO TEST OUTPUT')"
  rm -rf "$profile"
elif [ "$mode" = screenshot ]; then
  scene="$1"; step="$2"; width="${3:-1100}"
  mkdir -p "$TOOL_DIRECTORY/screenshots"
  profile="$(mktemp -d)"
  "$CHROME" --headless=new --disable-gpu --no-first-run --hide-scrollbars --user-data-dir="$(cygpath -w "$profile")" \
    --virtual-time-budget=4000 --window-size="$width",900 --screenshot="$(cygpath -w "$TOOL_DIRECTORY/screenshots/$scene-$step.png")" \
    "file:///$WINDOWS_TOOL_DIRECTORY/$OUTPUT/index.html?screenshot=$scene:$step" >/dev/null 2>&1
  rm -rf "$profile"
  echo "$TOOL_DIRECTORY/screenshots/$scene-$step.png"
fi
