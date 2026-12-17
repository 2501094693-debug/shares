"""Probe batch quote endpoints for concept boards."""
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
    for url in (
        "https://d.10jqka.com.cn/multimarketreal/bk/886071_886070/10_199112",
        "https://d.10jqka.com.cn/multimarketreal/bk/886071/10_199112",
        "https://d.10jqka.com.cn/multimarketreal/bk/886071,886070/10_199112",
        "https://d.10jqka.com.cn/multimarketreal/bk/886071_886070_886048/10_199112",
    ):
        st, text = fetch(url, "https://basic.10jqka.com.cn/mobile/603296/concept.html")
        log(f"[{st}] {url} -> {text[:400]!r}")

    (CACHE / "probe_batch_board_out.txt").write_text("\n".join(lines), encoding="utf-8")


if __name__ == "__main__":
    main()
