"""Probe BJ market subject + concept detail page (q.10jqka.com.cn/gn/detail)."""
from __future__ import annotations

import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))

from core.http import browser_get  # noqa: E402

CACHE = Path(__file__).resolve().parent
OUT = CACHE / "probe_concept_api_out4.txt"
lines: list[str] = []


def log(*args) -> None:
    lines.append(" ".join(str(a) for a in args))


def fetch(url: str, referer: str = "", gbk: bool = False) -> tuple[int, str]:
    headers = {"Accept-Language": "zh-CN,zh;q=0.9"}
    if referer:
        headers["Referer"] = referer
    try:
        resp = browser_get(url, headers=headers, timeout=25)
    except Exception as exc:  # noqa: BLE001
        log(f"[ERR] {url} -> {exc!r}")
        return 0, ""
    text = resp.content.decode("gb18030" if gbk else "utf-8", errors="replace")
    return resp.status_code, text


def main() -> None:
    # 1. BJ theme_key_points with 145 / 151
    log("=== theme_key_points BJ ===")
    for subject in ("145-832566", "151-920002"):
        st, text = fetch(
            f"https://basic.10jqka.com.cn/fuyao/f10_stock_index/concept/v1/theme_key_points?subject={subject}",
        )
        log(f"[{st}] {subject} -> {text[:200]!r}")

    # 2. concept detail page: constituents
    log("\n=== q.10jqka.com.cn/gn/detail/code/885761 (超级品牌) ===")
    st, html = fetch("https://q.10jqka.com.cn/gn/detail/code/885761/", "https://q.10jqka.com.cn/gn/", gbk=True)
    log(f"[{st}] bytes={len(html)}")
    m = re.search(r"<title>(.*?)</title>", html, re.S)
    log("title:", m.group(1).strip()[:80] if m else "n/a")
    for kw in ("概念解析", "成分股", "概念资讯", "board-hq", "m-table", "板块龙头", "gnContent"):
        log(f"  count[{kw}]={html.count(kw)}")
    table = re.search(r'<table[^>]*class="[^"]*m-table[^"]*".*?</table>', html, re.S)
    if table:
        seg = table.group(0)
        heads = re.findall(r"<th[^>]*>(.*?)</th>", seg, re.S)
        log("  table heads:", [re.sub(r"<[^>]+>", "", h).strip() for h in heads])
        rows = re.findall(r"<tr[^>]*>(.*?)</tr>", seg, re.S)
        log(f"  rows={len(rows)}")
        for row in rows[1:4]:
            cells = [
                re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", c)).strip()
                for c in re.findall(r"<td[^>]*>(.*?)</td>", row, re.S)
            ]
            log("   row:", cells)
    # 概念简介区块
    for pat in (r'class="board-[^"]*"[^>]*>(.*?)<', r'id="gn-detail[^"]*"'):
        pass
    sni = re.search(r'<div class="board-detail[^"]*">(.*?)</div>', html, re.S)
    log("  board-detail:", (re.sub(r"<[^>]+>", " ", sni.group(1)).strip()[:300] if sni else "n/a"))

    OUT.write_text("\n".join(lines), encoding="utf-8")


if __name__ == "__main__":
    main()
