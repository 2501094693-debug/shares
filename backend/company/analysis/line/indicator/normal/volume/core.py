"""成交量统计（纯函数）。

在已排序日线序列上，每个交易日向前取滚动窗口，计算两类观察：

1. 累计成交量（默认 3 / 5 / 10 / 20 / 60 日）
   - ``cum_vol_p``       最近 p 个交易日成交量之和（手）
   - ``cum_vol_ratio_p`` 累计成交量（股） ÷ 自由流通股（股）
2. 成交量分布（默认 2 / 5 / 10 / 20 / 60 日）
   - ``mean_p`` 最近 p 个交易日平均成交量（手）
   - ``std_p``  最近 p 个交易日总体标准差（ddof=0，手）
   - ``gt1_p`` / ``gt2_p`` / ``gt3_p``
     窗口内成交量严格大于 ``mean + k × std`` 的交易日个数

日线 ``volume`` 统一为「手」，换算成股时 ×100（``LOT_SIZE``）。
纯函数，无网络依赖，便于单测。
"""

from __future__ import annotations

import math
from typing import Any, Sequence

from core.fmt import to_float

DEFAULT_CUM_PERIODS: tuple[int, ...] = (3, 5, 10, 20, 60)
DEFAULT_STAT_PERIODS: tuple[int, ...] = (2, 5, 10, 20, 60)
STD_LEVELS: tuple[int, ...] = (1, 2, 3)
LOT_SIZE = 100

_VOL_DIGITS = 2
_RATIO_DIGITS = 8


def _iso(value: str) -> str:
    digits = "".join(ch for ch in str(value or "") if ch.isdigit())
    if len(digits) < 8:
        raise ValueError(f"日期须为 YYYYMMDD 或 YYYY-MM-DD，收到 {value!r}")
    return f"{digits[:4]}-{digits[4:6]}-{digits[6:8]}"


def _bar_date(bar: dict[str, Any]) -> str:
    return str(bar.get("time") or bar.get("date") or "")[:10]


def _close(bar: dict[str, Any]) -> float | None:
    close = to_float(bar.get("close"))
    if close is None or close <= 0:
        return None
    return float(close)


def _volume_hands(bar: dict[str, Any]) -> float | None:
    """成交量（手）；缺失或为负视为无效。"""
    volume = to_float(bar.get("volume"))
    if volume is None or volume < 0:
        return None
    return float(volume)


def _normalize_periods(
    periods: Sequence[int] | None,
    default: tuple[int, ...],
    name: str,
) -> tuple[int, ...]:
    raw = tuple(int(p) for p in (periods if periods is not None else default))
    if not raw:
        raise ValueError(f"{name} 不能为空")
    if any(p <= 0 for p in raw):
        raise ValueError(f"{name} 须均为正整数，收到 {raw!r}")
    if len(set(raw)) != len(raw):
        raise ValueError(f"{name} 不可重复，收到 {raw!r}")
    if list(raw) != sorted(raw):
        raise ValueError(f"{name} 须按由短到长排序，收到 {raw!r}")
    return raw


def _window_values(
    volumes: list[float | None],
    index: int,
    period: int,
) -> list[float] | None:
    """以 ``index`` 结尾、长度 ``period`` 的窗口；不足或含无效值返回 None。"""
    if index < period - 1:
        return None
    window = volumes[index - period + 1 : index + 1]
    if any(v is None for v in window):
        return None
    return [float(v) for v in window if v is not None]


def _cum_volume(volumes: list[float | None], index: int, period: int) -> float | None:
    window = _window_values(volumes, index, period)
    if window is None:
        return None
    return sum(window)


def _window_stats(
    volumes: list[float | None],
    index: int,
    period: int,
) -> tuple[float, float, dict[int, int]] | None:
    """滚动窗口的均值 / 总体标准差 / 各阈值超限天数。"""
    window = _window_values(volumes, index, period)
    if window is None:
        return None
    mean = sum(window) / period
    variance = sum((v - mean) ** 2 for v in window) / period
    std = math.sqrt(variance)
    counts = {
        k: sum(1 for v in window if v > mean + k * std) for k in STD_LEVELS
    }
    return mean, std, counts


def compute_volume(
    bars: list[dict[str, Any]],
    beg: str,
    end: str = "",
    *,
    cum_periods: Sequence[int] | None = None,
    stat_periods: Sequence[int] | None = None,
    free_float_shares: float | None = None,
) -> dict[str, Any]:
    """在已排序日线序列上计算成交量统计，只输出 ``[beg, end]`` 内交易日。

    ``bars`` 宜包含 ``beg`` 之前足够的暖机数据（至少 ``max(periods)`` 根），
    否则区间起点的滚动统计为 None。``free_float_shares`` 为空时，占比字段为 None。
    """
    if not bars:
        raise ValueError("无日线数据")

    cum_tuple = _normalize_periods(cum_periods, DEFAULT_CUM_PERIODS, "cum_periods")
    stat_tuple = _normalize_periods(stat_periods, DEFAULT_STAT_PERIODS, "stat_periods")

    float_shares: float | None = None
    if free_float_shares is not None:
        parsed = to_float(free_float_shares)
        if parsed is None or not math.isfinite(parsed) or parsed <= 0:
            raise ValueError(f"free_float_shares 须为正数，收到 {free_float_shares!r}")
        float_shares = float(parsed)

    beg_iso = _iso(beg)
    end_iso = _iso(end) if end else "9999-12-31"
    if beg_iso > end_iso:
        raise ValueError(f"起始日不能晚于结束日: {beg_iso} > {end_iso}")

    ordered = sorted(bars, key=_bar_date)
    volumes: list[float | None] = [_volume_hands(bar) for bar in ordered]

    items: list[dict[str, Any]] = []
    for i, bar in enumerate(ordered):
        d = _bar_date(bar)
        if not d or d < beg_iso or d > end_iso:
            continue

        close = _close(bar)
        volume = volumes[i]
        row: dict[str, Any] = {
            "date": d,
            "close": None if close is None else round(close, 6),
            "volume": None if volume is None else round(volume, _VOL_DIGITS),
            "volume_shares": (
                None if volume is None else round(volume * LOT_SIZE, _VOL_DIGITS)
            ),
        }

        for p in cum_tuple:
            cum = _cum_volume(volumes, i, p)
            row[f"cum_vol_{p}"] = None if cum is None else round(cum, _VOL_DIGITS)
            if cum is None or float_shares is None:
                row[f"cum_vol_ratio_{p}"] = None
            else:
                row[f"cum_vol_ratio_{p}"] = round(
                    cum * LOT_SIZE / float_shares, _RATIO_DIGITS
                )

        for p in stat_tuple:
            stats = _window_stats(volumes, i, p)
            if stats is None:
                row[f"mean_{p}"] = None
                row[f"std_{p}"] = None
                for k in STD_LEVELS:
                    row[f"gt{k}_{p}"] = None
                continue
            mean, std, counts = stats
            row[f"mean_{p}"] = round(mean, _VOL_DIGITS)
            row[f"std_{p}"] = round(std, _VOL_DIGITS)
            for k in STD_LEVELS:
                row[f"gt{k}_{p}"] = counts[k]

        items.append(row)

    if not items:
        raise ValueError(f"区间 [{beg_iso}, {end_iso if end else '最新'}] 无交易日")

    used_end = items[-1]["date"]
    return {
        "beg": beg_iso,
        "end": used_end,
        "input_end": _iso(end) if end else None,
        "cum_periods": list(cum_tuple),
        "stat_periods": list(stat_tuple),
        "free_float_shares": float_shares,
        "count": len(items),
        "items": items,
        "latest": dict(items[-1]),
    }
