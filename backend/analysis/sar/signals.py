"""SAR 翻多 / 即将翻多 / 翻空 / 即将翻空判定（纯函数）。

四类信号（任一命中即可入选）：

- 翻多 / 即将翻多：空头转多头（价格上破 SAR）
- 翻空 / 即将翻空：多头转空头（价格下破 SAR）

已翻多：昨 ``trend == -1``，今 ``trend == 1``（或当日 ``reversal`` 且趋势为多）。
已翻空：昨 ``trend == 1``，今 ``trend == -1``。

即将翻多：今仍空头，``high < sar``，缺口 ``sar - high`` 收窄，并满足以下任一：
按最近两日速度外推下一交易日会上破（``pred_next_gap <= 0``），
或相对缺口 ``(sar-high)/(|sar|+ε) <= near_ratio``。

即将翻空：今仍多头，``low > sar``，缺口 ``low - sar`` 收窄，同上。
"""

from __future__ import annotations

from typing import Any, Sequence

from analysis.sar.config import DEFAULT_NEAR_RATIO

SIGNAL_LONG_FLIP = "翻多"
SIGNAL_LONG_NEAR = "即将翻多"
SIGNAL_SHORT_FLIP = "翻空"
SIGNAL_SHORT_NEAR = "即将翻空"

# 展示优先级：已翻转 > 即将；同级翻多优先
SIGNAL_PRIORITY: tuple[str, ...] = (
    SIGNAL_LONG_FLIP,
    SIGNAL_SHORT_FLIP,
    SIGNAL_LONG_NEAR,
    SIGNAL_SHORT_NEAR,
)

_EPS = 1e-8


def _num(value: Any) -> float | None:
    if value is None or value == "":
        return None
    try:
        n = float(value)
    except (TypeError, ValueError):
        return None
    return n if n == n else None  # NaN guard


def _trend(value: Any) -> int | None:
    n = _num(value)
    if n is None:
        return None
    if n > 0:
        return 1
    if n < 0:
        return -1
    return None


def gap_velocity(
    gap_t: float,
    gap_prev: float,
) -> tuple[float, float, float]:
    """返回 ``(当前缺口, 上一缺口, 收窄速度)``。

    速度 = 上一缺口 - 当前缺口，正数代表收窄。
    """
    return float(gap_t), float(gap_prev), float(gap_prev) - float(gap_t)


def relative_gap(gap: float, sar: float) -> float:
    """相对缺口 ``gap / (|sar| + ε)``。"""
    return float(gap) / (abs(float(sar)) + _EPS)


def classify_sar_signal(
    items: Sequence[dict[str, Any]],
    *,
    near_ratio: float = DEFAULT_NEAR_RATIO,
) -> dict[str, Any]:
    """根据 SAR 日序列最新两根判定翻多/翻空或即将翻转。

    ``items`` 为 ``compute_sar`` 的输出（按日期升序，含 ``sar`` / ``trend`` /
    ``high`` / ``low``）。无有效信号时 ``matched=False``、``signals=[]``。
    """
    theta = abs(float(near_ratio))
    empty = {
        "matched": False,
        "signals": [],
        "primary": None,
        "date": None,
        "prev_date": None,
        "sar": None,
        "trend": None,
        "prev_sar": None,
        "prev_trend": None,
        "high": None,
        "low": None,
        "prev_high": None,
        "prev_low": None,
        "af": None,
        "ep": None,
        "reversal": None,
        "rel_gap": None,
        "gap_narrowing": None,
        "gap_velocity": None,
        "pred_next_gap": None,
        "pred_next_cross": None,
        "near_by_prediction": None,
        "near_by_relative_gap": None,
        "near_ratio": theta,
        "bullish": None,
    }
    if len(items) < 2:
        return empty

    cur = items[-1]
    prev = items[-2]
    sar = _num(cur.get("sar"))
    prev_sar = _num(prev.get("sar"))
    trend = _trend(cur.get("trend"))
    prev_trend = _trend(prev.get("trend"))
    high = _num(cur.get("high"))
    low = _num(cur.get("low"))
    prev_high = _num(prev.get("high"))
    prev_low = _num(prev.get("low"))
    if None in (sar, prev_sar, trend, prev_trend, high, low, prev_high, prev_low):
        return empty

    date = str(cur.get("date") or "")[:10] or None
    prev_date = str(prev.get("date") or "")[:10] or None
    bullish = trend == 1
    af = _num(cur.get("af"))
    ep = _num(cur.get("ep"))
    reversal = cur.get("reversal")
    if reversal is not None:
        reversal = bool(reversal)

    signals: list[str] = []
    rel: float | None = None
    narrowing: bool | None = None
    velocity: float | None = None
    pred_next_gap: float | None = None
    pred_next_cross: bool | None = None
    near_by_prediction: bool | None = None
    near_by_relative_gap: bool | None = None

    flipped_long = prev_trend == -1 and trend == 1
    flipped_short = prev_trend == 1 and trend == -1
    if flipped_long:
        signals.append(SIGNAL_LONG_FLIP)
    elif flipped_short:
        signals.append(SIGNAL_SHORT_FLIP)
    elif trend == -1 and high < sar:
        # 即将翻多：空头下价格逼近上方 SAR
        gap_t = sar - high
        gap_prev = prev_sar - prev_high
        gap_t, gap_prev, velocity = gap_velocity(gap_t, gap_prev)
        narrowing = velocity > 0.0
        rel = relative_gap(gap_t, sar)
        pred_next_gap = gap_t - velocity
        pred_next_cross = pred_next_gap <= 0.0
        near_by_prediction = pred_next_cross
        near_by_relative_gap = rel <= theta
        if narrowing and (near_by_prediction or near_by_relative_gap):
            signals.append(SIGNAL_LONG_NEAR)
    elif trend == 1 and low > sar:
        # 即将翻空：多头下价格逼近下方 SAR
        gap_t = low - sar
        gap_prev = prev_low - prev_sar
        gap_t, gap_prev, velocity = gap_velocity(gap_t, gap_prev)
        narrowing = velocity > 0.0
        rel = relative_gap(gap_t, sar)
        pred_next_gap = gap_t - velocity
        pred_next_cross = pred_next_gap <= 0.0
        near_by_prediction = pred_next_cross
        near_by_relative_gap = rel <= theta
        if narrowing and (near_by_prediction or near_by_relative_gap):
            signals.append(SIGNAL_SHORT_NEAR)

    primary = None
    if signals:
        for key in SIGNAL_PRIORITY:
            if key in signals:
                primary = key
                break

    return {
        "matched": bool(signals),
        "signals": signals,
        "primary": primary,
        "date": date,
        "prev_date": prev_date,
        "sar": round(sar, 6),
        "trend": trend,
        "prev_sar": round(prev_sar, 6),
        "prev_trend": prev_trend,
        "high": round(high, 6),
        "low": round(low, 6),
        "prev_high": round(prev_high, 6),
        "prev_low": round(prev_low, 6),
        "af": None if af is None else round(af, 6),
        "ep": None if ep is None else round(ep, 6),
        "reversal": reversal,
        "rel_gap": None if rel is None else round(rel, 6),
        "gap_narrowing": narrowing,
        "gap_velocity": None if velocity is None else round(velocity, 6),
        "pred_next_gap": None if pred_next_gap is None else round(pred_next_gap, 6),
        "pred_next_cross": pred_next_cross,
        "near_by_prediction": near_by_prediction,
        "near_by_relative_gap": near_by_relative_gap,
        "near_ratio": theta,
        "bullish": bullish,
    }


__all__ = [
    "SIGNAL_LONG_FLIP",
    "SIGNAL_LONG_NEAR",
    "SIGNAL_PRIORITY",
    "SIGNAL_SHORT_FLIP",
    "SIGNAL_SHORT_NEAR",
    "classify_sar_signal",
    "gap_velocity",
    "relative_gap",
]
