"""NATR / ATR 纯函数计算。

标准公式（Wilder 平滑）::

    TR_t   = max(
                 High_t − Low_t,
                 |High_t − Close_{t−1}|,
                 |Low_t  − Close_{t−1}|,
             )
    ATR_t  = SMA(TR, period)                 # 首值：前 period 根 TR 简单平均
             (ATR_{t−1}×(period−1) + TR_t) / period   # 其后 Wilder 递推
    NATR_t = ATR_t / Close_t × 100           # 相对收盘的百分比波幅

默认周期：period=14。
纯函数，无网络依赖，便于单测。
"""

from __future__ import annotations

from typing import Any

from core.fmt import to_float

DEFAULT_PERIOD = 14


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


def true_range(
    high: float,
    low: float,
    prev_close: float | None,
) -> float:
    """单根真实波幅。无昨收时退化为当日高低差。"""
    hl = high - low
    if prev_close is None or prev_close <= 0:
        return hl
    return max(hl, abs(high - prev_close), abs(low - prev_close))


def _wilder_atr(tr_values: list[float | None], period: int) -> list[float | None]:
    """Wilder ATR：首值 = 前 period 个有效 TR 的 SMA，其后 RMA 递推。

    无效 TR（None）打断递推，需重新攒满 period。
    """
    if period <= 0:
        raise ValueError(f"period 须为正整数，收到 {period!r}")
    n = len(tr_values)
    out: list[float | None] = [None] * n
    if n == 0:
        return out

    window: list[float] = []
    prev: float | None = None

    for i, raw in enumerate(tr_values):
        if raw is None:
            window = []
            prev = None
            continue
        v = float(raw)
        if prev is None:
            window.append(v)
            if len(window) < period:
                continue
            prev = sum(window) / period
            out[i] = prev
            window = []
        else:
            prev = (prev * (period - 1) + v) / period
            out[i] = prev
    return out


def compute_natr(
    bars: list[dict[str, Any]],
    beg: str,
    end: str = "",
    *,
    period: int = DEFAULT_PERIOD,
) -> dict[str, Any]:
    """在已排序日线序列上计算 ATR / NATR，只输出 ``[beg, end]`` 内交易日。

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
    for bar in ordered:
        h, l, c = _ohlc(bar)
        highs.append(h)
        lows.append(l)
        closes.append(c)

    tr_series: list[float | None] = []
    prev_close: float | None = None
    for i in range(len(ordered)):
        h, l, c = highs[i], lows[i], closes[i]
        if h is None or l is None or c is None:
            tr_series.append(None)
            prev_close = None
            continue
        # 序列第一根：无昨收，TR = H−L；其后用上一根有效收盘
        tr_series.append(true_range(h, l, prev_close if i > 0 else None))
        prev_close = c

    atr_series = _wilder_atr(tr_series, period)

    items: list[dict[str, Any]] = []
    for i, bar in enumerate(ordered):
        d = _bar_date(bar)
        if not d or d < beg_iso or d > end_iso:
            continue
        close = closes[i]
        atr = atr_series[i]
        tr = tr_series[i]
        natr = None
        if atr is not None and close is not None and close > 0:
            natr = atr / close * 100.0
        items.append(
            {
                "date": d,
                "close": None if close is None else round(close, 6),
                "tr": None if tr is None else round(tr, 6),
                "atr": None if atr is None else round(atr, 6),
                "natr": None if natr is None else round(natr, 6),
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
