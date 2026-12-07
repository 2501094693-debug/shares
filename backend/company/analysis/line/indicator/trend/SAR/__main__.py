"""CLI：区间 SAR。

示例::

    python -m company.analysis.line.indicator.trend.SAR 600519 --beg 2024-01-02
    python -m company.analysis.line.indicator.trend.SAR 600519 --beg 20240102 --end 20241231
    python -m company.analysis.line.indicator.trend.SAR 600519 --beg 2024-01-02 --acceleration 0.02 --maximum 0.2 --json
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

_BACKEND = Path(__file__).resolve().parents[6]
if str(_BACKEND) not in sys.path:
    sys.path.insert(0, str(_BACKEND))

from company.analysis.line.indicator.trend.SAR.core import DEFAULT_ACCELERATION, DEFAULT_MAXIMUM
from company.analysis.line.indicator.trend.SAR.service import analyze_sar


def _trend_text(trend: int | None) -> str:
    if trend == 1:
        return "多"
    if trend == -1:
        return "空"
    return "-"


def _print_text(pack: dict) -> None:
    print(
        f"{pack.get('code')} {pack.get('name') or ''}  "
        f"[{pack.get('beg')} → {pack.get('end')}]  "
        f"共 {pack.get('count')} 个交易日  "
        f"（{'前复权' if pack.get('adjust') == 'qfq' else pack.get('adjust')}）"
    )
    print(
        f"  参数: acceleration={pack.get('acceleration')}  "
        f"maximum={pack.get('maximum')}"
    )
    latest = pack.get("latest") or {}
    print(
        f"  最新 {latest.get('date')}:  "
        f"close={latest.get('close')}  "
        f"SAR={latest.get('sar')}  "
        f"趋势={_trend_text(latest.get('trend'))}  "
        f"AF={latest.get('af')}"
    )
    items = list(pack.get("items") or [])
    if len(items) <= 8:
        show = items
    else:
        show = items[:3] + [{"date": "…"}] + items[-3:]
    for row in show:
        if row.get("date") == "…":
            print("    …")
            continue
        print(
            f"    {row.get('date')}  "
            f"SAR={row.get('sar')}  趋势={_trend_text(row.get('trend'))}  "
            f"AF={row.get('af')}  反转={row.get('reversal')}"
        )


def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(description="区间日线 SAR")
    p.add_argument("code", nargs="?", help="股票代码，如 600519")
    p.add_argument("--beg", default="", help="起始日期 YYYY-MM-DD 或 YYYYMMDD")
    p.add_argument("--end", default="", help="结束日期，默认今天")
    p.add_argument(
        "--acceleration",
        type=float,
        default=DEFAULT_ACCELERATION,
        help="加速因子初值与增量，默认 0.02",
    )
    p.add_argument(
        "--maximum",
        type=float,
        default=DEFAULT_MAXIMUM,
        help="加速因子上限，默认 0.20",
    )
    p.add_argument("--adjust", default="qfq", help="qfq/hfq/none，默认前复权")
    p.add_argument("--json", action="store_true", help="输出完整 JSON")
    args = p.parse_args(argv)

    if not args.code or not args.beg:
        p.error("须提供 code 与 --beg")

    try:
        pack = analyze_sar(
            args.code,
            args.beg,
            args.end,
            acceleration=args.acceleration,
            maximum=args.maximum,
            adjust=args.adjust,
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
