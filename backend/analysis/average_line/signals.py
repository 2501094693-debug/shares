"""均线减速贴线 / 即将减速贴线判定（纯函数）。

两类信号（AND 门控，动能与贴线都须至少「趋近」）：

- 减速贴线：动能「到位」∧ 贴线「到位」
- 即将减速贴线：动能至少「趋近」∧ 贴线至少「趋近」（且未双到位）

动能（周期 ``p``，默认 5/10/20 可选）::

    前提：``slope_p < 0``；可选 ``accel_p ≥ accel_{t−1}``
    到位：``|accel_p| ≤ accel_eps``
    趋近：``|accel|`` 收窄且外推下一日会进 ``accel_eps``（或已到位）

贴线（同周期 ``diff_p``）::

    到位：``|diff_p| / close ≤ near_ratio``
    趋近：相对缺口收窄且外推下一日会进阈值（或已到位）
"""

from __future__ import annotations

from typing import Any, Sequence

from analysis.average_line.config import (
    ALLOWED_SLOPE_PERIODS,
    DEFAULT_ACCEL_EPS,
    DEFAULT_NEAR_RATIO,
    DEFAULT_REQUIRE_ACCEL_RISING,
    DEFAULT_SLOPE_PERIOD,
)

SIGNAL_TOUCH = "减速贴线"
SIGNAL_NEAR = "即将减速贴线"

SIGNAL_PRIORITY: tuple[str, ...] = (
    SIGNAL_TOUCH,
    SIGNAL_NEAR,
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


def _gate_status(
    gap_t: float,
    gap_prev: float,
    *,
    threshold: float,
) -> dict[str, Any]:
    """单侧门控：到位 / 趋近（含外推）。"""
    thr = abs(float(threshold))
    ready = gap_t <= thr
    g_t, g_prev, velocity = gap_velocity(gap_t, gap_prev)
    narrowing = velocity > 0.0
    pred_next = g_t - velocity
    near_by_prediction = pred_next <= thr
    approaching = ready or (narrowing and near_by_prediction)
    return {
        "ready": ready,
        "approaching": approaching,
        "gap": g_t,
        "gap_prev": g_prev,
        "gap_narrowing": narrowing,
        "gap_velocity": velocity,
        "pred_next_gap": pred_next,
        "near_by_prediction": near_by_prediction,
    }


def classify_ma_decel_touch(
    items: Sequence[dict[str, Any]],
    *,
    slope_period: int = DEFAULT_SLOPE_PERIOD,
    accel_eps: float = DEFAULT_ACCEL_EPS,
    near_ratio: float = DEFAULT_NEAR_RATIO,
    require_accel_rising: bool = DEFAULT_REQUIRE_ACCEL_RISING,
) -> dict[str, Any]:
    """根据均线三维日序列最新两根判定减速贴线 / 即将减速贴线。

    ``items`` 为 ``compute_ma_alignment`` 的输出（升序，含 ``slope_p`` /
    ``accel_p`` / ``diff_p`` / ``close``）。无有效信号时 ``matched=False``。
    """
    period = int(slope_period)
    if period not in ALLOWED_SLOPE_PERIODS:
        period = DEFAULT_SLOPE_PERIOD
    eps = abs(float(accel_eps))
    theta = abs(float(near_ratio))
    empty = {
        "matched": False,
        "signals": [],
        "primary": None,
        "date": None,
        "prev_date": None,
        "slope_period": period,
        "slope": None,
        "prev_slope": None,
        "accel": None,
        "prev_accel": None,
        "diff": None,
        "prev_diff": None,
        "close": None,
        "ma": None,
        "rel_diff": None,
        "accel_eps": eps,
        "near_ratio": theta,
        "require_accel_rising": bool(require_accel_rising),
        "accel_rising": None,
        "dyn_ready": None,
        "dyn_approaching": None,
        "touch_ready": None,
        "touch_approaching": None,
        "dyn_gap": None,
        "dyn_gap_narrowing": None,
        "dyn_gap_velocity": None,
        "dyn_pred_next_gap": None,
        "touch_gap": None,
        "touch_gap_narrowing": None,
        "touch_gap_velocity": None,
        "touch_pred_next_gap": None,
    }
    if len(items) < 2:
        return empty

    cur = items[-1]
    prev = items[-2]
    slope = _num(cur.get(f"slope_{period}"))
    prev_slope = _num(prev.get(f"slope_{period}"))
    accel = _num(cur.get(f"accel_{period}"))
    prev_accel = _num(prev.get(f"accel_{period}"))
    diff = _num(cur.get(f"diff_{period}"))
    prev_diff = _num(prev.get(f"diff_{period}"))
    close = _num(cur.get("close"))
    ma = _num(cur.get(f"ma{period}"))
    if None in (slope, prev_slope, accel, prev_accel, diff, prev_diff, close):
        return empty
    if close <= 0:
        return empty

    date = str(cur.get("date") or "")[:10] or None
    prev_date = str(prev.get("date") or "")[:10] or None
    accel_rising = accel >= prev_accel

    # 动能前提：斜率向下；可选加速度抬升
    if slope >= 0.0:
        return {
            **empty,
            "date": date,
            "prev_date": prev_date,
            "slope": round(slope, 8),
            "prev_slope": round(prev_slope, 8),
            "accel": round(accel, 8),
            "prev_accel": round(prev_accel, 8),
            "diff": round(diff, 6),
            "prev_diff": round(prev_diff, 6),
            "close": round(close, 6),
            "ma": None if ma is None else round(ma, 6),
            "accel_rising": accel_rising,
        }
    if require_accel_rising and not accel_rising:
        return {
            **empty,
            "date": date,
            "prev_date": prev_date,
            "slope": round(slope, 8),
            "prev_slope": round(prev_slope, 8),
            "accel": round(accel, 8),
            "prev_accel": round(prev_accel, 8),
            "diff": round(diff, 6),
            "prev_diff": round(prev_diff, 6),
            "close": round(close, 6),
            "ma": None if ma is None else round(ma, 6),
            "accel_rising": accel_rising,
        }

    dyn = _gate_status(abs(accel), abs(prev_accel), threshold=eps)
    # 贴线缺口用 |diff|/close；昨缺口用昨 close（缺则用今 close）
    prev_close = _num(prev.get("close"))
    close_prev = prev_close if prev_close is not None and prev_close > 0 else close
    touch = _gate_status(
        abs(diff) / close,
        abs(prev_diff) / close_prev,
        threshold=theta,
    )
    rel_diff = abs(diff) / close

    dyn_ready = bool(dyn["ready"])
    dyn_approaching = bool(dyn["approaching"])
    touch_ready = bool(touch["ready"])
    touch_approaching = bool(touch["approaching"])

    signals: list[str] = []
    if dyn_ready and touch_ready:
        signals.append(SIGNAL_TOUCH)
    elif dyn_approaching and touch_approaching:
        signals.append(SIGNAL_NEAR)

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
        "slope_period": period,
        "slope": round(slope, 8),
        "prev_slope": round(prev_slope, 8),
        "accel": round(accel, 8),
        "prev_accel": round(prev_accel, 8),
        "diff": round(diff, 6),
        "prev_diff": round(prev_diff, 6),
        "close": round(close, 6),
        "ma": None if ma is None else round(ma, 6),
        "rel_diff": round(rel_diff, 6),
        "accel_eps": eps,
        "near_ratio": theta,
        "require_accel_rising": bool(require_accel_rising),
        "accel_rising": accel_rising,
        "dyn_ready": dyn_ready,
        "dyn_approaching": dyn_approaching,
        "touch_ready": touch_ready,
        "touch_approaching": touch_approaching,
        "dyn_gap": round(float(dyn["gap"]), 8),
        "dyn_gap_narrowing": dyn["gap_narrowing"],
        "dyn_gap_velocity": round(float(dyn["gap_velocity"]), 8),
        "dyn_pred_next_gap": round(float(dyn["pred_next_gap"]), 8),
        "touch_gap": round(float(touch["gap"]), 6),
        "touch_gap_narrowing": touch["gap_narrowing"],
        "touch_gap_velocity": round(float(touch["gap_velocity"]), 6),
        "touch_pred_next_gap": round(float(touch["pred_next_gap"]), 6),
    }


__all__ = [
    "SIGNAL_NEAR",
    "SIGNAL_PRIORITY",
    "SIGNAL_TOUCH",
    "classify_ma_decel_touch",
    "gap_velocity",
]
