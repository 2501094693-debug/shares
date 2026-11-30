"""单股区间：逐日成交量 z，异常日附带涨跌幅 / 峰谷 / 价格排名 / 后期涨跌。"""

from __future__ import annotations

from datetime import datetime, timedelta
from typing import Any

from analysis.bars import normalize_date, parse_bars
from analysis.ratio.anomaly import volume_z_series
from analysis.ratio.config import (
    ALLOWED_ADJUSTS,
    DEFAULT_ADJUST,
    DEFAULT_FORWARD_BARS,
    DEFAULT_WINDOW,
    DEFAULT_Z_THRESHOLD,
    FORWARD_CALENDAR_DAYS,
    RANGE_CLOSE_RANK_BARS,
    RANGE_CLOSE_RANK_CALENDAR_DAYS,
    RANGE_EXTREMA_BARS,
    RANGE_EXTREMA_CALENDAR_DAYS,
    RANGE_EXTREMA_LAYERS,
    WARMUP_CALENDAR_MULT,
)
from analysis.ratio.extrema import analyze_hit_prior_extrema, flatten_prior_extrema
from analysis.ratio.forward import (
    forward_gains_after_signal,
    gain_fields,
    normalize_forward_bars,
)
from analysis.ratio.hit_stats import day_change_on, rank_close_high_to_low
from company.line.fetcher import fetch_kline


def _iso(value: str) -> str:
    digits = "".join(ch for ch in str(value or "") if ch.isdigit())
    if len(digits) < 8:
        raise ValueError(f"日期须为 YYYYMMDD 或 YYYY-MM-DD，收到 {value!r}")
    return f"{digits[:4]}-{digits[4:6]}-{digits[6:8]}"


def _ymd(value: str) -> str:
    return _iso(value).replace("-", "")


def _today_iso() -> str:
    return datetime.now().strftime("%Y-%m-%d")


def _num(value: Any) -> float | None:
    if value is None or value == "":
        return None
    try:
        n = float(value)
    except (TypeError, ValueError):
        return None
    return n if n == n else None


def _fetch_bars(
    code: str,
    *,
    beg_iso: str,
    end_iso: str,
    window: int,
    adjust: str,
    forward_bars: int | None = DEFAULT_FORWARD_BARS,
) -> list[dict[str, Any]]:
    """拉日线：覆盖 [beg, end]，向前 warmup，向后至少到最新交易日。"""
    pad_days = max(
        int(window * WARMUP_CALENDAR_MULT),
        window + 10,
        int(RANGE_EXTREMA_CALENDAR_DAYS),
        int(RANGE_CLOSE_RANK_CALENDAR_DAYS),
    )
    pad = (datetime.strptime(beg_iso, "%Y-%m-%d") - timedelta(days=pad_days)).strftime(
        "%Y%m%d"
    )
    # 后期涨跌默认到最新日：终点至少取到今日，再留一点日历缓冲
    horizon = normalize_forward_bars(forward_bars)
    fwd_cal = int(FORWARD_CALENDAR_DAYS)
    if horizon is not None:
        fwd_cal = max(fwd_cal, int(horizon * 365 / 252) + 40)
    fetch_end = max(end_iso, _today_iso())
    fetch_end = (
        datetime.strptime(fetch_end, "%Y-%m-%d") + timedelta(days=fwd_cal)
    ).strftime("%Y-%m-%d")
    pack = fetch_kline(
        code,
        period="day",
        adjust=adjust,
        beg=pad,
        end=_ymd(fetch_end),
        limit=10000,
    )
    return parse_bars((pack or {}).get("items") or [])


def enrich_hit_on_bars(
    bars: list[dict[str, Any]],
    day: str,
    *,
    base: dict[str, Any] | None = None,
    forward_bars: int | None = DEFAULT_FORWARD_BARS,
) -> dict[str, Any]:
    """给异常命中行附上当日涨跌幅、峰谷、收盘价格排名、后期涨跌。"""
    row = dict(base or {})
    day_iso = str(day or "")[:10]
    chg = day_change_on(bars, day_iso)
    close = chg.get("close")
    try:
        extrema = analyze_hit_prior_extrema(
            bars,
            day=day_iso,
            close=None if close is None else float(close),
            n=RANGE_EXTREMA_BARS,
            layers=RANGE_EXTREMA_LAYERS,
        )
    except Exception:  # noqa: BLE001
        extrema = None
    try:
        close_rank = rank_close_high_to_low(bars, day_iso, n=RANGE_CLOSE_RANK_BARS)
    except Exception:  # noqa: BLE001
        close_rank = {
            "close_rank": None,
            "close_rank_n": 0,
            "close_rank_bars": RANGE_CLOSE_RANK_BARS,
        }
    try:
        gain = forward_gains_after_signal(
            bars, signal_date=day_iso, forward_bars=forward_bars
        )
    except Exception:  # noqa: BLE001
        gain = None
    row.update(chg)
    row.update(flatten_prior_extrema(extrema))
    row.update(close_rank)
    row.update(gain_fields(gain))
    return row


def analyze_volume_z_on_bars(
    bars: list[dict[str, Any]],
    beg: str,
    end: str,
    *,
    window: int = DEFAULT_WINDOW,
    z_threshold: float = DEFAULT_Z_THRESHOLD,
    forward_bars: int | None = DEFAULT_FORWARD_BARS,
    code: str = "",
    name: str = "",
    adjust: str = DEFAULT_ADJUST,
) -> dict[str, Any]:
    """已有日线上，对 [beg, end] 逐日算成交量 z；异常日附涨跌幅/峰谷/排名/后期涨跌。"""
    beg_iso = _iso(beg)
    end_iso = _iso(end)
    if beg_iso > end_iso:
        raise ValueError(f"起始日不能晚于结束日: {beg_iso} > {end_iso}")
    w = int(window)
    if w < 2:
        raise ValueError(f"window 须 ≥ 2，收到 {window!r}")
    thr = abs(float(z_threshold))
    fwd = normalize_forward_bars(forward_bars)

    volumes: list[float | None] = []
    for b in bars:
        v = b.get("volume")
        volumes.append(None if v is None else float(v))
    z_list = volume_z_series(volumes, window=w)

    days: list[dict[str, Any]] = []
    over: list[dict[str, Any]] = []
    under: list[dict[str, Any]] = []
    for bar, z in zip(bars, z_list):
        d = normalize_date(bar.get("date") or bar.get("time"))
        if not d or d < beg_iso or d > end_iso:
            continue
        vol = bar.get("volume")
        row: dict[str, Any] = {
            "date": d,
            "volume": None if vol is None else float(vol),
            "z": None if z is None else round(float(z), 4),
            "sign": None if z is None else (1 if z > 0 else (-1 if z < 0 else 0)),
            "close": _num(bar.get("close")),
        }
        days.append(row)
        if z is None:
            continue
        if z > thr:
            over.append(enrich_hit_on_bars(bars, d, base=row, forward_bars=fwd))
        elif z < -thr:
            under.append(enrich_hit_on_bars(bars, d, base=row, forward_bars=fwd))

    return {
        "code": str(code or "").strip(),
        "name": str(name or "").strip(),
        "beg": beg_iso,
        "end": end_iso,
        "window": w,
        "z_threshold": thr,
        "forward_bars": 0 if fwd is None else fwd,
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
    forward_bars: int | None = DEFAULT_FORWARD_BARS,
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
    fwd = normalize_forward_bars(forward_bars)
    bars = _fetch_bars(
        code_s,
        beg_iso=beg_iso,
        end_iso=end_iso,
        window=w,
        adjust=adj,
        forward_bars=fwd,
    )
    if not bars:
        raise ValueError(f"{code_s} 在区间附近无日线数据")
    return analyze_volume_z_on_bars(
        bars,
        beg_iso,
        end_iso,
        window=w,
        z_threshold=z_threshold,
        forward_bars=fwd,
        code=code_s,
        name=name,
        adjust=adj,
    )


__all__ = [
    "analyze_volume_z",
    "analyze_volume_z_on_bars",
    "enrich_hit_on_bars",
]
