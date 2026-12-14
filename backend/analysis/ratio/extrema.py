"""成交量异常命中：异常日往前 240 交易日算三级峰谷，先最近峰再峰前最近谷。

口径与 ``analysis.macd.extrema`` 一致；默认窗口读本包 ``config``。
日线同时兼容 ``time`` / ``date`` 字段（ratio 的 parse_bars 用 date）。
"""

from __future__ import annotations

from typing import Any, Sequence

from analysis.ratio.config import (
    RANGE_EXTREMA_BARS,
    RANGE_EXTREMA_LAYERS,
    RANGE_EXTREMA_SERIES,
    RANGE_EXTREMA_SMOOTH,
)
from company.analysis.line.backtesting.MACD.core import nearest_prior_extrema
from company.analysis.line.indicator.normal.local_extrema.service import compute_alternating_extrema


def _bar_day(bar: dict[str, Any]) -> str:
    return str(bar.get("time") or bar.get("date") or "")[:10]


def bars_ending_on(
    bars: Sequence[dict[str, Any]],
    day: str,
    *,
    n: int = RANGE_EXTREMA_BARS,
) -> list[dict[str, Any]]:
    """取 ``date <= day`` 的最近 ``n`` 根（bars 须按日升序）。"""
    cutoff = str(day or "")[:10]
    if not cutoff or n <= 0:
        return []
    end_i = 0
    for i, bar in enumerate(bars):
        d = _bar_day(bar)
        if not d:
            continue
        if d <= cutoff:
            end_i = i + 1
        else:
            break
    if end_i <= 0:
        return []
    start_i = max(0, end_i - int(n))
    return list(bars[start_i:end_i])


def _empty(*, bars: int = 0, reason: str | None = None) -> dict[str, Any]:
    out = nearest_prior_extrema(None, "", None, trough_before_peak=True)
    out.update(
        {
            "bars": int(bars),
            "window_beg": None,
            "window_end": None,
            "layers": RANGE_EXTREMA_LAYERS,
            "series": RANGE_EXTREMA_SERIES,
            "extrema_count": 0,
            "peak_count": 0,
            "trough_count": 0,
            "peak_span_days": None,
            "trough_span_days": None,
            "reason": reason,
        }
    )
    return out


def _find_point(
    seq: Sequence[dict[str, Any]],
    *,
    kind: str,
    date: str | None,
) -> dict[str, Any] | None:
    if not date:
        return None
    for pt in seq:
        if str(pt.get("type") or "") != kind:
            continue
        if str(pt.get("date") or "")[:10] == date:
            return pt
    return None


def analyze_hit_prior_extrema(
    bars: Sequence[dict[str, Any]],
    *,
    day: str,
    close: float | None,
    n: int = RANGE_EXTREMA_BARS,
    layers: int = RANGE_EXTREMA_LAYERS,
) -> dict[str, Any]:
    """在异常日往前最近 ``n`` 根上算三级峰谷，再取 date<日 的峰与 date<峰 的谷。

    窗含异常日以便对齐日历，贴近度只取严格早于异常日的点。
    """
    window = bars_ending_on(bars, day, n=n)
    if len(window) < 3:
        return _empty(bars=len(window), reason="bars_short")

    beg = _bar_day(window[0]) or None
    end = _bar_day(window[-1]) or None
    # local_extrema 读 time；ratio bars 常只有 date
    packed = []
    for bar in window:
        row = dict(bar)
        if not row.get("time"):
            row["time"] = _bar_day(row)
        packed.append(row)
    try:
        pack = compute_alternating_extrema(
            packed,
            layers=max(1, int(layers)),
            series=RANGE_EXTREMA_SERIES,
            smooth_window=max(1, int(RANGE_EXTREMA_SMOOTH)),
        )
    except ValueError as exc:
        out = _empty(bars=len(window), reason=str(exc) or "extrema_fail")
        out["window_beg"] = beg
        out["window_end"] = end
        return out

    seq = list(pack.get("extrema") or [])
    prior = nearest_prior_extrema(close, day, seq, trough_before_peak=True)
    peak = _find_point(seq, kind="peak", date=prior.get("peak_date"))
    trough = _find_point(seq, kind="trough", date=prior.get("trough_date"))
    prior.update(
        {
            "bars": len(window),
            "window_beg": beg,
            "window_end": end,
            "layers": int(pack.get("layers") or layers),
            "series": pack.get("series") or RANGE_EXTREMA_SERIES,
            "extrema_count": int(pack.get("extrema_count") or len(seq)),
            "peak_count": int(pack.get("peak_count") or 0),
            "trough_count": int(pack.get("trough_count") or 0),
            "peak_span_days": None if peak is None else peak.get("span_days"),
            "trough_span_days": None if trough is None else trough.get("span_days"),
            "reason": None,
        }
    )
    return prior


def flatten_prior_extrema(pack: dict[str, Any] | None) -> dict[str, Any]:
    """命中行扁平字段 + 嵌套 ``prior_extrema``。"""
    data = pack if isinstance(pack, dict) else _empty(reason="missing")
    return {
        "prior_extrema": data,
        "extrema_closer": data.get("closer"),
        "extrema_closer_label": data.get("closer_label"),
        "extrema_closer_date": data.get("closer_date"),
        "extrema_closer_price": data.get("closer_price"),
        "extrema_peak_date": data.get("peak_date"),
        "extrema_peak_price": data.get("peak_price"),
        "extrema_trough_date": data.get("trough_date"),
        "extrema_trough_price": data.get("trough_price"),
        "extrema_dist_peak": data.get("dist_peak"),
        "extrema_dist_trough": data.get("dist_trough"),
        "extrema_gap": data.get("gap"),
        "extrema_gap_pct": data.get("gap_pct"),
        "extrema_abs_gap": data.get("abs_gap"),
        "extrema_abs_gap_pct": data.get("abs_gap_pct"),
        "extrema_span": data.get("span"),
        "extrema_span_pct": data.get("span_pct"),
        "extrema_count": data.get("extrema_count"),
        "extrema_bars": data.get("bars"),
    }


__all__ = [
    "analyze_hit_prior_extrema",
    "bars_ending_on",
    "flatten_prior_extrema",
]
