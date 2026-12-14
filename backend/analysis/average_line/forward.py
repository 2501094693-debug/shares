"""信号日后涨跌：持有至序列末，只报最终涨跌（纯函数）。

基准：信号日收盘价；截止：可用均线序列最后一根。
"""

from __future__ import annotations

from typing import Any, Sequence

from company.analysis.line.backtesting.MACD.core import interval_close_extremes
from company.analysis.line.indicator.volatility.undulate.service import _iso
from core.fmt import to_float


def _num(value: Any) -> float | None:
    v = to_float(value)
    if v is None:
        return None
    return float(v) if v == v else None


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


def forward_gains_after_signal(
    ma_items: Sequence[dict[str, Any]],
    *,
    signal_date: str,
    closes_by_date: dict[str, float] | None = None,
    **_ignored: Any,
) -> dict[str, Any]:
    """信号日收盘 → 序列末收盘的最终涨跌 + 区间极值。"""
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
    if base_close is None or base_close == 0:
        return _empty(signal_date=sig, valid=False)

    beg_idx = int(sig_idx)
    end_idx = len(items) - 1
    if end_idx < beg_idx:
        end_idx = beg_idx

    extremes = interval_close_extremes(
        items, beg_idx, end_idx, base_close=float(base_close)
    )
    end_row = items[end_idx]
    end_date = str(end_row.get("date") or "")[:10] or None
    end_close = _num(end_row.get("close"))
    end_gain = None if end_close is None else end_close / float(base_close) - 1.0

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
        "end_source": "latest",
        "hold_days": end_idx - beg_idx + 1,
        "open_ended": True,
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
        "break_close": None,
        "break_close_chg": None,
        "last_close": None if end_close is None else round(float(end_close), 4),
        "last_close_gain": _r(end_gain),
        "last_date": end_date,
        "asof": end_date,
        "asof_end_date": end_date,
        "asof_max_close_gain": extremes.get("max_close_gain"),
        "asof_max_close_date": extremes.get("max_close_date"),
        "asof_max_close_price": extremes.get("max_close_price"),
        "asof_max_close_drop": extremes.get("max_close_drop"),
        "asof_max_close_drop_date": extremes.get("max_close_drop_date"),
        "asof_max_close_drop_price": extremes.get("max_close_drop_price"),
        "asof_end_close": None if end_close is None else round(float(end_close), 4),
        "asof_end_close_gain": _r(end_gain),
    }


__all__ = ["forward_gains_after_signal"]
