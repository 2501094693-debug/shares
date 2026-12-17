"""Probe THS F10 concept APIs: theme_key_points, attributes, and concept detail."""
from __future__ import annotations

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))

from core.http import browser_get  # noqa: E402

CACHE = Path(__file__).resolve().parent
OUT = CACHE / "probe_concept_api_out.txt"
lines: list[str] = []


def log(*args) -> None:
    msg = " ".join(str(a) for a in args)
    lines.append(msg)


def fetch(url: str, referer: str = "") -> tuple[int, str, bytes]:
    headers = {
        "Accept-Language": "zh-CN,zh;q=0.9",
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    }
    if referer:
        headers["Referer"] = referer
    try:
        resp = browser_get(url, headers=headers, timeout=25)
    except Exception as exc:  # noqa: BLE001
        log(f"[ERR] {url} -> {exc!r}")
        return 0, "", b""
    raw = resp.content
    text = raw.decode("utf-8", errors="replace")
    return resp.status_code, text, raw


def main() -> None:
    # 1. theme_key_points for 600519 (marketId=17 seen in page hidden input)
    log("=== theme_key_points ===")
    for subject in ("17-600519", "33-000001", "17-000001"):
        url = f"https://basic.10jqka.com.cn/fuyao/f10_stock_index/concept/v1/theme_key_points?subject={subject}"
        st, text, _ = fetch(url, "https://basic.10jqka.com.cn/600519/concept.html")
        log(f"[{st}] {url}")
        log(f"    {text[:1500]}")

    # 2. Inspect a SZ stock page for its marketId + emerging concepts
    log("\n=== SZ stock concept page (000001 平安银行) ===")
    page_url = "https://basic.10jqka.com.cn/000001/concept.html"
    st, text, _ = fetch(page_url, "https://basic.10jqka.com.cn/000001/")
    log(f"[{st}] {page_url} bytes={len(text)}")
    (CACHE / "concept_000001.html").write_text(text, encoding="utf-8")
    import re

    for m in re.finditer(r'<input[^>]+id="(marketId|stockCode|stockName|F002)"[^>]*>', text):
        log("   ", m.group(0))
    for kw in ("常规概念", "新兴概念", "其他概念", "题材要点", "概念对比", "gnContent", "gnStockList", "emerging"):
        log(f"   count[{kw}]={text.count(kw)}")

    # 3. Concept detail page from q.10jqka.com.cn (cid=885761 for 超级品牌)
    log("\n=== q.10jqka.com.cn concept detail ===")
    for url in (
        "https://q.10jqka.com.cn/gn/detail/code/885761/",
        "https://q.10jqka.com.cn/gn/detail/field/264648/order/desc/page/1/ajax/1/code/885761",
    ):
        st, text, _ = fetch(url, "https://q.10jqka.com.cn/gn/")
        log(f"[{st}] {url} bytes={len(text)}")
        log(f"    {text[:300]!r}")

    # 4. concept_v9.js 看有没有其他接口
    log("\n=== concept_v9.js ===")
    url = "https://s.thsi.cn/js/basic/stockph_v2/stock/concept_v9-2cd17f.js"
    st, text, _ = fetch(url, "https://basic.10jqka.com.cn/600519/concept.html")
    log(f"[{st}] {url} bytes={len(text)}")
    if st == 200:
        for kw in ("ajax", "url", "basicapi", "fuyao", "concept", "theme", "/"):
            pass
        for m in re.finditer(r'["\'](/[^"\']{3,120})["\']', text):
            pass
        paths = sorted(set(re.findall(r'["\'](/[a-zA-Z0-9_./%-]{3,120})["\']', text)))
        log("paths in js:")
        for p in paths[:60]:
            log("   ", p)

    OUT.write_text("\n".join(lines), encoding="utf-8")


if __name__ == "__main__":
    main()
