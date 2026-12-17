"""Probe THS concept page across markets + emerging concept markup + concept sector API."""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))

from core.http import browser_get  # noqa: E402

CACHE = Path(__file__).resolve().parent
OUT = CACHE / "probe_concept_api_out3.txt"
lines: list[str] = []


def log(*args) -> None:
    lines.append(" ".join(str(a) for a in args))


def fetch(url: str, referer: str = "", gbk: bool = False) -> tuple[int, str]:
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
        return 0, ""
    text = resp.content.decode("gb18030" if gbk else "utf-8", errors="replace")
    return resp.status_code, text


def probe_stock(code: str) -> dict:
    page = f"https://basic.10jqka.com.cn/{code}/concept.html"
    st, text = fetch(page, f"https://basic.10jqka.com.cn/{code}/", gbk=True)
    mid = re.search(r'id="marketId"[^>]*value="([^"]*)"', text)
    info = {
        "code": code,
        "status": st,
        "bytes": len(text),
        "marketId": mid.group(1) if mid else None,
        "normal": text.count('class="gnName"'),
        "emerging_sec": 'id="emerging"' in text,
        "other": text.count('class="gnStockList"'),
    }
    if info["emerging_sec"]:
        m = re.search(r'<div class="m_box[^"]*" id="emerging".*?(?=<div class="m_box|<!-- F10 Content End)', text, re.S)
        info["emerging_html"] = m.group(0)[:4000] if m else ""
    return info


def main() -> None:
    for code in ("600519", "000001", "688981", "300750", "002230", "832566", "920002"):
        try:
            info = probe_stock(code)
        except Exception as exc:  # noqa: BLE001
            log(f"### {code} ERROR {exc!r}")
            continue
        log(f"### {code} marketId={info['marketId']} status={info['status']} bytes={info['bytes']} "
            f"normal={info['normal']} emergingSection={info['emerging_sec']} other={info['other']}")
        if info.get("emerging_html"):
            log("EMERGING HTML:")
            log(info["emerging_html"])

    # theme_key_points across markets
    log("\n=== theme_key_points market check ===")
    for subject in ("17-688981", "33-300750", "17-832566"):
        st, text = fetch(
            f"https://basic.10jqka.com.cn/fuyao/f10_stock_index/concept/v1/theme_key_points?subject={subject}",
            f"https://basic.10jqka.com.cn/{subject.split('-')[1]}/concept.html",
        )
        log(f"[{st}] subject={subject} -> {text[:220]!r}")

    # concept sector change JSONP: /quote/concept/single/
    log("\n=== /quote/concept/single/ ===")
    for cate in ("zdf", "zdf5", "zjlr"):
        url = f"https://basic.10jqka.com.cn/quote/concept/single/?cid=885761,885525&cate={cate}&jsonp=jsonp&callback=conceptzdf"
        st, text = fetch(url, "https://basic.10jqka.com.cn/600519/concept.html")
        log(f"[{st}] cate={cate} -> {text[:400]!r}")

    # conceptlist.php: stock within concept? try with different param sets
    log("\n=== conceptlist.php variants ===")
    for qs in (
        "code=600519&cid=885525",
        "code=000002&cid=885761",
        "cid=885525&code=600519&page=1&size=7",
    ):
        st, text = fetch(
            f"https://basic.10jqka.com.cn/ajax/stock/conceptlist.php?{qs}",
            "https://basic.10jqka.com.cn/600519/concept.html",
        )
        log(f"[{st}] {qs} -> {text[:600]!r}")

    OUT.write_text("\n".join(lines), encoding="utf-8")


if __name__ == "__main__":
    main()
