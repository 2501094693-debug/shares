"""ADL 纯函数计算。

标准公式（Chaikin Accumulation/Distribution）::

    CLV_t = ((Close − Low) − (High − Close)) / (High − Low)
            # High=Low → 0
    MFV_t = CLV_t × Volume
    ADL_t = ADL_{t−1} + MFV_t

无周期参数；绝对水位取决于累加起点，形态与背离更重要。
纯函数，无网络依赖，便于单测。
"""

from __future__ import annotations

from typing import Any

from core.fmt import to_float


def _iso(value: str) -> str:
    digits = "".join(ch for ch in str(value or "") if ch.isdigit())
    if len(digits) < 8:
        raise ValueError(f"日期须为 YYYYMMDD 或 YYYY-MM-DD，收到 {value!r}")
    return f"{digits[:4]}-{digits[4:6]}-{digits[6:8]}"


def _bar_date(bar: dict[str, Any]) -> str:
    return str(bar.get("time") or bar.get("date") or "")[:10]


def _ohlcv(
    bar: dict[str, Any],
) -> tuple[float | None, float | None, float | None, float | None]:
    """取有效的 high / low / close / volume；任一无效则整根视为无效。"""
    high = to_float(bar.get("high"))
    low = to_float(bar.get("low"))
    close = to_float(bar.get("close"))
    volume = to_float(bar.get("volume"))
    if (
        high is None
        or low is None
        or close is None
        or volume is None
        or high <= 0
        or low <= 0
        or close <= 0
        or volume < 0
    ):
        return None, None, None, None
    if high < low:
        return None, None, None, None
    return float(high), float(low), float(close), float(volume)


def money_flow_multiplier(high: float, low: float, close: float) -> float:
    """单根资金流乘数 CLV，区间约 [-1, 1]；高低相同时记 0。"""
    span = high - low
    if span <= 0:
        return 0.0
    return ((close - low) - (high - close)) / span


def compute_adl(
    bars: list[dict[str, Any]],
    beg: str,
    end: str = "",
) -> dict[str, Any]:
    """在已排序日线序列上计算 ADL，只输出 ``[beg, end]`` 内交易日。

    - ``bars`` 宜包含 ``beg`` 之前的历史，使区间内 ADL 自更早起点累加
    - ``beg`` / ``end``：``YYYY-MM-DD`` 或 ``YYYYMMDD``；``end`` 空则用序列最后一根
    - 无效 K 线不累加，当日 ``clv`` / ``money_flow`` / ``adl`` 为 None（有前值时
      ``adl`` 沿用上一根有效值，便于连续看线）
    """
    if not bars:
        raise ValueError("无日线数据")

    beg_iso = _iso(beg)
    end_iso = _iso(end) if end else "9999-12-31"
    if beg_iso > end_iso:
        raise ValueError(f"起始日不能晚于结束日: {beg_iso} > {end_iso}")

    ordered = sorted(bars, key=_bar_date)

    highs: list[float | None] = []
    lows: list[float | None] = []
    closes: list[float | None] = []
    volumes: list[float | None] = []
    clvs: list[float | None] = []
    mfvs: list[float | None] = []
    adls: list[float | None] = []

    adl: float | None = None
    for bar in ordered:
        high, low, close, volume = _ohlcv(bar)
        highs.append(high)
        lows.append(low)
        closes.append(close)
        volumes.append(volume)
        if high is None or low is None or close is None or volume is None:
            clvs.append(None)
            mfvs.append(None)
            adls.append(adl)
            continue
        clv = money_flow_multiplier(high, low, close)
        mfv = clv * volume
        adl = mfv if adl is None else adl + mfv
        clvs.append(clv)
        mfvs.append(mfv)
        adls.append(adl)

    items: list[dict[str, Any]] = []
    for i, bar in enumerate(ordered):
        d = _bar_date(bar)
        if not d or d < beg_iso or d > end_iso:
            continue
        high = highs[i]
        low = lows[i]
        close = closes[i]
        volume = volumes[i]
        clv = clvs[i]
        mfv = mfvs[i]
        adl_v = adls[i]
        items.append(
            {
                "date": d,
                "high": None if high is None else round(high, 6),
                "low": None if low is None else round(low, 6),
                "close": None if close is None else round(close, 6),
                "volume": None if volume is None else round(volume, 6),
                "clv": None if clv is None else round(clv, 6),
                "money_flow": None if mfv is None else round(mfv, 6),
                "adl": None if adl_v is None else round(adl_v, 6),
            }
        )

    if not items:
        raise ValueError(f"区间 [{beg_iso}, {end_iso if end else '最新'}] 无交易日")

    used_end = items[-1]["date"]
    return {
        "beg": beg_iso,
        "end": used_end,
        "input_end": _iso(end) if end else None,
        "count": len(items),
        "items": items,
        "latest": dict(items[-1]),
    }
