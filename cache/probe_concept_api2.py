"""Probe THS F10 concept page/API structure, phase 2."""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))

from core.http import browser_get  # noqa: E402

CACHE = Path(__file__).resolve().parent
OUT = CACHE / "probe_concept_api_out2.txt"
lines: list[str] = []


def log(*args) -> None:
    msg = " ".join(str(a) for a in args)
    lines.append(msg)


def fetch(url: str, referer: str = "", gbk: bool = False) -> tuple[int, str, bytes]:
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
    if gbk:
        text = raw.decode("gb18030", errors="replace")
    else:
        text = raw.decode("utf-8", errors="replace")
    return resp.status_code, text, raw


def parse_page(html: str, code: str) -> dict:
    """Parse 常规概念 / 新兴概念 / 其他概念 tables from concept.html."""
    out: dict = {"code": code, "normal": [], "emerging": [], "other": [], "compare": []}

    def section(mid: str) -> str:
        m = re.search(
            rf'<div class="m_box[^"]*" id="{mid}".*?(?=<div class="m_box|<!-- F10 Content End)',
            html,
            re.S,
        )
        return m.group(0) if m else ""

    normal = section("concept")
    for tr in re.finditer(r"<tr>(.*?)</tr>", normal, re.S):
        row = tr.group(1)
        name_m = re.search(r'class="gnName"[^>]*clid="(\d+)"[^>]*>\s*(.*?)\s*</td>', row, re.S)
        if not name_m:
            continue
        cid, name = name_m.group(1), re.sub(r"<[^>]+>", "", name_m.group(2)).strip()
        leaders = [
            {"code": c, "name": re.sub(r"<[^>]+>", "", n).strip()}
            for c, n in re.findall(
                r'class="gnltg"[^>]*code="(\d+)"[^>]*>(.*?)</a>', row, re.S
            )
        ]
        desc_m = re.search(r'<div class="tdContent">(.*?)</div>', row, re.S)
        desc_full_m = re.search(
            r'<div class="scrollbar-macosx[^"]*">.*?</div>\s*(.*?)\s*</div>', row, re.S
        )
        out["normal"].append(
            {
                "cid": cid,
                "name": name,
                "leaders": leaders,
                "summary": re.sub(r"<[^>]+>", "", desc_m.group(1)).replace("\xa0", " ").strip()
                if desc_m
                else "",
                "detail": re.sub(r"<[^>]+>", "", desc_full_m.group(1)).strip()
                if desc_full_m
                else "",
            }
        )

    other = section("other")
    for tr in re.finditer(r"<tr>(.*?)</tr>", other, re.S):
        row = tr.group(1)
        name_m = re.search(
            r'class="gnStockList"[^>]*tag="([^"]*)"[^>]*cid="(\d+)"[^>]*>\s*(.*?)\s*</td>',
            row,
            re.S,
        )
        if not name_m:
            continue
        desc_m = re.search(r'<div class="tdContent[^"]*">(.*?)</div>', row, re.S)
        out["other"].append(
            {
                "cid": name_m.group(2),
                "name": re.sub(r"<[^>]+>", "", name_m.group(3)).strip(),
                "tag": name_m.group(1),
                "summary": re.sub(r"<[^>]+>", "", desc_m.group(1)).replace("\xa0", " ").strip()
                if desc_m
                else "",
            }
        )

    # 概念对比 ul
    for m in re.finditer(
        r'<a[^>]*topStock="([^"]*)"[^>]*cid="(\d+)"[^>]*tag="([^"]*)">', html, re.S
    ):
        out["compare"].append(
            {
                "cid": m.group(2),
                "name": m.group(3),
                "top_stocks": [c for c in m.group(1).split(",") if c],
            }
        )
    return out


def main() -> None:
    # 1. 000001 (SZ) page, GBK decode, full parse
    log("=== 000001 (SZ) concept page, GBK ===")
    page_url = "https://basic.10jqka.com.cn/000001/concept.html"
    st, text, _ = fetch(page_url, "https://basic.10jqka.com.cn/000001/", gbk=True)
    (CACHE / "concept_000001.html").write_text(text, encoding="utf-8")
    log(f"[{st}] bytes={len(text)}")
    for m in re.finditer(r'<input[^>]+id="(marketId|stockCode|stockName)"[^>]*>', text):
        log("   ", m.group(0))
    for kw in ("常规概念", "新兴概念", "其他概念", "题材要点", "概念对比", "emerging"):
        log(f"   count[{kw}]={text.count(kw)}")
    parsed = parse_page(text, "000001")
    (CACHE / "concept_000001_parsed.json").write_text(
        json.dumps(parsed, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    log(f"   normal={len(parsed['normal'])} emerging={len(parsed['emerging'])} "
        f"other={len(parsed['other'])} compare={len(parsed['compare'])}")
    for row in parsed["normal"][:3]:
        log("    normal row:", json.dumps(row, ensure_ascii=False)[:300])
    for row in parsed["other"][:3]:
        log("    other row:", json.dumps(row, ensure_ascii=False)[:300])

    # 2. 600519 GBK parse too (for consistency check)
    log("\n=== 600519 (SH) parse check ===")
    st, text, _ = fetch(
        "https://basic.10jqka.com.cn/600519/concept.html",
        "https://basic.10jqka.com.cn/600519/",
        gbk=True,
    )
    parsed = parse_page(text, "600519")
    log(f"[{st}] normal={len(parsed['normal'])} emerging={len(parsed['emerging'])} "
        f"other={len(parsed['other'])} compare={len(parsed['compare'])}")
    for row in parsed["normal"]:
        log("    ", row["cid"], row["name"], "| leaders:", [l["name"] for l in row["leaders"]])
    for row in parsed["other"]:
        log("    other:", row["cid"], row["name"])

    # 3. concept_v9.js context around conceptlist.php / quote/concept/single
    log("\n=== concept_v9.js contexts ===")
    st, js, _ = fetch(
        "https://s.thsi.cn/js/basic/stockph_v2/stock/concept_v9-2cd17f.js",
        "https://basic.10jqka.com.cn/600519/concept.html",
    )
    for kw in ("conceptlist.php", "quote/concept/single", "concept_v2/pc/history"):
        idx = js.find(kw)
        log(f"--- {kw} @ {idx} ---")
        if idx >= 0:
            log(js[max(0, idx - 600) : idx + 600])

    # 4. Probe conceptlist.php with guess params
    log("\n=== conceptlist.php probes ===")
    for qs in (
        "cid=885761",
        "code=600519&cid=885761",
        "cid=885761&count=20",
        "code=600519",
    ):
        url = f"https://basic.10jqka.com.cn/ajax/stock/conceptlist.php?{qs}"
        st, body, _ = fetch(url, "https://basic.10jqka.com.cn/600519/concept.html")
        log(f"[{st}] {url} -> {body[:400]!r}")

    OUT.write_text("\n".join(lines), encoding="utf-8")


if __name__ == "__main__":
    main()
