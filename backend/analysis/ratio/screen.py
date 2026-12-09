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
    DEFAULT_FORWARD_BARS,
    DEFAULT_WINDOW,
    DEFAULT_WORKERS,
    DEFAULT_Z_THRESHOLD,
    MAX_RANGE_DAYS,
    MAX_WORKERS,
    PROGRESS_EVERY,
)
from analysis.ratio.forward import normalize_forward_bars
from analysis.universe import is_eligible_stock
from company.analysis.line.indicator.volatility.undulate.service import _iso, _today_iso

logger = logging.getLogger(__name__)


def _now_iso() -> str:
    return datetime.now(timezone.utc).astimezone().strftime("%Y-%m-%d %H:%M:%S")


def _hit_row(meta: dict[str, Any], row: dict[str, Any]) -> dict[str, Any]:
    """透传 analyze 已算好的涨跌幅 / 峰谷 / 价格排名 / 后期涨跌字段。"""
    out = {
        "code": str(meta.get("code") or "").strip(),
        "name": str(meta.get("name") or "").strip(),
        "date": row.get("date"),
        "volume": row.get("volume"),
        "z": row.get("z"),
        "sign": row.get("sign"),
        "close": row.get("close"),
        "prev_close": row.get("prev_close"),
        "day_chg": row.get("day_chg"),
        "pct_chg": row.get("pct_chg"),
        "close_rank": row.get("close_rank"),
        "close_rank_n": row.get("close_rank_n"),
        "close_rank_bars": row.get("close_rank_bars"),
        "extrema_closer": row.get("extrema_closer"),
        "extrema_closer_label": row.get("extrema_closer_label"),
        "extrema_closer_date": row.get("extrema_closer_date"),
        "extrema_closer_price": row.get("extrema_closer_price"),
        "extrema_peak_date": row.get("extrema_peak_date"),
        "extrema_peak_price": row.get("extrema_peak_price"),
        "extrema_trough_date": row.get("extrema_trough_date"),
        "extrema_trough_price": row.get("extrema_trough_price"),
        "extrema_dist_peak": row.get("extrema_dist_peak"),
        "extrema_dist_trough": row.get("extrema_dist_trough"),
        "extrema_gap": row.get("extrema_gap"),
        "extrema_gap_pct": row.get("extrema_gap_pct"),
        "extrema_abs_gap": row.get("extrema_abs_gap"),
        "extrema_abs_gap_pct": row.get("extrema_abs_gap_pct"),
        "extrema_span": row.get("extrema_span"),
        "extrema_span_pct": row.get("extrema_span_pct"),
        "extrema_count": row.get("extrema_count"),
        "extrema_bars": row.get("extrema_bars"),
        "prior_extrema": row.get("prior_extrema"),
        # 后期涨跌
        "base_close": row.get("base_close"),
        "hold_days": row.get("hold_days"),
        "valid": row.get("valid"),
        "end_date": row.get("end_date"),
        "end_source": row.get("end_source"),
        "open_ended": row.get("open_ended"),
        "max_close_gain": row.get("max_close_gain"),
        "max_close_date": row.get("max_close_date"),
        "max_close_price": row.get("max_close_price"),
        "max_close_drop": row.get("max_close_drop"),
        "max_close_drop_date": row.get("max_close_drop_date"),
        "max_close_drop_price": row.get("max_close_drop_price"),
        "end_close": row.get("end_close"),
        "end_close_gain": row.get("end_close_gain"),
        "last_close": row.get("last_close"),
        "last_close_gain": row.get("last_close_gain"),
        "last_date": row.get("last_date"),
        "asof_end_date": row.get("asof_end_date"),
        "asof_max_close_gain": row.get("asof_max_close_gain"),
        "asof_max_close_date": row.get("asof_max_close_date"),
        "asof_max_close_price": row.get("asof_max_close_price"),
        "asof_max_close_drop": row.get("asof_max_close_drop"),
        "asof_max_close_drop_date": row.get("asof_max_close_drop_date"),
        "asof_max_close_drop_price": row.get("asof_max_close_drop_price"),
        "asof_end_close": row.get("asof_end_close"),
        "asof_end_close_gain": row.get("asof_end_close_gain"),
    }
    return out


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
            f"z>{params.get('z_threshold')} 与 z<-{params.get('z_threshold')} 分开统计；"
            "命中日附带当日涨跌幅、往前峰谷、收盘价格排名、"
            + (
                "后期涨跌到最新交易日"
                if not params.get("forward_bars")
                else f"往后 {params.get('forward_bars')} 交易日后期涨跌"
            )
        ),
    }


def _analyze_one(
    meta: dict[str, Any],
    *,
    beg: str,
    end: str,
    window: int,
    z_threshold: float,
    forward_bars: int | None,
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
            forward_bars=forward_bars,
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
    forward_bars: int | None = DEFAULT_FORWARD_BARS,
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
    fwd = normalize_forward_bars(forward_bars)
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
        "forward_bars": 0 if fwd is None else fwd,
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
                forward_bars=fwd,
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
