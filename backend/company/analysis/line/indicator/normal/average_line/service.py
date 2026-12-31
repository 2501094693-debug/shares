"""均线组与排列：数据接入 + 主入口。

日线统一走 ``company.line.fetcher.fetch_kline``（默认前复权）。
暖机按最长均线 + 斜率/加速度隔日差分所需余量估算。
"""

from __future__ import annotations

from datetime import datetime, timedelta
from typing import Any, Sequence

from core.codes import normalize_code

from company.analysis.line.indicator.normal.average_line.core import (
    DEFAULT_PERIODS,
    DEFAULT_PRICE_FIELD,
    compute_ma_alignment,
)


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
    """暖机：max(p)+2（隔日斜率/加速度）+余量，再按交易日≈自然日×1.6。"""
    bars_needed = max(int(p) for p in periods) + 2 + 40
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
    from company.analysis.line.day_data import fetch_kline_shared as fetch_kline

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


def analyze_ma_alignment(
    code: str,
    beg: str,
    end: str = "",
    *,
    periods: Sequence[int] | None = None,
    adjust: str = "qfq",
    price_field: str = DEFAULT_PRICE_FIELD,
) -> dict[str, Any]:
    """主入口：拉日线后计算均线三维分析（默认前复权、收盘价、5/10/20/60）。"""
    norm = normalize_code(code)
    if not norm:
        raise ValueError("无效股票代码")
    beg_iso = _iso(beg)
    end_iso = _iso(end) if end else _today_iso()
    if beg_iso > end_iso:
        raise ValueError(f"起始日不能晚于结束日: {beg_iso} > {end_iso}")

    used_periods = tuple(periods) if periods is not None else DEFAULT_PERIODS
    warmup = _warmup_calendar_days(used_periods)
    hist = _fetch_day_range(
        norm,
        beg_iso=beg_iso,
        end_iso=end_iso,
        adjust=adjust,
        warmup_days=warmup,
    )
    result = compute_ma_alignment(
        list(hist.get("items") or []),
        beg_iso,
        end_iso,
        periods=used_periods,
        price_field=price_field,
    )
    return {
        "code": norm,
        "name": str(hist.get("name") or ""),
        "source": str(hist.get("source") or ""),
        "adjust": adjust,
        **result,
    }
