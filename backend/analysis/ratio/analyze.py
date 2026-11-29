"""单股区间：逐日成交量 z，并分开统计 z>阈值 / z<-阈值。"""

from __future__ import annotations

from datetime import datetime, timedelta
from typing import Any

from analysis.bars import normalize_date, parse_bars
from analysis.ratio.anomaly import volume_z_series
from analysis.ratio.config import (
    ALLOWED_ADJUSTS,
    DEFAULT_ADJUST,
    DEFAULT_WINDOW,
    DEFAULT_Z_THRESHOLD,
    WARMUP_CALENDAR_MULT,
)
from company.line.fetcher import fetch_kline


def _iso(value: str) -> str:
    digits = "".join(ch for ch in str(value or "") if ch.isdigit())
    if len(digits) < 8:
        raise ValueError(f"日期须为 YYYYMMDD 或 YYYY-MM-DD，收到 {value!r}")
    return f"{digits[:4]}-{digits[4:6]}-{digits[6:8]}"


def _ymd(value: str) -> str:
    return _iso(value).replace("-", "")


def _fetch_bars(
    code: str,
    *,
    beg_iso: str,
    end_iso: str,
    window: int,
    adjust: str,
) -> list[dict[str, Any]]:
    """拉日线：覆盖 [beg, end]，并向前多取 warmup 以凑齐 window。"""
    pad_days = max(int(window * WARMUP_CALENDAR_MULT), window + 10)
    pad = (datetime.strptime(beg_iso, "%Y-%m-%d") - timedelta(days=pad_days)).strftime(
        "%Y%m%d"
    )
    pack = fetch_kline(
        code,
        period="day",
        adjust=adjust,
        beg=pad,
        end=_ymd(end_iso),
        limit=10000,
    )
    return parse_bars((pack or {}).get("items") or [])


def analyze_volume_z_on_bars(
    bars: list[dict[str, Any]],
    beg: str,
    end: str,
    *,
    window: int = DEFAULT_WINDOW,
    z_threshold: float = DEFAULT_Z_THRESHOLD,
    code: str = "",
    name: str = "",
    adjust: str = DEFAULT_ADJUST,
) -> dict[str, Any]:
    """已有日线上，对 [beg, end] 逐日算成交量 z。"""
    beg_iso = _iso(beg)
    end_iso = _iso(end)
    if beg_iso > end_iso:
        raise ValueError(f"起始日不能晚于结束日: {beg_iso} > {end_iso}")
    w = int(window)
    if w < 2:
        raise ValueError(f"window 须 ≥ 2，收到 {window!r}")
    thr = abs(float(z_threshold))

    volumes: list[float | None] = []
    for b in bars:
        v = b.get("volume")
        volumes.append(None if v is None else float(v))
    z_list = volume_z_series(volumes, window=w)

    days: list[dict[str, Any]] = []
    over: list[dict[str, Any]] = []
    under: list[dict[str, Any]] = []
    for bar, z in zip(bars, z_list):
        d = normalize_date(bar.get("date"))
        if not d or d < beg_iso or d > end_iso:
            continue
        vol = bar.get("volume")
        row: dict[str, Any] = {
            "date": d,
            "volume": None if vol is None else float(vol),
            "z": None if z is None else round(float(z), 4),
            "sign": None if z is None else (1 if z > 0 else (-1 if z < 0 else 0)),
        }
        days.append(row)
        if z is None:
            continue
        if z > thr:
            over.append(row)
        elif z < -thr:
            under.append(row)

    return {
        "code": str(code or "").strip(),
        "name": str(name or "").strip(),
        "beg": beg_iso,
        "end": end_iso,
        "window": w,
        "z_threshold": thr,
        "adjust": str(adjust or DEFAULT_ADJUST).strip().lower() or DEFAULT_ADJUST,
        "day_count": len(days),
        "z_count": sum(1 for r in days if r.get("z") is not None),
        "over_count": len(over),
        "under_count": len(under),
        "over": over,
        "under": under,
        "days": days,
    }


def analyze_volume_z(
    code: str,
    beg: str,
    end: str,
    *,
    window: int = DEFAULT_WINDOW,
    z_threshold: float = DEFAULT_Z_THRESHOLD,
    adjust: str = DEFAULT_ADJUST,
    name: str = "",
) -> dict[str, Any]:
    """对一只股票在 [beg, end] 每个交易日算成交量 z，并分开统计极端日。"""
    code_s = str(code or "").strip()
    if not code_s:
        raise ValueError("股票代码不能为空")
    beg_iso = _iso(beg)
    end_iso = _iso(end)
    if beg_iso > end_iso:
        raise ValueError(f"起始日不能晚于结束日: {beg_iso} > {end_iso}")

    adj = str(adjust or DEFAULT_ADJUST).strip().lower() or DEFAULT_ADJUST
    if adj not in ALLOWED_ADJUSTS:
        raise ValueError(f"adjust 须为 {ALLOWED_ADJUSTS} 之一")

    w = int(window)
    bars = _fetch_bars(code_s, beg_iso=beg_iso, end_iso=end_iso, window=w, adjust=adj)
    if not bars:
        raise ValueError(f"{code_s} 在区间附近无日线数据")
    return analyze_volume_z_on_bars(
        bars,
        beg_iso,
        end_iso,
        window=w,
        z_threshold=z_threshold,
        code=code_s,
        name=name,
        adjust=adj,
    )


__all__ = ["analyze_volume_z", "analyze_volume_z_on_bars"]
