"""Turn a Claude Docs HTML export of the document into documentation/vllm-architecture.html.

python wrap.py <export>

<export> is either the decoded HTML fragment or the export tool's raw JSON result
(data.bytes_b64). The export leaves embedded diagrams empty; each one whose JSX is
saved as widgets/<node id>.jsx is rendered here to static SVG. Links to the animation
artifact are pointed at the local vllm-animations.html, and scene anchors that were
renamed are rewritten with tools/animations/renamed-anchors.json.
"""
import base64
import json
import pathlib
import re
import sys

DOCUMENT_URL = "https://claude.ai/artifact/L1gM1ycXSzaN3vZemxjhNa"
ANIMATIONS_URL = "https://claude.ai/artifact/HFA5qYWK299UpbFfNkPVav"
CAMEL_CASE_ATTRIBUTES = {"fontSize": "font-size", "fontWeight": "font-weight", "strokeWidth": "stroke-width",
                         "markerEnd": "marker-end", "textAnchor": "text-anchor"}
here = pathlib.Path(__file__).parent
RENAMED_ANCHORS = json.loads((here.parent / "animations" / "renamed-anchors.json").read_text(encoding="utf-8"))


def jsx_to_svg(code):
    preamble = code.split("return <svg")[0]
    constants = {name: eval(value) for name, value in re.findall(r"(\w+) = (-?[\d.]+|'[^']*')", preamble)}
    helpers = {name: (re.findall(r"\w+", parameters), body)
               for name, parameters, body in re.findall(r"const (\w+) = \(([^)]*)\) => (<.*?/>);", preamble)}

    def evaluate_attributes(markup, scope):
        return re.sub(r"(\w+)=\{([^{}]+)\}", lambda match: f"{match[1]}='{eval(match[2], {}, scope)}'", markup)

    def call_helper(match):
        parameters, body = helpers[match[1]]
        return evaluate_attributes(body, constants | dict(zip(parameters, eval(f"[{match[2]}]", {}, constants))))

    svg = re.search(r"return (<svg.*</svg>);", code, re.S)[1]
    svg = evaluate_attributes(re.sub(r"\{(\w+)\(([^)]*)\)\}", call_helper, svg), constants)
    for camel_case, kebab_case in CAMEL_CASE_ATTRIBUTES.items():
        svg = re.sub(rf"\b{camel_case}=", f"{kebab_case}=", svg)
    svg = re.sub(r" data-claude-[\w-]+='[^']*'", "", svg)
    assert "{" not in svg and "}" not in svg, "unhandled JSX expression"
    return svg


def figure(match):
    jsx = here / "widgets" / f"{match[1]}.jsx"
    if not jsx.exists():
        print(f"warning: no widgets/{match[1]}.jsx; the diagram is left out")
        return match[0]
    return f"<figure>{jsx_to_svg(jsx.read_text(encoding='utf-8'))}{match[2]}</figure>"


def rename_animation_anchor(match):
    return "vllm-animations.html#" + RENAMED_ANCHORS.get(match[1], match[1])


if __name__ == "__main__":
    raw = pathlib.Path(sys.argv[1]).read_text(encoding="utf-8")
    body = (base64.b64decode(json.loads(raw)["data"]["bytes_b64"]).decode("utf-8")
            if raw.lstrip().startswith("{") else raw)
    body = re.sub(r'<figure data-embed="node/([\w-]+)">(.*?)</figure>', figure, body, flags=re.S)
    body = re.sub(r' · <span data-atom="mention".*?</span>', "", body)
    body = body.replace(ANIMATIONS_URL, "vllm-animations.html")
    body = re.sub(r"vllm-animations\.html#([\w-]+)", rename_animation_anchor, body)
    body = re.sub(r"(<table>.*?</table>)", r'<div class="table-wrapper">\1</div>', body, flags=re.S)
    heading = re.search(r"<h1[^>]*>(.*?)</h1>\n?", body)
    body = body.replace(heading[0], "")
    table_of_contents = "".join(f'<li><a href="#{anchor}">{title}</a></li>'
                                for anchor, title in re.findall(r'<h2 id="([^"]+)">(.*?)</h2>', body))
    page = (here / "page.html").read_text(encoding="utf-8")
    for placeholder, value in {"TITLE": heading[1], "DOCUMENT_URL": DOCUMENT_URL,
                               "TABLE_OF_CONTENTS": table_of_contents, "BODY": body}.items():
        page = page.replace(f"<!--{placeholder}-->", value)
    output_path = here.parent.parent / "vllm-architecture.html"
    output_path.write_bytes(page.encode("utf-8"))
    print(f"wrote {output_path} ({len(page)} chars)")
