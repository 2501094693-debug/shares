"""DMI / ADX 纯函数计算。

标准公式（Wilder）::

    Up_t   = High_t − High_{t−1}
    Down_t = Low_{t−1} − Low_t
    +DM_t  = Up_t    当 Up_t > Down_t 且 Up_t > 0，否则 0
    −DM_t  = Down_t  当 Down_t > Up_t 且 Down_t > 0，否则 0
    TR_t   = max(High−Low, |High−Close_{t−1}|, |Low−Close_{t−1}|)

    平滑（首值 = 前 period 个有效值的 SMA，其后 Wilder 递推）::

        S_t = (S_{t−1}×(period−1) + V_t) / period

    +DI_t = 100 × S(+DM) / S(TR)
    −DI_t = 100 × S(−DM) / S(TR)
    DX_t  = 100 × |+DI − −DI| / (+DI + −DI)
    ADX_t = Wilder(DX, period)

平滑用均值与 Wilder 原书用累加和等价：分子分母同尺度，DI 比值不变。
默认周期：period=14。+DI / −DI 表示方向，ADX 表示趋势强度。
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


def directional_movement(
    high: float,
    low: float,
    prev_high: float,
    prev_low: float,
) -> tuple[float, float]:
    """单根 +DM / −DM。两边幅度相同时都记 0。"""
    up = high - prev_high
    down = prev_low - low
    plus_dm = up if up > down and up > 0 else 0.0
    minus_dm = down if down > up and down > 0 else 0.0
    return plus_dm, minus_dm


def true_range(high: float, low: float, prev_close: float) -> float:
    """单根真实波幅。调用方须已有上一根有效收盘。"""
    return max(high - low, abs(high - prev_close), abs(low - prev_close))


def _wilder_avg(values: list[float | None], period: int) -> list[float | None]:
    """Wilder 平均：首值 = 前 period 个有效值的 SMA，其后 RMA 递推。

    无效值（None）打断递推，需重新攒满 period。
    """
    if period <= 0:
        raise ValueError(f"period 须为正整数，收到 {period!r}")
    n = len(values)
    out: list[float | None] = [None] * n
    if n == 0:
        return out

    window: list[float] = []
    prev: float | None = None

    for i, raw in enumerate(values):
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


def _di(smooth_dm: float | None, smooth_tr: float | None) -> float | None:
    if smooth_dm is None or smooth_tr is None or smooth_tr <= 0:
        return None
    return 100.0 * smooth_dm / smooth_tr


def _dx(plus_di: float | None, minus_di: float | None) -> float | None:
    if plus_di is None or minus_di is None:
        return None
    total = plus_di + minus_di
    if total <= 0:
        return None
    return 100.0 * abs(plus_di - minus_di) / total


def _round6(value: float | None) -> float | None:
    if value is None:
        return None
    return round(float(value), 6)


def compute_adx(
    bars: list[dict[str, Any]],
    beg: str,
    end: str = "",
    *,
    period: int = DEFAULT_PERIOD,
) -> dict[str, Any]:
    """在已排序日线序列上计算 DMI / ADX，只输出 ``[beg, end]`` 内交易日。

    - ``bars`` 宜包含 ``beg`` 之前足够的暖机数据（至少约 ``2×period + 1`` 根）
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
        high, low, close = _ohlc(bar)
        highs.append(high)
        lows.append(low)
        closes.append(close)

    n = len(ordered)
    plus_dm: list[float | None] = [None] * n
    minus_dm: list[float | None] = [None] * n
    tr_series: list[float | None] = [None] * n
    prev_high: float | None = None
    prev_low: float | None = None
    prev_close: float | None = None

    for i in range(n):
        high, low, close = highs[i], lows[i], closes[i]
        if high is None or low is None or close is None:
            prev_high = prev_low = prev_close = None
            continue
        if prev_high is None or prev_low is None or prev_close is None:
            prev_high, prev_low, prev_close = high, low, close
            continue
        plus_dm[i], minus_dm[i] = directional_movement(high, low, prev_high, prev_low)
        tr_series[i] = true_range(high, low, prev_close)
        prev_high, prev_low, prev_close = high, low, close

    plus_avg = _wilder_avg(plus_dm, period)
    minus_avg = _wilder_avg(minus_dm, period)
    tr_avg = _wilder_avg(tr_series, period)

    plus_di: list[float | None] = [None] * n
    minus_di: list[float | None] = [None] * n
    dx_series: list[float | None] = [None] * n
    for i in range(n):
        plus_di[i] = _di(plus_avg[i], tr_avg[i])
        minus_di[i] = _di(minus_avg[i], tr_avg[i])
        dx_series[i] = _dx(plus_di[i], minus_di[i])

    adx_series = _wilder_avg(dx_series, period)

    items: list[dict[str, Any]] = []
    for i, bar in enumerate(ordered):
        d = _bar_date(bar)
        if not d or d < beg_iso or d > end_iso:
            continue
        items.append(
            {
                "date": d,
                "high": _round6(highs[i]),
                "low": _round6(lows[i]),
                "close": _round6(closes[i]),
                "plus_dm": _round6(plus_dm[i]),
                "minus_dm": _round6(minus_dm[i]),
                "tr": _round6(tr_series[i]),
                "plus_dm_avg": _round6(plus_avg[i]),
                "minus_dm_avg": _round6(minus_avg[i]),
                "tr_avg": _round6(tr_avg[i]),
                "plus_di": _round6(plus_di[i]),
                "minus_di": _round6(minus_di[i]),
                "dx": _round6(dx_series[i]),
                "adx": _round6(adx_series[i]),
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
