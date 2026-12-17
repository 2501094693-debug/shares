"""Probe quote endpoints used by mobile F10 concept chips (percent + board realtime)."""
from __future__ import annotations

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
    urls = [
        "https://d.10jqka.com.cn/v4/time/48_886071/last.js",
        "https://d.10jqka.com.cn/multimarketreal/hs/886071_603296_920876/10_199112",
        "https://d.10jqka.com.cn/multimarketreal/hs/886071/10_199112",
        "https://d.10jqka.com.cn/v2/realhead/hs_603296/last.js",
        "https://d.10jqka.com.cn/v2/realhead/hs_886071/last.js",
        "https://d.10jqka.com.cn/v6/realhead/hs_886071/defer/last.js",
    ]
    for url in urls:
        st, text = fetch(url, "https://basic.10jqka.com.cn/mobile/603296/concept.html")
        log(f"[{st}] {url}")
        log(f"    {text[:500]}")

    (CACHE / "probe_quote_out.txt").write_text("\n".join(lines), encoding="utf-8")


if __name__ == "__main__":
    main()
