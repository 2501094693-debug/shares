"""Fetch mobile F10 concept JS (gn-f58fd5.js) and extract its API endpoints."""
from __future__ import annotations

import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))

from core.http import browser_get  # noqa: E402

CACHE = Path(__file__).resolve().parent
lines: list[str] = []


def log(*a) -> None:
    lines.append(" ".join(str(x) for x in a))


def fetch(url: str, referer: str = "") -> tuple[int, str]:
    headers = {"Accept-Language": "zh-CN,zh;q=0.9"}
    if referer:
        headers["Referer"] = referer
    try:
        r = browser_get(url, headers=headers, timeout=25)
    except Exception as exc:  # noqa: BLE001
        log(f"[ERR] {url} -> {exc!r}")
        return 0, ""
    return r.status_code, r.content.decode("utf-8", errors="replace")


def main() -> None:
    js_url = "https://s.thsi.cn/js/basic/stockph_v2/gn-f58fd5.js"
    st, js = fetch(js_url, "https://basic.10jqka.com.cn/mobile/603296/concept.html")
    log(f"[{st}] {js_url} bytes={len(js)}")
    (CACHE / "gn-f58fd5.js").write_text(js, encoding="utf-8")

    log("--- urls / paths ---")
    for p in sorted(set(re.findall(r'["\']((?:https?:)?//[^"\']+|/[a-zA-Z0-9_.\-/%]{2,140}|[a-zA-Z0-9_.\-/]*(?:ajax|api|concept|fuyao)[a-zA-Z0-9_.\-/%?=&]*)["\']', js))):
        if any(k in p.lower() for k in ("ajax", "api", "concept", "fuyao", "?")):
            log("  " + p)

    log("--- contexts: $.ajax / getJSON / url: ---")
    for m in re.finditer(r"(url\s*:|\\$\.(?:ajax|get|post|getJSON)|\$\.getScript)", js):
        i = m.start()
        log("  ..." + js[max(0, i - 250):i + 400].replace("\n", " "))
        log("  ---")

    (CACHE / "probe_mobile_js_out.txt").write_text("\n".join(lines), encoding="utf-8")


if __name__ == "__main__":
    main()
