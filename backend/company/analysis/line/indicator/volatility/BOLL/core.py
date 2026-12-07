"""BOLL 纯函数计算。

布林带（收盘价，总体标准差）::

    MID_t   = SMA(Close, period)
    σ_t     = sqrt( Σ(Close − MID)² / period )     # 总体标准差，除以 N
    UPPER_t = MID_t + k × σ_t
    LOWER_t = MID_t − k × σ_t
    BW_t    = (UPPER_t − LOWER_t) / MID_t          # 带宽
    %B_t    = (Close_t − LOWER_t) / (UPPER_t − LOWER_t)

默认参数：period=20，k=2。
纯函数，无网络依赖，便于单测。
"""

from __future__ import annotations

import math
from typing import Any

from core.fmt import to_float

DEFAULT_PERIOD = 20
DEFAULT_K = 2.0


def _iso(value: str) -> str:
    digits = "".join(ch for ch in str(value or "") if ch.isdigit())
    if len(digits) < 8:
        raise ValueError(f"日期须为 YYYYMMDD 或 YYYY-MM-DD，收到 {value!r}")
    return f"{digits[:4]}-{digits[4:6]}-{digits[6:8]}"


def _bar_date(bar: dict[str, Any]) -> str:
    return str(bar.get("time") or bar.get("date") or "")[:10]


def _close(bar: dict[str, Any]) -> float | None:
    v = to_float(bar.get("close"))
    if v is None or v <= 0:
        return None
    return float(v)


def _boll_series(
    closes: list[float | None],
    period: int,
    k: float,
) -> tuple[list[float | None], list[float | None], list[float | None], list[float | None]]:
    """滑动窗口布林带。无效收盘打断窗口，需重新攒满 period。

    返回 (mid, std, upper, lower)。
    """
    if period <= 0:
        raise ValueError(f"period 须为正整数，收到 {period!r}")
    n = len(closes)
    mid: list[float | None] = [None] * n
    std: list[float | None] = [None] * n
    upper: list[float | None] = [None] * n
    lower: list[float | None] = [None] * n
    if n == 0:
        return mid, std, upper, lower

    window: list[float] = []
    for i, raw in enumerate(closes):
        if raw is None:
            window = []
            continue
        window.append(float(raw))
        if len(window) > period:
            del window[0]
        if len(window) < period:
            continue
        m = sum(window) / period
        var = sum((x - m) ** 2 for x in window) / period
        s = math.sqrt(var)
        mid[i] = m
        std[i] = s
        upper[i] = m + k * s
        lower[i] = m - k * s
    return mid, std, upper, lower


def compute_boll(
    bars: list[dict[str, Any]],
    beg: str,
    end: str = "",
    *,
    period: int = DEFAULT_PERIOD,
    k: float = DEFAULT_K,
) -> dict[str, Any]:
    """在已排序日线序列上计算布林带，只输出 ``[beg, end]`` 内交易日。

    - ``bars`` 宜包含 ``beg`` 之前足够的暖机数据（至少 ``period`` 根）
    - ``beg`` / ``end``：``YYYY-MM-DD`` 或 ``YYYYMMDD``；``end`` 空则用序列最后一根
    - ``k``：标准差倍数，默认 2
    """
    if not bars:
        raise ValueError("无日线数据")
    if period <= 0:
        raise ValueError(f"period 须为正整数，收到 {period!r}")
    try:
        k_val = float(k)
    except (TypeError, ValueError) as exc:
        raise ValueError(f"k 须为非负实数，收到 {k!r}") from exc
    if not math.isfinite(k_val) or k_val < 0:
        raise ValueError(f"k 须为非负实数，收到 {k!r}")

    beg_iso = _iso(beg)
    end_iso = _iso(end) if end else "9999-12-31"
    if beg_iso > end_iso:
        raise ValueError(f"起始日不能晚于结束日: {beg_iso} > {end_iso}")

    ordered = sorted(bars, key=_bar_date)
    closes = [_close(bar) for bar in ordered]
    mid_s, std_s, upper_s, lower_s = _boll_series(closes, period, k_val)

    items: list[dict[str, Any]] = []
    for i, bar in enumerate(ordered):
        d = _bar_date(bar)
        if not d or d < beg_iso or d > end_iso:
            continue
        close = closes[i]
        mid = mid_s[i]
        std = std_s[i]
        up = upper_s[i]
        lo = lower_s[i]
        bandwidth = None
        pb = None
        if mid is not None and up is not None and lo is not None:
            if mid != 0:
                bandwidth = (up - lo) / mid
            width = up - lo
            if close is not None and width != 0:
                pb = (close - lo) / width
        items.append(
            {
                "date": d,
                "close": None if close is None else round(close, 6),
                "mid": None if mid is None else round(mid, 6),
                "upper": None if up is None else round(up, 6),
                "lower": None if lo is None else round(lo, 6),
                "std": None if std is None else round(std, 6),
                "bandwidth": None if bandwidth is None else round(bandwidth, 6),
                "pb": None if pb is None else round(pb, 6),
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
        "k": k_val,
        "count": len(items),
        "items": items,
        "latest": dict(items[-1]),
    }
