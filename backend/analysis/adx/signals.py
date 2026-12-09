"""ADX / DMI：+DI/−DI 交叉 / 即将交叉判定（纯函数）。

四类信号（任一命中即可入选）：

- 多头交叉 / 即将多头交叉：``+DI`` 上穿或逼近 ``−DI``
- 空头交叉 / 即将空头交叉：``−DI`` 上穿或逼近 ``+DI``

已交叉：昨 ``+DI < −DI`` 且今 ``+DI ≥ −DI``（多头）；空头对称。
即将交叉：今仍未交叉，缺口收窄，并满足以下任一：
按最近两日速度外推下一交易日会交叉（``pred_next_gap <= 0``），
或相对缺口 ``gap / (|对侧 DI| + ε) <= near_ratio``。

已交叉时可选确认：``adx`` 上行，或 ``adx >= adx_threshold``（默认开启）。
即将交叉不受确认门限制。
"""

from __future__ import annotations

from typing import Any, Sequence

from analysis.adx.config import (
    DEFAULT_ADX_THRESHOLD,
    DEFAULT_NEAR_RATIO,
    DEFAULT_REQUIRE_CONFIRM,
)

SIGNAL_LONG_CROSS = "多头交叉"
SIGNAL_LONG_NEAR = "即将多头交叉"
SIGNAL_SHORT_CROSS = "空头交叉"
SIGNAL_SHORT_NEAR = "即将空头交叉"

# 展示优先级：已交叉 > 即将；同级多头优先
SIGNAL_PRIORITY: tuple[str, ...] = (
    SIGNAL_LONG_CROSS,
    SIGNAL_SHORT_CROSS,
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


def gap_velocity(
    gap_t: float,
    gap_prev: float,
) -> tuple[float, float, float]:
    """返回 ``(当前缺口, 上一缺口, 收窄速度)``。

    速度 = 上一缺口 - 当前缺口，正数代表收窄。
    """
    return float(gap_t), float(gap_prev), float(gap_prev) - float(gap_t)


def relative_gap(gap: float, ref: float) -> float:
    """相对缺口 ``gap / (|ref| + ε)``。"""
    return float(gap) / (abs(float(ref)) + _EPS)


def classify_adx_signal(
    items: Sequence[dict[str, Any]],
    *,
    near_ratio: float = DEFAULT_NEAR_RATIO,
    adx_threshold: float = DEFAULT_ADX_THRESHOLD,
    require_confirm: bool = DEFAULT_REQUIRE_CONFIRM,
) -> dict[str, Any]:
    """根据 ADX 日序列最新两根判定 DI 交叉 / 即将交叉。

    ``items`` 为 ``compute_adx`` 的输出（按日期升序，含 ``plus_di`` /
    ``minus_di`` / ``adx``）。无有效信号时 ``matched=False``、``signals=[]``。
    """
    theta = abs(float(near_ratio))
    thr = abs(float(adx_threshold))
    empty = {
        "matched": False,
        "signals": [],
        "primary": None,
        "date": None,
        "prev_date": None,
        "plus_di": None,
        "minus_di": None,
        "prev_plus_di": None,
        "prev_minus_di": None,
        "adx": None,
        "prev_adx": None,
        "dx": None,
        "rel_gap": None,
        "gap_narrowing": None,
        "gap_velocity": None,
        "pred_next_gap": None,
        "pred_next_cross": None,
        "near_by_prediction": None,
        "near_by_relative_gap": None,
        "near_ratio": theta,
        "adx_threshold": thr,
        "adx_rising": None,
        "strong": None,
        "confirmed": None,
        "require_confirm": bool(require_confirm),
        "bullish": None,
    }
    if len(items) < 2:
        return empty

    cur = items[-1]
    prev = items[-2]
    plus_di = _num(cur.get("plus_di"))
    minus_di = _num(cur.get("minus_di"))
    prev_plus = _num(prev.get("plus_di"))
    prev_minus = _num(prev.get("minus_di"))
    adx = _num(cur.get("adx"))
    prev_adx = _num(prev.get("adx"))
    dx = _num(cur.get("dx"))
    if None in (plus_di, minus_di, prev_plus, prev_minus):
        return empty

    date = str(cur.get("date") or "")[:10] or None
    prev_date = str(prev.get("date") or "")[:10] or None
    adx_rising = (
        adx is not None and prev_adx is not None and adx > prev_adx
    )
    strong = adx is not None and adx >= thr
    confirmed = bool(adx_rising or strong)

    signals: list[str] = []
    rel: float | None = None
    narrowing: bool | None = None
    velocity: float | None = None
    pred_next_gap: float | None = None
    pred_next_cross: bool | None = None
    near_by_prediction: bool | None = None
    near_by_relative_gap: bool | None = None
    bullish: bool | None = None

    long_cross = prev_plus < prev_minus and plus_di >= minus_di
    short_cross = prev_minus < prev_plus and minus_di >= plus_di

    if long_cross:
        if (not require_confirm) or confirmed:
            signals.append(SIGNAL_LONG_CROSS)
            bullish = True
    elif short_cross:
        if (not require_confirm) or confirmed:
            signals.append(SIGNAL_SHORT_CROSS)
            bullish = False
    elif plus_di < minus_di:
        # 即将多头交叉：−DI 仍在上方，缺口收窄
        gap_t = minus_di - plus_di
        gap_prev = prev_minus - prev_plus
        gap_t, gap_prev, velocity = gap_velocity(gap_t, gap_prev)
        narrowing = velocity > 0.0
        rel = relative_gap(gap_t, minus_di)
        pred_next_gap = gap_t - velocity
        pred_next_cross = pred_next_gap <= 0.0
        near_by_prediction = pred_next_cross
        near_by_relative_gap = rel <= theta
        if narrowing and (near_by_prediction or near_by_relative_gap):
            signals.append(SIGNAL_LONG_NEAR)
            bullish = True
    elif minus_di < plus_di:
        # 即将空头交叉：+DI 仍在上方，缺口收窄
        gap_t = plus_di - minus_di
        gap_prev = prev_plus - prev_minus
        gap_t, gap_prev, velocity = gap_velocity(gap_t, gap_prev)
        narrowing = velocity > 0.0
        rel = relative_gap(gap_t, plus_di)
        pred_next_gap = gap_t - velocity
        pred_next_cross = pred_next_gap <= 0.0
        near_by_prediction = pred_next_cross
        near_by_relative_gap = rel <= theta
        if narrowing and (near_by_prediction or near_by_relative_gap):
            signals.append(SIGNAL_SHORT_NEAR)
            bullish = False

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
        "plus_di": round(plus_di, 6),
        "minus_di": round(minus_di, 6),
        "prev_plus_di": round(prev_plus, 6),
        "prev_minus_di": round(prev_minus, 6),
        "adx": None if adx is None else round(adx, 6),
        "prev_adx": None if prev_adx is None else round(prev_adx, 6),
        "dx": None if dx is None else round(dx, 6),
        "rel_gap": None if rel is None else round(rel, 6),
        "gap_narrowing": narrowing,
        "gap_velocity": None if velocity is None else round(velocity, 6),
        "pred_next_gap": None if pred_next_gap is None else round(pred_next_gap, 6),
        "pred_next_cross": pred_next_cross,
        "near_by_prediction": near_by_prediction,
        "near_by_relative_gap": near_by_relative_gap,
        "near_ratio": theta,
        "adx_threshold": thr,
        "adx_rising": adx_rising if adx is not None and prev_adx is not None else None,
        "strong": strong if adx is not None else None,
        "confirmed": confirmed if adx is not None else None,
        "require_confirm": bool(require_confirm),
        "bullish": bullish,
    }


__all__ = [
    "SIGNAL_LONG_CROSS",
    "SIGNAL_LONG_NEAR",
    "SIGNAL_PRIORITY",
    "SIGNAL_SHORT_CROSS",
    "SIGNAL_SHORT_NEAR",
    "classify_adx_signal",
    "gap_velocity",
    "relative_gap",
]
