"""Dump THS mobile F10 concept page for 603296 and extract its data sources."""
from __future__ import annotations

import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))

from core.http import browser_get  # noqa: E402

CACHE = Path(__file__).resolve().parent
CODE = "603296"


def main() -> None:
    url = f"https://basic.10jqka.com.cn/mobile/{CODE}/concept.html"
    headers = {
        "Accept-Language": "zh-CN,zh;q=0.9",
        "User-Agent": (
            "Mozilla/5.0 (iPhone; CPU iPhone OS 16_6 like Mac OS X) "
            "AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.6 Mobile/15E148 Safari/604.1"
        ),
    }
    resp = browse_url = browser_get(url, headers=headers, timeout=25)
    raw = browse_url.content
    text = None
    for enc in ("utf-8", "gb18030"):
        try:
            text = raw.decode(enc)
            break
        except UnicodeDecodeError:
            continue
    text = text or raw.decode("utf-8", errors="replace")
    out = CACHE / f"mobile_concept_{CODE}.html"
    out.write_text(text, encoding="utf-8")

    lines = [f"status={resp.status_code} bytes={len(raw)}"]
    lines.append("--- all urls/paths in page ---")
    paths = sorted(
        set(
            re.findall(
                r'["\']((?:https?:)?//[^"\']+|/[a-zA-Z0-9_./%-]{2,120})["\']', text
            )
        )
    )
    for p in paths:
        if any(k in p.lower() for k in ("concept", "fuyao", "basicapi", "api", "json")):
            lines.append("  " + p)
    lines.append("--- script blocks mentioning concept ---")
    for m in re.finditer(r"<script[^>]*>(.*?)</script>", text, re.S):
        body = m.group(1)
        if any(k in body for k in ("concept", "概念", "ajax", "fetch(")):
            lines.append(body[:2500])
    (CACHE / "probe_mobile_concept_dump.txt").write_text("\n".join(lines), encoding="utf-8")


if __name__ == "__main__":
    main()
