# Renders src/index.tpl.html -> public/index.html. Media URLs live in src/media.json.
import json, re, pathlib
root = pathlib.Path(__file__).parent
M = json.loads((root / "src/media.json").read_text())
t = (root / "src/index.tpl.html").read_text()
(root / "public/index.html").write_text(re.sub(r"\{\{(\w+)\}\}", lambda m: M[m.group(1)], t))
