"""命中行附加：峰谷日期内涨停/炸板，以及金叉日收盘的 480 日高位排名。

涨停/炸板沿用投机盘口的判定逻辑（``compute_boards``），日线取前复权。
区间是已找到的谷日到峰日（含两端）。缺峰或谷则不计。
收盘排名用本次回测同一套复权日线：截至金叉日最近
``RANGE_CLOSE_RANK_BARS`` 根里，收盘价从高到低的名次，1 为最高。
并列不占位，名次 = 1 + 严格更高的收盘根数。
"""

from __future__ import annotations

from typing import Any, Sequence

from analysis.macd.config import RANGE_CLOSE_RANK_BARS
from analysis.macd.extrema import bars_ending_on
from company.analysis.line.speculation.core import compute_boards
from company.analysis.line.indicator.volatility.undulate.service import _bar_date


def _iso_day(value: Any) -> str:
    return str(value or "")[:10]


def extrema_board_span(extrema: dict[str, Any] | None) -> tuple[str, str] | None:
    """谷日与峰日组成的闭区间；任一缺失则无法统计。"""
    if not isinstance(extrema, dict):
        return None
    trough = _iso_day(extrema.get("trough_date"))
    peak = _iso_day(extrema.get("peak_date"))
    if len(trough) < 10 or len(peak) < 10:
        return None
    if trough <= peak:
        return trough, peak
    return peak, trough


def _empty_boards(span: tuple[str, str] | None) -> dict[str, Any]:
    return {
        "board_beg": None if span is None else span[0],
        "board_end": None if span is None else span[1],
        "limit_up_count": None,
        "broken_count": None,
    }


def board_counts_for_extrema(
    bars: Sequence[dict[str, Any]] | None,
    extrema: dict[str, Any] | None,
    *,
    code: str,
    name: str = "",
) -> dict[str, Any]:
    """在前复权日线上统计 [谷日, 峰日] 的涨停次数与炸板次数。"""
    span = extrema_board_span(extrema)
    out = _empty_boards(span)
    if span is None or not bars:
        return out
    try:
        pack = compute_boards(
            list(bars),
            span[0],
            span[1],
            code=code,
            name=name,
        )
    except ValueError:
        return out
    out["board_beg"] = _iso_day(pack.get("beg")) or span[0]
    out["board_end"] = _iso_day(pack.get("end")) or span[1]
    out["limit_up_count"] = int(pack.get("limit_up_count") or 0)
    out["broken_count"] = int(pack.get("broken_count") or 0)
    return out


def _close_px(value: Any) -> float | None:
    if value is None or value == "":
        return None
    try:
        n = float(value)
    except (TypeError, ValueError):
        return None
    if n != n or n <= 0:
        return None
    return round(n, 4)


def rank_close_high_to_low(
    bars: Sequence[dict[str, Any]],
    day: str,
    *,
    n: int = RANGE_CLOSE_RANK_BARS,
) -> dict[str, Any]:
    """金叉日收盘在截至当日最近 ``n`` 根收盘中的从高到低名次。

    窗口含金叉日，不含其后交易日。样本不足 ``n`` 时按实际根数排名，
    ``close_rank_n`` 记下实际根数。金叉日没有收盘则名次为空。
    """
    window_n = max(1, int(n))
    window = bars_ending_on(bars, day, n=window_n)
    cutoff = _iso_day(day)
    closes: list[float] = []
    signal: float | None = None
    for bar in window:
        px = _close_px(bar.get("close"))
        if px is None:
            continue
        closes.append(px)
        if _bar_date(bar) == cutoff:
            signal = px
    if signal is None or not closes:
        return {
            "close_rank": None,
            "close_rank_n": len(closes),
            "close_rank_bars": window_n,
        }
    higher = sum(1 for px in closes if px > signal)
    return {
        "close_rank": higher + 1,
        "close_rank_n": len(closes),
        "close_rank_bars": window_n,
    }


__all__ = [
    "board_counts_for_extrema",
    "extrema_board_span",
    "rank_close_high_to_low",
]
