from __future__ import annotations

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))

from core.http import browser_get  # noqa: E402

CACHE = Path(__file__).resolve().parent


def dump(code: str) -> None:
    r = browser_get(
        f"https://basic.10jqka.com.cn/api/stockph/conceptdetail/{code}/",
        headers={"Accept-Language": "zh-CN"},
        timeout=25,
    )
    obj = json.loads(r.content.decode("utf-8", "replace"))
    lines = [f"# {code} n={len(obj['data'])}"]
    for it in obj["data"]:
        labels = [l["name"] for l in it["label"]]
        leaders = [d["code"] for g in it["leader"] for d in g["data"]]
        lines.append(
            f"cid={it['cid']} title={it['title']} quote={it['quote']} "
            f"labels={labels} bond={it['bond']} leaders={leaders}"
        )
    (CACHE / f"cd_{code}.txt").write_text("\n".join(lines), encoding="utf-8")


for c in ("300750", "002594"):
    dump(c)
