"""CMF 纯函数计算。

标准公式（Chaikin Money Flow）::

    CLV_t = ((Close − Low) − (High − Close)) / (High − Low)
            # High=Low → 0
    MFV_t = CLV_t × Volume
    CMF_t = Σ MFV（近 period 根） / Σ Volume（近 period 根）
            # 成交量合计为 0 → 0

默认周期：period=20。
纯函数，无网络依赖，便于单测。
"""

from __future__ import annotations

from typing import Any

from core.fmt import to_float

DEFAULT_PERIOD = 20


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


def _cmf_at(
    index: int,
    period: int,
    mfvs: list[float | None],
    volumes: list[float | None],
) -> float | None:
    """近 period 根窗口上的 CMF；窗口含无效值或不足则返回 None。"""
    if index < period - 1:
        return None
    start = index - period + 1
    mfv_win = mfvs[start : index + 1]
    vol_win = volumes[start : index + 1]
    if any(v is None for v in mfv_win) or any(v is None for v in vol_win):
        return None
    sum_mfv = sum(float(v) for v in mfv_win if v is not None)
    sum_vol = sum(float(v) for v in vol_win if v is not None)
    if sum_vol <= 0:
        return 0.0
    return sum_mfv / sum_vol


def compute_cmf(
    bars: list[dict[str, Any]],
    beg: str,
    end: str = "",
    *,
    period: int = DEFAULT_PERIOD,
) -> dict[str, Any]:
    """在已排序日线序列上计算 CMF，只输出 ``[beg, end]`` 内交易日。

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
    volumes: list[float | None] = []
    clvs: list[float | None] = []
    mfvs: list[float | None] = []

    for bar in ordered:
        high, low, close, volume = _ohlcv(bar)
        highs.append(high)
        lows.append(low)
        closes.append(close)
        volumes.append(volume)
        if high is None or low is None or close is None or volume is None:
            clvs.append(None)
            mfvs.append(None)
            continue
        clv = money_flow_multiplier(high, low, close)
        clvs.append(clv)
        mfvs.append(clv * volume)

    cmf_series: list[float | None] = [
        _cmf_at(i, period, mfvs, volumes) for i in range(len(ordered))
    ]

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
        cmf = cmf_series[i]
        items.append(
            {
                "date": d,
                "high": None if high is None else round(high, 6),
                "low": None if low is None else round(low, 6),
                "close": None if close is None else round(close, 6),
                "volume": None if volume is None else round(volume, 6),
                "clv": None if clv is None else round(clv, 6),
                "money_flow": None if mfv is None else round(mfv, 6),
                "cmf": None if cmf is None else round(cmf, 6),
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
