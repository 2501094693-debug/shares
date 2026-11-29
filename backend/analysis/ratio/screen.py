"""全市场成交量 z：排除创业板/科创板/ST/退市，按日分开统计 z>阈值 / z<-阈值。"""

from __future__ import annotations

import logging
from collections import defaultdict
from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone
from typing import Any

from market.industry.service import service as industry_service

from analysis.ratio.analyze import analyze_volume_z
from analysis.ratio.config import (
    DEFAULT_ADJUST,
    DEFAULT_WINDOW,
    DEFAULT_WORKERS,
    DEFAULT_Z_THRESHOLD,
    MAX_RANGE_DAYS,
    MAX_WORKERS,
    PROGRESS_EVERY,
)
from analysis.universe import is_eligible_stock
from company.analysis.line.undulate.service import _iso, _today_iso

logger = logging.getLogger(__name__)


def _now_iso() -> str:
    return datetime.now(timezone.utc).astimezone().strftime("%Y-%m-%d %H:%M:%S")


def _hit_row(meta: dict[str, Any], row: dict[str, Any]) -> dict[str, Any]:
    return {
        "code": str(meta.get("code") or "").strip(),
        "name": str(meta.get("name") or "").strip(),
        "date": row.get("date"),
        "volume": row.get("volume"),
        "z": row.get("z"),
    }


def assemble_days(
    over_hits: list[dict[str, Any]],
    under_hits: list[dict[str, Any]],
) -> list[dict[str, Any]]:
    """按交易日聚合命中股票；放量按 z 降序，缩量按 z 升序。"""
    buckets: dict[str, dict[str, list[dict[str, Any]]]] = defaultdict(
        lambda: {"over": [], "under": []}
    )
    for hit in over_hits:
        d = str(hit.get("date") or "")
        if d:
            buckets[d]["over"].append(hit)
    for hit in under_hits:
        d = str(hit.get("date") or "")
        if d:
            buckets[d]["under"].append(hit)

    days: list[dict[str, Any]] = []
    for date in sorted(buckets):
        over = sorted(
            buckets[date]["over"],
            key=lambda r: float(r.get("z") or 0),
            reverse=True,
        )
        under = sorted(
            buckets[date]["under"],
            key=lambda r: float(r.get("z") or 0),
        )
        days.append(
            {
                "date": date,
                "over_count": len(over),
                "under_count": len(under),
                "over": over,
                "under": under,
            }
        )
    return days


def _assemble(
    *,
    params: dict[str, Any],
    total: int,
    analyzed: int,
    error_count: int,
    over_hits: list[dict[str, Any]],
    under_hits: list[dict[str, Any]],
) -> dict[str, Any]:
    days = assemble_days(over_hits, under_hits)
    over_codes = {str(h.get("code") or "") for h in over_hits if h.get("code")}
    under_codes = {str(h.get("code") or "") for h in under_hits if h.get("code")}
    return {
        "params": params,
        "candidate_count": total,
        "analyzed_count": analyzed,
        "error_count": error_count,
        "over_count": len(over_hits),
        "under_count": len(under_hits),
        "over_stock_count": len(over_codes),
        "under_stock_count": len(under_codes),
        "days": days,
        "updated_at": _now_iso(),
        "note": (
            "主板/中小板等（非创业板、非科创板、非 ST、非退市）；"
            "成交量相对近 window 日均值的 z；"
            f"z>{params.get('z_threshold')} 与 z<-{params.get('z_threshold')} 分开统计"
        ),
    }


def _analyze_one(
    meta: dict[str, Any],
    *,
    beg: str,
    end: str,
    window: int,
    z_threshold: float,
    adjust: str,
) -> tuple[list[dict[str, Any]], list[dict[str, Any]], str | None]:
    code = str(meta.get("code") or "").strip()
    try:
        pack = analyze_volume_z(
            code,
            beg,
            end,
            window=window,
            z_threshold=z_threshold,
            adjust=adjust,
            name=str(meta.get("name") or ""),
        )
    except Exception as exc:  # noqa: BLE001
        logger.info("ratio skip %s: %s", code, exc)
        return [], [], str(exc)
    over = [_hit_row(meta, row) for row in pack.get("over") or []]
    under = [_hit_row(meta, row) for row in pack.get("under") or []]
    return over, under, None


def screen_volume_z(
    *,
    beg: str,
    end: str = "",
    window: int = DEFAULT_WINDOW,
    z_threshold: float = DEFAULT_Z_THRESHOLD,
    adjust: str = DEFAULT_ADJUST,
    workers: int = DEFAULT_WORKERS,
    on_update: Callable[[dict[str, Any]], None] | None = None,
) -> dict[str, Any]:
    """全市场并发：区间内每日 z>阈值 / z<-阈值 的股票，分开列出。"""
    beg_iso = _iso(beg)
    end_iso = _iso(end) if str(end or "").strip() else _today_iso()
    if beg_iso > end_iso:
        raise ValueError(f"起始日不能晚于结束日: {beg_iso} > {end_iso}")

    w = int(window)
    if w < 2:
        raise ValueError(f"window 须 ≥ 2，收到 {window!r}")
    thr = abs(float(z_threshold))
    adj = str(adjust or DEFAULT_ADJUST).strip().lower() or DEFAULT_ADJUST

    span_days = (
        datetime.strptime(end_iso, "%Y-%m-%d") - datetime.strptime(beg_iso, "%Y-%m-%d")
    ).days + 1
    if span_days > MAX_RANGE_DAYS * 3:
        raise ValueError(
            f"区间过长（约 {span_days} 自然日），最多约 {MAX_RANGE_DAYS} 个交易日；请缩小 beg/end"
        )

    industry_service.stocks.ensure_populated()
    stocks = [
        meta
        for meta in industry_service.stocks.all_stocks()
        if is_eligible_stock(meta)
    ]
    params = {
        "beg": beg_iso,
        "end": end_iso,
        "window": w,
        "z_threshold": thr,
        "adjust": adj,
        "exclude": "chinext+star+st+delisted",
    }
    total = len(stocks)
    over_hits: list[dict[str, Any]] = []
    under_hits: list[dict[str, Any]] = []
    analyzed = 0
    error_count = 0

    empty = _assemble(
        params=params,
        total=total,
        analyzed=0,
        error_count=0,
        over_hits=over_hits,
        under_hits=under_hits,
    )
    if on_update:
        on_update(empty)
    if not stocks:
        return {**empty, "note": "股票索引为空"}

    max_workers = min(max(1, workers), int(MAX_WORKERS), max(1, total))
    with ThreadPoolExecutor(max_workers=max_workers) as executor:
        futs = {
            executor.submit(
                _analyze_one,
                meta,
                beg=beg_iso,
                end=end_iso,
                window=w,
                z_threshold=thr,
                adjust=adj,
            ): meta
            for meta in stocks
        }
        for fut in as_completed(futs):
            over, under, err = fut.result()
            analyzed += 1
            if err:
                error_count += 1
            if over:
                over_hits.extend(over)
            if under:
                under_hits.extend(under)
            if on_update and (
                analyzed == total
                or analyzed % PROGRESS_EVERY == 0
                or analyzed == 1
            ):
                on_update(
                    _assemble(
                        params=params,
                        total=total,
                        analyzed=analyzed,
                        error_count=error_count,
                        over_hits=over_hits,
                        under_hits=under_hits,
                    )
                )

    return _assemble(
        params=params,
        total=total,
        analyzed=analyzed,
        error_count=error_count,
        over_hits=over_hits,
        under_hits=under_hits,
    )


__all__ = ["assemble_days", "screen_volume_z"]
