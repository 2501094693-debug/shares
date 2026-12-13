"""命令行运行均线减速贴线筛选 / 区间回测。

    python -m analysis.average_line
    python -m analysis.average_line --band 0.09 --json
    python -m analysis.average_line --codes 600519,000001
    python -m analysis.average_line --end 2026-11-20
    python -m analysis.average_line --slope-period 10 --signal-type touch
    python -m analysis.average_line --start 2026-11-10 --end 2026-11-20
"""

from __future__ import annotations

import argparse
import json
import sys
import time
from pathlib import Path
from typing import Any

_BACKEND = Path(__file__).resolve().parents[2]
if str(_BACKEND) not in sys.path:
    sys.path.insert(0, str(_BACKEND))

from analysis.average_line.analyze import analyze_ma_stable
from analysis.average_line.config import (
    ALLOWED_SIGNAL_TYPES,
    ALLOWED_SLOPE_PERIODS,
    DEFAULT_ACCEL_EPS,
    DEFAULT_BAND,
    DEFAULT_FACTOR,
    DEFAULT_INDEX,
    DEFAULT_LOOKBACK_DAYS,
    DEFAULT_NEAR_RATIO,
    DEFAULT_REQUIRE_ACCEL_RISING,
    DEFAULT_SIGNAL_TYPE,
    DEFAULT_SLOPE_PERIOD,
    DEFAULT_W_DIV,
    DEFAULT_W_PRIOR,
    DEFAULT_WORKERS,
)
from analysis.average_line.range_scan import screen_ma_range
from analysis.average_line.screen import screen_ma_stable, signal_type_matches, slim_row
from company.analysis.line.indicator.volatility.undulate.service import _iso, _today_iso


def _end_arg(value: str) -> str:
    raw = str(value or "").strip()
    if not raw:
        return ""
    try:
        return _iso(raw)
    except ValueError as exc:
        raise argparse.ArgumentTypeError(str(exc)) from exc


def _configure_stdio() -> None:
    for stream in (sys.stdout, sys.stderr):
        reconfigure = getattr(stream, "reconfigure", None)
        if callable(reconfigure):
            try:
                reconfigure(encoding="utf-8", errors="replace")
            except Exception:  # noqa: BLE001
                pass


def _log(message: str) -> None:
    print(message, flush=True)


def _fmt_score(value: Any) -> str:
    if isinstance(value, (int, float)):
        return f"{float(value):.1f}"
    return "—"


def _fmt_pct(value: Any) -> str:
    if isinstance(value, (int, float)):
        return f"{float(value) * 100:.1f}%"
    return "—"


def main(argv: list[str] | None = None) -> int:
    _configure_stdio()
    p = argparse.ArgumentParser(description="均线减速贴线 + 稳定区间综合分筛选 / 区间回测")
    p.add_argument("--codes", default="", help="逗号分隔股票代码；空=全市场")
    p.add_argument("--band", type=float, default=DEFAULT_BAND)
    p.add_argument("--index", default=DEFAULT_INDEX)
    p.add_argument("--factor", default=DEFAULT_FACTOR)
    p.add_argument("--lookback", type=int, default=DEFAULT_LOOKBACK_DAYS)
    p.add_argument(
        "--start",
        type=_end_arg,
        default="",
        help="区间起始日；与 --end 联用进入区间回测",
    )
    p.add_argument("--end", type=_end_arg, default="")
    p.add_argument("--adjust", default="qfq")
    p.add_argument("--near-ratio", type=float, default=DEFAULT_NEAR_RATIO)
    p.add_argument(
        "--slope-period",
        type=int,
        default=DEFAULT_SLOPE_PERIOD,
        choices=list(ALLOWED_SLOPE_PERIODS),
    )
    p.add_argument("--accel-eps", type=float, default=DEFAULT_ACCEL_EPS)
    p.add_argument(
        "--require-accel-rising",
        default="1" if DEFAULT_REQUIRE_ACCEL_RISING else "0",
        help="1=要求加速度抬升；0=关闭",
    )
    p.add_argument("--w-prior", type=float, default=DEFAULT_W_PRIOR)
    p.add_argument("--w-div", type=float, default=DEFAULT_W_DIV)
    p.add_argument(
        "--signal-type",
        default=DEFAULT_SIGNAL_TYPE,
        choices=list(ALLOWED_SIGNAL_TYPES),
    )
    p.add_argument("--workers", type=int, default=DEFAULT_WORKERS)
    p.add_argument("--json", action="store_true")
    args = p.parse_args(argv)

    require_rising = str(args.require_accel_rising or "").strip() not in (
        "0",
        "false",
        "False",
    )
    end_iso = args.end or _today_iso()
    codes = [c.strip() for c in str(args.codes or "").replace("，", ",").split(",") if c.strip()]

    if args.start and codes:
        p.error("--start 区间模式与 --codes 不能同时使用")

    if codes:
        items: list[dict[str, Any]] = []
        for code in codes:
            try:
                pack = analyze_ma_stable(
                    code,
                    end=end_iso,
                    factor=args.factor,
                    band=args.band,
                    index=args.index,
                    lookback_days=args.lookback,
                    adjust=args.adjust,
                    near_ratio=args.near_ratio,
                    slope_period=args.slope_period,
                    accel_eps=args.accel_eps,
                    require_accel_rising=require_rising,
                    w_prior=args.w_prior,
                    w_div=args.w_div,
                )
            except Exception as exc:  # noqa: BLE001
                _log(f"ERROR {code}: {exc}")
                continue
            ma = pack.get("ma") if isinstance(pack.get("ma"), dict) else {}
            cross = ma.get("cross") if isinstance(ma.get("cross"), dict) else {}
            if not pack.get("found") or not signal_type_matches(cross, args.signal_type):
                _log(f"{code}: 未命中 ({pack.get('reason')})")
                continue
            row = slim_row(pack)
            if row:
                items.append(row)
        result = {
            "params": {
                "end": end_iso,
                "slope_period": args.slope_period,
                "signal_type": args.signal_type,
            },
            "found_count": len(items),
            "items": items,
        }
    elif args.start:
        t0 = time.time()

        def on_update(payload: dict[str, Any]) -> None:
            done = payload.get("analyzed_count") or 0
            total = payload.get("candidate_count") or 0
            found = payload.get("result_count") or 0
            _log(f"进度 {done}/{total} 命中 {found}")

        _log(
            f"区间回测开始 start={args.start} end={end_iso} "
            f"slope_period={args.slope_period}…"
        )
        result = screen_ma_range(
            start=args.start,
            end=end_iso,
            lookback_days=args.lookback,
            adjust=args.adjust,
            near_ratio=args.near_ratio,
            slope_period=args.slope_period,
            accel_eps=args.accel_eps,
            require_accel_rising=require_rising,
            signal_type=args.signal_type,
            workers=args.workers,
            on_update=on_update,
        )
        _log(
            f"完成，耗时 {time.time() - t0:.1f}s，命中 {result.get('result_count')}"
        )
    else:
        t0 = time.time()

        def on_update_stable(payload: dict[str, Any]) -> None:
            done = payload.get("analyzed_count") or 0
            total = payload.get("candidate_count") or 0
            found = payload.get("found_count") or 0
            _log(f"进度 {done}/{total} 命中 {found}")

        result = screen_ma_stable(
            band=args.band,
            index=args.index,
            factor=args.factor,
            lookback_days=args.lookback,
            end=end_iso,
            adjust=args.adjust,
            near_ratio=args.near_ratio,
            slope_period=args.slope_period,
            accel_eps=args.accel_eps,
            require_accel_rising=require_rising,
            w_prior=args.w_prior,
            w_div=args.w_div,
            signal_type=args.signal_type,
            workers=args.workers,
            on_update=on_update_stable,
        )
        _log(f"完成，耗时 {time.time() - t0:.1f}s，命中 {result.get('found_count')}")

    if args.json:
        print(json.dumps(result, ensure_ascii=False, indent=2))
        return 0

    for row in result.get("items") or []:
        if args.start:
            print(
                f"{row.get('code')} {row.get('name') or ''}  "
                f"{row.get('signal_day')}  {row.get('ma_signal')}  "
                f"gain={_fmt_pct(row.get('max_close_gain'))}  "
                f"valid={row.get('valid')}"
            )
        else:
            print(
                f"{row.get('code')} {row.get('name') or ''}  "
                f"{row.get('ma_signal')}  "
                f"slope={row.get('slope')}  accel={row.get('accel')}  "
                f"diff={row.get('diff')}  "
                f"score={_fmt_score(row.get('score_total'))}"
            )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
