"""区间内逐交易日 ADX / DMI 筛选 + 事后最大涨幅。

股票池 / 日线 / ADX 序列在区间内共用：每只股票只拉一次 K 线、
只算一次 ADX，再按交易日切片判定 DI 交叉；命中后对前序 DI 占优段
做 prior 腿涨跌，并统计事后涨跌（持有至反向 DI 占优）。
"""

from __future__ import annotations

import logging
from collections import defaultdict
from collections.abc import Callable, Sequence
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timedelta
from typing import Any

from analysis.adx.config import (
    DEFAULT_ADJUST,
    DEFAULT_ADX_THRESHOLD,
    DEFAULT_BAND,
    DEFAULT_FACTOR,
    DEFAULT_INDEX,
    DEFAULT_LOOKBACK_DAYS,
    DEFAULT_NEAR_RATIO,
    DEFAULT_PERIOD,
    DEFAULT_REQUIRE_CONFIRM,
    DEFAULT_SIGNAL_TYPE,
    DEFAULT_W_DIV,
    DEFAULT_W_PRIOR,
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
from analysis.adx.forward import SIDE_LONG, SIDE_SHORT, forward_gains_after_signal
from analysis.adx.prior import LONG_SIGNALS, SHORT_SIGNALS, analyze_prior_trend
from analysis.adx.screen import signal_type_matches
from analysis.adx.signals import (
    SIGNAL_LONG_NEAR,
    SIGNAL_SHORT_NEAR,
    classify_adx_signal,
)
from analysis.macd.extrema import analyze_hit_prior_extrema, flatten_prior_extrema
from analysis.macd.hit_stats import board_counts_for_extrema, rank_close_high_to_low
from analysis.macd.range_scan import trade_dates_in_range
from analysis.macd.rank import apply_rank_scores, fit_weights, save_weights
from analysis.universe import is_eligible_stock
from company.analysis.line.indicator.compare.series import fetch_index_day
from company.analysis.line.indicator.trend.ADX.core import compute_adx
from company.analysis.line.indicator.volatility.undulate.service import (
    _bar_date,
    _fetch_day_range,
    _iso,
    _today_iso,
)
from company.analysis.line.indicator.volatility.undulate.volatility import _norm_index_code
from core.codes import normalize_code
from market.industry.service import service as industry_service

logger = logging.getLogger(__name__)


def _now_iso() -> str:
    return datetime.now().astimezone().strftime("%Y-%m-%d %H:%M:%S")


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


def _sort_key(row: dict[str, Any]) -> tuple:
    rank = row.get("rank_score")
    close_g = row.get("max_close_gain")
    end_g = row.get("end_close_gain")
    down = row.get("down_chg")
    up = row.get("up_chg")
    valid = 0 if row.get("valid") is False else 1
    return (
        -valid,
        -(rank if rank is not None else -1e9),
        -(close_g if close_g is not None else -1.0),
        -(end_g if end_g is not None else -1.0),
        -(down if down is not None else -1e9),
        -(up if up is not None else -1e9),
        str(row.get("signal_day") or ""),
        str(row.get("code") or ""),
    )


def _signal_side(primary: str) -> str:
    if primary in SHORT_SIGNALS:
        return SIDE_SHORT
    return SIDE_LONG


def _build_hit_row(
    *,
    code: str,
    name: str,
    day: str,
    cross: dict[str, Any],
    prior: dict[str, Any],
    gain: dict[str, Any],
    extrema: dict[str, Any] | None = None,
    stats: dict[str, Any] | None = None,
) -> dict[str, Any]:
    primary = str(cross.get("primary") or "")
    return {
        "code": code,
        "name": name,
        "signal_day": day,
        "adx_signal": primary,
        "adx_signals": list(cross.get("signals") or []),
        "adx_date": str(cross.get("date") or "")[:10] or None,
        "macd_signal": primary,
        "macd_signals": list(cross.get("signals") or []),
        "gap_velocity": _num(cross.get("gap_velocity")),
        "pred_next_gap": _num(cross.get("pred_next_gap")),
        "pred_next_cross": cross.get("pred_next_cross"),
        "near_by_prediction": cross.get("near_by_prediction"),
        "near_by_relative_gap": cross.get("near_by_relative_gap"),
        "plus_di": _num(cross.get("plus_di")),
        "minus_di": _num(cross.get("minus_di")),
        "adx": _num(cross.get("adx")),
        "adx_rising": cross.get("adx_rising"),
        "strong": cross.get("strong"),
        "confirmed": cross.get("confirmed"),
        "bullish": cross.get("bullish"),
        "beg": str(prior.get("beg") or "")[:10] or None,
        "end": str(prior.get("end") or "")[:10] or None,
        "count": int(prior.get("count") or 0),
        "include_signal": prior.get("include_signal"),
        "core_beg": str(prior.get("core_beg") or "")[:10] or None,
        "core_end": str(prior.get("core_end") or "")[:10] or None,
        "trough_date": str(prior.get("trough_date") or "")[:10] or None,
        "trough_close": _num(prior.get("trough_close")),
        "down_chg": _num(prior.get("down_chg")),
        "up_chg": _num(prior.get("up_chg")),
        "down_accel": _num(prior.get("down_accel")),
        "up_accel": _num(prior.get("up_accel")),
        "up_edge": _num(prior.get("up_edge")),
        "up_mean_abs_dif": _num(prior.get("up_mean_abs_dif")),
        **flatten_prior_extrema(extrema),
        **(stats or {}),
        **_gain_fields(gain),
    }


def _index_closes_from_pack(pack: dict[str, Any] | None) -> dict[str, float]:
    out: dict[str, float] = {}
    for bar in list((pack or {}).get("items") or []):
        d = _bar_date(bar)
        if not d:
            continue
        try:
            out[d] = float(bar.get("close"))
        except (TypeError, ValueError):
            continue
    return out


def _apply_rank(
    rows: Sequence[dict[str, Any]],
    *,
    fit_rank: bool,
) -> dict[str, Any]:
    if not rows:
        return {"weights": {}, "source": "empty", "scored": 0}
    if not fit_rank:
        return apply_rank_scores(rows)

    fit = fit_weights(rows)
    if fit.get("source") == "fit":
        try:
            save_weights(fit)
        except Exception as exc:  # noqa: BLE001
            logger.warning("adx rank weights save failed: %s", exc)
    info = apply_rank_scores(rows, weights=fit.get("weights"), stats=fit.get("stats"))
    return {**info, "fit": fit}


def _scan_one_stock(
    meta: dict[str, Any],
    *,
    days: list[str],
    hist_beg: str,
    hist_end: str,
    adjust: str,
    near_ratio: float,
    period: int,
    adx_threshold: float,
    require_confirm: bool,
    signal_type: str,
    index_closes: dict[str, float] | None = None,
) -> tuple[list[dict[str, Any]], list[dict[str, Any]] | None, str | None]:
    code = normalize_code(str(meta.get("code") or ""))
    if not code:
        return [], None, "缺少代码"
    try:
        pack = _fetch_day_range(code, beg_iso=hist_beg, end_iso=hist_end, adjust=adjust)
    except Exception as exc:  # noqa: BLE001
        return [], None, str(exc)

    bars = sorted(list(pack.get("items") or []), key=_bar_date)
    if not bars:
        return [], None, None

    name = str(pack.get("name") or meta.get("name") or "")
    bar_dates = [d for d in (_bar_date(b) for b in bars) if d]
    if not bar_dates:
        return [], bars, None

    try:
        adx_pack = compute_adx(bars, bar_dates[0], bar_dates[-1], period=period)
    except ValueError:
        return [], bars, None

    adx_items = list(adx_pack.get("items") or [])
    closes_by_date: dict[str, float] = {}
    for bar in bars:
        d = _bar_date(bar)
        if not d:
            continue
        try:
            closes_by_date[d] = float(bar.get("close"))
        except (TypeError, ValueError):
            continue

    for row in adx_items:
        d = str(row.get("date") or "")[:10]
        if d in closes_by_date:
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
            logger.info("adx range qfq bars failed %s: %s", code, exc)
            qfq_failed = True
            return []
        qfq_bars = sorted(list(pack_q.get("items") or []), key=_bar_date)
        return qfq_bars

    adx_i = 0
    n_adx = len(adx_items)
    for day in days:
        while adx_i < n_adx and str(adx_items[adx_i].get("date") or "")[:10] <= day:
            adx_i += 1
        if adx_i <= 0:
            continue
        adx_prefix = adx_items[:adx_i]
        try:
            cross = classify_adx_signal(
                adx_prefix,
                near_ratio=near_ratio,
                adx_threshold=adx_threshold,
                require_confirm=require_confirm,
            )
        except Exception as exc:  # noqa: BLE001
            logger.info("adx range day classify failed %s %s: %s", code, day, exc)
            continue
        if not cross.get("matched"):
            continue
        if not signal_type_matches(cross, signal_type):
            continue

        primary = str(cross.get("primary") or "")
        signal_idx = len(adx_prefix) - 1
        try:
            prior = analyze_prior_trend(
                adx_prefix,
                signal_idx,
                signal=primary,
                index_closes=index_closes,
            )
        except Exception as exc:  # noqa: BLE001
            logger.info("adx range day prior failed %s %s: %s", code, day, exc)
            continue
        if not prior.get("found"):
            continue

        is_near = primary in (SIGNAL_LONG_NEAR, SIGNAL_SHORT_NEAR)
        side = _signal_side(primary)
        gain = forward_gains_after_signal(
            adx_items,
            signal_date=day,
            is_near=is_near,
            side=side,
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
            logger.info("adx range day extrema failed %s %s: %s", code, day, exc)
            extrema = None
        try:
            boards = board_counts_for_extrema(
                _qfq_bars(),
                extrema,
                code=code,
                name=name,
            )
        except Exception as exc:  # noqa: BLE001
            logger.info("adx range day boards failed %s %s: %s", code, day, exc)
            boards = board_counts_for_extrema(None, extrema, code=code, name=name)
        try:
            close_rank = rank_close_high_to_low(
                bars, day, n=RANGE_CLOSE_RANK_BARS
            )
        except Exception as exc:  # noqa: BLE001
            logger.info("adx range day close rank failed %s %s: %s", code, day, exc)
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
                prior=prior,
                gain=gain,
                extrema=extrema,
                stats={**boards, **close_rank},
            )
        )
    return hits, bars, None


def screen_adx_range(
    *,
    start: str,
    end: str = "",
    band: float = DEFAULT_BAND,
    index: str = DEFAULT_INDEX,
    factor: str = DEFAULT_FACTOR,
    lookback_days: int = DEFAULT_LOOKBACK_DAYS,
    adjust: str = DEFAULT_ADJUST,
    near_ratio: float = DEFAULT_NEAR_RATIO,
    period: int = DEFAULT_PERIOD,
    adx_threshold: float = DEFAULT_ADX_THRESHOLD,
    require_confirm: bool = DEFAULT_REQUIRE_CONFIRM,
    w_prior: float = DEFAULT_W_PRIOR,
    w_div: float = DEFAULT_W_DIV,
    signal_type: str = DEFAULT_SIGNAL_TYPE,
    workers: int = DEFAULT_WORKERS,
    force: bool = False,
    fit_rank: bool = False,
    on_update: Callable[[dict[str, Any]], None] | None = None,
) -> dict[str, Any]:
    """对 ``[start, end]`` 每个交易日筛 ADX 信号，并附带 DI 持有段事后涨跌。"""
    _ = force, band, factor, w_prior, w_div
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
    index_code = _norm_index_code(str(index or "").strip() or DEFAULT_INDEX) or DEFAULT_INDEX
    params = {
        "start": beg_iso,
        "end": end_iso,
        "band": float(band),
        "index": index_code,
        "factor": str(factor or DEFAULT_FACTOR).strip().lower() or DEFAULT_FACTOR,
        "lookback": int(lookback_days),
        "adjust": str(adjust or DEFAULT_ADJUST).strip().lower() or DEFAULT_ADJUST,
        "near_ratio": abs(float(near_ratio)),
        "period": int(period),
        "adx_threshold": abs(float(adx_threshold)),
        "require_confirm": bool(require_confirm),
        "w_prior": float(w_prior),
        "w_div": float(w_div),
        "signal_type": signal_type_key,
        "day_count": len(days),
        "shared_bars": True,
        "score": "prior_trend",
        "gain_until": "first_di_break",
        "up_relative": "edge_mean_abs",
        "extrema_bars": int(RANGE_EXTREMA_BARS),
        "extrema_layers": int(RANGE_EXTREMA_LAYERS),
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

    index_closes: dict[str, float] = {}
    try:
        idx_pack = fetch_index_day(index_code, beg=hist_beg, end=hist_end)
        index_closes = _index_closes_from_pack(idx_pack)
        params["index_name"] = str(idx_pack.get("name") or "")
        params["index_source"] = str(idx_pack.get("source") or "")
    except Exception as exc:  # noqa: BLE001
        logger.warning("adx range index fetch failed %s: %s", index_code, exc)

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
                "股票池/日线/ADX 共用，按日切片判 +DI/−DI 交叉；"
                "得分=前序 DI 占优核段窗的 prior_trend；"
                f"上涨腿相对指数({index_code})：up_edge / up_mean_abs_dif；"
                "rank_score=旧 prior 两因子30%+结构四因子70%；"
                f"峰谷=各信号日往前{RANGE_EXTREMA_BARS}根算三级交替峰谷；"
                "涨停/炸板=前复权日线在[谷日,峰日]内的次数；"
                f"收盘排名=信号日收盘在截至当日最近{RANGE_CLOSE_RANK_BARS}根中从高到低的名次；"
                "涨跌基准=信号日收盘，截止=DI 持有段后首次反向（无则最新日）；"
                "即将交叉未真正成立则标无效"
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
                period=params["period"],
                adx_threshold=params["adx_threshold"],
                require_confirm=params["require_confirm"],
                signal_type=params["signal_type"],
                index_closes=index_closes or None,
            ): meta
            for meta in stocks
        }
        for fut in as_completed(futs):
            hits, _bars, err = fut.result()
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

    rank_info = _apply_rank(flat, fit_rank=fit_rank)
    params["rank"] = "ic_weight"
    params["rank_weights"] = rank_info.get("weights")
    params["rank_source"] = rank_info.get("source")
    if isinstance(rank_info.get("fit"), dict):
        fit = rank_info["fit"]
        params["rank_fit"] = {
            "source": fit.get("source"),
            "rows": fit.get("rows"),
            "days": fit.get("days"),
        }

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


__all__ = ["screen_adx_range", "trade_dates_in_range"]
