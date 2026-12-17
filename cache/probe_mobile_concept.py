"""Probe THS mobile F10 concept page (相关概念 chips) for 603296 华勤技术."""
from __future__ import annotations

import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))

from core.http import browser_get  # noqa: E402

CACHE = Path(__file__).resolve().parent
OUT = CACHE / "probe_mobile_concept_out.txt"
lines: list[str] = []

CODE = "603296"  # 华勤技术 (SH)


def log(*args) -> None:
    lines.append(" ".join(str(a) for a in args))


def fetch(url: str, referer: str = "") -> tuple[int, str]:
    headers = {
        "Accept-Language": "zh-CN,zh;q=0.9",
        "User-Agent": (
            "Mozilla/5.0 (iPhone; CPU iPhone OS 16_6 like Mac OS X) "
            "AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.6 Mobile/15E148 Safari/604.1"
        ),
    }
    if referer:
        headers["Referer"] = referer
    try:
        resp = browser_get(url, headers=headers, timeout=25)
    except Exception as exc:  # noqa: BLE001
        log(f"[ERR] {url} -> {exc!r}")
        return 0, ""
    raw = resp.content
    for enc in ("utf-8", "gb18030"):
        try:
            return resp.status_code, raw.decode(enc)
        except UnicodeDecodeError:
            continue
    return resp.status_code, raw.decode("utf-8", errors="replace")


def main() -> None:
    candidates = [
        f"https://basic.10jqka.com.cn/mobile/{CODE}/concept.html",
        f"https://basic.10jqka.com.cn/mobile/{CODE}/index.html",
        f"https://basic.10jqka.com.cn/{CODE}/concept.html",
        f"https://m.10jqka.com.cn/f10/{CODE}/concept.html",
        f"https://basic.10jqka.com.cn/app/{CODE}/concept.html",
    ]
    for url in candidates:
        st, text = fetch(url, "https://m.10jqka.com.cn/")
        log(f"[{st}] {url} bytes={len(text)}")
        if st == 200 and text:
            m = re.search(r"<title>(.*?)</title>", text, re.S)
            log("   title:", (m.group(1).strip() if m else "n/a")[:100])
            for kw in ("相关概念", "所属产业", "概念题材", "消费电子"):
                c = text.count(kw)
                if c:
                    log(f"   count[{kw}]={c}")
            if "相关概念" in text:
                (CACHE / f"mobile_concept_{CODE}.html").write_text(text, encoding="utf-8")
                paths = sorted(set(re.findall(r'["\'](/[a-zA-Z0-9_./%-]*(?:concept|fuyao|basicapi)[a-zA-Z0-9_./%?=&-]*)["\']', text)))
                log("   api-ish paths in page:")
                for p in paths[:40]:
                    log("      ", p)

    # fuyao-style guesses for related concepts
    log("\n=== fuyao related concept guesses ===")
    guesses = [
        f"https://basic.10jqka.com.cn/fuyao/f10_stock_index/concept/v1/related_concept?subject=17-{CODE}",
        f"https://basic.10jqka.com.cn/fuyao/f10_stock_index/concept/v1/concept_list?subject=17-{CODE}",
        f"https://basic.10jqka.com.cn/fuyao/f10_stock_index/concept/v1/related_concepts?subject=17-{CODE}",
        f"https://basic.10jqka.com.cn/fuyao/f10_stock_index/concept/v1/concept_plate?subject=17-{CODE}",
        f"https://basic.10jqka.com.cn/fuyao/f10_stock_index/mobile/concept/v1/related_concept?subject=17-{CODE}",
        f"https://basic.10jqka.com.cn/basicapi/concept/related/?code={CODE}&market=17",
        f"https://basic.10jqka.com.cn/basicapi/stock/concept/?code={CODE}&market=17",
        f"https://basic.10jqka.com.cn/basicapi/concept/v1/related/?code={CODE}&market=17",
    ]
    for url in guesses:
        st, text = fetch(url, f"https://basic.10jqka.com.cn/{CODE}/concept.html")
        log(f"[{st}] {url} -> {text[:300]!r}")

    OUT.write_text("\n".join(lines), encoding="utf-8")


if __name__ == "__main__":
    main()
