"""成交量异常日后涨跌（纯函数）。

基准：异常日收盘价。
默认截止：日线序列最新交易日（``end_source=latest``）。
若传入 ``forward_bars>0``，则最多观察该根数（含异常日）；数据不足仍用最新日。

字段名与 ``analysis.macd.forward`` 对齐，便于前端复用。
"""

from __future__ import annotations

from typing import Any, Sequence

from analysis.ratio.config import DEFAULT_FORWARD_BARS
from company.analysis.line.backtesting.MACD.core import interval_close_extremes


def _num(value: Any) -> float | None:
    if value is None or value == "":
        return None
    try:
        n = float(value)
    except (TypeError, ValueError):
        return None
    return n if n == n else None


def _bar_day(bar: dict[str, Any]) -> str:
    return str(bar.get("date") or bar.get("time") or "")[:10]


def normalize_forward_bars(value: int | None) -> int | None:
    """``None`` / ``<=0`` → 到最新；``>0`` → 固定观察窗根数。"""
    if value is None:
        return None
    n = int(value)
    return None if n <= 0 else n


def _empty(*, signal_date: str, valid: bool = False) -> dict[str, Any]:
    return {
        "signal_date": signal_date,
        "base_date": None,
        "base_close": None,
        "valid": valid,
        "near_ok": None,
        "judgment_failed": False,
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


def _items_with_date(bars: Sequence[dict[str, Any]]) -> list[dict[str, Any]]:
    """interval_close_extremes 读 date；兼容只有 time 的 bar。"""
    out: list[dict[str, Any]] = []
    for bar in bars:
        row = dict(bar)
        if not row.get("date"):
            d = _bar_day(row)
            if d:
                row["date"] = d
        out.append(row)
    return out


def forward_gains_after_signal(
    bars: Sequence[dict[str, Any]],
    *,
    signal_date: str,
    forward_bars: int | None = DEFAULT_FORWARD_BARS,
) -> dict[str, Any]:
    """以异常日收盘为基准，统计后期涨跌。

    - 默认（``forward_bars`` 为空或 ≤0）：一直到序列最新交易日。
    - ``forward_bars>0``：含异常日最多 N 根；数据不够则仍用最新日。
    - ``asof_*`` 始终统计到序列最新日（与默认主字段一致；固定窗时更长）。
    """
    sig = str(signal_date or "")[:10]
    if len(sig) < 10:
        return _empty(signal_date=sig or "")

    items = _items_with_date(bars)
    if not items:
        return _empty(signal_date=sig)

    sig_idx: int | None = None
    for i, row in enumerate(items):
        if _bar_day(row) == sig:
            sig_idx = i
            break
    if sig_idx is None:
        return _empty(signal_date=sig)

    base_close = _num(items[sig_idx].get("close"))
    if base_close is None or base_close == 0:
        return _empty(signal_date=sig)

    last_idx = len(items) - 1
    horizon = normalize_forward_bars(forward_bars)
    if horizon is None:
        end_idx = last_idx
        end_source = "latest"
        open_ended = True
    else:
        # 含信号日：往后 horizon 根 → 终点下标 = sig_idx + horizon - 1
        target_idx = sig_idx + horizon - 1
        if target_idx <= last_idx:
            end_idx = target_idx
            end_source = "horizon"
            open_ended = False
        else:
            end_idx = last_idx
            end_source = "latest"
            open_ended = True

    if end_idx < sig_idx:
        return _empty(signal_date=sig)

    extremes = interval_close_extremes(
        items, sig_idx, end_idx, base_close=float(base_close)
    )
    end_row = items[end_idx]
    end_date = _bar_day(end_row) or None
    end_close = _num(end_row.get("close"))
    end_gain = None if end_close is None else end_close / float(base_close) - 1.0

    asof_extremes = interval_close_extremes(
        items, sig_idx, last_idx, base_close=float(base_close)
    )
    asof_row = items[last_idx]
    asof_date = _bar_day(asof_row) or None
    asof_close = _num(asof_row.get("close"))
    asof_gain = None if asof_close is None else asof_close / float(base_close) - 1.0

    def _r(v: float | None) -> float | None:
        return None if v is None else round(float(v), 6)

    return {
        "signal_date": sig,
        "base_date": sig,
        "base_close": round(float(base_close), 4),
        "valid": True,
        "near_ok": None,
        "judgment_failed": False,
        "end_date": end_date,
        "end_source": end_source,
        "hold_days": end_idx - sig_idx + 1,
        "open_ended": open_ended,
        "break_date": None,
        "cross_date": None,
        "max_close_gain": extremes.get("max_close_gain"),
        "max_close_date": extremes.get("max_close_date"),
        "max_close_price": extremes.get("max_close_price"),
        "max_close_drop": extremes.get("max_close_drop"),
        "max_close_drop_date": extremes.get("max_close_drop_date"),
        "max_close_drop_price": extremes.get("max_close_drop_price"),
        "end_close": None if end_close is None else round(float(end_close), 4),
        "end_close_gain": _r(end_gain),
        "last_close": None if end_close is None else round(float(end_close), 4),
        "last_close_gain": _r(end_gain),
        "last_date": end_date,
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


def gain_fields(gain: dict[str, Any] | None) -> dict[str, Any]:
    """命中行扁平后期涨跌字段。"""
    g = gain if isinstance(gain, dict) else _empty(signal_date="")
    return {
        "base_close": g.get("base_close"),
        "hold_days": g.get("hold_days"),
        "valid": g.get("valid"),
        "end_date": g.get("end_date"),
        "end_source": g.get("end_source"),
        "open_ended": g.get("open_ended"),
        "max_close_gain": g.get("max_close_gain"),
        "max_close_date": g.get("max_close_date"),
        "max_close_price": g.get("max_close_price"),
        "max_close_drop": g.get("max_close_drop"),
        "max_close_drop_date": g.get("max_close_drop_date"),
        "max_close_drop_price": g.get("max_close_drop_price"),
        "end_close": g.get("end_close"),
        "end_close_gain": g.get("end_close_gain"),
        "last_close": g.get("last_close"),
        "last_close_gain": g.get("last_close_gain"),
        "last_date": g.get("last_date"),
        "asof_end_date": g.get("asof_end_date"),
        "asof_max_close_gain": g.get("asof_max_close_gain"),
        "asof_max_close_date": g.get("asof_max_close_date"),
        "asof_max_close_price": g.get("asof_max_close_price"),
        "asof_max_close_drop": g.get("asof_max_close_drop"),
        "asof_max_close_drop_date": g.get("asof_max_close_drop_date"),
        "asof_max_close_drop_price": g.get("asof_max_close_drop_price"),
        "asof_end_close": g.get("asof_end_close"),
        "asof_end_close_gain": g.get("asof_end_close_gain"),
    }


__all__ = [
    "forward_gains_after_signal",
    "gain_fields",
    "normalize_forward_bars",
]
