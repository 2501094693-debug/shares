"""涨跌停行业炒作 / 退潮：消费 market.steep 日池，按日缓存聚合结果。"""

from __future__ import annotations

import threading
import time
from concurrent.futures import ThreadPoolExecutor
from typing import Any

from analysis.speculation.daycache import (
    day_sealed,
    is_live_date,
    load_day,
    normalize_date_raw,
    save_day,
)
from analysis.speculation.pulse import aggregate_day, build_industry_totals
from core.cache import TtlCache
from market.industry.service import service as industry_service
from market.steep.calendar import recent_trade_dates
from market.steep.service import MAX_DAYS, service as steep_service

DEFAULT_DAYS = 60

_TOTALS_TTL = 600
_LIVE_TTL = 20
_RECENT_TTL = 30
_MIN_DAYS = 1


def _clamp_days(days: int) -> int:
    try:
        value = int(days)
    except (TypeError, ValueError) as exc:
        raise ValueError("days 须为整数") from exc
    if value < _MIN_DAYS or value > MAX_DAYS:
        raise ValueError(f"days 须在 {_MIN_DAYS}–{MAX_DAYS} 之间")
    return value


def _empty_day(date_raw: str) -> dict[str, Any]:
    iso = f"{date_raw[:4]}-{date_raw[4:6]}-{date_raw[6:8]}"
    return {
        "date": iso,
        "date_raw": date_raw,
        "limit_up_count": 0,
        "limit_down_count": 0,
        "limit_up": [],
        "limit_down": [],
    }


class SpeculationService:
    def __init__(self) -> None:
        self._totals_at = 0.0
        self._totals: dict[str, dict[str, int]] | None = None
        self._live = TtlCache(_LIVE_TTL)
        self._recent = TtlCache(_RECENT_TTL)
        self._lock = threading.Lock()
        self._build_lock = threading.Lock()
        self._sealed: dict[str, dict[str, Any]] = {}

    def _industry_totals(self, *, force: bool = False) -> dict[str, dict[str, int]]:
        now = time.time()
        if (
            not force
            and self._totals is not None
            and now - self._totals_at < _TOTALS_TTL
        ):
            return self._totals
        stocks = industry_service.stocks.all_stocks()
        totals = build_industry_totals(stocks)
        self._totals = totals
        self._totals_at = now
        return totals

    def _sealed_get(self, date_raw: str) -> dict[str, Any] | None:
        with self._lock:
            return self._sealed.get(date_raw)

    def _sealed_put(self, date_raw: str, row: dict[str, Any]) -> None:
        with self._lock:
            self._sealed[date_raw] = row

    def _cached_day(self, date_raw: str) -> dict[str, Any] | None:
        hit = self._sealed_get(date_raw)
        if hit is not None:
            return hit
        disk = load_day(date_raw)
        if disk is not None:
            self._sealed_put(date_raw, disk)
            return disk
        return None

    def _compute_day(self, date_raw: str, *, force: bool) -> dict[str, Any]:
        day = steep_service.day_pool(date_raw, force=force)
        if not isinstance(day, dict):
            day = _empty_day(date_raw)
        return aggregate_day(day, self._industry_totals(force=force))

    def _one(self, date_raw: str, force: bool) -> dict[str, Any]:
        live = is_live_date(date_raw)
        if not force:
            if live:
                hit = self._live.get(date_raw)
                if hit is not None:
                    return hit
            else:
                cached = self._cached_day(date_raw)
                if cached is not None:
                    return cached

        row = self._compute_day(date_raw, force=force)
        if live:
            self._live.put(date_raw, row)
        elif day_sealed(date_raw):
            save_day(date_raw, row)
            self._sealed_put(date_raw, row)
        return row

    def day(self, date: str, *, force: bool = False) -> dict[str, Any]:
        """单日炒作 / 退潮聚合。"""
        date_raw = normalize_date_raw(date)
        return self._one(date_raw, force)

    def recent(self, days: int = DEFAULT_DAYS, *, force: bool = False) -> dict[str, Any]:
        """最近若干交易日的行业炒作 / 退潮。"""
        days = _clamp_days(days)
        cache_key = f"d:{days}"
        if not force:
            hit = self._recent.get(cache_key)
            if hit is not None:
                return hit

        with self._build_lock:
            if not force:
                hit = self._recent.get(cache_key)
                if hit is not None:
                    return hit
            payload = self._build_recent(days, force=force)
            self._recent.put(cache_key, payload)
            return payload

    @staticmethod
    def _slim_day(row: dict[str, Any]) -> dict[str, Any]:
        """列表接口只带矩阵摘要；个股明细按日接口按需取。"""
        speculation = row.get("speculation") if isinstance(row.get("speculation"), dict) else {}
        fade = row.get("fade") if isinstance(row.get("fade"), dict) else {}
        return {
            "date": row.get("date"),
            "date_raw": row.get("date_raw"),
            "limit_up_count": int(row.get("limit_up_count") or 0),
            "limit_down_count": int(row.get("limit_down_count") or 0),
            "speculation": {"l3": list(speculation.get("l3") or [])},
            "fade": {"l3": list(fade.get("l3") or [])},
            "lite": True,
        }

    def _build_recent(self, days: int, force: bool = False) -> dict[str, Any]:
        dates = recent_trade_dates(days)
        workers = min(4 if days > 30 else 6, max(1, len(dates)))
        with ThreadPoolExecutor(max_workers=workers) as pool:
            futs = [pool.submit(self._one, date, force) for date in dates]
            items = [self._slim_day(fut.result()) for fut in futs]

        return {
            "days": days,
            "updated_at": time.strftime("%Y-%m-%d %H:%M:%S"),
            "count": len(items),
            "limit_up_total": sum(int(row.get("limit_up_count") or 0) for row in items),
            "limit_down_total": sum(
                int(row.get("limit_down_count") or 0) for row in items
            ),
            "items": items,
            "errors": [],
            "note": "涨跌停行业炒作/退潮；列表=行业摘要缓存，个股明细按日拉取",
            "source": "ths",
        }


service = SpeculationService()
DEFAULT_SPEC_DAYS = DEFAULT_DAYS
MAX_SPEC_DAYS = MAX_DAYS
