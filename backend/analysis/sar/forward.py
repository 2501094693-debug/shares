"""信号日后涨跌：截止于翻多后首个翻空（或翻空后首个翻多）（纯函数）。

基准：信号日收盘价。

多头信号（翻多 / 即将翻多）：
- 已翻多：从信号日起连续 ``trend == 1``，截止日=首次 ``trend == -1``（无则最新日）。
- 即将翻多：先判定后续是否真正翻多（``near_ok``）；不成立则 ``valid=False``。

空头信号对称：持有 ``trend == -1`` 段，截止于首次 ``trend == 1``。
"""

from __future__ import annotations

from typing import Any, Sequence

from analysis.sar.config import DEFAULT_ACCELERATION, DEFAULT_MAXIMUM
from company.analysis.line.backtesting.MACD.core import (
    break_day_close_change,
    interval_close_extremes,
)
from company.analysis.line.indicator.trend.SAR.core import compute_sar
from company.analysis.line.indicator.volatility.undulate.service import (
    _bar_date,
    _fetch_day_range,
    _iso,
    _today_iso,
)
from core.codes import normalize_code
from core.fmt import to_float

# 多头持有：trend == 1；空头持有：trend == -1
SIDE_LONG = "long"
SIDE_SHORT = "short"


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


def _attach_closes(
    sar_items: Sequence[dict[str, Any]],
    closes_by_date: dict[str, float] | None,
) -> list[dict[str, Any]]:
    out: list[dict[str, Any]] = []
    for row in sar_items:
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


def _empty_span(*, near_ok: bool | None = None) -> dict[str, Any]:
    return {
        "found": False,
        "beg_idx": None,
        "end_idx": None,
        "break_idx": None,
        "break_date": None,
        "cross_date": None,
        "open_ended": False,
        "near_ok": near_ok,
    }


def _hold_trend(side: str) -> int:
    return 1 if side == SIDE_LONG else -1


def _break_trend(side: str) -> int:
    return -1 if side == SIDE_LONG else 1


def _extend_hold_end(
    items: Sequence[dict[str, Any]],
    start_idx: int,
    *,
    side: str,
) -> tuple[int, bool, int | None]:
    """从 ``start_idx`` 起连续持有段；返回 (observe_end_idx, open_ended, break_idx)。

    ``observe_end_idx``：若有跌破日则指向跌破日，否则指向段末（最新日）。
    """
    hold = _hold_trend(side)
    brk = _break_trend(side)
    n = len(items)
    i = start_idx
    while i < n:
        t = _trend(items[i].get("trend"))
        if t is None:
            break
        if t == brk:
            return i, False, i
        if t != hold:
            break
        i += 1
    end_idx = max(start_idx, i - 1)
    return end_idx, True, None


def find_trend_hold_span(
    items: Sequence[dict[str, Any]],
    signal_idx: int,
    *,
    side: str = SIDE_LONG,
    from_next: bool = False,
) -> dict[str, Any]:
    """确定信号日对应的后续观察区间（闭区间下标）。

    ``from_next=False``（已翻转）：从 ``signal_idx`` 起的连续持有趋势段。

    ``from_next=True``（即将翻转）：向后逐日比较缺口；
    - 多头即将：``gap = sar - high``；缺口扩大 → ``near_ok=False``；
      翻多（``trend==1``）→ ``near_ok=True`` 并取后续多头段；
    - 空头即将：``gap = low - sar``，对称。
    """
    n = len(items)
    if signal_idx < 0 or signal_idx >= n:
        return _empty_span()
    side_key = SIDE_LONG if side == SIDE_LONG else SIDE_SHORT
    hold = _hold_trend(side_key)

    if not from_next:
        if _trend(items[signal_idx].get("trend")) != hold:
            return _empty_span()
        end_idx, open_ended, break_idx = _extend_hold_end(
            items, signal_idx, side=side_key
        )
        break_date = None
        if break_idx is not None:
            break_date = str(items[break_idx].get("date") or "")[:10] or None
        return {
            "found": True,
            "beg_idx": signal_idx,
            "end_idx": end_idx,
            "break_idx": break_idx,
            "break_date": break_date,
            "cross_date": None,
            "open_ended": open_ended,
            "near_ok": None,
        }

    # 即将：以信号日缺口为基准
    cur = items[signal_idx]
    sar0 = _num(cur.get("sar"))
    if side_key == SIDE_LONG:
        px0 = _num(cur.get("high"))
        if sar0 is None or px0 is None:
            return _empty_span(near_ok=None)
        base_gap = sar0 - px0
    else:
        px0 = _num(cur.get("low"))
        if sar0 is None or px0 is None:
            return _empty_span(near_ok=None)
        base_gap = px0 - sar0
    if base_gap < 0:
        # 已突破却标即将：按已翻转处理
        return find_trend_hold_span(
            items, signal_idx, side=side_key, from_next=False
        )

    if signal_idx + 1 >= n:
        return _empty_span(near_ok=None)

    for j in range(signal_idx + 1, n):
        row = items[j]
        t = _trend(row.get("trend"))
        date = str(row.get("date") or "")[:10] or None
        sar = _num(row.get("sar"))
        if t == hold:
            end_idx, open_ended, break_idx = _extend_hold_end(
                items, j, side=side_key
            )
            break_date = None
            if break_idx is not None:
                break_date = str(items[break_idx].get("date") or "")[:10] or None
            return {
                "found": True,
                "beg_idx": signal_idx,
                "end_idx": end_idx,
                "break_idx": break_idx,
                "break_date": break_date,
                "cross_date": date,
                "open_ended": open_ended,
                "near_ok": True,
            }
        if sar is None:
            return _empty_span(near_ok=None)
        if side_key == SIDE_LONG:
            high = _num(row.get("high"))
            if high is None:
                return _empty_span(near_ok=None)
            gap = sar - high
            if high >= sar:
                # 价格上破但 trend 尚未翻：视作交叉日
                end_idx, open_ended, break_idx = _extend_hold_end(
                    items, j, side=side_key
                )
                break_date = None
                if break_idx is not None:
                    break_date = (
                        str(items[break_idx].get("date") or "")[:10] or None
                    )
                return {
                    "found": True,
                    "beg_idx": signal_idx,
                    "end_idx": end_idx,
                    "break_idx": break_idx,
                    "break_date": break_date,
                    "cross_date": date,
                    "open_ended": open_ended,
                    "near_ok": True,
                }
        else:
            low = _num(row.get("low"))
            if low is None:
                return _empty_span(near_ok=None)
            gap = low - sar
            if low <= sar:
                end_idx, open_ended, break_idx = _extend_hold_end(
                    items, j, side=side_key
                )
                break_date = None
                if break_idx is not None:
                    break_date = (
                        str(items[break_idx].get("date") or "")[:10] or None
                    )
                return {
                    "found": True,
                    "beg_idx": signal_idx,
                    "end_idx": end_idx,
                    "break_idx": break_idx,
                    "break_date": break_date,
                    "cross_date": date,
                    "open_ended": open_ended,
                    "near_ok": True,
                }
        if gap > base_gap + 1e-12:
            return _empty_span(near_ok=False)

    return _empty_span(near_ok=None)


def forward_gains_after_signal(
    sar_items: Sequence[dict[str, Any]],
    *,
    signal_date: str,
    is_near: bool = False,
    side: str = SIDE_LONG,
    closes_by_date: dict[str, float] | None = None,
) -> dict[str, Any]:
    """以信号日收盘为基准，统计至趋势持有段结束（或最新日）的涨跌。"""
    sig = _iso(signal_date)
    items = _attach_closes(sar_items, closes_by_date)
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
    side_key = SIDE_LONG if side == SIDE_LONG else SIDE_SHORT
    span = find_trend_hold_span(
        items, sig_idx, side=side_key, from_next=bool(is_near)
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
    if break_idx is not None:
        end_idx = int(break_idx)
        end_source = "break"
        open_ended = False
    else:
        end_idx = int(span["end_idx"])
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
    sar_items: Sequence[dict[str, Any]] | None = None,
    acceleration: float = DEFAULT_ACCELERATION,
    maximum: float = DEFAULT_MAXIMUM,
) -> dict[str, Any]:
    """从日线（及可选已算 SAR）计算信号后涨跌；无 SAR 时现场计算。"""
    sig = _iso(signal_date)
    closes = _closes_by_date(bars)
    items = list(sar_items or [])
    if not items:
        if not bars:
            return _empty(signal_date=sig)
        ordered = sorted(bars, key=_bar_date)
        dates = [d for d in (_bar_date(b) for b in ordered) if d]
        if not dates:
            return _empty(signal_date=sig)
        try:
            pack = compute_sar(
                ordered,
                dates[0],
                dates[-1],
                acceleration=acceleration,
                maximum=maximum,
            )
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
    acceleration: float = DEFAULT_ACCELERATION,
    maximum: float = DEFAULT_MAXIMUM,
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
        acceleration=acceleration,
        maximum=maximum,
    )


__all__ = [
    "SIDE_LONG",
    "SIDE_SHORT",
    "find_trend_hold_span",
    "forward_gains_after_signal",
    "max_forward_gains",
    "max_forward_gains_from_bars",
]
