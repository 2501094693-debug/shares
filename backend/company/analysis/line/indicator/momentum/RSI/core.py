"""RSI 纯函数计算。

标准公式（Wilder 平滑）::

    Δ_t   = Close_t − Close_{t−1}
    U_t   = max(Δ_t, 0)
    D_t   = max(−Δ_t, 0)
    AU_t  = SMA(U, period)                  # 首值：前 period 个涨幅简单平均
            (AU_{t−1}×(period−1) + U_t) / period   # 其后 Wilder 递推
    AD_t  = 同上，对跌幅 D
    RSI_t = AU_t / (AU_t + AD_t) × 100
            # AD=0 且 AU>0 → 100；AU=AD=0 → 沿用上一根 RSI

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


def _close(bar: dict[str, Any]) -> float | None:
    v = to_float(bar.get("close"))
    if v is None or v <= 0:
        return None
    return float(v)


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


def _rsi_from_avg(
    avg_gain: float | None,
    avg_loss: float | None,
    prev_rsi: float | None,
) -> float | None:
    """由平均涨/跌幅算 RSI；双零时沿用上一根。"""
    if avg_gain is None or avg_loss is None:
        return None
    total = avg_gain + avg_loss
    if total > 0:
        return avg_gain / total * 100.0
    if avg_gain > 0:
        return 100.0
    # 价格完全没动：沿用上一根；尚无上一根则 50
    return 50.0 if prev_rsi is None else prev_rsi


def compute_rsi(
    bars: list[dict[str, Any]],
    beg: str,
    end: str = "",
    *,
    period: int = DEFAULT_PERIOD,
) -> dict[str, Any]:
    """在已排序日线序列上计算 RSI，只输出 ``[beg, end]`` 内交易日。

    - ``bars`` 宜包含 ``beg`` 之前足够的暖机数据（至少约 ``period + 1`` 根）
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
    closes = [_close(bar) for bar in ordered]

    gains: list[float | None] = [None] * len(ordered)
    losses: list[float | None] = [None] * len(ordered)
    for i in range(1, len(ordered)):
        cur = closes[i]
        prev = closes[i - 1]
        if cur is None or prev is None:
            continue
        delta = cur - prev
        gains[i] = max(delta, 0.0)
        losses[i] = max(-delta, 0.0)

    avg_gains = _wilder_avg(gains, period)
    avg_losses = _wilder_avg(losses, period)

    rsi_series: list[float | None] = [None] * len(ordered)
    prev_rsi: float | None = None
    for i in range(len(ordered)):
        rsi = _rsi_from_avg(avg_gains[i], avg_losses[i], prev_rsi)
        rsi_series[i] = rsi
        if rsi is not None:
            prev_rsi = rsi

    items: list[dict[str, Any]] = []
    for i, bar in enumerate(ordered):
        d = _bar_date(bar)
        if not d or d < beg_iso or d > end_iso:
            continue
        close = closes[i]
        gain = gains[i]
        loss = losses[i]
        avg_gain = avg_gains[i]
        avg_loss = avg_losses[i]
        rsi = rsi_series[i]
        items.append(
            {
                "date": d,
                "close": None if close is None else round(close, 6),
                "change": None
                if gain is None or loss is None
                else round(gain - loss, 6),
                "gain": None if gain is None else round(gain, 6),
                "loss": None if loss is None else round(loss, 6),
                "avg_gain": None if avg_gain is None else round(avg_gain, 6),
                "avg_loss": None if avg_loss is None else round(avg_loss, 6),
                "rsi": None if rsi is None else round(rsi, 6),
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
