"""KDJ 纯函数计算。

国内软件常用公式（通达信 SMA(X, N, 1)）::

    RSV = (Close − LLV(Low, n)) / (HHV(High, n) − LLV(Low, n)) × 100
    K   = SMA(RSV, m1, 1)     # (RSV + (m1−1)×K_prev) / m1
    D   = SMA(K,   m2, 1)
    J   = 3K − 2D

无前值时 K、D 以 50 起步。区间最高价等于最低价时 RSV 取 50。
默认参数：n=9, m1=3, m2=3。
纯函数，无网络依赖，便于单测。
"""

from __future__ import annotations

from typing import Any

from core.fmt import to_float

DEFAULT_N = 9
DEFAULT_M1 = 3
DEFAULT_M2 = 3
KDJ_SEED = 50.0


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


def _sma_step(prev: float | None, value: float, period: int) -> float:
    """通达信 SMA(X, period, 1)。无前值时用 50 代替。"""
    base = KDJ_SEED if prev is None else prev
    return (float(value) + (period - 1) * base) / period


def _rsv_at(
    index: int,
    n: int,
    highs: list[float | None],
    lows: list[float | None],
    closes: list[float | None],
) -> float | None:
    """最近 n 根最高/最低与当日收盘的 RSV。窗口内有无效价则返回 None。"""
    if index < n - 1:
        return None
    start = index - n + 1
    window_high = highs[start : index + 1]
    window_low = lows[start : index + 1]
    close = closes[index]
    if close is None or any(v is None for v in window_high + window_low):
        return None
    highest = max(float(v) for v in window_high if v is not None)
    lowest = min(float(v) for v in window_low if v is not None)
    span = highest - lowest
    if span <= 0:
        return KDJ_SEED
    return (close - lowest) / span * 100.0


def compute_kdj(
    bars: list[dict[str, Any]],
    beg: str,
    end: str = "",
    *,
    n: int = DEFAULT_N,
    m1: int = DEFAULT_M1,
    m2: int = DEFAULT_M2,
) -> dict[str, Any]:
    """在已排序日线序列上计算 KDJ，只输出 ``[beg, end]`` 内交易日。

    - ``bars`` 宜包含 ``beg`` 之前足够的暖机数据（至少约 ``n`` 根，平滑需更长）
    - ``beg`` / ``end``：``YYYY-MM-DD`` 或 ``YYYYMMDD``；``end`` 空则用序列最后一根
    """
    if not bars:
        raise ValueError("无日线数据")
    if n <= 0 or m1 <= 0 or m2 <= 0:
        raise ValueError(
            f"n/m1/m2 须为正整数，收到 n={n}, m1={m1}, m2={m2}"
        )

    beg_iso = _iso(beg)
    end_iso = _iso(end) if end else "9999-12-31"
    if beg_iso > end_iso:
        raise ValueError(f"起始日不能晚于结束日: {beg_iso} > {end_iso}")

    ordered = sorted(bars, key=_bar_date)
    highs: list[float | None] = []
    lows: list[float | None] = []
    closes: list[float | None] = []
    for bar in ordered:
        high, low, close = _ohlc(bar)
        highs.append(high)
        lows.append(low)
        closes.append(close)

    rsv_series: list[float | None] = [None] * len(ordered)
    k_series: list[float | None] = [None] * len(ordered)
    d_series: list[float | None] = [None] * len(ordered)
    j_series: list[float | None] = [None] * len(ordered)

    k_prev: float | None = None
    d_prev: float | None = None
    for i in range(len(ordered)):
        rsv = _rsv_at(i, n, highs, lows, closes)
        rsv_series[i] = rsv
        if rsv is None:
            k_prev = None
            d_prev = None
            continue
        k = _sma_step(k_prev, rsv, m1)
        d = _sma_step(d_prev, k, m2)
        j = 3.0 * k - 2.0 * d
        k_series[i] = k
        d_series[i] = d
        j_series[i] = j
        k_prev = k
        d_prev = d

    items: list[dict[str, Any]] = []
    for i, bar in enumerate(ordered):
        d = _bar_date(bar)
        if not d or d < beg_iso or d > end_iso:
            continue
        close = closes[i]
        items.append(
            {
                "date": d,
                "close": None if close is None else round(close, 6),
                "rsv": None if rsv_series[i] is None else round(rsv_series[i], 6),
                "k": None if k_series[i] is None else round(k_series[i], 6),
                "d": None if d_series[i] is None else round(d_series[i], 6),
                "j": None if j_series[i] is None else round(j_series[i], 6),
            }
        )

    if not items:
        raise ValueError(f"区间 [{beg_iso}, {end_iso if end else '最新'}] 无交易日")

    used_end = items[-1]["date"]
    return {
        "beg": beg_iso,
        "end": used_end,
        "input_end": _iso(end) if end else None,
        "n": int(n),
        "m1": int(m1),
        "m2": int(m2),
        "count": len(items),
        "items": items,
        "latest": dict(items[-1]),
    }
