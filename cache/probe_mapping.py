"""Map topic cid (30xxxx) -> concept board code (88xxxx) probe."""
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


def fetch(url: str, referer: str = "", gbk: bool = False) -> tuple[int, str]:
    headers = {"Accept-Language": "zh-CN,zh;q=0.9"}
    if referer:
        headers["Referer"] = referer
    try:
        r = browser_get(url, headers=headers, timeout=25)
    except Exception as exc:  # noqa: BLE001
        log(f"[ERR] {url} -> {exc!r}")
        return 0, ""
    return r.status_code, r.content.decode("gb18030" if gbk else "utf-8", errors="replace")


def main() -> None:
    # 1) gn detail page by topic cid
    for cid in ("309121", "301096"):
        st, html = fetch(f"https://q.10jqka.com.cn/gn/detail/code/{cid}/", "https://q.10jqka.com.cn/gn/", gbk=True)
        log(f"[{st}] gn/detail/{cid} bytes={len(html)}")
        codes = sorted(set(re.findall(r"\b(88[0-9]{4})\b", html)))
        log("   88xxxx codes in page:", codes[:10])
        m = re.search(r"<title>(.*?)</title>", html, re.S)
        log("   title:", m.group(1).strip()[:60] if m else "n/a")

    # 2) basicapi guesses
    for url in (
        "https://basic.10jqka.com.cn/basicapi/concept/v1/info/?cid=309121",
        "https://basic.10jqka.com.cn/api/stockph/conceptinfo/?cid=309121",
        "https://basic.10jqka.com.cn/api/stockph/concept/?cid=309121",
        "https://basic.10jqka.com.cn/api/stockph/conceptdetail/?cid=309121",
    ):
        st, text = fetch(url, "https://basic.10jqka.com.cn/mobile/603296/concept.html")
        log(f"[{st}] {url} -> {text[:250]!r}")

    (CACHE / "probe_mapping_out.txt").write_text("\n".join(lines), encoding="utf-8")


if __name__ == "__main__":
    main()
