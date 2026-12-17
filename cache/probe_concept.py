"""Probe Tonghuashun F10 concept.html structure and related APIs."""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))

from core.http import browser_get  # noqa: E402

CACHE = Path(__file__).resolve().parent
CODE = "600519"


def decode(resp) -> str:
    raw = resp.content
    for enc in ("gbk", "gb18030", "utf-8"):
        try:
            return raw.decode(enc)
        except UnicodeDecodeError:
            continue
    return raw.decode("gbk", errors="replace")


def fetch(url: str, referer: str = "") -> tuple[int, str, bytes]:
    headers = {
        "Accept-Language": "zh-CN,zh;q=0.9",
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    }
    if referer:
        headers["Referer"] = referer
    resp = browser_get(url, headers=headers, timeout=25)
    return resp.status_code, decode(resp), resp.content


def main() -> None:
    page_url = f"https://basic.10jqka.com.cn/{CODE}/concept.html"
    status, text, raw = fetch(page_url, f"https://basic.10jqka.com.cn/{CODE}/")
    out = CACHE / f"concept_{CODE}.html"
    out.write_text(text, encoding="utf-8")
    print(f"status={status} bytes={len(raw)} saved={out}")
    m = re.search(r"<title>(.*?)</title>", text, re.I | re.S)
    print("title:", (m.group(1).strip() if m else "n/a")[:120])

    for kw in (
        "概念题材",
        "所属概念",
        "题材要点",
        "常规概念",
        "其他概念",
        "概念名称",
        "概念解析",
        "龙头股",
        "basicapi",
        "gn/detail",
        "concept",
    ):
        print(f"  count[{kw}]={text.count(kw)}")

    # Candidate API / resource URLs from HTML
    urls = set(re.findall(r"https?://[^\s\"'<>]+", text))
    paths = set(re.findall(r"/[a-zA-Z0-9_./%-]*(?:basicapi|concept|gn|theme|topic)[a-zA-Z0-9_./%-]*", text))
    interesting = sorted(
        u
        for u in (urls | paths)
        if any(k in u.lower() for k in ("concept", "basicapi", "gn/", "theme", "topic", "ajax"))
    )
    print("--- interesting urls/paths ---")
    for u in interesting[:80]:
        print(" ", u)

    # Table / structure hints
    ids = re.findall(r'id=["\']([^"\']+)["\']', text)
    classes = re.findall(r'class=["\']([^"\']+)["\']', text)
    print("--- id samples ---")
    for i in sorted(set(ids)):
        if any(k in i.lower() for k in ("concept", "gn", "theme", "topic", "main", "table")):
            print(" ", i)
    print("--- class samples ---")
    for c in sorted(set(classes)):
        if any(k in c.lower() for k in ("concept", "gn", "theme", "topic", "m_table", "board")):
            print(" ", c)

    # Probe likely JSON APIs (mirror operate/news patterns)
    market = "17"  # SSE for 600519
    candidates = [
        f"https://basic.10jqka.com.cn/basicapi/concept/?code={CODE}&market={market}",
        f"https://basic.10jqka.com.cn/basicapi/concept/index/?code={CODE}&market={market}",
        f"https://basic.10jqka.com.cn/basicapi/concept/v1/list/?code={CODE}&market={market}",
        f"https://basic.10jqka.com.cn/basicapi/f10/concept/?code={CODE}&market={market}",
        f"https://basic.10jqka.com.cn/{CODE}/concept.js",
        f"https://basic.10jqka.com.cn/apicallback/concept/{CODE}",
        f"https://basic.10jqka.com.cn/new/{CODE}/concept.html",
        f"https://d.10jqka.com.cn/v2/realhead/hs_{CODE}/last.js",
        f"https://basic.10jqka.com.cn/sys_region.php?code={CODE}",
    ]
    print("--- probe candidates ---")
    for url in candidates:
        try:
            st, body, _ = fetch(url, page_url)
            snippet = body[:200].replace("\n", " ")
            print(f"  [{st}] {url}")
            print(f"      {snippet}")
        except Exception as exc:  # noqa: BLE001
            print(f"  [ERR] {url} -> {exc}")

    # Parse concept table rows if present
    # Common structure: table with 概念名称 / 龙头股 / 概念解析
    rows = []
    # match name links to q.10jqka.com.cn/gn/detail
    for m in re.finditer(
        r'<a[^>]+href=["\']([^"\']*gn/detail[^"\']*)["\'][^>]*>(.*?)</a>',
        text,
        re.I | re.S,
    ):
        href, name = m.group(1), re.sub(r"<[^>]+>", "", m.group(2)).strip()
        if name:
            rows.append({"name": name, "href": href})
    print(f"--- concept links found: {len(rows)} ---")
    for row in rows[:30]:
        print(" ", row)

    summary = {
        "code": CODE,
        "page": page_url,
        "status": status,
        "concept_link_count": len(rows),
        "concepts": rows[:50],
        "interesting_urls": interesting[:50],
    }
    (CACHE / f"concept_{CODE}_summary.json").write_text(
        json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8"
    )


if __name__ == "__main__":
    main()
