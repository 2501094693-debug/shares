"""CLI：区间 CMF。

示例::

    python -m company.analysis.line.indicator.volume.CMF 600519 --beg 2024-01-02
    python -m company.analysis.line.indicator.volume.CMF 600519 --beg 20240102 --end 20241231
    python -m company.analysis.line.indicator.volume.CMF 600519 --beg 2024-01-02 --period 21 --json
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

_BACKEND = Path(__file__).resolve().parents[6]
if str(_BACKEND) not in sys.path:
    sys.path.insert(0, str(_BACKEND))

from company.analysis.line.indicator.volume.CMF.core import DEFAULT_PERIOD
from company.analysis.line.indicator.volume.CMF.service import analyze_cmf


def _print_text(pack: dict) -> None:
    print(
        f"{pack.get('code')} {pack.get('name') or ''}  "
        f"[{pack.get('beg')} → {pack.get('end')}]  "
        f"共 {pack.get('count')} 个交易日  "
        f"（{'前复权' if pack.get('adjust') == 'qfq' else pack.get('adjust')}）"
    )
    print(f"  参数: period={pack.get('period')}")
    latest = pack.get("latest") or {}
    print(
        f"  最新 {latest.get('date')}:  "
        f"close={latest.get('close')}  "
        f"volume={latest.get('volume')}  "
        f"CLV={latest.get('clv')}  "
        f"MFV={latest.get('money_flow')}  "
        f"CMF={latest.get('cmf')}"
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
            f"CLV={row.get('clv')}  MFV={row.get('money_flow')}  "
            f"CMF={row.get('cmf')}"
        )


def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(description="区间日线 CMF")
    p.add_argument("code", nargs="?", help="股票代码，如 600519")
    p.add_argument("--beg", default="", help="起始日期 YYYY-MM-DD 或 YYYYMMDD")
    p.add_argument("--end", default="", help="结束日期，默认今天")
    p.add_argument(
        "--period", type=int, default=DEFAULT_PERIOD, help="CMF 周期，默认 20"
    )
    p.add_argument("--adjust", default="qfq", help="qfq/hfq/none，默认前复权")
    p.add_argument("--json", action="store_true", help="输出完整 JSON")
    args = p.parse_args(argv)

    if not args.code or not args.beg:
        p.error("须提供 code 与 --beg")

    try:
        pack = analyze_cmf(
            args.code,
            args.beg,
            args.end,
            period=args.period,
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
