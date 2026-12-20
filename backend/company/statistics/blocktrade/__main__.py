"""大宗交易：个股大宗成交记录与汇总。

    python -m company.statistics.blocktrade 600519
    python -m company.statistics.blocktrade 600519 --limit 20 --json
    python -m company.statistics.blocktrade 000001 --refresh
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

_BACKEND = Path(__file__).resolve().parents[3]
if str(_BACKEND) not in sys.path:
    sys.path.insert(0, str(_BACKEND))

from company.statistics.blocktrade.history import fetch_block_trade


def _print_rows(data: dict) -> None:
    title = f"{data.get('code') or ''} {data.get('name') or ''}".strip()
    summary = data.get("summary") or {}
    print(f"{title}  {data.get('label') or '大宗交易'}  {data.get('count') or 0} 笔")
    if summary:
        print(
            f"区间 {summary.get('first_day') or ''} ~ {summary.get('last_day') or ''}  "
            f"累计 {summary.get('total_amount_fmt') or ''}  "
            f"溢价 {summary.get('premium_count')} 折价 {summary.get('discount_count')} "
            f"平价 {summary.get('flat_count')}  平均折溢价 {summary.get('avg_premium_fmt') or ''}"
        )
    print()
    print(
        f"{'日期':<12}{'成交价':>10}{'折溢价':>10}{'成交量':>12}"
        f"{'成交额':>12}  买卖营业部"
    )
    print("-" * 90)
    for item in data.get("items") or []:
        parties = f"{item.get('buyer') or ''} ← {item.get('seller') or ''}"
        print(
            f"{str(item.get('time') or ''):<12}"
            f"{str(item.get('price_fmt') or ''):>10}"
            f"{str(item.get('premium_fmt') or ''):>10}"
            f"{str(item.get('volume_fmt') or ''):>12}"
            f"{str(item.get('amount_fmt') or ''):>12}  {parties}"
        )


def main() -> int:
    try:
        sys.stdout.reconfigure(encoding="utf-8")
    except Exception:  # noqa: BLE001
        pass
    try:
        sys.stderr.reconfigure(encoding="utf-8")
    except Exception:  # noqa: BLE001
        pass

    parser = argparse.ArgumentParser(description="大宗交易：个股大宗成交记录与汇总")
    parser.add_argument("code", help="股票代码，如 600519")
    parser.add_argument(
        "--limit",
        type=int,
        default=20,
        help="最近成交记录条数（预览默认 20；接口默认 500）",
    )
    parser.add_argument("--refresh", action="store_true")
    parser.add_argument("--json", action="store_true")
    args = parser.parse_args()

    try:
        data = fetch_block_trade(args.code, limit=args.limit, force=args.refresh)
    except Exception as exc:  # noqa: BLE001
        print(f"查询失败: {exc}", file=sys.stderr)
        return 1

    if args.json:
        print(json.dumps(data, ensure_ascii=False, indent=2))
    else:
        _print_rows(data)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
