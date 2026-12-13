"""CCI 纯函数计算。

标准公式（Lambert）::

    TP_t  = (High_t + Low_t + Close_t) / 3
    MA_t  = SMA(TP, period)                 # 近 period 根典型价简单均线
    MD_t  = mean(|TP − MA_t|)               # 同窗口平均绝对偏差
    CCI_t = (TP_t − MA_t) / (0.015 × MD_t)
            # MD=0 → 0

默认周期：period=14。
纯函数，无网络依赖，便于单测。
"""

from __future__ import annotations

from typing import Any

from core.fmt import to_float

DEFAULT_PERIOD = 14
CCI_CONST = 0.015


def _iso(value: str) -> str:
    digits = "".join(ch for ch in str(value or "") if ch.isdigit())
    if len(digits) < 8:
        raise ValueError(f"日期须为 YYYYMMDD 或 YYYY-MM-DD，收到 {value!r}")
    return f"{digits[:4]}-{digits[4:6]}-{digits[6:8]}"


def _bar_date(bar: dict[str, Any]) -> str:
    return str(bar.get("time") or bar.get("date") or "")[:10]


def _ohlc(bar: dict[str, Any]) -> tuple[float | None, float | None, float | None]:
    """取有效的 high / low / close；任一无效则整根视为无效。"""
    high = to_float(bar.get("high"))
    low = to_float(bar.get("low"))
    close = to_float(bar.get("close"))
    if (
        high is None
        or low is None
        or close is None
        or high <= 0
        or low <= 0
        or close <= 0
    ):
        return None, None, None
    if high < low:
        return None, None, None
    return float(high), float(low), float(close)


def _typical_price(high: float, low: float, close: float) -> float:
    return (high + low + close) / 3.0


def _cci_at(
    index: int,
    period: int,
    tps: list[float | None],
) -> tuple[float | None, float | None, float | None]:
    """近 period 根典型价窗口上的 (MA, MD, CCI)。窗口含无效值则返回全 None。"""
    if index < period - 1:
        return None, None, None
    start = index - period + 1
    window = tps[start : index + 1]
    if any(v is None for v in window):
        return None, None, None
    values = [float(v) for v in window if v is not None]
    ma = sum(values) / period
    md = sum(abs(v - ma) for v in values) / period
    tp = values[-1]
    if md <= 0:
        cci = 0.0
    else:
        cci = (tp - ma) / (CCI_CONST * md)
    return ma, md, cci


def compute_cci(
    bars: list[dict[str, Any]],
    beg: str,
    end: str = "",
    *,
    period: int = DEFAULT_PERIOD,
) -> dict[str, Any]:
    """在已排序日线序列上计算 CCI，只输出 ``[beg, end]`` 内交易日。

    - ``bars`` 宜包含 ``beg`` 之前足够的暖机数据（至少约 ``period`` 根）
    - ``beg`` / ``end``：``YYYY-MM-DD`` 或 ``YYYYMMDD``；``end`` 空则用序列最后一根
    """
    if not bars:
        raise ValueError("无日线数据")
    if period <= 0:
        raise ValueError(f"period 须为正整数，收到 {period!r}")

    beg_iso = _iso(beg)
    end_iso = _iso(end) if end else "9999-12-31"
    if beg_iso > end_iso:
        raise ValueError(f"起始日不能晚于结束日: {beg_iso} > {end_iso}")

    ordered = sorted(bars, key=_bar_date)
    highs: list[float | None] = []
    lows: list[float | None] = []
    closes: list[float | None] = []
    tps: list[float | None] = []
    for bar in ordered:
        high, low, close = _ohlc(bar)
        highs.append(high)
        lows.append(low)
        closes.append(close)
        if high is None or low is None or close is None:
            tps.append(None)
        else:
            tps.append(_typical_price(high, low, close))

    ma_series: list[float | None] = [None] * len(ordered)
    md_series: list[float | None] = [None] * len(ordered)
    cci_series: list[float | None] = [None] * len(ordered)
    for i in range(len(ordered)):
        ma, md, cci = _cci_at(i, period, tps)
        ma_series[i] = ma
        md_series[i] = md
        cci_series[i] = cci

    items: list[dict[str, Any]] = []
    for i, bar in enumerate(ordered):
        d = _bar_date(bar)
        if not d or d < beg_iso or d > end_iso:
            continue
        high = highs[i]
        low = lows[i]
        close = closes[i]
        tp = tps[i]
        ma = ma_series[i]
        md = md_series[i]
        cci = cci_series[i]
        items.append(
            {
                "date": d,
                "high": None if high is None else round(high, 6),
                "low": None if low is None else round(low, 6),
                "close": None if close is None else round(close, 6),
                "tp": None if tp is None else round(tp, 6),
                "ma": None if ma is None else round(ma, 6),
                "md": None if md is None else round(md, 6),
                "cci": None if cci is None else round(cci, 6),
            }
        )

    if not items:
        raise ValueError(f"区间 [{beg_iso}, {end_iso if end else '最新'}] 无交易日")

    used_end = items[-1]["date"]
    return {
        "beg": beg_iso,
        "end": used_end,
        "input_end": _iso(end) if end else None,
        "period": int(period),
        "count": len(items),
        "items": items,
        "latest": dict(items[-1]),
    }
