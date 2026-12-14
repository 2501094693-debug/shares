"""区间内逐交易日均线斜率穿零 / 站稳均线筛选 + 事后涨跌。

股票池 / 日线 / 均线序列在区间内共用：每只股票只拉一次 K 线、
只算一次均线三维，再按交易日切片判定；每类独立在信号「新出现」日入选。
命中后附带周期明细，并统计持有至序列末的最终涨跌。
"""

from __future__ import annotations

import logging
from collections import defaultdict
from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timedelta
from typing import Any

from analysis.average_line.config import (
    ALLOWED_SIGNAL_TYPES,
    DEFAULT_ADJUST,
    DEFAULT_LOOKBACK_DAYS,
    DEFAULT_PERIODS,
    DEFAULT_SIGNAL_TYPE,
    DEFAULT_WORKERS,
    MAX_RANGE_DAYS,
    MAX_WORKERS,
    PROGRESS_EVERY,
    SIGNAL_TYPE_ALL,
    SIGNAL_TYPE_CROSS,
    SIGNAL_TYPE_HOLD,
)
from analysis.average_line.forward import forward_gains_after_signal
from analysis.average_line.signals import SIGNAL_CROSS, SIGNAL_HOLD, classify_ma_signals
from analysis.macd.range_scan import trade_dates_in_range
from analysis.universe import is_eligible_stock
from company.analysis.line.indicator.normal.average_line.core import compute_ma_alignment
from company.analysis.line.indicator.volatility.undulate.service import (
    _bar_date,
    _fetch_day_range,
    _iso,
    _today_iso,
)
from core.codes import normalize_code
from market.industry.service import service as industry_service

logger = logging.getLogger(__name__)


def _now_iso() -> str:
    return datetime.now().astimezone().strftime("%Y-%m-%d %H:%M:%S")


def _num(value: Any) -> float | None:
    if value is None or value == "":
        return None
    try:
        n = float(value)
    except (TypeError, ValueError):
        return None
    return n if n == n else None


def _hist_span(
    *,
    start: str,
    end: str,
    lookback_days: int,
) -> tuple[str, str]:
    """区间扫描共用日线窗口：[start−lookback, max(end, 今日)]。"""
    pad = max(int(lookback_days), 60)
    beg = (
        datetime.strptime(_iso(start), "%Y-%m-%d") - timedelta(days=pad)
    ).strftime("%Y-%m-%d")
    end_iso = _iso(end) if str(end or "").strip() else _today_iso()
    return beg, max(end_iso, _today_iso())


def _gain_fields(gain: dict[str, Any]) -> dict[str, Any]:
    return {
        "base_close": gain.get("base_close"),
        "hold_days": gain.get("hold_days"),
        "valid": gain.get("valid"),
        "near_ok": gain.get("near_ok"),
        "judgment_failed": gain.get("judgment_failed"),
        "end_date": gain.get("end_date"),
        "end_source": gain.get("end_source"),
        "open_ended": gain.get("open_ended"),
        "break_date": gain.get("break_date"),
        "cross_date": gain.get("cross_date"),
        "max_close_gain": gain.get("max_close_gain"),
        "max_close_date": gain.get("max_close_date"),
        "max_close_price": gain.get("max_close_price"),
        "max_close_drop": gain.get("max_close_drop"),
        "max_close_drop_date": gain.get("max_close_drop_date"),
        "max_close_drop_price": gain.get("max_close_drop_price"),
        "end_close": gain.get("end_close"),
        "end_close_gain": gain.get("end_close_gain"),
        "last_close": gain.get("last_close"),
        "last_close_gain": gain.get("last_close_gain"),
        "last_date": gain.get("last_date"),
        "asof_end_date": gain.get("asof_end_date"),
        "asof_max_close_gain": gain.get("asof_max_close_gain"),
        "asof_max_close_date": gain.get("asof_max_close_date"),
        "asof_max_close_price": gain.get("asof_max_close_price"),
        "asof_max_close_drop": gain.get("asof_max_close_drop"),
        "asof_max_close_drop_date": gain.get("asof_max_close_drop_date"),
        "asof_max_close_drop_price": gain.get("asof_max_close_drop_price"),
        "asof_end_close": gain.get("asof_end_close"),
        "asof_end_close_gain": gain.get("asof_end_close_gain"),
    }


def _is_new_match(cur_ok: bool, prev_ok: bool) -> bool:
    """该类信号新出现（无→有）。"""
    return bool(cur_ok) and not bool(prev_ok)


def _sort_key(row: dict[str, Any]) -> tuple:
    end_g = row.get("end_close_gain")
    close_g = row.get("max_close_gain")
    valid = 0 if row.get("valid") is False else 1
    return (
        -valid,
        -(end_g if end_g is not None else -1.0),
        -(close_g if close_g is not None else -1.0),
        str(row.get("signal_day") or ""),
        str(row.get("code") or ""),
    )


def _build_hit_row(
    *,
    code: str,
    name: str,
    day: str,
    bucket: str,
    cross: dict[str, Any],
    gain: dict[str, Any],
) -> dict[str, Any]:
    key = str(bucket or "").strip().lower()
    if key == SIGNAL_TYPE_CROSS:
        ma_signal = SIGNAL_CROSS
        hit_periods = list(cross.get("cross_periods") or [])
    else:
        ma_signal = SIGNAL_HOLD
        hit_periods = list(cross.get("hold_periods") or [])
    return {
        "code": code,
        "name": name,
        "signal_day": day,
        "ma_signal": ma_signal,
        "ma_signals": [ma_signal],
        "ma_date": str(cross.get("date") or "")[:10] or None,
        "macd_signal": ma_signal,
        "macd_signals": [ma_signal],
        "hit_periods": hit_periods,
        "cross_periods": list(cross.get("cross_periods") or []),
        "hold_periods": list(cross.get("hold_periods") or []),
        "periods": list(cross.get("periods") or []),
        "close": _num(cross.get("close")),
        **_gain_fields(gain),
    }


def _scan_one_stock(
    meta: dict[str, Any],
    *,
    days: list[str],
    hist_beg: str,
    hist_end: str,
    adjust: str,
    signal_type: str,
) -> tuple[dict[str, list[dict[str, Any]]], str | None]:
    """返回 ``({cross:[...], hold:[...]}, 错误)``。"""
    empty: dict[str, list[dict[str, Any]]] = {"cross": [], "hold": []}
    code = normalize_code(str(meta.get("code") or ""))
    if not code:
        return empty, "缺少代码"
    try:
        pack = _fetch_day_range(code, beg_iso=hist_beg, end_iso=hist_end, adjust=adjust)
    except Exception as exc:  # noqa: BLE001
        return empty, str(exc)

    bars = sorted(list(pack.get("items") or []), key=_bar_date)
    if not bars:
        return empty, None

    name = str(pack.get("name") or meta.get("name") or "")
    bar_dates = [d for d in (_bar_date(b) for b in bars) if d]
    if not bar_dates:
        return empty, None

    periods = tuple(int(p) for p in DEFAULT_PERIODS)

    try:
        ma_pack = compute_ma_alignment(
            bars,
            bar_dates[0],
            bar_dates[-1],
            periods=periods,
        )
    except ValueError:
        return empty, None

    ma_items = list(ma_pack.get("items") or [])
    closes_by_date: dict[str, float] = {}
    for bar in bars:
        d = _bar_date(bar)
        if not d:
            continue
        try:
            closes_by_date[d] = float(bar.get("close"))
        except (TypeError, ValueError):
            continue

    for row in ma_items:
        d = str(row.get("date") or "")[:10]
        if d in closes_by_date and row.get("close") is None:
            row["close"] = closes_by_date[d]

    hits: dict[str, list[dict[str, Any]]] = {"cross": [], "hold": []}

    key = str(signal_type or "").strip().lower()
    if key not in ALLOWED_SIGNAL_TYPES:
        key = SIGNAL_TYPE_ALL
    want_cross = key in (SIGNAL_TYPE_ALL, SIGNAL_TYPE_CROSS)
    want_hold = key in (SIGNAL_TYPE_ALL, SIGNAL_TYPE_HOLD)

    ma_i = 0
    n_ma = len(ma_items)
    prev_cross_ok = False
    prev_hold_ok = False
    for day in days:
        while ma_i < n_ma and str(ma_items[ma_i].get("date") or "")[:10] <= day:
            ma_i += 1
        if ma_i <= 0:
            continue
        if str(ma_items[ma_i - 1].get("date") or "")[:10] != day:
            continue
        ma_prefix = ma_items[:ma_i]
        try:
            cross = classify_ma_signals(ma_prefix, periods=periods)
        except Exception as exc:  # noqa: BLE001
            logger.info("ma range day classify failed %s %s: %s", code, day, exc)
            continue

        cur_cross_ok = bool(cross.get("cross_matched"))
        cur_hold_ok = bool(cross.get("hold_matched"))
        enter_cross = want_cross and _is_new_match(cur_cross_ok, prev_cross_ok)
        enter_hold = want_hold and _is_new_match(cur_hold_ok, prev_hold_ok)
        prev_cross_ok = cur_cross_ok
        prev_hold_ok = cur_hold_ok
        if not enter_cross and not enter_hold:
            continue

        gain = forward_gains_after_signal(
            ma_items,
            signal_date=day,
            closes_by_date=closes_by_date,
        )
        if enter_cross:
            hits["cross"].append(
                _build_hit_row(
                    code=code,
                    name=name,
                    day=day,
                    bucket=SIGNAL_TYPE_CROSS,
                    cross=cross,
                    gain=gain,
                )
            )
        if enter_hold:
            hits["hold"].append(
                _build_hit_row(
                    code=code,
                    name=name,
                    day=day,
                    bucket=SIGNAL_TYPE_HOLD,
                    cross=cross,
                    gain=gain,
                )
            )
    return hits, None


def screen_ma_range(
    *,
    start: str,
    end: str = "",
    lookback_days: int = DEFAULT_LOOKBACK_DAYS,
    adjust: str = DEFAULT_ADJUST,
    signal_type: str = DEFAULT_SIGNAL_TYPE,
    workers: int = DEFAULT_WORKERS,
    force: bool = False,
    on_update: Callable[[dict[str, Any]], None] | None = None,
) -> dict[str, Any]:
    """对 ``[start, end]`` 每个交易日筛斜率穿零 / 站稳均线，并附带最终涨跌。

    ``force`` 由 range_service 缓存；本函数每次现算。
    """
    _ = force
    beg_iso = _iso(start)
    end_iso = _iso(end) if str(end or "").strip() else _today_iso()
    days = trade_dates_in_range(beg_iso, end_iso)
    if not days:
        raise ValueError(f"区间 [{beg_iso}, {end_iso}] 内无交易日")
    if len(days) > MAX_RANGE_DAYS:
        raise ValueError(
            f"区间交易日过多（{len(days)}），最多 {MAX_RANGE_DAYS} 天；"
            "请缩小 start/end"
        )

    signal_type_key = str(signal_type or "").strip().lower() or DEFAULT_SIGNAL_TYPE
    if signal_type_key not in ALLOWED_SIGNAL_TYPES:
        signal_type_key = DEFAULT_SIGNAL_TYPE
    params = {
        "start": beg_iso,
        "end": end_iso,
        "lookback": int(lookback_days),
        "adjust": str(adjust or DEFAULT_ADJUST).strip().lower() or DEFAULT_ADJUST,
        "signal_type": signal_type_key,
        "day_count": len(days),
        "shared_bars": True,
        "gain_until": "series_end",
        "periods": list(DEFAULT_PERIODS),
        "exclude": "chinext+star+st+delisted",
    }

    industry_service.stocks.ensure_populated()
    stocks = [
        meta
        for meta in industry_service.stocks.all_stocks()
        if is_eligible_stock(meta)
    ]
    total = len(stocks)
    hist_beg, hist_end = _hist_span(
        start=beg_iso, end=end_iso, lookback_days=params["lookback"]
    )

    def _pack_buckets(
        flat_cross: list[dict[str, Any]],
        flat_hold: list[dict[str, Any]],
    ) -> dict[str, dict[str, Any]]:
        return {
            "cross": {
                "found_count": len(flat_cross),
                "items": [dict(r) for r in sorted(flat_cross, key=_sort_key)],
            },
            "hold": {
                "found_count": len(flat_hold),
                "items": [dict(r) for r in sorted(flat_hold, key=_sort_key)],
            },
        }

    def _days_from_flat(
        flat_cross: list[dict[str, Any]],
        flat_hold: list[dict[str, Any]],
    ) -> list[dict[str, Any]]:
        by_day_cross: dict[str, list[dict[str, Any]]] = defaultdict(list)
        by_day_hold: dict[str, list[dict[str, Any]]] = defaultdict(list)
        for row in flat_cross:
            by_day_cross[str(row.get("signal_day") or "")].append(row)
        for row in flat_hold:
            by_day_hold[str(row.get("signal_day") or "")].append(row)
        out: list[dict[str, Any]] = []
        for d in days:
            c_items = sorted(by_day_cross.get(d) or [], key=_sort_key)
            h_items = sorted(by_day_hold.get(d) or [], key=_sort_key)
            buckets = {
                "cross": {"found_count": len(c_items), "items": c_items},
                "hold": {"found_count": len(h_items), "items": h_items},
            }
            out.append(
                {
                    "date": d,
                    "found_count": len(c_items) + len(h_items),
                    "buckets": buckets,
                }
            )
        return out

    def _assemble(
        *,
        analyzed: int,
        flat_cross: list[dict[str, Any]],
        flat_hold: list[dict[str, Any]],
        phase: str,
        error_count: int = 0,
    ) -> dict[str, Any]:
        buckets = _pack_buckets(flat_cross, flat_hold)
        days_out = _days_from_flat(flat_cross, flat_hold)
        result_count = len(flat_cross) + len(flat_hold)
        return {
            "params": params,
            "signal_type": signal_type_key,
            "phase": phase,
            "candidate_count": total,
            "analyzed_count": analyzed,
            "error_count": error_count,
            "days_total": len(days),
            "days_done": len(days) if phase in ("gains", "done") else 0,
            "current_day": None,
            "day_progress": {"done": analyzed, "total": total},
            "day_count": len(days_out),
            "result_count": result_count,
            "buckets": buckets,
            "days": days_out,
            "updated_at": _now_iso(),
            "note": (
                f"区间 [{beg_iso}, {end_iso}] 共 {len(days)} 个交易日；"
                "股票池/日线/均线三维共用，按日切片判斜率穿零/站稳均线；"
                "每类独立在信号新出现日入选（结果分桶）；"
                "命中行附 periods 周期明细（斜率穿零/站稳指标）；"
                "涨跌基准=信号日收盘，持有至序列末只报最终涨跌"
            ),
        }

    flat_cross: list[dict[str, Any]] = []
    flat_hold: list[dict[str, Any]] = []
    analyzed = 0
    error_count = 0

    empty_payload = _assemble(
        analyzed=0,
        flat_cross=[],
        flat_hold=[],
        phase="screening",
    )
    if on_update:
        on_update(empty_payload)

    if not stocks:
        return {
            **_assemble(
                analyzed=0,
                flat_cross=[],
                flat_hold=[],
                phase="done",
            ),
            "note": "股票索引为空",
        }

    max_workers = min(max(1, workers), int(MAX_WORKERS), max(1, total))
    with ThreadPoolExecutor(max_workers=max_workers) as executor:
        futs = {
            executor.submit(
                _scan_one_stock,
                meta,
                days=days,
                hist_beg=hist_beg,
                hist_end=hist_end,
                adjust=params["adjust"],
                signal_type=params["signal_type"],
            ): meta
            for meta in stocks
        }
        for fut in as_completed(futs):
            parts, err = fut.result()
            analyzed += 1
            if err:
                error_count += 1
            if parts:
                flat_cross.extend(parts.get("cross") or [])
                flat_hold.extend(parts.get("hold") or [])
            if on_update and (
                analyzed == total
                or analyzed % PROGRESS_EVERY == 0
                or analyzed == 1
            ):
                on_update(
                    _assemble(
                        analyzed=analyzed,
                        flat_cross=flat_cross,
                        flat_hold=flat_hold,
                        phase="screening",
                        error_count=error_count,
                    )
                )

    return _assemble(
        analyzed=analyzed,
        flat_cross=flat_cross,
        flat_hold=flat_hold,
        phase="done",
        error_count=error_count,
    )


__all__ = ["screen_ma_range", "trade_dates_in_range"]
