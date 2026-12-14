"""均线斜率穿零 / 站稳均线判定（纯函数）。

两类信号分别判定（由上层按 ``signal_type`` 分桶，不 OR 合并）：

- 斜率穿零：任一周期 ``p∈{5,10,20,60}`` 满足 ``slope_{t-1} < 0`` 且
  ``slope_t ≥ 0``。四个周期都返回明细：已穿零展示反转前连续 ``<0`` 天数；
  未穿零展示当前位置（below/zero/above）及该位置连续天数。
- 站稳均线：任一周期 ``N`` 满足最近 ``N`` 根 ``Σ(close − MA_N) ≥ 0``。
"""

from __future__ import annotations

from typing import Any, Sequence

from analysis.average_line.config import DEFAULT_PERIODS

SIGNAL_CROSS = "斜率穿零"
SIGNAL_HOLD = "站稳均线"

_EPS = 1e-12


def _num(value: Any) -> float | None:
    if value is None or value == "":
        return None
    try:
        n = float(value)
    except (TypeError, ValueError):
        return None
    return n if n == n else None


def _slope_side(slope: float) -> str:
    if slope < 0.0:
        return "below"
    if slope > 0.0:
        return "above"
    return "zero"


def _same_side(a: float, b: float) -> bool:
    return _slope_side(a) == _slope_side(b)


def _count_neg_streak_before(slopes: Sequence[float | None], cross_idx: int) -> int:
    """从 ``cross_idx-1`` 往前数连续 ``slope < 0`` 的天数。"""
    streak = 0
    for i in range(cross_idx - 1, -1, -1):
        s = slopes[i]
        if s is None or s >= 0.0:
            break
        streak += 1
    return streak


def _count_side_streak(slopes: Sequence[float | None], end_idx: int) -> tuple[str | None, int]:
    """当前位置（含 ``end_idx``）连续同侧天数。"""
    cur = slopes[end_idx] if 0 <= end_idx < len(slopes) else None
    if cur is None:
        return None, 0
    side = _slope_side(cur)
    streak = 1
    for i in range(end_idx - 1, -1, -1):
        s = slopes[i]
        if s is None or not _same_side(s, cur):
            break
        streak += 1
    return side, streak


def _period_slope_detail(
    items: Sequence[dict[str, Any]],
    period: int,
) -> dict[str, Any]:
    p = int(period)
    slopes: list[float | None] = [_num(row.get(f"slope_{p}")) for row in items]
    closes: list[float | None] = [_num(row.get("close")) for row in items]
    diffs: list[float | None] = [_num(row.get(f"diff_{p}")) for row in items]
    mas: list[float | None] = [_num(row.get(f"ma{p}")) for row in items]

    empty = {
        "period": p,
        "slope_cross": False,
        "slope": None,
        "prev_slope": None,
        "neg_streak_before": None,
        "slope_side": None,
        "side_streak": 0,
        "hold_ok": False,
        "diff_sum": None,
        "excess_ratio": None,
        "ma": None,
        "close": None,
    }
    if len(items) < 2:
        return empty

    i = len(items) - 1
    slope = slopes[i]
    prev_slope = slopes[i - 1]
    close = closes[i]
    ma = mas[i]
    if slope is None or prev_slope is None:
        return empty

    slope_cross = prev_slope < 0.0 and slope >= 0.0
    neg_before = _count_neg_streak_before(slopes, i) if slope_cross else None
    side, side_streak = _count_side_streak(slopes, i)

    # 站稳：最近 N 根 diff 之和；缺值则该周期不成立
    hold_ok = False
    diff_sum: float | None = None
    if len(items) >= p:
        window = diffs[i - p + 1 : i + 1]
        if len(window) == p and all(v is not None for v in window):
            diff_sum = float(sum(float(v) for v in window if v is not None))
            hold_ok = diff_sum >= -_EPS

    excess_ratio = None
    if close is not None and ma is not None and ma != 0:
        excess_ratio = (float(close) - float(ma)) / float(ma)

    return {
        "period": p,
        "slope_cross": bool(slope_cross),
        "slope": round(float(slope), 8),
        "prev_slope": round(float(prev_slope), 8),
        "neg_streak_before": neg_before,
        "slope_side": side,
        "side_streak": int(side_streak),
        "hold_ok": bool(hold_ok),
        "diff_sum": None if diff_sum is None else round(diff_sum, 6),
        "excess_ratio": None if excess_ratio is None else round(float(excess_ratio), 6),
        "ma": None if ma is None else round(float(ma), 6),
        "close": None if close is None else round(float(close), 6),
    }


def classify_ma_signals(
    items: Sequence[dict[str, Any]],
    *,
    periods: Sequence[int] | None = None,
) -> dict[str, Any]:
    """根据均线三维日序列判定斜率穿零 / 站稳均线（两类独立）。"""
    period_tuple = tuple(int(p) for p in (periods or DEFAULT_PERIODS))
    if not period_tuple:
        period_tuple = tuple(DEFAULT_PERIODS)

    empty = {
        "matched": False,
        "cross_matched": False,
        "hold_matched": False,
        "signals": [],
        "primary": None,
        "date": None,
        "prev_date": None,
        "close": None,
        "periods": [],
        "cross_periods": [],
        "hold_periods": [],
        "hit_periods": [],
    }
    if len(items) < 2:
        return empty

    cur = items[-1]
    prev = items[-2]
    date = str(cur.get("date") or "")[:10] or None
    prev_date = str(prev.get("date") or "")[:10] or None
    close = _num(cur.get("close"))

    details = [_period_slope_detail(items, p) for p in period_tuple]
    cross_periods = [d["period"] for d in details if d.get("slope_cross")]
    hold_periods = [d["period"] for d in details if d.get("hold_ok")]
    cross_matched = bool(cross_periods)
    hold_matched = bool(hold_periods)

    signals: list[str] = []
    if cross_matched:
        signals.append(SIGNAL_CROSS)
    if hold_matched:
        signals.append(SIGNAL_HOLD)

    return {
        "matched": bool(signals),
        "cross_matched": cross_matched,
        "hold_matched": hold_matched,
        "signals": signals,
        "primary": signals[0] if signals else None,
        "date": date,
        "prev_date": prev_date,
        "close": None if close is None else round(float(close), 6),
        "periods": details,
        "cross_periods": cross_periods,
        "hold_periods": hold_periods,
        "hit_periods": cross_periods + [p for p in hold_periods if p not in cross_periods],
    }


def classify_for_type(
    result: dict[str, Any],
    signal_type: str,
) -> dict[str, Any]:
    """按 ``signal_type`` 裁剪为一类视图（``all`` 保留两类标记）。"""
    key = str(signal_type or "").strip().lower()
    base = dict(result or {})
    cross_ok = bool(base.get("cross_matched"))
    hold_ok = bool(base.get("hold_matched"))

    if key == "cross":
        matched = cross_ok
        signals = [SIGNAL_CROSS] if matched else []
        hit = list(base.get("cross_periods") or [])
        primary = SIGNAL_CROSS if matched else None
    elif key == "hold":
        matched = hold_ok
        signals = [SIGNAL_HOLD] if matched else []
        hit = list(base.get("hold_periods") or [])
        primary = SIGNAL_HOLD if matched else None
    else:
        matched = cross_ok or hold_ok
        signals = list(base.get("signals") or [])
        hit = list(base.get("hit_periods") or [])
        primary = base.get("primary")

    base["matched"] = matched
    base["signals"] = signals
    base["primary"] = primary
    base["hit_periods"] = hit
    return base


# 兼容旧导入名
def classify_ma_decel_touch(
    items: Sequence[dict[str, Any]],
    **_kwargs: Any,
) -> dict[str, Any]:
    return classify_ma_signals(items)


__all__ = [
    "SIGNAL_CROSS",
    "SIGNAL_HOLD",
    "classify_for_type",
    "classify_ma_decel_touch",
    "classify_ma_signals",
]
