"""翻多前空头段 / 翻空前多头段：谷底劈腿涨跌（纯函数）。

多头信号（翻多 / 即将翻多）：定位连续 ``trend == -1`` 核段，扩成分析窗
``[核段前一交易日, 信号日]``，以收盘最低日为谷底劈下跌/上涨腿。

空头信号对称：连续 ``trend == 1`` 核段，以收盘最高日为峰顶劈上涨/下跌腿；
``down_chg`` / ``up_chg`` 仍按「先远离再回归」的腿序输出（峰前上涨、峰后下跌）。
"""

from __future__ import annotations

from typing import Any, Mapping, Sequence

from analysis.sar.forward import SIDE_LONG, SIDE_SHORT
from analysis.sar.signals import (
    SIGNAL_LONG_FLIP,
    SIGNAL_LONG_NEAR,
    SIGNAL_SHORT_FLIP,
    SIGNAL_SHORT_NEAR,
)
from company.analysis.line.indicator.trend.MACD.prior_below import (
    leg_relative_vs_index,
)
from core.fmt import to_float

LONG_SIGNALS = frozenset({SIGNAL_LONG_FLIP, SIGNAL_LONG_NEAR})
SHORT_SIGNALS = frozenset({SIGNAL_SHORT_FLIP, SIGNAL_SHORT_NEAR})


def _num(value: Any) -> float | None:
    v = to_float(value)
    if v is None:
        return None
    return float(v) if v == v else None


def _trend(value: Any) -> int | None:
    n = _num(value)
    if n is None:
        return None
    if n > 0:
        return 1
    if n < 0:
        return -1
    return None


def _bar_close(row: dict[str, Any]) -> float | None:
    for key in ("close", "price"):
        v = _num(row.get(key))
        if v is not None and v > 0:
            return v
    return None


def _empty_leg(*, reason: str = "") -> dict[str, Any]:
    return {
        "found": False,
        "beg_idx": None,
        "end_idx": None,
        "beg": None,
        "end": None,
        "count": 0,
        "days": 0,
        "beg_close": None,
        "end_close": None,
        "chg": None,
        "reason": reason or None,
    }


def _empty_prior(*, reason: str = "") -> dict[str, Any]:
    return {
        "found": False,
        "signal": None,
        "include_signal": None,
        "beg_idx": None,
        "end_idx": None,
        "beg": None,
        "end": None,
        "count": 0,
        "core_beg": None,
        "core_end": None,
        "trough_idx": None,
        "trough_date": None,
        "trough_close": None,
        "down": _empty_leg(reason=reason),
        "up": _empty_leg(reason=reason),
        "down_chg": None,
        "up_chg": None,
        "down_accel": None,
        "up_accel": None,
        "up_edge": None,
        "up_mean_abs_dif": None,
        "reason": reason or None,
    }


def _leg(
    items: Sequence[dict[str, Any]],
    beg_idx: int,
    end_idx: int,
) -> dict[str, Any]:
    if beg_idx < 0 or end_idx < beg_idx or end_idx >= len(items):
        return _empty_leg(reason="bad_span")
    beg_c = _bar_close(items[beg_idx])
    end_c = _bar_close(items[end_idx])
    if beg_c is None or end_c is None or beg_c == 0:
        return _empty_leg(reason="no_close")
    return {
        "found": True,
        "beg_idx": beg_idx,
        "end_idx": end_idx,
        "beg": str(items[beg_idx].get("date") or "")[:10] or None,
        "end": str(items[end_idx].get("date") or "")[:10] or None,
        "count": end_idx - beg_idx + 1,
        "days": end_idx - beg_idx + 1,
        "beg_close": round(beg_c, 4),
        "end_close": round(end_c, 4),
        "chg": round(end_c / beg_c - 1.0, 6),
        "reason": None,
    }


def _core_bearish_span(
    items: Sequence[dict[str, Any]],
    signal_idx: int,
    *,
    include_signal: bool,
) -> tuple[int, int] | None:
    """连续 ``trend == -1`` 核段下标 ``[core_beg, core_end]``。"""
    end = signal_idx if include_signal else signal_idx - 1
    if end < 0:
        return None
    if _trend(items[end].get("trend")) != -1:
        # 翻多当日已是多头：核段止于前一日
        end = signal_idx - 1
        if end < 0 or _trend(items[end].get("trend")) != -1:
            return None
    beg = end
    while beg > 0 and _trend(items[beg - 1].get("trend")) == -1:
        beg -= 1
    return beg, end


def _core_bullish_span(
    items: Sequence[dict[str, Any]],
    signal_idx: int,
    *,
    include_signal: bool,
) -> tuple[int, int] | None:
    end = signal_idx if include_signal else signal_idx - 1
    if end < 0:
        return None
    if _trend(items[end].get("trend")) != 1:
        end = signal_idx - 1
        if end < 0 or _trend(items[end].get("trend")) != 1:
            return None
    beg = end
    while beg > 0 and _trend(items[beg - 1].get("trend")) == 1:
        beg -= 1
    return beg, end


def analyze_prior_trend(
    items: Sequence[dict[str, Any]],
    signal_idx: int,
    *,
    signal: str = "",
    index_closes: Mapping[str, float] | None = None,
) -> dict[str, Any]:
    """翻多前空头段 / 翻空前多头段的谷底（峰顶）腿分析。"""
    n = len(items)
    if signal_idx < 0 or signal_idx >= n:
        return _empty_prior(reason="bad_idx")

    primary = str(signal or "").strip()
    if primary in SHORT_SIGNALS:
        side = SIDE_SHORT
    elif primary in LONG_SIGNALS:
        side = SIDE_LONG
    else:
        t = _trend(items[signal_idx].get("trend"))
        side = SIDE_SHORT if t == -1 else SIDE_LONG

    include_signal = primary in (SIGNAL_LONG_NEAR, SIGNAL_SHORT_NEAR)

    if side == SIDE_LONG:
        core = _core_bearish_span(
            items, signal_idx, include_signal=include_signal
        )
    else:
        core = _core_bullish_span(
            items, signal_idx, include_signal=include_signal
        )
    if core is None:
        return _empty_prior(reason="no_core")

    core_beg, core_end = core
    # 分析窗：核段前一日（若有）→ 信号日
    win_beg = max(0, core_beg - 1)
    win_end = signal_idx
    if win_end < win_beg:
        return _empty_prior(reason="empty_window")

    # 谷底 / 峰顶
    pivot_idx = win_beg
    pivot_close = _bar_close(items[win_beg])
    if pivot_close is None:
        return _empty_prior(reason="no_close")
    for i in range(win_beg + 1, win_end + 1):
        c = _bar_close(items[i])
        if c is None:
            continue
        if side == SIDE_LONG:
            if c < pivot_close:
                pivot_close = c
                pivot_idx = i
        else:
            if c > pivot_close:
                pivot_close = c
                pivot_idx = i

    if side == SIDE_LONG:
        down = _leg(items, win_beg, pivot_idx)
        up = _leg(items, pivot_idx, win_end)
        up_rel = leg_relative_vs_index(
            items, pivot_idx, win_end, index_closes
        )
    else:
        # 空头：峰前为「上涨腿」、峰后为「下跌腿」；字段仍用 down_chg/up_chg
        up = _leg(items, win_beg, pivot_idx)
        down = _leg(items, pivot_idx, win_end)
        up_rel = leg_relative_vs_index(
            items, win_beg, pivot_idx, index_closes
        )

    return {
        "found": True,
        "signal": primary or None,
        "include_signal": include_signal,
        "beg_idx": win_beg,
        "end_idx": win_end,
        "beg": str(items[win_beg].get("date") or "")[:10] or None,
        "end": str(items[win_end].get("date") or "")[:10] or None,
        "count": win_end - win_beg + 1,
        "core_beg": str(items[core_beg].get("date") or "")[:10] or None,
        "core_end": str(items[core_end].get("date") or "")[:10] or None,
        "trough_idx": pivot_idx,
        "trough_date": str(items[pivot_idx].get("date") or "")[:10] or None,
        "trough_close": round(float(pivot_close), 4),
        "down": down,
        "up": up,
        "down_chg": down.get("chg"),
        "up_chg": up.get("chg"),
        "down_accel": None,
        "up_accel": None,
        "up_edge": up_rel.get("edge"),
        "up_mean_abs_dif": up_rel.get("mean_abs_dif"),
        "reason": None,
    }


__all__ = ["LONG_SIGNALS", "SHORT_SIGNALS", "analyze_prior_trend"]
