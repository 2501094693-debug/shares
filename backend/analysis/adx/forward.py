"""信号日后涨跌：截止于 +DI 占优段后首个 −DI 占优（或对称）（纯函数）。

基准：信号日收盘价。

多头信号（多头交叉 / 即将多头交叉）：
- 已交叉：从信号日起连续 ``+DI ≥ −DI``，截止日=首次 ``−DI > +DI``（无则最新日）。
- 即将：先判定后续是否真正交叉（``near_ok``）；不成立则 ``valid=False``。

空头信号对称：持有 ``−DI > +DI`` 段，截止于首次 ``+DI ≥ −DI``。

实现上把 ``(+DI, −DI)`` 映射为 MACD 的 ``(DIF, DEA)``，复用
``find_dif_above_span``；空头侧对调两线。
"""

from __future__ import annotations

from typing import Any, Sequence

from analysis.adx.config import DEFAULT_PERIOD
from company.analysis.line.backtesting.MACD.core import (
    break_day_close_change,
    find_dif_above_span,
    interval_close_extremes,
)
from company.analysis.line.indicator.trend.ADX.core import compute_adx
from company.analysis.line.indicator.volatility.undulate.service import (
    _bar_date,
    _fetch_day_range,
    _iso,
    _today_iso,
)
from core.codes import normalize_code
from core.fmt import to_float

SIDE_LONG = "long"
SIDE_SHORT = "short"


def _num(value: Any) -> float | None:
    v = to_float(value)
    if v is None:
        return None
    return float(v) if v == v else None


def _closes_by_date(bars: Sequence[dict[str, Any]]) -> dict[str, float]:
    out: dict[str, float] = {}
    for bar in bars:
        d = _bar_date(bar)
        if not d:
            continue
        close = _num(bar.get("close"))
        if close is not None:
            out[d] = close
    return out


def _as_macd_pair(
    adx_items: Sequence[dict[str, Any]],
    *,
    side: str,
    closes_by_date: dict[str, float] | None,
) -> list[dict[str, Any]]:
    """把 ADX 行映射为带 ``dif/dea/close`` 的序列，供 find_dif_above_span 使用。"""
    out: list[dict[str, Any]] = []
    for row in adx_items:
        d = str(row.get("date") or "")[:10]
        plus_di = _num(row.get("plus_di"))
        minus_di = _num(row.get("minus_di"))
        if side == SIDE_SHORT:
            dif, dea = minus_di, plus_di
        else:
            dif, dea = plus_di, minus_di
        close = None
        if closes_by_date and d in closes_by_date:
            close = closes_by_date[d]
        if close is None:
            close = _num(row.get("close"))
        out.append(
            {
                "date": d,
                "dif": dif,
                "dea": dea,
                "close": None if close is None else float(close),
                "plus_di": plus_di,
                "minus_di": minus_di,
            }
        )
    return out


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


def forward_gains_after_signal(
    adx_items: Sequence[dict[str, Any]],
    *,
    signal_date: str,
    is_near: bool = False,
    side: str = SIDE_LONG,
    closes_by_date: dict[str, float] | None = None,
) -> dict[str, Any]:
    """以信号日收盘为基准，统计至 DI 持有段结束（或最新日）的涨跌。"""
    sig = _iso(signal_date)
    side_key = SIDE_SHORT if side == SIDE_SHORT else SIDE_LONG
    items = _as_macd_pair(adx_items, side=side_key, closes_by_date=closes_by_date)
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
    span = find_dif_above_span(items, sig_idx, from_next=bool(is_near))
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
    if break_idx is not None:
        end_idx = int(break_idx)
        end_source = "break"
        open_ended = False
    else:
        end_idx = len(items) - 1
        end_source = "latest"
        open_ended = True

    beg_idx = int(span["beg_idx"])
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
        items, break_idx, base_close=float(base_close)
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


def max_forward_gains_from_bars(
    bars: list[dict[str, Any]],
    *,
    signal_date: str,
    is_near: bool = False,
    side: str = SIDE_LONG,
    adx_items: Sequence[dict[str, Any]] | None = None,
    period: int = DEFAULT_PERIOD,
) -> dict[str, Any]:
    """从日线（及可选已算 ADX）计算信号后涨跌。"""
    sig = _iso(signal_date)
    closes = _closes_by_date(bars)
    items = list(adx_items or [])
    if not items:
        if not bars:
            return _empty(signal_date=sig)
        ordered = sorted(bars, key=_bar_date)
        dates = [d for d in (_bar_date(b) for b in ordered) if d]
        if not dates:
            return _empty(signal_date=sig)
        try:
            pack = compute_adx(ordered, dates[0], dates[-1], period=period)
        except ValueError:
            return _empty(signal_date=sig)
        items = list(pack.get("items") or [])
    return forward_gains_after_signal(
        items,
        signal_date=sig,
        is_near=is_near,
        side=side,
        closes_by_date=closes,
    )


def max_forward_gains(
    code: str,
    *,
    signal_date: str,
    adjust: str = "qfq",
    is_near: bool = False,
    side: str = SIDE_LONG,
    period: int = DEFAULT_PERIOD,
) -> dict[str, Any]:
    """拉日线后计算；失败时返回空涨幅字段。"""
    norm = normalize_code(code)
    sig = _iso(signal_date)
    if not norm:
        return _empty(signal_date=sig)
    try:
        pack = _fetch_day_range(
            norm, beg_iso=sig, end_iso=_today_iso(), adjust=adjust
        )
    except Exception:  # noqa: BLE001
        return _empty(signal_date=sig)
    items = list(pack.get("items") or [])
    return max_forward_gains_from_bars(
        items,
        signal_date=sig,
        is_near=is_near,
        side=side,
        period=period,
    )


__all__ = [
    "SIDE_LONG",
    "SIDE_SHORT",
    "forward_gains_after_signal",
    "max_forward_gains",
    "max_forward_gains_from_bars",
]
