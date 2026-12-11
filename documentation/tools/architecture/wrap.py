"""Turn a Claude Docs HTML export of the doc into documentation/vllm-architecture.html.

python wrap.py <export>

<export> is either the decoded HTML fragment or the export tool's raw JSON result
(data.bytes_b64). The export leaves embedded diagrams empty; each one whose JSX is
saved as widgets/<node id>.jsx is rendered here to static SVG. Links to the animation
artifact are pointed at the local vllm-animations.html.
"""
import base64
import json
import pathlib
import re
import sys

DOC_URL = "https://claude.ai/artifact/L1gM1ycXSzaN3vZemxjhNa"
ANIM_URL = "https://claude.ai/artifact/HFA5qYWK299UpbFfNkPVav"
CAMEL = {"fontSize": "font-size", "fontWeight": "font-weight", "strokeWidth": "stroke-width",
         "markerEnd": "marker-end", "textAnchor": "text-anchor"}
here = pathlib.Path(__file__).parent


def jsx_to_svg(code):
    head = code.split("return <svg")[0]
    env = {k: eval(v) for k, v in re.findall(r"(\w+) = (-?[\d.]+|'[^']*')", head)}
    helpers = {n: (re.findall(r"\w+", ps), body)
               for n, ps, body in re.findall(r"const (\w+) = \(([^)]*)\) => (<.*?/>);", head)}

    def attrs(s, scope):
        return re.sub(r"(\w+)=\{([^{}]+)\}", lambda m: f"{m[1]}='{eval(m[2], {}, scope)}'", s)

    def call(m):
        params, body = helpers[m[1]]
        return attrs(body, env | dict(zip(params, eval(f"[{m[2]}]", {}, env))))

    svg = re.search(r"return (<svg.*</svg>);", code, re.S)[1]
    svg = attrs(re.sub(r"\{(\w+)\(([^)]*)\)\}", call, svg), env)
    for k, v in CAMEL.items():
        svg = re.sub(rf"\b{k}=", f"{v}=", svg)
    svg = re.sub(r" data-claude-[\w-]+='[^']*'", "", svg)
    assert "{" not in svg and "}" not in svg, "unhandled JSX expression"
    return svg


def figure(m):
    jsx = here / "widgets" / f"{m[1]}.jsx"
    if not jsx.exists():
        print(f"warning: no widgets/{m[1]}.jsx; the diagram is left out")
        return m[0]
    return f"<figure>{jsx_to_svg(jsx.read_text(encoding='utf-8'))}{m[2]}</figure>"


raw = pathlib.Path(sys.argv[1]).read_text(encoding="utf-8")
body = (base64.b64decode(json.loads(raw)["data"]["bytes_b64"]).decode("utf-8")
        if raw.lstrip().startswith("{") else raw)
body = re.sub(r'<figure data-embed="node/([\w-]+)">(.*?)</figure>', figure, body, flags=re.S)
body = re.sub(r' · <span data-atom="mention".*?</span>', "", body)
body = body.replace(ANIM_URL, "vllm-animations.html")
body = re.sub(r"(<table>.*?</table>)", r'<div class="tw">\1</div>', body, flags=re.S)
h1 = re.search(r"<h1[^>]*>(.*?)</h1>\n?", body)
body = body.replace(h1[0], "")
toc = "".join(f'<li><a href="#{i}">{t}</a></li>'
              for i, t in re.findall(r'<h2 id="([^"]+)">(.*?)</h2>', body))
page = (here / "page.html").read_text(encoding="utf-8")
for k, v in {"TITLE": h1[1], "DOC_URL": DOC_URL, "TOC": toc, "BODY": body}.items():
    page = page.replace(f"<!--{k}-->", v)
out = here.parent.parent / "vllm-architecture.html"
out.write_bytes(page.encode("utf-8"))
print(f"wrote {out} ({len(page)} chars)")
