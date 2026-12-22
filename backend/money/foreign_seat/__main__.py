"""CLI 入口。

用法::

    python -m money.foreign_seat              # 扫最新一日并打印命中概况
    python -m money.foreign_seat daily 2026-12-22
    python -m money.foreign_seat backfill 5
    python -m money.foreign_seat profile gs
"""

from __future__ import annotations

import sys
from typing import Optional, Sequence

from money.foreign_seat import service


def _print_summary(summary: list[dict]) -> None:
    for s in summary:
        print(
            f"  {s['entity_label']}: 命中 {s['hit_count']} 条 / {s['stock_count']} 只"
            f" / 净额 {s['net_amt_yi']:+.4f} 亿"
        )


def main(argv: Optional[Sequence[str]] = None) -> None:
    args = list(sys.argv[1:] if argv is None else argv)
    cmd = args[0] if args else "daily"

    if cmd == "backfill":
        days = int(args[1]) if len(args) > 1 else 5
        out = service.backfill(days=days)
        print(f"回补交易日: {out.get('scanned')}，命中席位记录: {out.get('matched')}")
        _print_summary(out.get("summary") or [])
        return

    if cmd == "profile":
        entity = args[1] if len(args) > 1 else "gs"
        p = service.profile(entity)
        print(f"{p['entity_label']} 营业部: {p['department_name']} (orgcode={p['orgcode']})")
        print(f"  1年上榜次数: {p['year_list_count']}  概况: {p['summary']}")
        print(f"  胜率: {p['hold_win_rate']}")
        return

    date = args[1] if cmd == "daily" and len(args) > 1 else ""
    out = service.daily(date, refresh=bool(date))
    print(f"交易日 {out['date']} 命中 {out['matched']} 条席位记录")
    _print_summary(out.get("summary") or [])
    for r in out.get("rows") or []:
        print(
            f"  {r['date']} {r['code']} {r['stock_name']} | {r['entity_label']} {r['dept']}"
            f" | 买={r['buy']} 卖={r['sell']} 净={r['net']} | {r['reason']}"
        )


if __name__ == "__main__":
    main()
