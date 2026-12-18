"""成交量统计：数据接入 + 主入口。

日线统一走 ``company.line.fetcher.fetch_kline``（默认前复权）。
自由流通股走 ``company.statistics.quote.fetch.free_float.calc``，
取不到时降级为 None（占比字段返回 null），不影响其它统计。
"""

from __future__ import annotations

import logging
from datetime import datetime, timedelta
from typing import Any, Sequence

from core.codes import normalize_code
from core.fmt import to_float

from company.analysis.line.indicator.normal.volume.core import (
    DEFAULT_CUM_PERIODS,
    DEFAULT_STAT_PERIODS,
    compute_volume,
)

logger = logging.getLogger(__name__)


def _iso(value: str) -> str:
    digits = "".join(ch for ch in str(value or "") if ch.isdigit())
    if len(digits) < 8:
        raise ValueError(f"日期须为 YYYYMMDD 或 YYYY-MM-DD，收到 {value!r}")
    return f"{digits[:4]}-{digits[4:6]}-{digits[6:8]}"


def _today_iso() -> str:
    return datetime.now().strftime("%Y-%m-%d")


def _bar_date(bar: dict[str, Any]) -> str:
    return str(bar.get("time") or "")[:10]


def _warmup_calendar_days(periods: Sequence[int]) -> int:
    """暖机：最长周期 + 缓冲，交易日≈自然日×1.6。"""
    bars_needed = max(int(p) for p in periods) + 40
    return max(120, int(bars_needed * 1.6) + 20)


def _fetch_day_range(
    code: str,
    *,
    beg_iso: str,
    end_iso: str,
    adjust: str = "qfq",
    warmup_days: int = 160,
) -> dict[str, Any]:
    """拉日线：覆盖 [beg, end]，并向前多取暖机数据。"""
    from company.line.fetcher import fetch_kline

    pad = (
        datetime.strptime(beg_iso, "%Y-%m-%d") - timedelta(days=int(warmup_days))
    ).strftime("%Y%m%d")
    end_compact = end_iso.replace("-", "")

    pack = fetch_kline(
        code,
        period="day",
        adjust=adjust,
        beg=pad,
        end=end_compact,
        limit=10000,
    )
    items = list(pack.get("items") or [])
    source = str(pack.get("source") or "")
    name = str(pack.get("name") or "")

    need_before = (
        datetime.strptime(beg_iso, "%Y-%m-%d") - timedelta(days=int(warmup_days))
    ).strftime("%Y-%m-%d")
    for _ in range(40):
        if not items:
            break
        first = _bar_date(items[0])
        if not first or first <= need_before:
            break
        if pack.get("full_history"):
            break
        try:
            cur_end = (
                datetime.strptime(first, "%Y-%m-%d") - timedelta(days=1)
            ).strftime("%Y%m%d")
        except ValueError:
            break
        older = fetch_kline(
            code,
            period="day",
            adjust=adjust,
            end=cur_end,
            limit=2000,
        )
        older_items = [
            b
            for b in (older.get("items") or [])
            if _bar_date(b) and _bar_date(b) < first
        ]
        if not older_items:
            break
        have = {_bar_date(b) for b in items if _bar_date(b)}
        fresh = [b for b in older_items if _bar_date(b) not in have]
        items = fresh + items
        if older.get("source"):
            source = str(older.get("source") or source)
        if older.get("name") and not name:
            name = str(older.get("name") or "")
        pack = older
        if older.get("full_history"):
            break

    items.sort(key=_bar_date)
    return {
        "code": str(pack.get("code") or code),
        "name": name,
        "source": source,
        "items": items,
    }


def _fetch_free_float_shares(code: str) -> float | None:
    """自由流通股（股）；取不到返回 None。"""
    try:
        from company.statistics.quote.fetch.free_float import calc as free_float_calc

        data = free_float_calc(code) or {}
    except Exception as exc:  # noqa: BLE001
        logger.info("volume free float %s failed: %s", code, exc)
        return None
    shares = to_float(data.get("free_float_shares"))
    if shares is None or shares <= 0:
        logger.info("volume free float %s missing/invalid: %r", code, shares)
        return None
    return float(shares)


def analyze_volume(
    code: str,
    beg: str,
    end: str = "",
    *,
    cum_periods: Sequence[int] | None = None,
    stat_periods: Sequence[int] | None = None,
    adjust: str = "qfq",
    include_free_float: bool = True,
) -> dict[str, Any]:
    """主入口：拉日线（+自由流通股）后计算成交量统计。"""
    norm = normalize_code(code)
    if not norm:
        raise ValueError("无效股票代码")
    beg_iso = _iso(beg)
    end_iso = _iso(end) if end else _today_iso()
    if beg_iso > end_iso:
        raise ValueError(f"起始日不能晚于结束日: {beg_iso} > {end_iso}")

    used_cum = tuple(cum_periods) if cum_periods is not None else DEFAULT_CUM_PERIODS
    used_stat = tuple(stat_periods) if stat_periods is not None else DEFAULT_STAT_PERIODS
    warmup = _warmup_calendar_days(tuple(used_cum) + tuple(used_stat))

    hist = _fetch_day_range(
        norm,
        beg_iso=beg_iso,
        end_iso=end_iso,
        adjust=adjust,
        warmup_days=warmup,
    )
    free_float = _fetch_free_float_shares(norm) if include_free_float else None
    result = compute_volume(
        list(hist.get("items") or []),
        beg_iso,
        end_iso,
        cum_periods=used_cum,
        stat_periods=used_stat,
        free_float_shares=free_float,
    )
    return {
        "code": norm,
        "name": str(hist.get("name") or ""),
        "source": str(hist.get("source") or ""),
        "adjust": adjust,
        **result,
    }
