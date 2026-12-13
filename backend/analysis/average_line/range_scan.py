"""区间内逐交易日均线减速贴线筛选 + 事后涨跌。

股票池 / 日线 / 均线序列在区间内共用：每只股票只拉一次 K 线、
只算一次均线三维，再按交易日切片判定减速贴线；仅在信号「新出现」
或「即将→已到位」升级日入选。命中后统计持有至 ``slope_p ≥ 0`` 的事后涨跌。
"""

from __future__ import annotations

import logging
from collections import defaultdict
from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timedelta
from typing import Any

from analysis.average_line.config import (
    ALLOWED_SLOPE_PERIODS,
    DEFAULT_ACCEL_EPS,
    DEFAULT_ADJUST,
    DEFAULT_LOOKBACK_DAYS,
    DEFAULT_NEAR_RATIO,
    DEFAULT_PERIODS,
    DEFAULT_REQUIRE_ACCEL_RISING,
    DEFAULT_SIGNAL_TYPE,
    DEFAULT_SLOPE_PERIOD,
    DEFAULT_WORKERS,
    MAX_RANGE_DAYS,
    MAX_WORKERS,
    PROGRESS_EVERY,
    RANGE_CLOSE_RANK_BARS,
    RANGE_CLOSE_RANK_CALENDAR_DAYS,
    RANGE_EXTREMA_BARS,
    RANGE_EXTREMA_CALENDAR_DAYS,
    RANGE_EXTREMA_LAYERS,
)
from analysis.average_line.forward import forward_gains_after_signal
from analysis.average_line.screen import signal_type_matches
from analysis.average_line.signals import SIGNAL_NEAR, SIGNAL_TOUCH, classify_ma_decel_touch
from analysis.macd.extrema import analyze_hit_prior_extrema, flatten_prior_extrema
from analysis.macd.hit_stats import board_counts_for_extrema, rank_close_high_to_low
from analysis.macd.range_scan import trade_dates_in_range
from analysis.universe import is_eligible_stock
from company.analysis.line.indicator.trend.average_line.core import compute_ma_alignment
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


def _ma_periods(slope_period: int) -> tuple[int, ...]:
    period = int(slope_period)
    base = list(DEFAULT_PERIODS)
    if period not in base:
        base.append(period)
        base.sort()
    return tuple(base)


def _hist_span(
    *,
    start: str,
    end: str,
    lookback_days: int,
) -> tuple[str, str]:
    """区间扫描共用日线窗口：[start−lookback, max(end, 今日)]。"""
    pad = max(
        int(lookback_days),
        int(RANGE_EXTREMA_CALENDAR_DAYS),
        int(RANGE_CLOSE_RANK_CALENDAR_DAYS),
        60,
    )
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


def _is_entry_signal(
    cur: dict[str, Any],
    prev: dict[str, Any] | None,
) -> bool:
    """仅在信号新出现，或即将→减速贴线升级时入选。"""
    if not cur.get("matched"):
        return False
    primary = str(cur.get("primary") or "")
    if not prev or not prev.get("matched"):
        return True
    prev_primary = str(prev.get("primary") or "")
    return primary == SIGNAL_TOUCH and prev_primary != SIGNAL_TOUCH


def _sort_key(row: dict[str, Any]) -> tuple:
    close_g = row.get("max_close_gain")
    end_g = row.get("end_close_gain")
    valid = 0 if row.get("valid") is False else 1
    return (
        -valid,
        -(close_g if close_g is not None else -1.0),
        -(end_g if end_g is not None else -1.0),
        str(row.get("signal_day") or ""),
        str(row.get("code") or ""),
    )


def _build_hit_row(
    *,
    code: str,
    name: str,
    day: str,
    cross: dict[str, Any],
    gain: dict[str, Any],
    extrema: dict[str, Any] | None = None,
    stats: dict[str, Any] | None = None,
) -> dict[str, Any]:
    primary = str(cross.get("primary") or "")
    base = {
        "code": code,
        "name": name,
        "signal_day": day,
        "ma_signal": primary,
        "ma_signals": list(cross.get("signals") or []),
        "ma_date": str(cross.get("date") or "")[:10] or None,
        "macd_signal": primary,
        "macd_signals": list(cross.get("signals") or []),
        "slope_period": cross.get("slope_period"),
        "slope": _num(cross.get("slope")),
        "accel": _num(cross.get("accel")),
        "diff": _num(cross.get("diff")),
        "rel_diff": _num(cross.get("rel_diff")),
        "close": _num(cross.get("close")),
        "ma": _num(cross.get("ma")),
        "dyn_ready": cross.get("dyn_ready"),
        "dyn_approaching": cross.get("dyn_approaching"),
        "touch_ready": cross.get("touch_ready"),
        "touch_approaching": cross.get("touch_approaching"),
        "accel_rising": cross.get("accel_rising"),
        "dyn_gap_velocity": _num(cross.get("dyn_gap_velocity")),
        "touch_gap_velocity": _num(cross.get("touch_gap_velocity")),
        **_gain_fields(gain),
        **flatten_prior_extrema(extrema),
        **(stats or {}),
    }
    return base


def _scan_one_stock(
    meta: dict[str, Any],
    *,
    days: list[str],
    hist_beg: str,
    hist_end: str,
    adjust: str,
    near_ratio: float,
    slope_period: int,
    accel_eps: float,
    require_accel_rising: bool,
    signal_type: str,
) -> tuple[list[dict[str, Any]], str | None]:
    """返回 ``(命中行, 错误)``。"""
    code = normalize_code(str(meta.get("code") or ""))
    if not code:
        return [], "缺少代码"
    try:
        pack = _fetch_day_range(code, beg_iso=hist_beg, end_iso=hist_end, adjust=adjust)
    except Exception as exc:  # noqa: BLE001
        return [], str(exc)

    bars = sorted(list(pack.get("items") or []), key=_bar_date)
    if not bars:
        return [], None

    name = str(pack.get("name") or meta.get("name") or "")
    bar_dates = [d for d in (_bar_date(b) for b in bars) if d]
    if not bar_dates:
        return [], None

    period = int(slope_period)
    if period not in ALLOWED_SLOPE_PERIODS:
        period = DEFAULT_SLOPE_PERIOD
    periods = _ma_periods(period)

    try:
        ma_pack = compute_ma_alignment(
            bars,
            bar_dates[0],
            bar_dates[-1],
            periods=periods,
        )
    except ValueError:
        return [], None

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

    hits: list[dict[str, Any]] = []
    qfq_bars: list[dict[str, Any]] | None = None
    qfq_failed = False

    def _qfq_bars() -> list[dict[str, Any]]:
        nonlocal qfq_bars, qfq_failed
        if qfq_bars is not None:
            return qfq_bars
        if qfq_failed:
            return []
        if str(adjust or "").strip().lower() == "qfq":
            qfq_bars = bars
            return qfq_bars
        try:
            pack_q = _fetch_day_range(
                code, beg_iso=hist_beg, end_iso=hist_end, adjust="qfq"
            )
        except Exception as exc:  # noqa: BLE001
            logger.info("ma range qfq bars failed %s: %s", code, exc)
            qfq_failed = True
            return []
        qfq_bars = sorted(list(pack_q.get("items") or []), key=_bar_date)
        return qfq_bars

    ma_i = 0
    n_ma = len(ma_items)
    prev_cross: dict[str, Any] | None = None
    for day in days:
        while ma_i < n_ma and str(ma_items[ma_i].get("date") or "")[:10] <= day:
            ma_i += 1
        if ma_i <= 0:
            continue
        # 跳过当日无均线点的日历日
        if str(ma_items[ma_i - 1].get("date") or "")[:10] != day:
            continue
        ma_prefix = ma_items[:ma_i]
        try:
            cross = classify_ma_decel_touch(
                ma_prefix,
                slope_period=period,
                accel_eps=accel_eps,
                near_ratio=near_ratio,
                require_accel_rising=require_accel_rising,
            )
        except Exception as exc:  # noqa: BLE001
            logger.info("ma range day classify failed %s %s: %s", code, day, exc)
            continue

        entry = _is_entry_signal(cross, prev_cross)
        prev_cross = cross if cross.get("matched") else None
        if not entry:
            continue
        if not signal_type_matches(cross, signal_type):
            continue

        primary = str(cross.get("primary") or "")
        is_near = primary == SIGNAL_NEAR
        gain = forward_gains_after_signal(
            ma_items,
            signal_date=day,
            is_near=is_near,
            slope_period=period,
            accel_eps=accel_eps,
            near_ratio=near_ratio,
            require_accel_rising=require_accel_rising,
            closes_by_date=closes_by_date,
        )
        close = closes_by_date.get(day)
        try:
            extrema = analyze_hit_prior_extrema(
                bars,
                day=day,
                close=close,
                n=RANGE_EXTREMA_BARS,
                layers=RANGE_EXTREMA_LAYERS,
            )
        except Exception as exc:  # noqa: BLE001
            logger.info("ma range day extrema failed %s %s: %s", code, day, exc)
            extrema = None
        try:
            boards = board_counts_for_extrema(
                _qfq_bars(),
                extrema,
                code=code,
                name=name,
            )
        except Exception as exc:  # noqa: BLE001
            logger.info("ma range day boards failed %s %s: %s", code, day, exc)
            boards = board_counts_for_extrema(None, extrema, code=code, name=name)
        try:
            close_rank = rank_close_high_to_low(bars, day, n=RANGE_CLOSE_RANK_BARS)
        except Exception as exc:  # noqa: BLE001
            logger.info("ma range day close rank failed %s %s: %s", code, day, exc)
            close_rank = {
                "close_rank": None,
                "close_rank_n": 0,
                "close_rank_bars": RANGE_CLOSE_RANK_BARS,
            }
        hits.append(
            _build_hit_row(
                code=code,
                name=name,
                day=day,
                cross=cross,
                gain=gain,
                extrema=extrema,
                stats={**boards, **close_rank},
            )
        )
    return hits, None


def screen_ma_range(
    *,
    start: str,
    end: str = "",
    lookback_days: int = DEFAULT_LOOKBACK_DAYS,
    adjust: str = DEFAULT_ADJUST,
    near_ratio: float = DEFAULT_NEAR_RATIO,
    slope_period: int = DEFAULT_SLOPE_PERIOD,
    accel_eps: float = DEFAULT_ACCEL_EPS,
    require_accel_rising: bool = DEFAULT_REQUIRE_ACCEL_RISING,
    signal_type: str = DEFAULT_SIGNAL_TYPE,
    workers: int = DEFAULT_WORKERS,
    force: bool = False,
    on_update: Callable[[dict[str, Any]], None] | None = None,
) -> dict[str, Any]:
    """对 ``[start, end]`` 每个交易日筛减速贴线，并附带斜率转正前事后涨跌。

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
    period = int(slope_period)
    if period not in ALLOWED_SLOPE_PERIODS:
        period = DEFAULT_SLOPE_PERIOD
    params = {
        "start": beg_iso,
        "end": end_iso,
        "lookback": int(lookback_days),
        "adjust": str(adjust or DEFAULT_ADJUST).strip().lower() or DEFAULT_ADJUST,
        "near_ratio": abs(float(near_ratio)),
        "slope_period": period,
        "accel_eps": abs(float(accel_eps)),
        "require_accel_rising": bool(require_accel_rising),
        "signal_type": signal_type_key,
        "day_count": len(days),
        "shared_bars": True,
        "gain_until": "first_slope_nonneg",
        "extrema_bars": int(RANGE_EXTREMA_BARS),
        "extrema_layers": int(RANGE_EXTREMA_LAYERS),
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

    def _assemble(
        *,
        analyzed: int,
        flat: list[dict[str, Any]],
        day_rows: list[dict[str, Any]],
        phase: str,
        error_count: int = 0,
    ) -> dict[str, Any]:
        items = [dict(r) for r in sorted(flat, key=_sort_key)]
        days_out: list[dict[str, Any]] = []
        for block in day_rows:
            raw_items = list(block.get("items") or [])
            days_out.append(
                {
                    **block,
                    "items": [dict(r) for r in sorted(raw_items, key=_sort_key)],
                }
            )
        return {
            "params": params,
            "phase": phase,
            "candidate_count": total,
            "analyzed_count": analyzed,
            "error_count": error_count,
            "days_total": len(days),
            "days_done": len(days) if phase in ("gains", "done") else 0,
            "current_day": None,
            "day_progress": {"done": analyzed, "total": total},
            "day_count": len(days_out),
            "result_count": len(items),
            "days": days_out,
            "items": items,
            "updated_at": _now_iso(),
            "note": (
                f"区间 [{beg_iso}, {end_iso}] 共 {len(days)} 个交易日；"
                "股票池/日线/均线三维共用，按日切片判减速贴线；"
                "仅信号新出现或即将→减速贴线升级日入选；"
                f"峰谷=各信号日往前{RANGE_EXTREMA_BARS}根算三级交替峰谷；"
                "涨停/炸板=前复权日线在[谷日,峰日]内的次数；"
                f"收盘排名=信号日收盘在截至当日最近{RANGE_CLOSE_RANK_BARS}根中从高到低的名次；"
                "涨跌基准=信号日收盘，截止=首次 slope≥0（无则最新日）；"
                "即将减速贴线未真正到位则标无效"
            ),
        }

    flat: list[dict[str, Any]] = []
    analyzed = 0
    error_count = 0

    empty_days = [{"date": d, "found_count": 0, "items": []} for d in days]
    if on_update:
        on_update(
            _assemble(
                analyzed=0,
                flat=flat,
                day_rows=empty_days,
                phase="screening",
            )
        )

    if not stocks:
        return {
            **_assemble(
                analyzed=0,
                flat=[],
                day_rows=empty_days,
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
                near_ratio=params["near_ratio"],
                slope_period=params["slope_period"],
                accel_eps=params["accel_eps"],
                require_accel_rising=params["require_accel_rising"],
                signal_type=params["signal_type"],
            ): meta
            for meta in stocks
        }
        for fut in as_completed(futs):
            hits, err = fut.result()
            analyzed += 1
            if err:
                error_count += 1
            if hits:
                flat.extend(hits)
            if on_update and (
                analyzed == total
                or analyzed % PROGRESS_EVERY == 0
                or analyzed == 1
            ):
                by_day: dict[str, list[dict[str, Any]]] = defaultdict(list)
                for row in flat:
                    by_day[str(row.get("signal_day") or "")].append(row)
                day_rows = [
                    {
                        "date": d,
                        "found_count": len(by_day.get(d) or []),
                        "items": list(by_day.get(d) or []),
                    }
                    for d in days
                ]
                on_update(
                    _assemble(
                        analyzed=analyzed,
                        flat=flat,
                        day_rows=day_rows,
                        phase="screening",
                        error_count=error_count,
                    )
                )

    by_day_final: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for row in flat:
        by_day_final[str(row.get("signal_day") or "")].append(row)
    final_days = [
        {
            "date": d,
            "found_count": len(by_day_final.get(d) or []),
            "items": sorted(by_day_final.get(d) or [], key=_sort_key),
        }
        for d in days
    ]

    return _assemble(
        analyzed=analyzed,
        flat=flat,
        day_rows=final_days,
        phase="done",
        error_count=error_count,
    )


__all__ = ["screen_ma_range", "trade_dates_in_range"]
