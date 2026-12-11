"""Inline style.css, engine.js, scenes/*.js (sorted) and boot.js into one page.

python build.py                  -> documentation/vllm-animations.html, linking to the local doc copy
python build.py --out=NAME [..]  -> NAME/index.html, linking to the doc on claude.ai
                                    (for check.sh and for publishing); extra args keep only
                                    the scene files whose names contain them
"""
import pathlib
import sys

DOC_URL = "https://claude.ai/artifact/L1gM1ycXSzaN3vZemxjhNa"

root = pathlib.Path(__file__).parent
src = root / "src"
scenes = sorted((src / "scenes").glob("*.js"))
args = sys.argv[1:]
outname = args.pop(0)[6:] if args and args[0].startswith("--out=") else None
if args:  # chapter file always kept
    scenes = [p for p in scenes if p.name.startswith("00-") or any(o in p.name for o in args)]
js = "\n".join(
    [(src / "engine.js").read_text(encoding="utf-8")]
    + [p.read_text(encoding="utf-8") for p in scenes]
    + [(src / "boot.js").read_text(encoding="utf-8")]
)
html = (src / "index.html").read_text(encoding="utf-8")
html = html.replace("/*CSS*/", (src / "style.css").read_text(encoding="utf-8"))
html = html.replace("/*JS*/", js)
if outname:
    (root / outname).mkdir(exist_ok=True)
    out = root / outname / "index.html"
else:
    html = html.replace(DOC_URL, "vllm-architecture.html")
    out = root.parent.parent / "vllm-animations.html"
out.write_bytes(html.encode("utf-8"))
print(f"built {len(scenes)} scene files, {len(html)} chars -> {out}")
