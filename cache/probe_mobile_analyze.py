"""Analyze saved mobile concept page: classes, structure, possible chip grid."""
from __future__ import annotations

import re
from pathlib import Path

CACHE = Path(__file__).resolve().parent
t = (CACHE / "mobile_concept_603296.html").read_text(encoding="utf-8")
lines: list[str] = []
lines.append(f"len={len(t)}")

lines.append("--- classes ---")
cls = sorted(set(re.findall(r'class="([^"]+)"', t)))
for c in cls:
    lines.append("  " + c)

lines.append("--- ids ---")
for i in sorted(set(re.findall(r'id="([^"]+)"', t))):
    lines.append("  " + i)

lines.append("--- data-* attrs ---")
for d in sorted(set(re.findall(r'(data-[a-zA-Z-]+)="([^"]{0,80})"', t)))[:60]:
    lines.append(f"  {d[0]}={d[1]}")

lines.append("--- script srcs ---")
for s in re.findall(r'<script[^>]+src="([^"]+)"', t):
    lines.append("  " + s)

lines.append("--- hidden inputs ---")
for m in re.findall(r'<input[^>]*type="hidden"[^>]*>', t):
    lines.append("  " + m)

(CACHE / "mobile_concept_analyze.txt").write_text("\n".join(lines), encoding="utf-8")
