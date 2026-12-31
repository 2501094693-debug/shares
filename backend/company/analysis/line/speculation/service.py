"""投机盘口：拉不复权日线后统计涨停 / 炸板。"""

from __future__ import annotations

from datetime import datetime, timedelta
from typing import Any

from core.codes import normalize_code

from company.analysis.line.speculation.core import compute_boards

DEFAULT_ADJUST = "none"
_PREV_PAD_DAYS = 20


def _iso(value: str) -> str:
    digits = "".join(ch for ch in str(value or "") if ch.isdigit())
    if len(digits) < 8:
        raise ValueError(f"日期须为 YYYYMMDD 或 YYYY-MM-DD，收到 {value!r}")
    return f"{digits[:4]}-{digits[4:6]}-{digits[6:8]}"


def _today_iso() -> str:
    return datetime.now().strftime("%Y-%m-%d")


def _bar_date(bar: dict[str, Any]) -> str:
    return str(bar.get("time") or "")[:10]


def _fetch_day_range(
    code: str,
    *,
    beg_iso: str,
    end_iso: str,
    adjust: str = DEFAULT_ADJUST,
) -> dict[str, Any]:
    from company.analysis.line.day_data import fetch_kline_shared as fetch_kline

    pad = (
        datetime.strptime(beg_iso, "%Y-%m-%d") - timedelta(days=_PREV_PAD_DAYS)
    ).strftime("%Y%m%d")
    pack = fetch_kline(
        code,
        period="day",
        adjust=adjust,
        beg=pad,
        end=end_iso.replace("-", ""),
        limit=10000,
    )
    items = list(pack.get("items") or [])
    items.sort(key=_bar_date)
    return {
        "code": str(pack.get("code") or code),
        "name": str(pack.get("name") or ""),
        "source": str(pack.get("source") or ""),
        "items": items,
    }


def analyze_boards(
    code: str,
    beg: str,
    end: str = "",
    *,
    adjust: str = DEFAULT_ADJUST,
    return_history: bool = False,
) -> dict[str, Any]:
    """主入口：统计区间涨停次数与炸板次数。默认不复权。"""
    norm = normalize_code(code)
    if not norm:
        raise ValueError("无效股票代码")
    beg_iso = _iso(beg)
    end_iso = _iso(end) if end else _today_iso()
    if beg_iso > end_iso:
        raise ValueError(f"起始日不能晚于结束日: {beg_iso} > {end_iso}")

    hist = _fetch_day_range(
        norm, beg_iso=beg_iso, end_iso=end_iso, adjust=adjust
    )
    name = str(hist.get("name") or "")
    result = compute_boards(
        list(hist.get("items") or []),
        beg_iso,
        end_iso,
        code=norm,
        name=name,
        return_history=return_history,
    )
    return {
        "code": norm,
        "name": name,
        "source": str(hist.get("source") or ""),
        "adjust": adjust,
        **result,
    }
