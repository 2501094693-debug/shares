"""成交量异常命中行附加：当日涨跌幅、收盘价格排名。

涨跌幅：相对前一交易日收盘的小数涨跌（``day_chg``）；若 bar 自带
``pct_chg``（百分点）一并保留。
价格排名：异常日收盘在截至当日最近 ``RANGE_CLOSE_RANK_BARS`` 根里
从高到低的名次，1 为最高；并列不占位。
"""

from __future__ import annotations

from typing import Any, Sequence

from analysis.ratio.config import RANGE_CLOSE_RANK_BARS
from analysis.ratio.extrema import bars_ending_on


def _num(value: Any) -> float | None:
    if value is None or value == "":
        return None
    try:
        n = float(value)
    except (TypeError, ValueError):
        return None
    return n if n == n else None


def _bar_day(bar: dict[str, Any]) -> str:
    return str(bar.get("time") or bar.get("date") or "")[:10]


def _close_px(value: Any) -> float | None:
    n = _num(value)
    if n is None or n <= 0:
        return None
    return round(n, 4)


def day_change_on(
    bars: Sequence[dict[str, Any]],
    day: str,
) -> dict[str, Any]:
    """异常日收盘相对前一交易日收盘的涨跌幅。

    - ``close``：当日收盘
    - ``prev_close``：前一交易日收盘
    - ``day_chg``：小数（0.0123 = +1.23%）
    - ``pct_chg``：若源数据有百分点字段则原样保留，否则由 ``day_chg`` 换算
    """
    cutoff = str(day or "")[:10]
    empty = {
        "close": None,
        "prev_close": None,
        "day_chg": None,
        "pct_chg": None,
    }
    if not cutoff or not bars:
        return empty

    idx = -1
    for i, bar in enumerate(bars):
        d = _bar_day(bar)
        if d == cutoff:
            idx = i
            break
        if d and d > cutoff:
            break
    if idx < 0:
        return empty

    close = _close_px(bars[idx].get("close"))
    prev_close = None
    if idx > 0:
        prev_close = _close_px(bars[idx - 1].get("close"))

    day_chg = None
    if close is not None and prev_close is not None and prev_close > 0:
        day_chg = round(close / prev_close - 1.0, 6)

    raw_pct = _num(bars[idx].get("pct_chg"))
    if raw_pct is None and day_chg is not None:
        raw_pct = round(day_chg * 100.0, 4)

    return {
        "close": close,
        "prev_close": prev_close,
        "day_chg": day_chg,
        "pct_chg": raw_pct,
    }


def rank_close_high_to_low(
    bars: Sequence[dict[str, Any]],
    day: str,
    *,
    n: int = RANGE_CLOSE_RANK_BARS,
) -> dict[str, Any]:
    """异常日收盘在截至当日最近 ``n`` 根收盘中的从高到低名次。

    窗口含异常日，不含其后交易日。样本不足 ``n`` 时按实际根数排名，
    ``close_rank_n`` 记下实际根数。异常日没有收盘则名次为空。
    """
    window_n = max(1, int(n))
    window = bars_ending_on(bars, day, n=window_n)
    cutoff = str(day or "")[:10]
    closes: list[float] = []
    signal: float | None = None
    for bar in window:
        px = _close_px(bar.get("close"))
        if px is None:
            continue
        closes.append(px)
        if _bar_day(bar) == cutoff:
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
    "day_change_on",
    "rank_close_high_to_low",
]
