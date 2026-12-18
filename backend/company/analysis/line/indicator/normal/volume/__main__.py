"""CLI：区间成交量统计。

示例::

    python -m company.analysis.line.indicator.normal.volume 600519 --beg 2024-01-02
    python -m company.analysis.line.indicator.normal.volume 600519 --beg 20240102 --end 20241231
    python -m company.analysis.line.indicator.normal.volume 600519 --beg 2024-01-02 --json
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

_BACKEND = Path(__file__).resolve().parents[6]
if str(_BACKEND) not in sys.path:
    sys.path.insert(0, str(_BACKEND))

from company.analysis.line.indicator.normal.volume.core import (
    DEFAULT_CUM_PERIODS,
    DEFAULT_STAT_PERIODS,
)
from company.analysis.line.indicator.normal.volume.service import analyze_volume


def _parse_periods(raw: str) -> tuple[int, ...] | None:
    text = str(raw or "").strip()
    if not text:
        return None
    parts = [p.strip() for p in text.replace("，", ",").split(",") if p.strip()]
    if not parts:
        return None
    return tuple(int(p) for p in parts)


def _pct(value: float | None) -> str:
    if value is None:
        return "—"
    return f"{value * 100:.2f}%"


def _print_text(pack: dict) -> None:
    print(
        f"{pack.get('code')} {pack.get('name') or ''}  "
        f"[{pack.get('beg')} → {pack.get('end')}]  "
        f"共 {pack.get('count')} 个交易日  "
        f"（{'前复权' if pack.get('adjust') == 'qfq' else pack.get('adjust')}）"
    )
    ff = pack.get("free_float_shares")
    print(f"  自由流通股: {ff if ff is not None else '—'}")
    latest = pack.get("latest") or {}
    cum_periods = list(pack.get("cum_periods") or [])
    stat_periods = list(pack.get("stat_periods") or [])
    print(f"  最新 {latest.get('date')}:  close={latest.get('close')}  volume={latest.get('volume')} 手")
    print("  累计成交量 / 占自由流通股:")
    for p in cum_periods:
        print(
            f"    {p:>3}日:  {latest.get(f'cum_vol_{p}')} 手  "
            f"占比 {_pct(latest.get(f'cum_vol_ratio_{p}'))}"
        )
    print("  成交量分布（均值 / 标准差 / >1σ / >2σ / >3σ 天数）:")
    for p in stat_periods:
        print(
            f"    {p:>3}日:  mean={latest.get(f'mean_{p}')}  "
            f"std={latest.get(f'std_{p}')}  "
            f">1σ={latest.get(f'gt1_{p}')}  "
            f">2σ={latest.get(f'gt2_{p}')}  "
            f">3σ={latest.get(f'gt3_{p}')}"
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
            f"vol={row.get('volume')}  "
            f"cum20={row.get('cum_vol_20')}  "
            f"ratio20={_pct(row.get('cum_vol_ratio_20'))}  "
            f"mean20={row.get('mean_20')}  gt2_20={row.get('gt2_20')}"
        )


def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(description="区间日线成交量统计")
    p.add_argument("code", nargs="?", help="股票代码，如 600519")
    p.add_argument("--beg", default="", help="起始日期 YYYY-MM-DD 或 YYYYMMDD")
    p.add_argument("--end", default="", help="结束日期，默认今天")
    p.add_argument(
        "--cum-periods",
        default=",".join(str(x) for x in DEFAULT_CUM_PERIODS),
        help="累计成交量周期，逗号分隔，默认 3,5,10,20,60",
    )
    p.add_argument(
        "--stat-periods",
        default=",".join(str(x) for x in DEFAULT_STAT_PERIODS),
        help="成交量统计周期，逗号分隔，默认 2,5,10,20,60",
    )
    p.add_argument("--adjust", default="qfq", help="qfq/hfq/none，默认前复权")
    p.add_argument("--json", action="store_true", help="输出完整 JSON")
    args = p.parse_args(argv)

    if not args.code or not args.beg:
        p.error("须提供 code 与 --beg")

    try:
        pack = analyze_volume(
            args.code,
            args.beg,
            args.end,
            cum_periods=_parse_periods(args.cum_periods),
            stat_periods=_parse_periods(args.stat_periods),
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
