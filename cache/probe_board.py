"""Probe concept board realtime endpoints + industry tab data."""
from __future__ import annotations

import json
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
    log("--- concept board realtime candidates ---")
    for url in (
        "https://d.10jqka.com.cn/v2/realhead/bk_886071/last.js",
        "https://d.10jqka.com.cn/v6/realhead/bk_886071/defer/last.js",
        "https://d.10jqka.com.cn/v6/line/bk_886071/01/last.js",
        "https://d.10jqka.com.cn/v6/line/bk_886071/01/today.js",
        "https://d.10jqka.com.cn/v4/time/48_886071/last.js",
    ):
        st, text = fetch(url, "https://basic.10jqka.com.cn/mobile/603296/concept.html")
        log(f"[{st}] {url} -> {text[:300]}")

    log("\n--- industry info in conceptdetail? ---")
    raw = (CACHE / "mobile_conceptdetail_603296.json").read_text(encoding="utf-8")
    obj = json.loads(raw)
    log("titles:")
    for it in obj["data"]:
        log(f"   cid={it['cid']} title={it['title']} label={[l['name'] for l in it['label']]} bond={it['bond']} best={it.get('best')!r}")

    (CACHE / "probe_board_out.txt").write_text("\n".join(lines), encoding="utf-8")


if __name__ == "__main__":
    main()
