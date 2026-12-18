"""CLI：区间均线三维分析。

示例::

    python -m company.analysis.line.indicator.normal.average_line 600519 --beg 2024-01-02
    python -m company.analysis.line.indicator.normal.average_line 600519 --beg 20240102 --end 20241231
    python -m company.analysis.line.indicator.normal.average_line 600519 --beg 2024-01-02 --periods 5,10,20 --json
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

_BACKEND = Path(__file__).resolve().parents[6]
if str(_BACKEND) not in sys.path:
    sys.path.insert(0, str(_BACKEND))

from company.analysis.line.indicator.normal.average_line.core import (
    DEFAULT_PERIODS,
    DEFAULT_PRICE_FIELD,
)
from company.analysis.line.indicator.normal.average_line.service import (
    analyze_ma_alignment,
)


def _parse_periods(raw: str) -> tuple[int, ...] | None:
    text = str(raw or "").strip()
    if not text:
        return None
    parts = [p.strip() for p in text.replace("，", ",").split(",") if p.strip()]
    if not parts:
        return None
    return tuple(int(p) for p in parts)


def _print_text(pack: dict) -> None:
    print(
        f"{pack.get('code')} {pack.get('name') or ''}  "
        f"[{pack.get('beg')} → {pack.get('end')}]  "
        f"共 {pack.get('count')} 个交易日  "
        f"（{'前复权' if pack.get('adjust') == 'qfq' else pack.get('adjust')}）"
    )
    print(f"  参数: periods={pack.get('periods')}  price_field={pack.get('price_field')}")
    latest = pack.get("latest") or {}
    periods = list(pack.get("periods") or [])
    ma_bits = "  ".join(f"MA{p}={latest.get(f'ma{p}')}" for p in periods)
    slope_bits = "  ".join(f"slope{p}={latest.get(f'slope_{p}')}" for p in periods)
    accel_bits = "  ".join(f"accel{p}={latest.get(f'accel_{p}')}" for p in periods)
    diff_bits = "  ".join(f"diff{p}={latest.get(f'diff_{p}')}" for p in periods)
    print(
        f"  最新 {latest.get('date')}:  "
        f"close={latest.get('close')}  "
        f"{ma_bits}"
    )
    print(f"  动能斜率:  {slope_bits}")
    print(f"  动能加速度:  {accel_bits}")
    print(f"  结构:  dir={latest.get('dir')}  spread={latest.get('spread')}")
    print(f"  站稳差值:  {diff_bits}")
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
            f"dir={row.get('dir')}  "
            f"spread={row.get('spread')}  "
            f"diff5={row.get('diff_5')}  "
            f"diff20={row.get('diff_20')}"
        )


def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(description="区间日线均线三维分析（动能/结构/价均差）")
    p.add_argument("code", nargs="?", help="股票代码，如 600519")
    p.add_argument("--beg", default="", help="起始日期 YYYY-MM-DD 或 YYYYMMDD")
    p.add_argument("--end", default="", help="结束日期，默认今天")
    p.add_argument(
        "--periods",
        default=",".join(str(x) for x in DEFAULT_PERIODS),
        help="均线周期，逗号分隔，默认 5,10,20,60",
    )
    p.add_argument("--adjust", default="qfq", help="qfq/hfq/none，默认前复权")
    p.add_argument(
        "--price-field",
        dest="price_field",
        default=DEFAULT_PRICE_FIELD,
        help="均线价格口径：close/open/high/low，默认 close",
    )
    p.add_argument("--json", action="store_true", help="输出完整 JSON")
    args = p.parse_args(argv)

    if not args.code or not args.beg:
        p.error("须提供 code 与 --beg")

    try:
        pack = analyze_ma_alignment(
            args.code,
            args.beg,
            args.end,
            periods=_parse_periods(args.periods),
            adjust=args.adjust,
            price_field=args.price_field,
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
