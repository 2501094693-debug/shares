"""抛物线 SAR 纯函数计算。

Wilder 公式，初始化与 TA-Lib / MetaStock 一致::

    第 2 根定初始方向（与 DMI 的 −DM 同一口径）：
        Up   = High_1 − High_0
        Down = Low_0 − Low_1
        Down > Up 且 Down > 0 → 空头，否则多头

    多头起步：SAR = Low_0，EP = High_1
    空头起步：SAR = High_0，EP = Low_1

    下一根：SAR_next = SAR + AF × (EP − SAR)
    AF 从 acceleration 起步（默认 0.02），EP 创新高/新低时加上 acceleration，
    不超过 maximum（默认 0.20）。acceleration 大于 maximum 时降到 maximum。

    多头：下一根 SAR 不超过前两根最低价；当日最低价跌破 SAR 则反转，
          当日 SAR 改取当时的 EP，AF 回到 acceleration，EP 改为当日最低价。
    空头：下一根 SAR 不低于前两根最高价；当日最高价升破 SAR 则反转，
          当日 SAR 改取当时的 EP，AF 回到 acceleration，EP 改为当日最高价。

第一根没有上一根极值，SAR 为空。``af`` / ``ep`` 是处理完当日之后、
用于计算下一根 SAR 的状态。纯函数，无网络依赖，便于单测。
"""

from __future__ import annotations

from typing import Any

from core.fmt import to_float

DEFAULT_ACCELERATION = 0.02
DEFAULT_MAXIMUM = 0.20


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


def _round6(value: float | None) -> float | None:
    if value is None:
        return None
    return round(float(value), 6)


def _normalize_af(acceleration: float, maximum: float) -> tuple[float, float]:
    if acceleration <= 0:
        raise ValueError(f"acceleration 须为正数，收到 {acceleration!r}")
    if maximum <= 0:
        raise ValueError(f"maximum 须为正数，收到 {maximum!r}")
    acceleration = float(acceleration)
    maximum = float(maximum)
    if acceleration > maximum:
        acceleration = maximum
    return acceleration, maximum


def _segment_sar(
    highs: list[float],
    lows: list[float],
    acceleration: float,
    maximum: float,
) -> tuple[
    list[float | None],
    list[int | None],
    list[float | None],
    list[float | None],
    list[bool | None],
]:
    """一段连续有效高低价上的 SAR。下标 0 无上一根，结果为空。"""
    n = len(highs)
    sar_out: list[float | None] = [None] * n
    trend_out: list[int | None] = [None] * n
    af_out: list[float | None] = [None] * n
    ep_out: list[float | None] = [None] * n
    reversal_out: list[bool | None] = [None] * n
    if n < 2:
        return sar_out, trend_out, af_out, ep_out, reversal_out

    up = highs[1] - highs[0]
    down = lows[0] - lows[1]
    is_long = not (down > up and down > 0)
    af = acceleration
    if is_long:
        ep = highs[1]
        sar = lows[0]
    else:
        ep = lows[1]
        sar = highs[0]
    new_low = lows[1]
    new_high = highs[1]

    for i in range(1, n):
        prev_low = new_low
        prev_high = new_high
        new_low = lows[i]
        new_high = highs[i]
        reversed_today = False
        if is_long:
            if new_low <= sar:
                is_long = False
                reversed_today = True
                sar = ep
                if sar < prev_high:
                    sar = prev_high
                if sar < new_high:
                    sar = new_high
                af = acceleration
                ep = new_low
                next_sar = sar + af * (ep - sar)
                if next_sar < prev_high:
                    next_sar = prev_high
                if next_sar < new_high:
                    next_sar = new_high
            else:
                if new_high > ep:
                    ep = new_high
                    af += acceleration
                    if af > maximum:
                        af = maximum
                next_sar = sar + af * (ep - sar)
                if next_sar > prev_low:
                    next_sar = prev_low
                if next_sar > new_low:
                    next_sar = new_low
        elif new_high >= sar:
            is_long = True
            reversed_today = True
            sar = ep
            if sar > prev_low:
                sar = prev_low
            if sar > new_low:
                sar = new_low
            af = acceleration
            ep = new_high
            next_sar = sar + af * (ep - sar)
            if next_sar > prev_low:
                next_sar = prev_low
            if next_sar > new_low:
                next_sar = new_low
        else:
            if new_low < ep:
                ep = new_low
                af += acceleration
                if af > maximum:
                    af = maximum
            next_sar = sar + af * (ep - sar)
            if next_sar < prev_high:
                next_sar = prev_high
            if next_sar < new_high:
                next_sar = new_high

        sar_out[i] = sar
        trend_out[i] = 1 if is_long else -1
        af_out[i] = af
        ep_out[i] = ep
        reversal_out[i] = reversed_today
        sar = next_sar

    return sar_out, trend_out, af_out, ep_out, reversal_out


def compute_sar(
    bars: list[dict[str, Any]],
    beg: str,
    end: str = "",
    *,
    acceleration: float = DEFAULT_ACCELERATION,
    maximum: float = DEFAULT_MAXIMUM,
) -> dict[str, Any]:
    """在日线序列上计算 SAR，只输出 ``[beg, end]`` 内交易日。

    - ``bars`` 宜包含 ``beg`` 之前的暖机数据。SAR 依赖整段趋势状态，不是固定窗口
    - 无效 K 线打断递推，之后重新从下一根有效 K 线起步
    - ``beg`` / ``end``：``YYYY-MM-DD`` 或 ``YYYYMMDD``；``end`` 空则用序列最后一根
    - ``trend``：1 多头，-1 空头
    """
    if not bars:
        raise ValueError("无日线数据")
    acceleration, maximum = _normalize_af(acceleration, maximum)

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
    sar_series: list[float | None] = [None] * n
    trend_series: list[int | None] = [None] * n
    af_series: list[float | None] = [None] * n
    ep_series: list[float | None] = [None] * n
    reversal_series: list[bool | None] = [None] * n

    start = 0
    while start < n:
        while start < n and highs[start] is None:
            start += 1
        stop = start
        while stop < n and highs[stop] is not None:
            stop += 1
        if stop - start >= 2:
            seg_high = [float(highs[i]) for i in range(start, stop)]
            seg_low = [float(lows[i]) for i in range(start, stop)]
            seg_sar, seg_trend, seg_af, seg_ep, seg_rev = _segment_sar(
                seg_high, seg_low, acceleration, maximum
            )
            for offset, i in enumerate(range(start, stop)):
                sar_series[i] = seg_sar[offset]
                trend_series[i] = seg_trend[offset]
                af_series[i] = seg_af[offset]
                ep_series[i] = seg_ep[offset]
                reversal_series[i] = seg_rev[offset]
        start = stop + 1 if stop < n else n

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
                "sar": _round6(sar_series[i]),
                "trend": trend_series[i],
                "af": _round6(af_series[i]),
                "ep": _round6(ep_series[i]),
                "reversal": reversal_series[i],
            }
        )

    if not items:
        raise ValueError(f"区间 [{beg_iso}, {end_iso if end else '最新'}] 无交易日")

    used_end = items[-1]["date"]
    return {
        "beg": beg_iso,
        "end": used_end,
        "input_end": _iso(end) if end else None,
        "acceleration": acceleration,
        "maximum": maximum,
        "count": len(items),
        "items": items,
        "latest": dict(items[-1]),
    }
