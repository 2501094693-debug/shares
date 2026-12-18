"""均线三维分析（纯函数）。

三个平级维度（均无合成分）::

    ① 动能 dynamics
       每条均线隔日斜率序列 + 基于斜率的隔日加速度序列
    ② 结构 structure
       均线排序一致性 dir + 开口比例 spread
    ③ 站稳 hold
       每日价格与各均线差值序列：diff_p = price − MA_p

均线默认基于收盘价 ``close`` 计算，也可通过 ``price_field`` 指定
``open`` / ``high`` / ``low`` 计算最低价、最高价、开盘价均线。
默认均线 5 / 10 / 20 / 60。纯函数，无网络依赖。
"""

from __future__ import annotations

from typing import Any, Sequence

from core.fmt import to_float

DEFAULT_PERIODS: tuple[int, ...] = (5, 10, 20, 60)
PRICE_FIELDS: tuple[str, ...] = ("close", "open", "high", "low")
DEFAULT_PRICE_FIELD = "close"


def _iso(value: str) -> str:
    digits = "".join(ch for ch in str(value or "") if ch.isdigit())
    if len(digits) < 8:
        raise ValueError(f"日期须为 YYYYMMDD 或 YYYY-MM-DD，收到 {value!r}")
    return f"{digits[:4]}-{digits[4:6]}-{digits[6:8]}"


def _bar_date(bar: dict[str, Any]) -> str:
    return str(bar.get("time") or bar.get("date") or "")[:10]


def _close(bar: dict[str, Any]) -> float | None:
    """收盘价，用于输出展示。"""
    close = to_float(bar.get("close"))
    if close is None or close <= 0:
        return None
    return float(close)


def _price(bar: dict[str, Any], field: str) -> float | None:
    """按指定价格口径取值（close/open/high/low）。"""
    price = to_float(bar.get(field))
    if price is None or price <= 0:
        return None
    return float(price)


def _normalize_price_field(field: str | None) -> str:
    key = str(field or DEFAULT_PRICE_FIELD).strip().lower()
    if key not in PRICE_FIELDS:
        raise ValueError(f"price_field 须为 {PRICE_FIELDS} 之一，收到 {field!r}")
    return key


def _sign(value: float) -> float:
    if value > 0:
        return 1.0
    if value < 0:
        return -1.0
    return 0.0


def _normalize_periods(periods: Sequence[int] | None) -> tuple[int, ...]:
    raw = tuple(int(p) for p in (periods if periods is not None else DEFAULT_PERIODS))
    if not raw:
        raise ValueError("periods 不能为空")
    if any(p <= 0 for p in raw):
        raise ValueError(f"periods 须均为正整数，收到 {raw!r}")
    if len(set(raw)) != len(raw):
        raise ValueError(f"periods 不可重复，收到 {raw!r}")
    if list(raw) != sorted(raw):
        raise ValueError(f"periods 须按由短到长排序，收到 {raw!r}")
    return raw


def _sma_at(index: int, period: int, closes: list[float | None]) -> float | None:
    if index < period - 1:
        return None
    window = closes[index - period + 1 : index + 1]
    if any(v is None for v in window):
        return None
    values = [float(v) for v in window if v is not None]
    return sum(values) / period


def structure_components(
    mas: Sequence[float],
    close: float,
) -> dict[str, float]:
    """均线对比 → dir（排序一致性）+ spread（开口相对收盘）。"""
    if len(mas) < 2:
        raise ValueError("至少需要 2 条均线")
    if close <= 0:
        raise ValueError(f"close 须为正数，收到 {close!r}")

    values = [float(v) for v in mas]
    pair_count = len(values) - 1
    direction = sum(_sign(values[i] - values[i + 1]) for i in range(pair_count)) / pair_count
    spread = (max(values) - min(values)) / close
    return {
        "dir": direction,
        "spread": spread,
    }


def compute_ma_alignment(
    bars: list[dict[str, Any]],
    beg: str,
    end: str = "",
    *,
    periods: Sequence[int] | None = None,
    price_field: str = DEFAULT_PRICE_FIELD,
) -> dict[str, Any]:
    """在已排序日线序列上计算均线三维分析，只输出 ``[beg, end]`` 内交易日。

    ``price_field`` 指定均线所用的价格口径：``close``(默认) / ``open`` /
    ``high`` / ``low``。动能：``slope_p`` / ``accel_p``；结构：``dir`` /
    ``spread``；站稳：``diff_p = price − MA_p``。均无合成分。
    暖机宜覆盖 ``max(periods) + 2`` 根以上，以便斜率/加速度尽早可用。
    """
    if not bars:
        raise ValueError("无日线数据")
    period_tuple = _normalize_periods(periods)
    field = _normalize_price_field(price_field)

    beg_iso = _iso(beg)
    end_iso = _iso(end) if end else "9999-12-31"
    if beg_iso > end_iso:
        raise ValueError(f"起始日不能晚于结束日: {beg_iso} > {end_iso}")

    ordered = sorted(bars, key=_bar_date)
    closes: list[float | None] = [_close(bar) for bar in ordered]
    prices: list[float | None] = [_price(bar, field) for bar in ordered]
    n = len(ordered)

    ma_series: dict[int, list[float | None]] = {
        p: [_sma_at(i, p, prices) for i in range(n)] for p in period_tuple
    }

    # 隔日斜率：slope(t) = (MA(t) − MA(t−1)) / price(t)
    slope_series: dict[int, list[float | None]] = {p: [None] * n for p in period_tuple}
    for p in period_tuple:
        for i in range(1, n):
            price = prices[i]
            cur = ma_series[p][i]
            prev = ma_series[p][i - 1]
            if price is None or cur is None or prev is None:
                continue
            slope_series[p][i] = (float(cur) - float(prev)) / float(price)

    # 隔日加速度：accel(t) = slope(t) − slope(t−1)
    accel_series: dict[int, list[float | None]] = {p: [None] * n for p in period_tuple}
    for p in period_tuple:
        for i in range(1, n):
            cur = slope_series[p][i]
            prev = slope_series[p][i - 1]
            if cur is None or prev is None:
                continue
            accel_series[p][i] = float(cur) - float(prev)

    items: list[dict[str, Any]] = []
    for i, bar in enumerate(ordered):
        d = _bar_date(bar)
        if not d or d < beg_iso or d > end_iso:
            continue

        close = closes[i]
        price = prices[i]
        row: dict[str, Any] = {
            "date": d,
            "close": None if close is None else round(close, 6),
            "price": None if price is None else round(price, 6),
        }

        mas: list[float] = []
        ready = price is not None
        for p in period_tuple:
            ma = ma_series[p][i]
            row[f"ma{p}"] = None if ma is None else round(ma, 6)
            if ma is None:
                ready = False
                row[f"diff_{p}"] = None
            else:
                mas.append(float(ma))
                # 站稳：所选价格 − 均线
                row[f"diff_{p}"] = (
                    None if price is None else round(float(price) - float(ma), 6)
                )

        for p in period_tuple:
            slope = slope_series[p][i]
            accel = accel_series[p][i]
            row[f"slope_{p}"] = None if slope is None else round(float(slope), 8)
            row[f"accel_{p}"] = None if accel is None else round(float(accel), 8)

        if not ready:
            row["dir"] = None
            row["spread"] = None
            items.append(row)
            continue

        struct = structure_components(mas, float(price))
        row["dir"] = round(struct["dir"], 6)
        row["spread"] = round(struct["spread"], 6)
        items.append(row)

    if not items:
        raise ValueError(f"区间 [{beg_iso}, {end_iso if end else '最新'}] 无交易日")

    used_end = items[-1]["date"]
    return {
        "beg": beg_iso,
        "end": used_end,
        "input_end": _iso(end) if end else None,
        "periods": list(period_tuple),
        "price_field": field,
        "count": len(items),
        "items": items,
        "latest": dict(items[-1]),
    }
