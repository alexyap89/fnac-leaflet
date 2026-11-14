#!/usr/bin/env python3
"""Re-sync src/i18n/en.json html block from markup (data-i18n elements in src/head_body.html).
Run after editing English copy. Keys absent from en.json are ignored (they stay markup-only)."""
import json, re, html, pathlib
root = pathlib.Path(__file__).resolve().parents[1]
src = (root / "src/head_body.html").read_text()
markup = {}
for m in re.finditer(r'data-i18n="(k\d+)"[^>]*>(.*?)</(?:p|li|div|summary|h1|h2|span|button|a)>', src, re.S):
    txt = re.sub(r'<[^>]+>', '', m.group(2))
    markup[m.group(1)] = html.unescape(re.sub(r'\s+', ' ', txt)).strip()
n = 0
f = root / "src/i18n/en.json"
d = json.loads(f.read_text())
for k, v in markup.items():
    if k in d["html"] and d["html"][k] != v:
        d["html"][k] = v
        n += 1
f.write_text(json.dumps(d, ensure_ascii=False, indent=2) + "\n")
print("en.json synced:", n, "keys")
