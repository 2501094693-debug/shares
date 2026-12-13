"""信号日后涨跌：截止于均线斜率由负转非负（纯函数）。

基准：信号日收盘价。

- 减速贴线：从信号日起持有，截止日=首次 ``slope_p ≥ 0``（无则最新日）。
- 即将减速贴线：先判定后续是否真正减速贴线（``near_ok``）；不成立则
  ``valid=False``；成立后同样持有至 ``slope_p ≥ 0``。
"""

from __future__ import annotations

from typing import Any, Sequence

from analysis.average_line.config import (
    DEFAULT_ACCEL_EPS,
    DEFAULT_NEAR_RATIO,
    DEFAULT_REQUIRE_ACCEL_RISING,
    DEFAULT_SLOPE_PERIOD,
)
from analysis.average_line.signals import SIGNAL_TOUCH, classify_ma_decel_touch
from company.analysis.line.backtesting.MACD.core import (
    break_day_close_change,
    interval_close_extremes,
)
from company.analysis.line.indicator.volatility.undulate.service import _iso
from core.fmt import to_float


def _num(value: Any) -> float | None:
    v = to_float(value)
    if v is None:
        return None
    return float(v) if v == v else None


def _empty(
    *,
    signal_date: str,
    valid: bool = False,
    near_ok: bool | None = None,
    judgment_failed: bool = False,
) -> dict[str, Any]:
    return {
        "signal_date": signal_date,
        "base_date": None,
        "base_close": None,
        "valid": valid,
        "near_ok": near_ok,
        "judgment_failed": judgment_failed,
        "end_date": None,
        "end_source": None,
        "hold_days": 0,
        "open_ended": False,
        "break_date": None,
        "cross_date": None,
        "max_close_gain": None,
        "max_close_date": None,
        "max_close_price": None,
        "max_close_drop": None,
        "max_close_drop_date": None,
        "max_close_drop_price": None,
        "end_close": None,
        "end_close_gain": None,
        "last_close": None,
        "last_close_gain": None,
        "last_date": None,
        "asof": None,
        "asof_end_date": None,
        "asof_max_close_gain": None,
        "asof_max_close_date": None,
        "asof_max_close_price": None,
        "asof_max_close_drop": None,
        "asof_max_close_drop_date": None,
        "asof_max_close_drop_price": None,
        "asof_end_close": None,
        "asof_end_close_gain": None,
    }


def _attach_closes(
    ma_items: Sequence[dict[str, Any]],
    closes_by_date: dict[str, float] | None,
) -> list[dict[str, Any]]:
    out: list[dict[str, Any]] = []
    for row in ma_items:
        d = str(row.get("date") or "")[:10]
        item = dict(row)
        close = None
        if closes_by_date and d in closes_by_date:
            close = closes_by_date[d]
        if close is None:
            close = _num(row.get("close"))
        item["close"] = None if close is None else float(close)
        out.append(item)
    return out


def _slope(row: dict[str, Any], period: int) -> float | None:
    return _num(row.get(f"slope_{int(period)}"))


def find_hold_span(
    items: Sequence[dict[str, Any]],
    signal_idx: int,
    *,
    slope_period: int,
    is_near: bool,
    accel_eps: float = DEFAULT_ACCEL_EPS,
    near_ratio: float = DEFAULT_NEAR_RATIO,
    require_accel_rising: bool = DEFAULT_REQUIRE_ACCEL_RISING,
) -> dict[str, Any]:
    """找持有段：``[beg_idx, break_idx]``；即将信号需先确认真正贴线。"""
    empty = {
        "found": False,
        "beg_idx": None,
        "break_idx": None,
        "break_date": None,
        "cross_date": None,
        "near_ok": None,
    }
    if signal_idx < 0 or signal_idx >= len(items):
        return empty

    period = int(slope_period)
    cross_date: str | None = None
    beg_idx = int(signal_idx)
    near_ok: bool | None = None

    if is_near:
        near_ok = False
        for i in range(signal_idx + 1, len(items)):
            prefix = items[: i + 1]
            try:
                cross = classify_ma_decel_touch(
                    prefix,
                    slope_period=period,
                    accel_eps=accel_eps,
                    near_ratio=near_ratio,
                    require_accel_rising=require_accel_rising,
                )
            except Exception:  # noqa: BLE001
                continue
            if str(cross.get("primary") or "") == SIGNAL_TOUCH:
                near_ok = True
                cross_date = str(cross.get("date") or items[i].get("date") or "")[:10] or None
                beg_idx = i
                break
        if not near_ok:
            return {
                **empty,
                "found": False,
                "near_ok": False,
            }

    break_idx: int | None = None
    break_date: str | None = None
    for i in range(beg_idx + 1, len(items)):
        slope = _slope(items[i], period)
        if slope is None:
            continue
        if slope >= 0.0:
            break_idx = i
            break_date = str(items[i].get("date") or "")[:10] or None
            break

    return {
        "found": True,
        "beg_idx": beg_idx,
        "break_idx": break_idx,
        "break_date": break_date,
        "cross_date": cross_date,
        "near_ok": near_ok,
    }


def forward_gains_after_signal(
    ma_items: Sequence[dict[str, Any]],
    *,
    signal_date: str,
    is_near: bool = False,
    slope_period: int = DEFAULT_SLOPE_PERIOD,
    accel_eps: float = DEFAULT_ACCEL_EPS,
    near_ratio: float = DEFAULT_NEAR_RATIO,
    require_accel_rising: bool = DEFAULT_REQUIRE_ACCEL_RISING,
    closes_by_date: dict[str, float] | None = None,
) -> dict[str, Any]:
    """信号日后相对收盘涨跌；持有至 ``slope_p ≥ 0``。"""
    sig = _iso(signal_date)
    items = _attach_closes(ma_items, closes_by_date)
    if not items:
        return _empty(signal_date=sig)

    sig_idx: int | None = None
    for i, row in enumerate(items):
        if str(row.get("date") or "")[:10] == sig:
            sig_idx = i
            break
    if sig_idx is None:
        return _empty(signal_date=sig)

    base_close = _num(items[sig_idx].get("close"))
    span = find_hold_span(
        items,
        sig_idx,
        slope_period=slope_period,
        is_near=is_near,
        accel_eps=accel_eps,
        near_ratio=near_ratio,
        require_accel_rising=require_accel_rising,
    )
    near_ok = span.get("near_ok") if is_near else None
    judgment_failed = bool(is_near and near_ok is not True)

    if judgment_failed or not span.get("found") or base_close is None or base_close == 0:
        return _empty(
            signal_date=sig,
            valid=False,
            near_ok=near_ok if is_near else None,
            judgment_failed=judgment_failed or (is_near and near_ok is not True),
        )

    break_idx = span.get("break_idx")
    beg_idx = int(span["beg_idx"])
    if break_idx is not None:
        end_idx = int(break_idx)
        end_source = "break"
        open_ended = False
    else:
        end_idx = len(items) - 1
        end_source = "latest"
        open_ended = True

    if end_idx < beg_idx:
        end_idx = beg_idx

    extremes = interval_close_extremes(
        items, beg_idx, end_idx, base_close=float(base_close)
    )
    end_row = items[end_idx]
    end_date = str(end_row.get("date") or "")[:10] or None
    end_close = _num(end_row.get("close"))
    end_gain = None if end_close is None else end_close / float(base_close) - 1.0
    break_info = break_day_close_change(
        items, break_idx if isinstance(break_idx, int) else None, base_close=float(base_close)
    )

    last_idx = len(items) - 1
    asof_extremes = interval_close_extremes(
        items, beg_idx, last_idx, base_close=float(base_close)
    )
    asof_last_row = items[last_idx]
    asof_date = str(asof_last_row.get("date") or "")[:10] or None
    asof_close = _num(asof_last_row.get("close"))
    asof_gain = None if asof_close is None else asof_close / float(base_close) - 1.0

    def _r(v: float | None) -> float | None:
        return None if v is None else round(float(v), 6)

    return {
        "signal_date": sig,
        "base_date": sig,
        "base_close": round(float(base_close), 4),
        "valid": True,
        "near_ok": near_ok,
        "judgment_failed": False,
        "end_date": end_date,
        "end_source": end_source,
        "hold_days": end_idx - beg_idx + 1,
        "open_ended": open_ended,
        "break_date": span.get("break_date"),
        "cross_date": span.get("cross_date"),
        "max_close_gain": extremes.get("max_close_gain"),
        "max_close_date": extremes.get("max_close_date"),
        "max_close_price": extremes.get("max_close_price"),
        "max_close_drop": extremes.get("max_close_drop"),
        "max_close_drop_date": extremes.get("max_close_drop_date"),
        "max_close_drop_price": extremes.get("max_close_drop_price"),
        "end_close": None if end_close is None else round(float(end_close), 4),
        "end_close_gain": _r(end_gain),
        "break_close": break_info.get("break_close"),
        "break_close_chg": break_info.get("break_close_chg"),
        "last_close": None if end_close is None else round(float(end_close), 4),
        "last_close_gain": _r(end_gain),
        "last_date": end_date,
        "asof": end_date,
        "asof_end_date": asof_date,
        "asof_max_close_gain": asof_extremes.get("max_close_gain"),
        "asof_max_close_date": asof_extremes.get("max_close_date"),
        "asof_max_close_price": asof_extremes.get("max_close_price"),
        "asof_max_close_drop": asof_extremes.get("max_close_drop"),
        "asof_max_close_drop_date": asof_extremes.get("max_close_drop_date"),
        "asof_max_close_drop_price": asof_extremes.get("max_close_drop_price"),
        "asof_end_close": None if asof_close is None else round(float(asof_close), 4),
        "asof_end_close_gain": _r(asof_gain),
    }


__all__ = ["find_hold_span", "forward_gains_after_signal"]
