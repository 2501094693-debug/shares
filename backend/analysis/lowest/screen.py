"""全市场前低/前高贴近：``[start, end]`` 区间逐日扫描。"""

from __future__ import annotations

import logging
from collections import defaultdict
from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone
from typing import Any

from market.industry.service import service as industry_service

from analysis.lowest.analyze import (
    analyze_near_extrema_range,
    normalize_adjust,
    normalize_side,
    normalize_threshold,
)
from analysis.lowest.config import (
    DEFAULT_ADJUST,
    DEFAULT_GATE_SERIES,
    DEFAULT_LAYERS,
    DEFAULT_LOOKBACK_BARS,
    DEFAULT_MIN_PRIOR_SESSIONS,
    DEFAULT_SERIES,
    DEFAULT_SIDE,
    DEFAULT_SMOOTH,
    DEFAULT_THRESHOLD,
    DEFAULT_USE_GATE,
    DEFAULT_WORKERS,
    MAX_RANGE_DAYS,
    MAX_WORKERS,
    PROGRESS_EVERY,
    SIDE_PEAK,
    SIDE_TROUGH,
)
from analysis.lowest.gate import normalize_min_prior_sessions
from analysis.universe import is_eligible_stock
from company.analysis.line.indicator.volatility.undulate.service import _iso, _today_iso

logger = logging.getLogger(__name__)


def _now_iso() -> str:
    return datetime.now(timezone.utc).astimezone().strftime("%Y-%m-%d %H:%M:%S")


def _hit_row(meta: dict[str, Any], row: dict[str, Any]) -> dict[str, Any]:
    return {
        "code": str(meta.get("code") or row.get("code") or "").strip(),
        "name": str(meta.get("name") or row.get("name") or "").strip(),
        "date": row.get("date"),
        "open": row.get("open"),
        "high": row.get("high"),
        "low": row.get("low"),
        "close": row.get("close"),
        "side": row.get("side"),
        "match_type": row.get("match_type"),
        "ref": row.get("ref"),
        "ref_price": row.get("ref_price"),
        "extrema_date": row.get("extrema_date"),
        "extrema_price": row.get("extrema_price"),
        "extrema_type": row.get("extrema_type"),
        "dist_rel": row.get("dist_rel"),
        "span_days": row.get("span_days"),
        "score": row.get("score"),
        "left_gap": row.get("left_gap"),
        "right_gap": row.get("right_gap"),
        "gap_mean": row.get("gap_mean"),
        "gap_max": row.get("gap_max"),
        "score_gap": row.get("score_gap"),
        "left_date": row.get("left_date"),
        "right_date": row.get("right_date"),
        "trough": row.get("trough"),
        "peak": row.get("peak"),
        "gate": row.get("gate"),
        "extrema_count": row.get("extrema_count"),
        "peak_count": row.get("peak_count"),
        "trough_count": row.get("trough_count"),
        "bars_used": row.get("bars_used"),
    }


def _sort_key(row: dict[str, Any]) -> tuple[float, float, str]:
    try:
        dist = float(row.get("dist_rel"))
    except (TypeError, ValueError):
        dist = 1e9
    try:
        span = float(row.get("span_days") or 0)
    except (TypeError, ValueError):
        span = 0.0
    code = str(row.get("code") or "")
    return (dist, -span, code)


def assemble_days(hits: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """按交易日聚合命中；贴谷/贴峰分列，价距升序。"""
    buckets: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for hit in hits:
        d = str(hit.get("date") or "")[:10]
        if d:
            buckets[d].append(hit)

    days: list[dict[str, Any]] = []
    for date in sorted(buckets):
        items = sorted(buckets[date], key=_sort_key)
        trough = [
            r for r in items if r.get("side") in (SIDE_TROUGH, "both") or r.get("trough")
        ]
        peak = [
            r for r in items if r.get("side") in (SIDE_PEAK, "both") or r.get("peak")
        ]
        both_n = sum(1 for r in items if r.get("side") == "both")
        days.append(
            {
                "date": date,
                "hit_count": len(items),
                "trough_count": len(trough),
                "peak_count": len(peak),
                "both_count": both_n,
                "items": items,
                "trough": trough,
                "peak": peak,
            }
        )
    return days


def _assemble(
    *,
    params: dict[str, Any],
    total: int,
    analyzed: int,
    error_count: int,
    hits: list[dict[str, Any]],
    gate_pass_count: int = 0,
) -> dict[str, Any]:
    days = assemble_days(hits)
    items = sorted(hits, key=_sort_key)
    trough_items = [
        r for r in items if r.get("side") in (SIDE_TROUGH, "both") or r.get("trough")
    ]
    peak_items = [
        r for r in items if r.get("side") in (SIDE_PEAK, "both") or r.get("peak")
    ]
    both_n = sum(1 for r in items if r.get("side") == "both")
    use_gate = bool(params.get("use_gate", True))
    min_sess = params.get("min_prior_sessions")
    gate_note = ""
    if use_gate:
        gate_note = f"须先过门控：前低/前高真实间隔 ≥ {min_sess}；"
    return {
        "params": params,
        "candidate_count": total,
        "analyzed_count": analyzed,
        "error_count": error_count,
        "gate_pass_count": int(gate_pass_count),
        "hit_count": len(items),
        "trough_hit_count": len(trough_items),
        "peak_hit_count": len(peak_items),
        "both_hit_count": both_n,
        "day_count": len(days),
        "days": days,
        "items": items,
        "trough": trough_items,
        "peak": peak_items,
        "updated_at": _now_iso(),
        "note": (
            "主板/中小板等（非创业板、非科创板、非 ST、非退市）；"
            f"{gate_note}"
            f"过门后再用最近约 {params.get('lookback_bars')} 根日线算三级交替峰谷；"
            f"相对价距 ≤ {params.get('threshold')} 入选；"
            "贴谷参照 close/low，贴峰参照 close/high；"
            "极值日可等于判定日"
        ),
    }


def _analyze_one(
    meta: dict[str, Any],
    *,
    start: str,
    end: str,
    threshold: float,
    layers: int,
    smooth: int,
    series: str,
    lookback_bars: int,
    side: str,
    adjust: str,
    use_gate: bool,
    min_prior_sessions: int,
    gate_series: str,
) -> tuple[list[dict[str, Any]], int, str | None]:
    code = str(meta.get("code") or "").strip()
    try:
        pack = analyze_near_extrema_range(
            code,
            start,
            end,
            threshold=threshold,
            layers=layers,
            smooth=smooth,
            series=series,
            lookback_bars=lookback_bars,
            side=side,
            adjust=adjust,
            name=str(meta.get("name") or ""),
            use_gate=use_gate,
            min_prior_sessions=min_prior_sessions,
            gate_series=gate_series,
        )
    except Exception as exc:  # noqa: BLE001
        logger.info("lowest skip %s: %s", code, exc)
        return [], 0, str(exc)
    rows = [_hit_row(meta, row) for row in pack.get("hits") or []]
    gate_n = int(pack.get("gate_pass_days") or 0)
    return rows, gate_n, None


def screen_near_extrema(
    *,
    start: str,
    end: str = "",
    threshold: float = DEFAULT_THRESHOLD,
    layers: int = DEFAULT_LAYERS,
    smooth: int = DEFAULT_SMOOTH,
    series: str = DEFAULT_SERIES,
    lookback_bars: int = DEFAULT_LOOKBACK_BARS,
    side: str = DEFAULT_SIDE,
    adjust: str = DEFAULT_ADJUST,
    workers: int = DEFAULT_WORKERS,
    use_gate: bool = DEFAULT_USE_GATE,
    min_prior_sessions: int = DEFAULT_MIN_PRIOR_SESSIONS,
    gate_series: str = DEFAULT_GATE_SERIES,
    on_update: Callable[[dict[str, Any]], None] | None = None,
) -> dict[str, Any]:
    """全市场并发：``[start, end]`` 逐日贴近峰/谷硬阈值入选。"""
    start_iso = _iso(start)
    end_iso = _iso(end) if str(end or "").strip() else _today_iso()
    if start_iso > end_iso:
        raise ValueError(f"起始日不能晚于结束日: {start_iso} > {end_iso}")

    span_days = (
        datetime.strptime(end_iso, "%Y-%m-%d") - datetime.strptime(start_iso, "%Y-%m-%d")
    ).days + 1
    if span_days > MAX_RANGE_DAYS * 3:
        raise ValueError(
            f"区间过长（约 {span_days} 自然日），最多约 {MAX_RANGE_DAYS} 个交易日；请缩小 start/end"
        )

    thr = normalize_threshold(threshold)
    side_key = normalize_side(side)
    adj = normalize_adjust(adjust)
    n_bars = max(1, int(lookback_bars))
    layers_n = max(1, int(layers))
    smooth_n = max(1, int(smooth))
    series_key = str(series or DEFAULT_SERIES).strip().lower() or DEFAULT_SERIES
    min_sess = normalize_min_prior_sessions(min_prior_sessions)
    gate_ser = (
        str(gate_series or DEFAULT_GATE_SERIES).strip().lower() or DEFAULT_GATE_SERIES
    )

    industry_service.stocks.ensure_populated()
    stocks = [
        meta
        for meta in industry_service.stocks.all_stocks()
        if is_eligible_stock(meta)
    ]
    params = {
        "start": start_iso,
        "end": end_iso,
        "threshold": thr,
        "layers": layers_n,
        "smooth": smooth_n,
        "series": series_key,
        "lookback_bars": n_bars,
        "side": side_key,
        "adjust": adj,
        "use_gate": bool(use_gate),
        "min_prior_sessions": min_sess,
        "gate_series": gate_ser,
        "exclude": "chinext+star+st+delisted",
    }
    total = len(stocks)
    hits: list[dict[str, Any]] = []
    analyzed = 0
    error_count = 0
    gate_pass_count = 0

    empty = _assemble(
        params=params,
        total=total,
        analyzed=0,
        error_count=0,
        hits=hits,
        gate_pass_count=0,
    )
    if on_update:
        on_update(empty)
    if not stocks:
        return {**empty, "note": "股票索引为空"}

    max_workers = min(max(1, int(workers)), int(MAX_WORKERS), max(1, total))
    with ThreadPoolExecutor(max_workers=max_workers) as executor:
        futs = {
            executor.submit(
                _analyze_one,
                meta,
                start=start_iso,
                end=end_iso,
                threshold=thr,
                layers=layers_n,
                smooth=smooth_n,
                series=series_key,
                lookback_bars=n_bars,
                side=side_key,
                adjust=adj,
                use_gate=use_gate,
                min_prior_sessions=min_sess,
                gate_series=gate_ser,
            ): meta
            for meta in stocks
        }
        for fut in as_completed(futs):
            rows, gate_n, err = fut.result()
            analyzed += 1
            if err:
                error_count += 1
            gate_pass_count += int(gate_n or 0)
            if rows:
                hits.extend(rows)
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
                        hits=hits,
                        gate_pass_count=gate_pass_count,
                    )
                )

    return _assemble(
        params=params,
        total=total,
        analyzed=analyzed,
        error_count=error_count,
        hits=hits,
        gate_pass_count=gate_pass_count,
    )


__all__ = ["assemble_days", "screen_near_extrema"]
