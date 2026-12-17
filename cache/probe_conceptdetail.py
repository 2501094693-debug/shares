"""Fetch mobile F10 conceptdetail API and inspect JSON structure."""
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
    for code in ("603296", "600519", "000001"):
        url = f"https://basic.10jqka.com.cn/api/stockph/conceptdetail/{code}/"
        st, text = fetch(url, f"https://basic.10jqka.com.cn/mobile/{code}/concept.html")
        log(f"### [{st}] {url} bytes={len(text)}")
        (CACHE / f"mobile_conceptdetail_{code}.json").write_text(text, encoding="utf-8")
        try:
            obj = json.loads(text)
        except Exception as exc:  # noqa: BLE001
            log("  not json:", exc, text[:300])
            continue
        log("  top keys:", list(obj.keys()))
        data = obj.get("data")
        log("  data len:", len(data) if isinstance(data, list) else data)
        if isinstance(data, list) and data:
            first = data[0]
            log("  item keys:", list(first.keys()))
            log("  item[0]:", json.dumps(first, ensure_ascii=False)[:1500])
            log("  all names/quotes:")
            for it in data:
                log(f"    cid={it.get('cid')} name={it.get('name')} quote={it.get('quote')} "
                    f"label={it.get('label')}")
    (CACHE / "probe_conceptdetail_out.txt").write_text("\n".join(lines), encoding="utf-8")


if __name__ == "__main__":
    main()
