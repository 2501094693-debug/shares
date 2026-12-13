"""单股：均线减速贴线筛 → 最大稳定区间 → 收盘/最低前低分 + 股指反向日 → 综合分。"""

from __future__ import annotations

from datetime import datetime, timedelta
from typing import Any, Sequence

from core.codes import normalize_code

from analysis.average_line.config import (
    DEFAULT_ACCEL_EPS,
    DEFAULT_ADJUST,
    DEFAULT_BAND,
    DEFAULT_FACTOR,
    DEFAULT_INDEX,
    DEFAULT_LOOKBACK_DAYS,
    DEFAULT_NEAR_RATIO,
    DEFAULT_PERIODS,
    DEFAULT_REQUIRE_ACCEL_RISING,
    DEFAULT_SLOPE_PERIOD,
    DEFAULT_W_DIV,
    DEFAULT_W_PRIOR,
)
from analysis.average_line.score import composite_score
from analysis.average_line.signals import classify_ma_decel_touch
from company.analysis.line.evaluate.core import (
    LOW_FACTOR_CHOICES,
    TEST_FACTOR_CHOICES,
    find_max_range,
    lowest_day,
    score_low_point,
    slim_window,
)
from company.analysis.line.evaluate.service import (
    DEFAULT_LAYERS,
    DEFAULT_SMOOTH_WINDOW,
    EXTREMA_LOOKBACK_BARS,
    EXTREMA_LOOKBACK_DAYS,
    MAX_LOOKBACK_DAYS,
    PROBE_LOOKBACK_DAYS,
    _ensure_extrema_history,
    _extrema_bars,
    _safe_divergence,
)
from company.analysis.line.indicator.trend.average_line.core import (
    compute_ma_alignment,
)
from company.analysis.line.indicator.volatility.undulate.service import (
    _bar_date,
    _fetch_day_range,
    _iso,
    _today_iso,
)
from company.analysis.line.indicator.volatility.undulate.volatility import (
    _norm_index_code,
)


def _match_score(scored: dict[str, Any] | None) -> float | None:
    if not scored:
        return None
    match = scored.get("target")
    if not isinstance(match, dict):
        match = scored.get("match")
    if not isinstance(match, dict):
        return None
    try:
        n = float(match.get("score"))
    except (TypeError, ValueError):
        return None
    return n if n == n else None


def _score_series(
    extrema_bars: list[dict[str, Any]],
    window: dict[str, Any],
    *,
    series: str,
    layers: int,
    smooth_window: int,
) -> tuple[dict[str, Any] | None, dict[str, Any] | None]:
    """稳定区间内取 series 最低日并打分；返回 (low_point, score_block)。"""
    if series not in LOW_FACTOR_CHOICES:
        return None, None
    low = lowest_day(window, factor=series)
    if low is None or not extrema_bars:
        return low, None
    scored = score_low_point(
        extrema_bars,
        low["date"],
        series=series,
        layers=layers,
        smooth_window=smooth_window,
        low_price=low.get("price"),
    )
    analysis = scored.get("analysis") or {}
    block = {
        "series": scored.get("series"),
        "target": scored.get("match"),
        "layers": int(layers),
        "extrema_count": analysis.get("extrema_count"),
        "trough_count": analysis.get("trough_count"),
    }
    return low, block


def _bars_on_or_before(bars: Sequence[dict[str, Any]], end_iso: str) -> list[dict[str, Any]]:
    end_key = _iso(end_iso)
    out = [b for b in bars if (d := _bar_date(b)) and d <= end_key]
    out.sort(key=_bar_date)
    return out


def _ma_periods(slope_period: int) -> tuple[int, ...]:
    period = int(slope_period)
    base = list(DEFAULT_PERIODS)
    if period not in base:
        base.append(period)
        base.sort()
    return tuple(base)


def analyze_ma_stable_on_bars(
    code: str,
    bars: Sequence[dict[str, Any]],
    *,
    end: str,
    name: str = "",
    source: str = "",
    factor: str = DEFAULT_FACTOR,
    band: float = DEFAULT_BAND,
    index: str = DEFAULT_INDEX,
    adjust: str = DEFAULT_ADJUST,
    near_ratio: float = DEFAULT_NEAR_RATIO,
    slope_period: int = DEFAULT_SLOPE_PERIOD,
    accel_eps: float = DEFAULT_ACCEL_EPS,
    require_accel_rising: bool = DEFAULT_REQUIRE_ACCEL_RISING,
    w_prior: float = DEFAULT_W_PRIOR,
    w_div: float = DEFAULT_W_DIV,
    layers: int = DEFAULT_LAYERS,
    smooth_window: int = DEFAULT_SMOOTH_WINDOW,
    index_hist: dict[str, Any] | None = None,
    ma_items: Sequence[dict[str, Any]] | None = None,
    allow_fetch_more: bool = False,
) -> dict[str, Any]:
    """在已有日线上，以 ``end`` 为截止日做减速贴线信号 + 稳定区间综合分。"""
    norm = normalize_code(code) or str(code or "").strip()
    if not norm:
        raise ValueError("无效股票代码")
    if factor not in TEST_FACTOR_CHOICES:
        raise ValueError(f"不支持的波动口径 {factor!r}，可选 {TEST_FACTOR_CHOICES}")

    end_iso = _iso(end)
    band_abs = abs(float(band))
    index_code = str(index or DEFAULT_INDEX).strip() or DEFAULT_INDEX
    adj = str(adjust or DEFAULT_ADJUST).strip().lower() or DEFAULT_ADJUST
    period_i = int(slope_period)
    periods = _ma_periods(period_i)
    eps = abs(float(accel_eps))
    theta = abs(float(near_ratio))

    day_bars = _bars_on_or_before(list(bars), end_iso)
    meta = {
        "code": norm,
        "name": str(name or ""),
        "source": str(source or ""),
        "adjust": adj,
        "factor": factor,
        "band": band_abs,
        "index": index_code,
        "near_ratio": theta,
        "slope_period": period_i,
        "accel_eps": eps,
        "require_accel_rising": bool(require_accel_rising),
        "layers": int(layers),
        "smooth": int(smooth_window),
    }
    if not day_bars:
        return {
            **meta,
            "found": False,
            "reason": "no_bars",
            "message": "无日线数据",
            "ma": None,
        }

    if ma_items is not None:
        ma_prefix = [
            m for m in ma_items if str(m.get("date") or "")[:10] <= end_iso
        ]
        cross = classify_ma_decel_touch(
            ma_prefix,
            slope_period=period_i,
            accel_eps=eps,
            near_ratio=theta,
            require_accel_rising=require_accel_rising,
        )
        latest = ma_prefix[-1] if ma_prefix else None
        ma_block = {
            "beg": str(ma_prefix[0].get("date") or "")[:10] if ma_prefix else None,
            "end": str(ma_prefix[-1].get("date") or "")[:10] if ma_prefix else None,
            "periods": list(periods),
            "slope_period": period_i,
            "accel_eps": eps,
            "near_ratio": theta,
            "latest": latest,
            "cross": cross,
        }
    else:
        bar_dates = [d for d in (_bar_date(b) for b in day_bars) if d]
        ma_beg = bar_dates[0] if bar_dates else end_iso
        try:
            ma_pack = compute_ma_alignment(
                day_bars,
                ma_beg,
                end_iso,
                periods=periods,
            )
        except ValueError as exc:
            return {
                **meta,
                "found": False,
                "reason": "ma_fail",
                "message": str(exc),
                "ma": None,
            }
        ma_prefix = list(ma_pack.get("items") or [])
        cross = classify_ma_decel_touch(
            ma_prefix,
            slope_period=period_i,
            accel_eps=eps,
            near_ratio=theta,
            require_accel_rising=require_accel_rising,
        )
        ma_block = {
            "beg": ma_pack.get("beg"),
            "end": ma_pack.get("end"),
            "periods": ma_pack.get("periods"),
            "slope_period": period_i,
            "accel_eps": eps,
            "near_ratio": theta,
            "latest": ma_pack.get("latest"),
            "cross": cross,
        }

    if not cross.get("matched"):
        return {
            **meta,
            "found": False,
            "reason": "no_ma_signal",
            "message": "未命中减速贴线或即将减速贴线",
            "ma": ma_block,
        }

    hist = {"name": meta["name"], "source": meta["source"]}
    work_bars = day_bars
    result = find_max_range(work_bars, end=end_iso, factor=factor, band=band_abs)
    if allow_fetch_more and result.get("reached_start"):
        search_lb = max(60, int(DEFAULT_LOOKBACK_DAYS))
        probe_lb = min(search_lb, int(PROBE_LOOKBACK_DAYS))
        max_lb = max(search_lb, MAX_LOOKBACK_DAYS)
        need_lb = max(
            search_lb,
            int(EXTREMA_LOOKBACK_DAYS),
            min(max_lb, max(probe_lb * 2, search_lb)),
        )
        while True:
            beg_lb = (
                datetime.strptime(end_iso, "%Y-%m-%d") - timedelta(days=int(need_lb))
            ).strftime("%Y-%m-%d")
            pack = _fetch_day_range(norm, beg_iso=beg_lb, end_iso=end_iso, adjust=adj)
            work_bars = list(pack.get("items") or [])
            if not work_bars:
                break
            hist = pack
            meta["name"] = str(pack.get("name") or meta["name"])
            meta["source"] = str(pack.get("source") or meta["source"])
            result = find_max_range(work_bars, end=end_iso, factor=factor, band=band_abs)
            if not result.get("found"):
                break
            if result.get("reached_start") and need_lb < max_lb:
                need_lb = min(max_lb, max(need_lb * 2, need_lb + 1))
                continue
            break

    if not result.get("found"):
        return {
            **meta,
            "found": False,
            "reason": "no_stable_range",
            "message": (
                f"最新交易日单日窗口已超出 ±{band_abs * 100:.2f}% 波动带，"
                "未找到满足条件的区间"
            ),
            "ma": ma_block,
            "first_fail": slim_window(result.get("first_fail")),
        }

    window = result["window"]
    beg_iso = window["beg"]
    used_end = window["end"]

    if allow_fetch_more:
        work_bars, hist = _ensure_extrema_history(
            norm, work_bars, hist, end_iso=used_end, adjust=adj
        )
        meta["name"] = str(hist.get("name") or meta["name"])
        meta["source"] = str(hist.get("source") or meta["source"])

    extrema_bars = _extrema_bars(work_bars, end=used_end)

    low_close, score_close_block = _score_series(
        extrema_bars,
        window,
        series="close",
        layers=layers,
        smooth_window=smooth_window,
    )
    low_low, score_low_block = _score_series(
        extrema_bars,
        window,
        series="low",
        layers=layers,
        smooth_window=smooth_window,
    )

    resolved_index = (
        index_hist
        if isinstance(index_hist, dict) and index_hist.get("items") is not None
        else None
    )
    if resolved_index is None and allow_fetch_more:
        try:
            from company.analysis.line.indicator.volatility.undulate.volatility import (
                _fetch_index_day_range,
            )

            resolved_index = _fetch_index_day_range(
                _norm_index_code(index_code) or index_code,
                beg_iso=beg_iso,
                end_iso=used_end,
            )
        except Exception:  # noqa: BLE001
            resolved_index = None

    div_factor = factor if factor in ("open", "high", "low", "close") else "close"
    divergence = _safe_divergence(
        norm,
        index_code,
        beg=beg_iso,
        end=used_end,
        factor=div_factor,
        stock_bars=work_bars,
        stock_name=str(meta.get("name") or ""),
        stock_source=str(meta.get("source") or ""),
        index_hist=resolved_index,
    )

    s_close = _match_score(score_close_block)
    s_low = _match_score(score_low_block)
    rev = divergence.get("reverse_count")
    try:
        rev_i = int(rev) if rev is not None else None
    except (TypeError, ValueError):
        rev_i = None
    range_days = int(window.get("count") or 0)
    scored = composite_score(
        score_close=s_close,
        score_low=s_low,
        reverse_count=rev_i,
        range_days=range_days,
        w_prior=w_prior,
        w_div=w_div,
    )

    return {
        **meta,
        "found": True,
        "reason": "ok",
        "ma": ma_block,
        "range": {
            "beg": beg_iso,
            "end": used_end,
            "count": range_days,
            "base": window.get("base"),
            "range": window.get("range"),
        },
        "tested": result.get("tested"),
        "reached_start": result.get("reached_start"),
        "first_fail": slim_window(result.get("first_fail")),
        "low_point_close": low_close,
        "low_point_low": low_low,
        "score_close": score_close_block,
        "score_low": score_low_block,
        "divergence": divergence,
        "score": scored,
        "extrema_lookback_bars": int(EXTREMA_LOOKBACK_BARS),
    }


def analyze_ma_stable(
    code: str,
    *,
    end: str = "",
    factor: str = DEFAULT_FACTOR,
    band: float = DEFAULT_BAND,
    index: str = DEFAULT_INDEX,
    lookback_days: int = DEFAULT_LOOKBACK_DAYS,
    adjust: str = DEFAULT_ADJUST,
    near_ratio: float = DEFAULT_NEAR_RATIO,
    slope_period: int = DEFAULT_SLOPE_PERIOD,
    accel_eps: float = DEFAULT_ACCEL_EPS,
    require_accel_rising: bool = DEFAULT_REQUIRE_ACCEL_RISING,
    w_prior: float = DEFAULT_W_PRIOR,
    w_div: float = DEFAULT_W_DIV,
    layers: int = DEFAULT_LAYERS,
    smooth_window: int = DEFAULT_SMOOTH_WINDOW,
    index_hist: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """主入口：拉日线后做减速贴线筛 → 最大 ±band 区间 → 综合分。"""
    norm = normalize_code(code)
    if not norm:
        raise ValueError("无效股票代码")
    if factor not in TEST_FACTOR_CHOICES:
        raise ValueError(f"不支持的波动口径 {factor!r}，可选 {TEST_FACTOR_CHOICES}")

    end_iso = _iso(end) if end else _today_iso()
    adj = str(adjust or DEFAULT_ADJUST).strip().lower() or DEFAULT_ADJUST
    search_lb = max(60, int(lookback_days))
    warmup = max(int(slope_period) * 4 + 40, 120)
    probe_lb = max(min(search_lb, int(PROBE_LOOKBACK_DAYS)), warmup)

    beg_lb = (
        datetime.strptime(end_iso, "%Y-%m-%d") - timedelta(days=int(probe_lb))
    ).strftime("%Y-%m-%d")
    hist = _fetch_day_range(norm, beg_iso=beg_lb, end_iso=end_iso, adjust=adj)
    bars = list(hist.get("items") or [])
    if not bars:
        raise ValueError("无日线数据")

    return analyze_ma_stable_on_bars(
        norm,
        bars,
        end=end_iso,
        name=str(hist.get("name") or ""),
        source=str(hist.get("source") or ""),
        factor=factor,
        band=band,
        index=index,
        adjust=adj,
        near_ratio=near_ratio,
        slope_period=slope_period,
        accel_eps=accel_eps,
        require_accel_rising=require_accel_rising,
        w_prior=w_prior,
        w_div=w_div,
        layers=layers,
        smooth_window=smooth_window,
        index_hist=index_hist,
        allow_fetch_more=True,
    )


__all__ = ["analyze_ma_stable", "analyze_ma_stable_on_bars"]
