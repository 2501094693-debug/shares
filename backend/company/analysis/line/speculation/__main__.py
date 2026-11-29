"""CLI：区间涨停 / 炸板次数。

示例::

    python -m company.analysis.line.speculation 000001 --beg 2024-01-02
    python -m company.analysis.line.speculation 300750 --beg 20240102 --end 20241231
    python -m company.analysis.line.speculation 000001 --beg 2024-01-02 --history --json
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

_BACKEND = Path(__file__).resolve().parents[4]
if str(_BACKEND) not in sys.path:
    sys.path.insert(0, str(_BACKEND))

from company.analysis.line.speculation.service import analyze_boards


def _print_days(title: str, rows: list) -> None:
    print(f"  {title} {len(rows)} 次")
    for row in rows:
        extra = "  一字" if row.get("one_word") else ""
        print(
            f"    {row.get('date')}  "
            f"昨收 {row.get('prev_close')} → 涨停价 {row.get('limit_price')}  "
            f"高 {row.get('high')} 收 {row.get('close')}  "
            f"{row.get('pct'):+.2f}%{extra}"
        )


def _print_text(pack: dict) -> None:
    print(
        f"{pack.get('code')} {pack.get('name') or ''}  "
        f"[{pack.get('beg')} → {pack.get('end')}]  "
        f"共 {pack.get('count')} 个交易日  "
        f"（{'不复权' if pack.get('adjust') == 'none' else pack.get('adjust')}）"
    )
    print(
        f"  涨停 {pack.get('limit_up_count')}  "
        f"炸板 {pack.get('broken_count')}  "
        f"触板 {pack.get('touch_count')}  "
        f"一字 {pack.get('one_word_count')}"
    )
    _print_days("涨停", list(pack.get("limit_up") or []))
    _print_days("炸板", list(pack.get("broken") or []))


def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(description="统计区间涨停次数与炸板次数")
    p.add_argument("code", nargs="?", help="股票代码，如 000001")
    p.add_argument("--beg", default="", help="起始日期 YYYY-MM-DD 或 YYYYMMDD")
    p.add_argument("--end", default="", help="结束日期，默认今天")
    p.add_argument(
        "--adjust",
        default="none",
        help="qfq/hfq/none，默认不复权（涨停应用成交价）",
    )
    p.add_argument("--history", action="store_true", help="附带每日判定明细")
    p.add_argument("--json", action="store_true", help="输出完整 JSON")
    args = p.parse_args(argv)

    if not args.code or not args.beg:
        p.error("须提供 code 与 --beg")

    try:
        pack = analyze_boards(
            args.code,
            args.beg,
            args.end,
            adjust=args.adjust,
            return_history=args.history,
        )
    except Exception as exc:  # noqa: BLE001
        print(f"ERROR: {exc}", file=sys.stderr)
        return 1

    if args.json:
        print(json.dumps(pack, ensure_ascii=False, indent=2))
    else:
        _print_text(pack)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
