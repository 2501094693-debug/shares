"""命令行：前低/前高贴近。

    python -m analysis.lowest --code 600519
    python -m analysis.lowest --code 600519 --start 2026-11-01 --end 2026-12-01
    python -m analysis.lowest --screen --start 2026-11-01 --end 2026-12-01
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

from analysis.lowest.analyze import analyze_near_extrema, analyze_near_extrema_range
from analysis.lowest.config import (
    ALLOWED_ADJUSTS,
    ALLOWED_SIDES,
    DEFAULT_ADJUST,
    DEFAULT_LAYERS,
    DEFAULT_LOOKBACK_BARS,
    DEFAULT_MIN_PRIOR_SESSIONS,
    DEFAULT_SIDE,
    DEFAULT_SMOOTH,
    DEFAULT_THRESHOLD,
    DEFAULT_USE_GATE,
    DEFAULT_WORKERS,
)
from analysis.lowest.screen import screen_near_extrema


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
        return f"{float(value) * 100:.2f}%"
    except (TypeError, ValueError):
        return "—"


def _fmt_price(value: Any) -> str:
    if value is None:
        return "—"
    try:
        return f"{float(value):.2f}"
    except (TypeError, ValueError):
        return "—"


def _side_label(side: Any) -> str:
    key = str(side or "")
    return {"trough": "贴谷", "peak": "贴峰", "both": "双贴"}.get(key, key or "—")


def _print_one(out: dict[str, Any]) -> None:
    print(
        f"{out.get('code')}  {out.get('name') or ''}  "
        f"[{out.get('date')}]  close={_fmt_price(out.get('close'))}"
    )
    params = out.get("params") or {}
    print(
        f"  threshold={params.get('threshold')}  layers={params.get('layers')}  "
        f"lookback={params.get('lookback_bars')}  side={params.get('side')}  "
        f"bars={out.get('bars_used')}  "
        f"峰{out.get('peak_count')}/谷{out.get('trough_count')}"
    )
    if not out.get("hit"):
        print("  未命中")
        return
    print(
        f"  命中 {_side_label(out.get('side'))}  "
        f"参照={out.get('ref')}@{_fmt_price(out.get('ref_price'))}  "
        f"极值={out.get('extrema_date')} {_fmt_price(out.get('extrema_price'))}  "
        f"价距={_fmt_pct(out.get('dist_rel'))}  "
        f"跨度={out.get('span_days') if out.get('span_days') is not None else '—'}  "
        f"分={out.get('score') if out.get('score') is not None else '—'}"
    )


def _print_range(out: dict[str, Any]) -> None:
    print(
        f"{out.get('code')}  [{out.get('start')} ~ {out.get('end')}]  "
        f"交易日 {out.get('day_count')}  命中 {out.get('hit_count')}"
    )
    for row in out.get("hits") or []:
        print(
            f"  {row.get('date')}  {_side_label(row.get('side'))}  "
            f"距={_fmt_pct(row.get('dist_rel'))}  "
            f"极值={row.get('extrema_date')} {_fmt_price(row.get('extrema_price'))}  "
            f"ref={row.get('ref')}"
        )
    if not out.get("hits"):
        print("  无命中")


def _print_screen(pack: dict[str, Any]) -> None:
    params = pack.get("params") or {}
    print(
        f"候选 {pack.get('candidate_count')}  已分析 {pack.get('analyzed_count')}  "
        f"错误 {pack.get('error_count')}  命中 {pack.get('hit_count')}  "
        f"交易日 {pack.get('day_count')}  "
        f"(贴谷 {pack.get('trough_hit_count')} / 贴峰 {pack.get('peak_hit_count')} / "
        f"双贴 {pack.get('both_hit_count')})"
    )
    print(
        f"参数 start={params.get('start')} end={params.get('end')} "
        f"threshold={params.get('threshold')} lookback={params.get('lookback_bars')} "
        f"side={params.get('side')}"
    )
    print()
    for day in pack.get("days") or []:
        print(
            f"==== {day.get('date')}  命中 {day.get('hit_count')}  "
            f"贴谷 {day.get('trough_count')}  贴峰 {day.get('peak_count')} ===="
        )
        print(
            f"{'代码':<8} {'名称':<10} {'侧':<4} {'参照':<5} "
            f"{'极值日':<12} {'极值价':>8} {'价距':>8} {'跨度':>6}"
        )
        for row in day.get("items") or []:
            print(
                f"{str(row.get('code') or ''):<8} "
                f"{str(row.get('name') or '')[:10]:<10} "
                f"{_side_label(row.get('side')):<4} "
                f"{str(row.get('ref') or ''):<5} "
                f"{str(row.get('extrema_date') or ''):<12} "
                f"{_fmt_price(row.get('extrema_price')):>8} "
                f"{_fmt_pct(row.get('dist_rel')):>8} "
                f"{str(row.get('span_days') if row.get('span_days') is not None else '—'):>6}"
            )
        print()


def main() -> None:
    _configure_stdio()
    parser = argparse.ArgumentParser(description="前低/前高贴近：单股或全市场区间扫描")
    parser.add_argument("--code", default="", help="股票代码；与 --screen 二选一")
    parser.add_argument("--screen", action="store_true", help="全市场扫描")
    parser.add_argument("--start", default="", help="区间起始日（screen 必填；单股区间模式必填）")
    parser.add_argument("--end", default="", help="区间结束日；空=最新")
    parser.add_argument(
        "--threshold",
        type=float,
        default=DEFAULT_THRESHOLD,
        help=f"相对价距阈值（默认 {DEFAULT_THRESHOLD}）",
    )
    parser.add_argument("--layers", type=int, default=DEFAULT_LAYERS, help="峰谷层级数")
    parser.add_argument("--smooth", type=int, default=DEFAULT_SMOOTH, help="平滑窗口")
    parser.add_argument(
        "--lookback",
        type=int,
        default=DEFAULT_LOOKBACK_BARS,
        help=f"回看交易日（默认 {DEFAULT_LOOKBACK_BARS}）",
    )
    parser.add_argument(
        "--side",
        default=DEFAULT_SIDE,
        choices=ALLOWED_SIDES,
        help="all / trough / peak",
    )
    parser.add_argument(
        "--adjust",
        default=DEFAULT_ADJUST,
        choices=ALLOWED_ADJUSTS,
        help="复权方式",
    )
    parser.add_argument(
        "--workers",
        type=int,
        default=DEFAULT_WORKERS,
        help=f"并发数（默认 {DEFAULT_WORKERS}）",
    )
    parser.add_argument(
        "--no-gate",
        action="store_true",
        help="关闭门控（默认开启：前低/前高真实间隔）",
    )
    parser.add_argument(
        "--min-prior-sessions",
        type=int,
        default=DEFAULT_MIN_PRIOR_SESSIONS,
        help=f"门控 A：真实 sessions ≥ 该值（默认 {DEFAULT_MIN_PRIOR_SESSIONS}）",
    )
    parser.add_argument("--json", action="store_true", help="输出 JSON")
    args = parser.parse_args()
    use_gate = DEFAULT_USE_GATE and not args.no_gate

    if not args.screen and not str(args.code or "").strip():
        parser.error("请指定 --code 或 --screen")
    if args.screen and not str(args.start or "").strip():
        parser.error("--screen 须指定 --start")

    try:
        if args.screen:
            t0 = time.time()

            def _progress(payload: dict[str, Any]) -> None:
                done = payload.get("analyzed_count") or 0
                total = payload.get("candidate_count") or 0
                hit = payload.get("hit_count") or 0
                if total and (done == 1 or done == total or done % 50 == 0):
                    print(
                        f"  … {done}/{total} 命中 {hit}  {time.time() - t0:.0f}s",
                        flush=True,
                    )

            out = screen_near_extrema(
                start=args.start,
                end=args.end,
                threshold=args.threshold,
                layers=args.layers,
                smooth=args.smooth,
                lookback_bars=args.lookback,
                side=args.side,
                adjust=args.adjust,
                workers=args.workers,
                use_gate=use_gate,
                min_prior_sessions=args.min_prior_sessions,
                on_update=None if args.json else _progress,
            )
        elif str(args.start or "").strip():
            out = analyze_near_extrema_range(
                args.code,
                args.start,
                args.end,
                threshold=args.threshold,
                layers=args.layers,
                smooth=args.smooth,
                lookback_bars=args.lookback,
                side=args.side,
                adjust=args.adjust,
                use_gate=use_gate,
                min_prior_sessions=args.min_prior_sessions,
            )
        else:
            out = analyze_near_extrema(
                args.code,
                threshold=args.threshold,
                layers=args.layers,
                smooth=args.smooth,
                lookback_bars=args.lookback,
                side=args.side,
                adjust=args.adjust,
                end=args.end,
                use_gate=use_gate,
                min_prior_sessions=args.min_prior_sessions,
            )
    except Exception as exc:  # noqa: BLE001
        print(f"错误: {exc}", file=sys.stderr)
        raise SystemExit(1) from exc

    if args.json:
        print(json.dumps(out, ensure_ascii=False, indent=2))
        return

    if args.screen:
        _print_screen(out)
    elif str(args.start or "").strip():
        _print_range(out)
    else:
        _print_one(out)


if __name__ == "__main__":
    main()
