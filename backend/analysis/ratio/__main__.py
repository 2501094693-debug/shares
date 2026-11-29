"""命令行：单股区间成交量 z，分开统计 z>3 / z<-3。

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
    ALLOWED_WINDOWS,
    DEFAULT_ADJUST,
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


def _print_rows(title: str, rows: list[dict[str, Any]]) -> None:
    print(title)
    if not rows:
        print("  无")
        print()
        return
    print(f"  {'日期':<12} {'成交量':>14} {'z':>8}")
    for row in rows:
        vol = row.get("volume")
        vol_text = "—" if vol is None else f"{vol:,.0f}"
        z = row.get("z")
        z_text = "—" if z is None else f"{z:+.2f}"
        print(f"  {str(row.get('date') or ''):<12} {vol_text:>14} {z_text:>8}")
    print()


def main() -> None:
    _configure_stdio()
    parser = argparse.ArgumentParser(description="单股成交量 z：统计 z>阈值 / z<-阈值")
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
        f"window={out['window']}  threshold={thr:g}"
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
