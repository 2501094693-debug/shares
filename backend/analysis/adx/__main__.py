"""命令行运行 ADX DI 交叉筛选。

    python -m analysis.adx
    python -m analysis.adx --band 0.09 --json
    python -m analysis.adx --codes 600519,000001
    python -m analysis.adx --end 2026-11-20
    python -m analysis.adx --signal-type long
    python -m analysis.adx --start 2026-11-10 --end 2026-11-20
    # 区间回测：逐日信号 + prior 腿 + 事后涨跌
"""

from __future__ import annotations

import argparse
import json
import logging
import sys
import time
from pathlib import Path
from typing import Any

_BACKEND = Path(__file__).resolve().parents[2]
if str(_BACKEND) not in sys.path:
    sys.path.insert(0, str(_BACKEND))

from analysis.adx.analyze import analyze_adx_stable
from analysis.adx.config import (
    ALLOWED_SIGNAL_TYPES,
    DEFAULT_ADX_THRESHOLD,
    DEFAULT_BAND,
    DEFAULT_FACTOR,
    DEFAULT_INDEX,
    DEFAULT_LOOKBACK_DAYS,
    DEFAULT_NEAR_RATIO,
    DEFAULT_PERIOD,
    DEFAULT_REQUIRE_CONFIRM,
    DEFAULT_SIGNAL_TYPE,
    DEFAULT_W_DIV,
    DEFAULT_W_PRIOR,
    DEFAULT_WORKERS,
)
from analysis.adx.range_scan import screen_adx_range
from analysis.adx.screen import screen_adx_stable, signal_type_matches, slim_row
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
        return f"{float(value) * 100:+.1f}%"
    return "—"


def _print_hit(row: dict[str, Any], *, prefix: str = "命中") -> None:
    if row.get("signal_day") or row.get("max_close_gain") is not None or row.get("valid") is False:
        _log(
            f"  [{prefix}] {row.get('code')} {row.get('name') or ''}  "
            f"信号日={row.get('signal_day') or '—'}  "
            f"信号={row.get('adx_signal') or '—'}  "
            f"前序窗={row.get('beg') or '—'}~{row.get('end') or '—'} "
            f"({row.get('count') or 0}日)  "
            f"谷底={row.get('trough_date') or '—'}@{_fmt_score(row.get('trough_close'))}  "
            f"跌幅={_fmt_pct(row.get('down_chg'))}  "
            f"涨幅={_fmt_pct(row.get('up_chg'))}  "
            f"收盘最大涨={_fmt_pct(row.get('max_close_gain'))}  "
            f"截止日涨跌={_fmt_pct(row.get('end_close_gain'))}  "
            f"评分={_fmt_score(row.get('rank_score'))}"
        )
        return
    _log(
        f"  [{prefix}] {row.get('code')} {row.get('name') or ''}  "
        f"信号={row.get('adx_signal') or '—'}  "
        f"+DI={_fmt_score(row.get('plus_di'))} −DI={_fmt_score(row.get('minus_di'))} "
        f"ADX={_fmt_score(row.get('adx'))}  "
        f"区间={row.get('beg') or '—'}~{row.get('end') or '—'} "
        f"({row.get('count') or 0}日)  "
        f"前低={_fmt_score(row.get('score_prior'))} "
        f"(收{_fmt_score(row.get('score_close'))}/低{_fmt_score(row.get('score_low'))})  "
        f"反向={row.get('reverse_count') if row.get('reverse_count') is not None else '—'}  "
        f"总分={_fmt_score(row.get('score_total'))}"
    )


def _print_table(items: list[dict[str, Any]], *, limit: int = 50) -> None:
    if not items:
        _log("  无结果")
        return
    has_gain = any(
        r.get("max_close_gain") is not None or r.get("valid") is False or r.get("signal_day")
        for r in items[:limit]
    )
    if has_gain:
        _log(
            f"  {'#':>3} {'信号日':<10} {'代码':<8} {'名称':<8} {'信号':<10} "
            f"{'评分':>6} {'收盘最大涨':>10} {'截止日涨跌':>10} {'跌幅':>8} {'涨幅':>8}"
        )
        for i, row in enumerate(items[:limit], 1):
            name = str(row.get("name") or "")[:8]
            sig = str(row.get("adx_signal") or "")[:10]
            end_s = "无效" if row.get("valid") is False else _fmt_pct(row.get("end_close_gain"))
            _log(
                f"  {i:>3} {str(row.get('signal_day') or '')[:10]:<10} "
                f"{row.get('code', ''):<8} {name:<8} {sig:<10} "
                f"{_fmt_score(row.get('rank_score')):>6} "
                f"{_fmt_pct(row.get('max_close_gain')):>10} "
                f"{end_s:>10} "
                f"{_fmt_pct(row.get('down_chg')):>8} "
                f"{_fmt_pct(row.get('up_chg')):>8}"
            )
    else:
        _log(
            f"  {'#':>3} {'代码':<8} {'名称':<10} {'信号':<12} "
            f"{'ADX':>6} {'总分':>6} {'前低':>6} {'反向':>4} {'天数':>4}"
        )
        for i, row in enumerate(items[:limit], 1):
            name = str(row.get("name") or "")[:10]
            sig = str(row.get("adx_signal") or "")[:12]
            _log(
                f"  {i:>3} {row.get('code', ''):<8} {name:<10} {sig:<12} "
                f"{_fmt_score(row.get('adx')):>6} "
                f"{_fmt_score(row.get('score_total')):>6} "
                f"{_fmt_score(row.get('score_prior')):>6} "
                f"{(str(row.get('reverse_count')) if row.get('reverse_count') is not None else '—'):>4} "
                f"{row.get('count') or 0:>4}"
            )
    if len(items) > limit:
        _log(f"  … 共 {len(items)} 条，仅显示前 {limit}")


def _print_miss(code: str, pack: dict[str, Any]) -> None:
    cross = ((pack.get("adx") or {}).get("cross") or {})
    _log(
        f"  [未入选] {code} {pack.get('name') or ''}  "
        f"reason={pack.get('reason') or '—'}  "
        f"信号={cross.get('primary') or '无'}  "
        f"{pack.get('message') or ''}"
    )


class _ProgressPrinter:
    def __init__(self) -> None:
        self._started = time.time()
        self._seen: set[str] = set()
        self._last_analyzed = -1

    def __call__(self, payload: dict[str, Any]) -> None:
        items = list(payload.get("items") or [])
        for row in items:
            code = str(row.get("code") or "")
            sig_day = str(row.get("signal_day") or "")
            key = f"{sig_day}:{code}" if sig_day else code
            if not code or key in self._seen:
                continue
            self._seen.add(key)
            _print_hit(row)

        days_total = int(payload.get("days_total") or 0)
        if days_total:
            analyzed = int(payload.get("analyzed_count") or 0)
            candidates = int(payload.get("candidate_count") or 0)
            phase = str(payload.get("phase") or "")
            found = int(payload.get("result_count") or 0)
            if analyzed == self._last_analyzed and phase == "screening":
                return
            self._last_analyzed = analyzed
            elapsed = time.time() - self._started
            pct = (analyzed / candidates * 100.0) if candidates else 0.0
            _log(
                f"[区间] 股票 {analyzed}/{candidates} ({pct:.1f}%)  "
                f"交易日×{days_total} 共用日线  "
                f"phase={phase or '—'}  "
                f"命中 {found}  "
                f"耗时 {elapsed:.0f}s"
            )
            return

        analyzed = int(payload.get("analyzed_count") or 0)
        total = int(payload.get("candidate_count") or 0)
        found = int(payload.get("found_count") or 0)
        errors = int(payload.get("error_count") or 0)

        if analyzed == self._last_analyzed and analyzed not in (0, total):
            return
        self._last_analyzed = analyzed

        elapsed = time.time() - self._started
        pct = (analyzed / total * 100.0) if total else 0.0
        rate = (analyzed / elapsed) if elapsed > 0 else 0.0
        eta = ((total - analyzed) / rate) if rate > 0 and analyzed < total else 0.0
        _log(
            f"[进度] {analyzed}/{total} ({pct:.1f}%)  "
            f"命中 {found}  错误 {errors}  "
            f"耗时 {elapsed:.0f}s  "
            f"{rate:.1f} 只/s  "
            f"ETA {eta:.0f}s"
        )


def main() -> None:
    _configure_stdio()
    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s %(levelname)s %(name)s: %(message)s",
        datefmt="%H:%M:%S",
        stream=sys.stderr,
        force=True,
    )

    parser = argparse.ArgumentParser(
        description="ADX +DI/−DI 交叉筛选（截止日综合分 / 区间回测）"
    )
    parser.add_argument("--band", type=float, default=DEFAULT_BAND, help="波动带（小数）")
    parser.add_argument("--index", type=str, default=DEFAULT_INDEX, help="对比指数")
    parser.add_argument("--factor", type=str, default=DEFAULT_FACTOR, help="波动口径")
    parser.add_argument(
        "--lookback", type=int, default=DEFAULT_LOOKBACK_DAYS, help="回溯自然日"
    )
    parser.add_argument(
        "--start",
        type=_end_arg,
        default="",
        help="区间起始日；与 --end 联用进入区间回测（逐日信号+事后涨跌）",
    )
    parser.add_argument(
        "--end",
        type=_end_arg,
        default="",
        help="截止交易日 YYYY-MM-DD/YYYYMMDD；空=最新交易日",
    )
    parser.add_argument(
        "--near-ratio",
        type=float,
        default=DEFAULT_NEAR_RATIO,
        help="相对缺口阈值；与速度外推任一命中即可",
    )
    parser.add_argument("--period", type=int, default=DEFAULT_PERIOD, help="ADX 周期")
    parser.add_argument(
        "--adx-threshold",
        type=float,
        default=DEFAULT_ADX_THRESHOLD,
        help="ADX 强弱分界",
    )
    parser.add_argument(
        "--require-confirm",
        action=argparse.BooleanOptionalAction,
        default=DEFAULT_REQUIRE_CONFIRM,
        help="已交叉是否要求 ADX 上行或达阈值（默认开启）",
    )
    parser.add_argument("--w-prior", type=float, default=DEFAULT_W_PRIOR)
    parser.add_argument("--w-div", type=float, default=DEFAULT_W_DIV)
    parser.add_argument(
        "--signal-type",
        type=str,
        choices=ALLOWED_SIGNAL_TYPES,
        default=DEFAULT_SIGNAL_TYPE,
        help="信号类别：all=全部 / long=多头类 / short=空头类",
    )
    parser.add_argument("--workers", type=int, default=DEFAULT_WORKERS)
    parser.add_argument("--codes", type=str, default="", help="逗号分隔代码，仅测这些")
    parser.add_argument("--json", action="store_true")
    parser.add_argument("--top", type=int, default=50, help="表格展示条数")
    parser.add_argument(
        "--quiet",
        action="store_true",
        help="不打印扫描进度与命中明细（仍输出最终汇总表）",
    )
    args = parser.parse_args()

    codes = [c.strip() for c in str(args.codes or "").split(",") if c.strip()]

    if not args.json and not args.quiet:
        range_hint = (
            f"start={args.start} end={args.end or _today_iso()} "
            if args.start
            else f"end={args.end or _today_iso()} "
        )
        _log(
            f"参数 band={args.band} index={args.index} factor={args.factor} "
            f"lookback={args.lookback} {range_hint}"
            f"near_ratio={args.near_ratio} period={args.period} "
            f"adx_threshold={args.adx_threshold} "
            f"require_confirm={args.require_confirm} "
            f"w_prior={args.w_prior} w_div={args.w_div} "
            f"signal_type={args.signal_type} workers={args.workers}"
        )

    if args.start and codes:
        parser.error("--start 区间模式与 --codes 不能同时使用")

    if codes:
        if not args.json and not args.quiet:
            _log(f"单票模式：共 {len(codes)} 只")
        items: list[dict[str, Any]] = []
        for code in codes:
            if not args.json and not args.quiet:
                _log(f"→ 分析 {code} …")
            t0 = time.time()
            pack = analyze_adx_stable(
                code,
                end=args.end,
                band=args.band,
                index=args.index,
                factor=args.factor,
                lookback_days=args.lookback,
                near_ratio=args.near_ratio,
                period=args.period,
                adx_threshold=args.adx_threshold,
                require_confirm=args.require_confirm,
                w_prior=args.w_prior,
                w_div=args.w_div,
            )
            elapsed = time.time() - t0
            adx = pack.get("adx") if isinstance(pack.get("adx"), dict) else {}
            cross = adx.get("cross") if isinstance(adx.get("cross"), dict) else {}
            if not signal_type_matches(cross, args.signal_type):
                pack = {
                    **pack,
                    "found": False,
                    "reason": "signal_type_mismatch",
                    "message": f"信号类别不属于 {args.signal_type}",
                }
            row = slim_row(pack)
            if row:
                items.append(row)
                if not args.json and not args.quiet:
                    _print_hit(row, prefix=f"命中 {elapsed:.1f}s")
            else:
                if args.json:
                    items.append(
                        {
                            "code": code,
                            "found": False,
                            "reason": pack.get("reason"),
                            "message": pack.get("message"),
                            "adx_signal": (pack.get("adx") or {})
                            .get("cross", {})
                            .get("primary"),
                        }
                    )
                elif not args.quiet:
                    _print_miss(code, pack)
                    _log(f"    耗时 {elapsed:.1f}s")
        data = {
            "params": {
                "band": args.band,
                "index": args.index,
                "factor": args.factor,
                "end": args.end or _today_iso(),
                "near_ratio": args.near_ratio,
                "period": args.period,
                "adx_threshold": args.adx_threshold,
                "require_confirm": args.require_confirm,
                "signal_type": args.signal_type,
                "codes": codes,
            },
            "found_count": sum(
                1
                for r in items
                if r.get("score_total") is not None or r.get("beg")
            ),
            "result_count": len(items),
            "items": items,
        }
    elif args.start:
        on_update = None if (args.json or args.quiet) else _ProgressPrinter()
        if not args.json and not args.quiet:
            _log("区间回测开始（逐日 ADX 信号 + DI 持有段涨跌）…")
        data = screen_adx_range(
            start=args.start,
            end=args.end,
            band=args.band,
            index=args.index,
            factor=args.factor,
            lookback_days=args.lookback,
            near_ratio=args.near_ratio,
            period=args.period,
            adx_threshold=args.adx_threshold,
            require_confirm=args.require_confirm,
            w_prior=args.w_prior,
            w_div=args.w_div,
            signal_type=args.signal_type,
            workers=args.workers,
            on_update=on_update,
        )
    else:
        on_update = None if (args.json or args.quiet) else _ProgressPrinter()
        if not args.json and not args.quiet:
            _log("全市场扫描开始…")
        data = screen_adx_stable(
            band=args.band,
            index=args.index,
            factor=args.factor,
            lookback_days=args.lookback,
            end=args.end,
            near_ratio=args.near_ratio,
            period=args.period,
            adx_threshold=args.adx_threshold,
            require_confirm=args.require_confirm,
            w_prior=args.w_prior,
            w_div=args.w_div,
            signal_type=args.signal_type,
            workers=args.workers,
            on_update=on_update,
        )

    if args.json:
        print(json.dumps(data, ensure_ascii=False, indent=2))
        return

    _log("")
    _log(
        f"完成 updated={data.get('updated_at') or '—'}  "
        f"candidates={data.get('candidate_count') or len(codes)}  "
        f"found={data.get('found_count') or data.get('result_count')}  "
        f"errors={data.get('error_count') or 0}"
    )
    if data.get("note"):
        _log(str(data["note"]))
    _log("")
    _print_table(list(data.get("items") or []), limit=max(1, int(args.top)))


if __name__ == "__main__":
    main()
