"""End-to-end verify: cid -> board code -> today's percent for chips."""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))

from core.http import browser_get  # noqa: E402

CACHE = Path(__file__).resolve().parent
lines: list[str] = []


def log(*a) -> None:
    lines.append(" ".join(str(x) for x in a))


def fetch(url: str, referer: str = "", gbk: bool = False) -> str:
    headers = {"Accept-Language": "zh-CN,zh;q=0.9"}
    if referer:
        headers["Referer"] = referer
    r = browser_get(url, headers=headers, timeout=25)
    return r.content.decode("gb18030" if gbk else "utf-8", errors="replace")


def board_of(cid: int) -> str | None:
    html = fetch(f"https://q.10jqka.com.cn/gn/detail/code/{cid}/", "https://q.10jqka.com.cn/gn/", gbk=True)
    m = re.search(r"\b(88[0-9]{4})\b", html)
    return m.group(1) if m else None


def percent_of(board: str) -> dict:
    text = fetch(f"https://d.10jqka.com.cn/v2/realhead/bk_{board}/last.js")
    i = text.find("{")
    obj = json.loads(text[i:text.rfind(")")])
    items = obj.get("items", obj)
    return {"name": items.get("name"), "zdf": items.get("199112"), "price": items.get("10")}


def main() -> None:
    obj = json.loads((CACHE / "mobile_conceptdetail_603296.json").read_text(encoding="utf-8"))
    for it in obj["data"][:8]:
        board = board_of(it["cid"])
        pct = percent_of(board) if board else {}
        log(f"{it['title']:<12} cid={it['cid']} board={board} zdf={pct.get('zdf')}%")
    (CACHE / "probe_verify_out.txt").write_text("\n".join(lines), encoding="utf-8")


if __name__ == "__main__":
    main()
