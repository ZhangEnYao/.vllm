"""Inline style.css, engine.js, scenes/*.js (sorted) and boot.js into one page.

python build.py                     -> documentation/vllm-animations.html, linking to the local document copy
python build.py --output=NAME [..]  -> NAME/index.html, linking to the document on claude.ai
                                       (for check.sh and for publishing); extra arguments keep only
                                       the scene files whose names contain them

renamed-anchors.json maps scene and chapter anchors that were renamed to their current names. It is
inlined into boot.js, whose hash routing sends the old anchors to the new ones, and tools/architecture/wrap.py
uses it to rewrite links to the animations page.
"""
import json
import pathlib
import sys

DOCUMENT_URL = "https://claude.ai/artifact/L1gM1ycXSzaN3vZemxjhNa"
RENAMED_ANCHORS_PLACEHOLDER = "/*RENAMED_ANCHORS*/ {}"

root = pathlib.Path(__file__).parent
source = root / "src"
scenes = sorted((source / "scenes").glob("*.js"))
arguments = sys.argv[1:]
output_name = arguments.pop(0)[len("--output="):] if arguments and arguments[0].startswith("--output=") else None
if arguments:  # chapter file always kept
    scenes = [scene for scene in scenes if scene.name.startswith("00-") or any(part in scene.name for part in arguments)]
renamed_anchors = json.loads((root / "renamed-anchors.json").read_text(encoding="utf-8"))
boot = (source / "boot.js").read_text(encoding="utf-8")
assert boot.count(RENAMED_ANCHORS_PLACEHOLDER) == 1, "boot.js must contain the placeholder once"
boot = boot.replace(RENAMED_ANCHORS_PLACEHOLDER, json.dumps(renamed_anchors))
script = "\n".join(
    [(source / "engine.js").read_text(encoding="utf-8")]
    + [scene.read_text(encoding="utf-8") for scene in scenes]
    + [boot]
)
html = (source / "index.html").read_text(encoding="utf-8")
html = html.replace("/*CSS*/", (source / "style.css").read_text(encoding="utf-8"))
html = html.replace("/*JS*/", script)
if output_name:
    (root / output_name).mkdir(exist_ok=True)
    output_path = root / output_name / "index.html"
else:
    html = html.replace(DOCUMENT_URL, "vllm-architecture.html")
    output_path = root.parent.parent / "vllm-animations.html"
output_path.write_bytes(html.encode("utf-8"))
print(f"built {len(scenes)} scene files, {len(html)} chars -> {output_path}")
