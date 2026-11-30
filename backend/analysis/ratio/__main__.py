"""命令行：单股区间成交量 z，分开统计 z>3 / z<-3，并附涨跌幅/峰谷/排名。

    python -m analysis.ratio --code 600519 --beg 2024-01-01 --end 2024-06-30
    python -m analysis.ratio --code 600519 --beg 20240101 --end 20240630 --window 60 --json
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import Any

_BACKEND = Path(__file__).resolve().parents[2]
if str(_BACKEND) not in sys.path:
    sys.path.insert(0, str(_BACKEND))

from analysis.ratio.analyze import analyze_volume_z
from analysis.ratio.config import (
    ALLOWED_ADJUSTS,
    ALLOWED_FORWARD_BARS,
    ALLOWED_WINDOWS,
    DEFAULT_ADJUST,
    DEFAULT_FORWARD_BARS,
    DEFAULT_WINDOW,
    DEFAULT_Z_THRESHOLD,
)


def _configure_stdio() -> None:
    for stream in (sys.stdout, sys.stderr):
        reconfigure = getattr(stream, "reconfigure", None)
        if callable(reconfigure):
            try:
                reconfigure(encoding="utf-8", errors="replace")
            except Exception:  # noqa: BLE001
                pass


def _fmt_pct(value: Any) -> str:
    if value is None:
        return "—"
    try:
        n = float(value)
    except (TypeError, ValueError):
        return "—"
    return f"{n * 100:+.2f}%"


def _fmt_z(value: Any) -> str:
    if value is None:
        return "—"
    try:
        return f"{float(value):+.2f}"
    except (TypeError, ValueError):
        return "—"


def _print_rows(title: str, rows: list[dict[str, Any]]) -> None:
    print(title)
    if not rows:
        print("  无")
        print()
        return
    print(
        f"  {'日期':<12} {'成交量':>12} {'z':>7} {'涨跌':>9} "
        f"{'近峰/谷':<6} {'排名':>6} {'最大涨':>9} {'最大跌':>9} {'截止涨跌':>9}"
    )
    for row in rows:
        vol = row.get("volume")
        vol_text = "—" if vol is None else f"{vol:,.0f}"
        closer = str(row.get("extrema_closer_label") or row.get("extrema_closer") or "—")
        rank = row.get("close_rank")
        rank_n = row.get("close_rank_n")
        if rank is None:
            rank_text = "—"
        elif rank_n:
            rank_text = f"{rank}/{rank_n}"
        else:
            rank_text = str(rank)
        print(
            f"  {str(row.get('date') or ''):<12} "
            f"{vol_text:>12} "
            f"{_fmt_z(row.get('z')):>7} "
            f"{_fmt_pct(row.get('day_chg')):>9} "
            f"{closer:<6} "
            f"{rank_text:>6} "
            f"{_fmt_pct(row.get('max_close_gain')):>9} "
            f"{_fmt_pct(row.get('max_close_drop')):>9} "
            f"{_fmt_pct(row.get('end_close_gain')):>9}"
        )
    print()


def main() -> None:
    _configure_stdio()
    parser = argparse.ArgumentParser(
        description="单股成交量 z：统计 z>阈值 / z<-阈值，并附涨跌幅/峰谷/排名/后期涨跌"
    )
    parser.add_argument("--code", required=True, help="股票代码，如 600519")
    parser.add_argument("--beg", required=True, help="起始日 YYYY-MM-DD / YYYYMMDD")
    parser.add_argument("--end", required=True, help="结束日 YYYY-MM-DD / YYYYMMDD")
    parser.add_argument(
        "--window",
        type=int,
        default=DEFAULT_WINDOW,
        help=f"回看交易日（默认 {DEFAULT_WINDOW}，常用 {ALLOWED_WINDOWS}）",
    )
    parser.add_argument(
        "--threshold",
        type=float,
        default=DEFAULT_Z_THRESHOLD,
        help=f"|z| 阈值（默认 {DEFAULT_Z_THRESHOLD}）",
    )
    parser.add_argument(
        "--forward",
        type=int,
        default=DEFAULT_FORWARD_BARS,
        help=(
            "后期观察交易日（含异常日；0=到最新交易日，默认 "
            f"{DEFAULT_FORWARD_BARS}；可选 {ALLOWED_FORWARD_BARS}）"
        ),
    )
    parser.add_argument(
        "--adjust",
        default=DEFAULT_ADJUST,
        choices=ALLOWED_ADJUSTS,
        help="复权方式",
    )
    parser.add_argument("--json", action="store_true", help="输出 JSON")
    args = parser.parse_args()

    try:
        out = analyze_volume_z(
            args.code,
            args.beg,
            args.end,
            window=args.window,
            z_threshold=args.threshold,
            forward_bars=args.forward,
            adjust=args.adjust,
        )
    except Exception as exc:  # noqa: BLE001
        print(f"错误: {exc}", file=sys.stderr)
        raise SystemExit(1) from exc

    if args.json:
        print(json.dumps(out, ensure_ascii=False, indent=2))
        return

    thr = out["z_threshold"]
    print(
        f"{out['code']}  [{out['beg']} ~ {out['end']}]  "
        f"window={out['window']}  threshold={thr:g}  "
        f"forward={'latest' if not out.get('forward_bars') else out.get('forward_bars')}"
    )
    print(
        f"交易日 {out['day_count']}，有效 z {out['z_count']}，"
        f"z>{thr:g} 共 {out['over_count']} 日，"
        f"z<-{thr:g} 共 {out['under_count']} 日"
    )
    print()
    _print_rows(f"z > {thr:g}（放量异常）", out["over"])
    _print_rows(f"z < -{thr:g}（缩量异常）", out["under"])


if __name__ == "__main__":
    main()
