"""单股：日线峰谷贴近判定（单日 / 区间）。

规则：
- 极值序列：``compute_alternating_extrema``（默认 close / layers=3）
- 贴谷：判定日 close 或 low 相对任一谷 ``|ref−谷价|/谷价 ≤ threshold``
- 贴峰：判定日 close 或 high 相对任一峰同上
- 极值日可等于判定日
- 区间：对 ``[start, end]`` 每个交易日各自用截止该日的 lookback 窗判定
"""

from __future__ import annotations

from datetime import datetime, timedelta
from typing import Any

from analysis.bars import normalize_date, parse_bars
from analysis.lowest.config import (
    ALLOWED_ADJUSTS,
    ALLOWED_SIDES,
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
    LOOKBACK_CALENDAR_DAYS,
    MAX_THRESHOLD,
    MIN_THRESHOLD,
    SIDE_ALL,
    SIDE_PEAK,
    SIDE_TROUGH,
)
from analysis.lowest.gate import (
    evaluate_gate,
    normalize_min_prior_sessions,
)
from company.line.fetcher import fetch_kline
from company.analysis.line.indicator.normal.local_extrema.service import (
    compute_alternating_extrema,
)
from core.codes import normalize_code
from core.fmt import to_float


def _iso(value: str) -> str:
    digits = "".join(ch for ch in str(value or "") if ch.isdigit())
    if len(digits) < 8:
        raise ValueError(f"日期须为 YYYYMMDD 或 YYYY-MM-DD，收到 {value!r}")
    return f"{digits[:4]}-{digits[4:6]}-{digits[6:8]}"


def _ymd(value: str) -> str:
    return _iso(value).replace("-", "")


def _today_iso() -> str:
    return datetime.now().strftime("%Y-%m-%d")


def normalize_threshold(value: float | None = None) -> float:
    thr = DEFAULT_THRESHOLD if value is None else float(value)
    if thr < MIN_THRESHOLD or thr > MAX_THRESHOLD:
        raise ValueError(
            f"threshold 须在 [{MIN_THRESHOLD}, {MAX_THRESHOLD}]，收到 {value!r}"
        )
    return thr


def normalize_side(value: str | None = None) -> str:
    key = str(value or DEFAULT_SIDE).strip().lower() or DEFAULT_SIDE
    if key not in ALLOWED_SIDES:
        raise ValueError(f"side 须为 {ALLOWED_SIDES} 之一，收到 {value!r}")
    return key


def normalize_adjust(value: str | None = None) -> str:
    key = str(value or DEFAULT_ADJUST).strip().lower() or DEFAULT_ADJUST
    if key not in ALLOWED_ADJUSTS:
        raise ValueError(f"adjust 须为 {ALLOWED_ADJUSTS} 之一，收到 {value!r}")
    return key


def _bar_ohlc(bar: dict[str, Any]) -> dict[str, float | None]:
    return {
        "open": to_float(bar.get("open")),
        "high": to_float(bar.get("high")),
        "low": to_float(bar.get("low")),
        "close": to_float(bar.get("close")),
    }


def _opt_float(value: Any) -> float | None:
    if value is None or value == "":
        return None
    try:
        n = float(value)
    except (TypeError, ValueError):
        return None
    return n if n == n else None


def _match_payload(
    point: dict[str, Any],
    *,
    ref: str,
    ref_price: float,
    dist_rel: float,
) -> dict[str, Any]:
    score = _opt_float(point.get("score"))
    try:
        span = int(point.get("span_days")) if point.get("span_days") is not None else None
    except (TypeError, ValueError):
        span = None
    left_gap = _opt_float(point.get("left_gap"))
    right_gap = _opt_float(point.get("right_gap"))
    gap_mean = _opt_float(point.get("gap_mean"))
    gap_max = _opt_float(point.get("gap_max"))
    score_gap = _opt_float(point.get("score_gap"))
    return {
        "type": str(point.get("type") or ""),
        "date": str(point.get("date") or "")[:10],
        "price": float(point.get("price")),
        "ref": ref,
        "ref_price": float(ref_price),
        "dist_rel": round(float(dist_rel), 6),
        "span_days": span,
        "score": None if score is None else round(score, 2),
        "left_span": point.get("left_span"),
        "right_span": point.get("right_span"),
        "left_gap": None if left_gap is None else round(left_gap, 6),
        "right_gap": None if right_gap is None else round(right_gap, 6),
        "gap_mean": None if gap_mean is None else round(gap_mean, 6),
        "gap_max": None if gap_max is None else round(gap_max, 6),
        "score_gap": None if score_gap is None else round(score_gap, 4),
        "left_date": (str(point.get("left_date") or "")[:10] or None),
        "right_date": (str(point.get("right_date") or "")[:10] or None),
    }


def best_near_extrema(
    points: list[dict[str, Any]],
    refs: list[tuple[str, float | None]],
    *,
    threshold: float,
) -> dict[str, Any] | None:
    """在峰或谷列表中，找相对价距 ≤ 阈值的最近匹配。"""
    thr = float(threshold)
    best: dict[str, Any] | None = None
    best_key: tuple[float, str] | None = None
    for point in points:
        try:
            price = float(point.get("price"))
        except (TypeError, ValueError):
            continue
        if not (price > 0):
            continue
        day = str(point.get("date") or "")[:10]
        for ref_name, ref_price in refs:
            if ref_price is None:
                continue
            try:
                rp = float(ref_price)
            except (TypeError, ValueError):
                continue
            if not (rp > 0):
                continue
            dist_rel = abs(rp - price) / price
            if dist_rel > thr:
                continue
            key = (dist_rel, day)
            if best_key is None or key[0] < best_key[0] or (
                key[0] == best_key[0] and key[1] > best_key[1]
            ):
                best_key = key
                best = _match_payload(
                    point, ref=str(ref_name), ref_price=rp, dist_rel=dist_rel
                )
    return best


def _pick_primary(
    trough: dict[str, Any] | None,
    peak: dict[str, Any] | None,
) -> tuple[str, dict[str, Any]]:
    """双命中时主侧取 dist_rel 更小；同距贴谷优先。"""
    if trough is None and peak is None:
        raise ValueError("无命中")
    if trough is None:
        return SIDE_PEAK, peak  # type: ignore[return-value]
    if peak is None:
        return SIDE_TROUGH, trough
    td = float(trough.get("dist_rel") or 0)
    pd = float(peak.get("dist_rel") or 0)
    if td < pd:
        return "both", trough
    if pd < td:
        return "both", peak
    return "both", trough


def _ordered_bars(bars: list[dict[str, Any]]) -> list[dict[str, Any]]:
    return sorted(
        bars or [],
        key=lambda b: normalize_date(b.get("date") or b.get("time")),
    )


def _find_asof_index(ordered: list[dict[str, Any]], asof: str) -> int:
    """返回 ``date <= asof`` 的最后一根下标；找不到则 -1。"""
    key = normalize_date(asof)
    if not key:
        return -1
    idx = -1
    for i, bar in enumerate(ordered):
        day = normalize_date(bar.get("date") or bar.get("time"))
        if day <= key:
            idx = i
        else:
            break
    return idx


def _empty_miss(
    *,
    code: str,
    name: str,
    day: str,
    ohlc: dict[str, float | None],
    side_key: str,
    thr: float,
    layers_n: int,
    smooth_n: int,
    series_key: str,
    n_bars: int,
    bars_used: int,
    gate: dict[str, Any],
    min_prior_sessions: int,
    use_gate: bool,
) -> dict[str, Any]:
    return {
        "code": str(code or "").strip(),
        "name": str(name or "").strip(),
        "date": day,
        "open": ohlc.get("open"),
        "high": ohlc.get("high"),
        "low": ohlc.get("low"),
        "close": ohlc.get("close"),
        "hit": False,
        "side": None,
        "match_type": None,
        "ref": None,
        "ref_price": None,
        "extrema_date": None,
        "extrema_price": None,
        "extrema_type": None,
        "dist_rel": None,
        "span_days": None,
        "score": None,
        "left_gap": None,
        "right_gap": None,
        "gap_mean": None,
        "gap_max": None,
        "score_gap": None,
        "left_date": None,
        "right_date": None,
        "trough": None,
        "peak": None,
        "extrema_count": 0,
        "peak_count": 0,
        "trough_count": 0,
        "bars_used": bars_used,
        "gate": gate,
        "params": {
            "threshold": thr,
            "layers": layers_n,
            "smooth": smooth_n,
            "series": series_key,
            "lookback_bars": n_bars,
            "side": side_key,
            "use_gate": bool(use_gate),
            "min_prior_sessions": min_prior_sessions,
            "gate_series": DEFAULT_GATE_SERIES,
        },
    }


def analyze_near_extrema_on_bars(
    bars: list[dict[str, Any]],
    *,
    asof: str = "",
    threshold: float = DEFAULT_THRESHOLD,
    layers: int = DEFAULT_LAYERS,
    smooth: int = DEFAULT_SMOOTH,
    series: str = DEFAULT_SERIES,
    lookback_bars: int = DEFAULT_LOOKBACK_BARS,
    side: str = DEFAULT_SIDE,
    code: str = "",
    name: str = "",
    use_gate: bool = DEFAULT_USE_GATE,
    min_prior_sessions: int = DEFAULT_MIN_PRIOR_SESSIONS,
    gate_series: str = DEFAULT_GATE_SERIES,
) -> dict[str, Any]:
    """纯函数：在已有日线上判定某一交易日是否贴近峰/谷。

    ``asof`` 空则用序列最后一根；非空则截到 ``date ≤ asof`` 的最后一根。
    默认先过门控（前低/前高真实间隔 ≥ ``min_prior_sessions``）才计算三级峰谷。
    """
    thr = normalize_threshold(threshold)
    side_key = normalize_side(side)
    n_bars = max(1, int(lookback_bars))
    layers_n = max(1, int(layers))
    smooth_n = max(1, int(smooth))
    series_key = str(series or DEFAULT_SERIES).strip().lower() or DEFAULT_SERIES
    min_sess = normalize_min_prior_sessions(min_prior_sessions)
    gate_ser = (
        str(gate_series or DEFAULT_GATE_SERIES).strip().lower() or DEFAULT_GATE_SERIES
    )

    ordered = _ordered_bars(bars)
    if str(asof or "").strip():
        idx = _find_asof_index(ordered, asof)
        if idx < 0:
            raise ValueError(f"日线中无 ≤ {normalize_date(asof)} 的交易日")
        ordered = ordered[: idx + 1]

    if len(ordered) < 3:
        raise ValueError(f"日线不足（{len(ordered)}），至少需要 3 根")

    latest = ordered[-1]
    day = normalize_date(latest.get("date") or latest.get("time"))
    ohlc = _bar_ohlc(latest)
    close = ohlc["close"]
    high = ohlc["high"]
    low = ohlc["low"]
    if close is None or not (float(close) > 0):
        raise ValueError(f"{day} 收盘价无效")

    # 门控：截止日全量序列回溯真实前低/前高间隔
    gate = evaluate_gate(
        ordered,
        side=side_key,
        min_prior_sessions=min_sess,
        series=gate_ser,
        use_gate=use_gate,
    )
    if not gate.get("compute_extrema"):
        return _empty_miss(
            code=code,
            name=name,
            day=day,
            ohlc=ohlc,
            side_key=side_key,
            thr=thr,
            layers_n=layers_n,
            smooth_n=smooth_n,
            series_key=series_key,
            n_bars=n_bars,
            bars_used=min(len(ordered), n_bars),
            gate=gate,
            min_prior_sessions=min_sess,
            use_gate=use_gate,
        )

    window = ordered[-n_bars:] if len(ordered) > n_bars else list(ordered)
    pack = compute_alternating_extrema(
        window,
        layers=layers_n,
        series=series_key,
        smooth_window=smooth_n,
    )
    troughs = list(pack.get("trough_scores") or [])
    peaks = list(pack.get("peak_scores") or [])
    if not troughs and not peaks:
        for pt in pack.get("extrema") or []:
            if pt.get("type") == "trough":
                troughs.append(pt)
            elif pt.get("type") == "peak":
                peaks.append(pt)

    trough_hit = None
    peak_hit = None
    if gate.get("allow_trough"):
        trough_hit = best_near_extrema(
            troughs,
            [("close", close), ("low", low)],
            threshold=thr,
        )
    if gate.get("allow_peak"):
        peak_hit = best_near_extrema(
            peaks,
            [("close", close), ("high", high)],
            threshold=thr,
        )

    hit = trough_hit is not None or peak_hit is not None
    out: dict[str, Any] = {
        "code": str(code or "").strip(),
        "name": str(name or "").strip(),
        "date": day,
        "open": ohlc["open"],
        "high": high,
        "low": low,
        "close": close,
        "hit": hit,
        "side": None,
        "match_type": None,
        "ref": None,
        "ref_price": None,
        "extrema_date": None,
        "extrema_price": None,
        "extrema_type": None,
        "dist_rel": None,
        "span_days": None,
        "score": None,
        "left_gap": None,
        "right_gap": None,
        "gap_mean": None,
        "gap_max": None,
        "score_gap": None,
        "left_date": None,
        "right_date": None,
        "trough": trough_hit,
        "peak": peak_hit,
        "extrema_count": int(pack.get("extrema_count") or 0),
        "peak_count": int(pack.get("peak_count") or 0),
        "trough_count": int(pack.get("trough_count") or 0),
        "bars_used": len(window),
        "gate": gate,
        "params": {
            "threshold": thr,
            "layers": layers_n,
            "smooth": smooth_n,
            "series": series_key,
            "lookback_bars": n_bars,
            "side": side_key,
            "use_gate": bool(use_gate),
            "min_prior_sessions": min_sess,
            "gate_series": gate_ser,
        },
    }
    if not hit:
        return out

    side_label, primary = _pick_primary(trough_hit, peak_hit)
    out["side"] = side_label
    out["match_type"] = str(primary.get("type") or "")
    out["ref"] = primary.get("ref")
    out["ref_price"] = primary.get("ref_price")
    out["extrema_date"] = primary.get("date")
    out["extrema_price"] = primary.get("price")
    out["extrema_type"] = primary.get("type")
    out["dist_rel"] = primary.get("dist_rel")
    out["span_days"] = primary.get("span_days")
    out["score"] = primary.get("score")
    out["left_gap"] = primary.get("left_gap")
    out["right_gap"] = primary.get("right_gap")
    out["gap_mean"] = primary.get("gap_mean")
    out["gap_max"] = primary.get("gap_max")
    out["score_gap"] = primary.get("score_gap")
    out["left_date"] = primary.get("left_date")
    out["right_date"] = primary.get("right_date")
    return out


def analyze_near_extrema_range_on_bars(
    bars: list[dict[str, Any]],
    start: str,
    end: str = "",
    *,
    threshold: float = DEFAULT_THRESHOLD,
    layers: int = DEFAULT_LAYERS,
    smooth: int = DEFAULT_SMOOTH,
    series: str = DEFAULT_SERIES,
    lookback_bars: int = DEFAULT_LOOKBACK_BARS,
    side: str = DEFAULT_SIDE,
    code: str = "",
    name: str = "",
    use_gate: bool = DEFAULT_USE_GATE,
    min_prior_sessions: int = DEFAULT_MIN_PRIOR_SESSIONS,
    gate_series: str = DEFAULT_GATE_SERIES,
) -> dict[str, Any]:
    """纯函数：对 ``[start, end]`` 内每个交易日做贴近判定，只返回命中日。"""
    start_iso = _iso(start)
    end_iso = _iso(end) if str(end or "").strip() else ""
    ordered = _ordered_bars(bars)
    if not ordered:
        return {
            "code": str(code or "").strip(),
            "name": str(name or "").strip(),
            "start": start_iso,
            "end": end_iso,
            "day_count": 0,
            "hit_count": 0,
            "hits": [],
        }

    if not end_iso:
        end_iso = normalize_date(ordered[-1].get("date") or ordered[-1].get("time"))
    if start_iso > end_iso:
        raise ValueError(f"起始日不能晚于结束日: {start_iso} > {end_iso}")

    hits: list[dict[str, Any]] = []
    day_count = 0
    gate_pass_days = 0
    for i, bar in enumerate(ordered):
        day = normalize_date(bar.get("date") or bar.get("time"))
        if day < start_iso or day > end_iso:
            continue
        day_count += 1
        prefix = ordered[: i + 1]
        try:
            row = analyze_near_extrema_on_bars(
                prefix,
                threshold=threshold,
                layers=layers,
                smooth=smooth,
                series=series,
                lookback_bars=lookback_bars,
                side=side,
                code=code,
                name=name,
                use_gate=use_gate,
                min_prior_sessions=min_prior_sessions,
                gate_series=gate_series,
            )
        except ValueError:
            continue
        if (row.get("gate") or {}).get("passed"):
            gate_pass_days += 1
        if row.get("hit"):
            hits.append(row)

    return {
        "code": str(code or "").strip(),
        "name": str(name or "").strip(),
        "start": start_iso,
        "end": end_iso,
        "day_count": day_count,
        "gate_pass_days": gate_pass_days,
        "hit_count": len(hits),
        "hits": hits,
        "params": {
            "threshold": normalize_threshold(threshold),
            "layers": max(1, int(layers)),
            "smooth": max(1, int(smooth)),
            "series": str(series or DEFAULT_SERIES).strip().lower() or DEFAULT_SERIES,
            "lookback_bars": max(1, int(lookback_bars)),
            "side": normalize_side(side),
            "use_gate": bool(use_gate),
            "min_prior_sessions": normalize_min_prior_sessions(min_prior_sessions),
            "gate_series": (
                str(gate_series or DEFAULT_GATE_SERIES).strip().lower()
                or DEFAULT_GATE_SERIES
            ),
        },
    }


def _fetch_bars(
    code: str,
    *,
    adjust: str,
    lookback_bars: int,
    start: str = "",
    end: str = "",
) -> list[dict[str, Any]]:
    end_iso = _iso(end) if str(end or "").strip() else _today_iso()
    start_iso = _iso(start) if str(start or "").strip() else end_iso
    pad_days = max(
        int(LOOKBACK_CALENDAR_DAYS),
        int(lookback_bars * 365 / 252) + 60,
    )
    # 从区间起点再往前垫 lookback，保证首日也有满窗
    anchor = min(start_iso, end_iso)
    beg = (
        datetime.strptime(anchor, "%Y-%m-%d") - timedelta(days=pad_days)
    ).strftime("%Y%m%d")
    pack = fetch_kline(
        code,
        period="day",
        adjust=adjust,
        beg=beg,
        end=_ymd(end_iso),
        limit=10000,
    )
    bars = parse_bars((pack or {}).get("items") or [])
    bars = [b for b in bars if str(b.get("date") or "")[:10] <= end_iso]
    return bars


def analyze_near_extrema(
    code: str,
    *,
    threshold: float = DEFAULT_THRESHOLD,
    layers: int = DEFAULT_LAYERS,
    smooth: int = DEFAULT_SMOOTH,
    series: str = DEFAULT_SERIES,
    lookback_bars: int = DEFAULT_LOOKBACK_BARS,
    side: str = DEFAULT_SIDE,
    adjust: str = DEFAULT_ADJUST,
    end: str = "",
    asof: str = "",
    name: str = "",
    use_gate: bool = DEFAULT_USE_GATE,
    min_prior_sessions: int = DEFAULT_MIN_PRIOR_SESSIONS,
    gate_series: str = DEFAULT_GATE_SERIES,
) -> dict[str, Any]:
    """单日主入口：拉日线后判定贴谷 / 贴峰（默认最新日，或 ``asof``/``end``）。"""
    bare = normalize_code(code)
    adj = normalize_adjust(adjust)
    n_bars = max(1, int(lookback_bars))
    asof_key = str(asof or end or "").strip()
    bars = _fetch_bars(
        bare,
        adjust=adj,
        lookback_bars=n_bars,
        start=asof_key,
        end=asof_key,
    )
    out = analyze_near_extrema_on_bars(
        bars,
        asof=asof_key,
        threshold=threshold,
        layers=layers,
        smooth=smooth,
        series=series,
        lookback_bars=n_bars,
        side=side,
        code=bare,
        name=name,
        use_gate=use_gate,
        min_prior_sessions=min_prior_sessions,
        gate_series=gate_series,
    )
    out["params"] = {
        **(out.get("params") or {}),
        "adjust": adj,
        "end": _iso(asof_key) if asof_key else "",
    }
    return out


def analyze_near_extrema_range(
    code: str,
    start: str,
    end: str = "",
    *,
    threshold: float = DEFAULT_THRESHOLD,
    layers: int = DEFAULT_LAYERS,
    smooth: int = DEFAULT_SMOOTH,
    series: str = DEFAULT_SERIES,
    lookback_bars: int = DEFAULT_LOOKBACK_BARS,
    side: str = DEFAULT_SIDE,
    adjust: str = DEFAULT_ADJUST,
    name: str = "",
    use_gate: bool = DEFAULT_USE_GATE,
    min_prior_sessions: int = DEFAULT_MIN_PRIOR_SESSIONS,
    gate_series: str = DEFAULT_GATE_SERIES,
) -> dict[str, Any]:
    """区间主入口：``[start, end]`` 逐日贴近判定。"""
    bare = normalize_code(code)
    adj = normalize_adjust(adjust)
    n_bars = max(1, int(lookback_bars))
    start_iso = _iso(start)
    end_iso = _iso(end) if str(end or "").strip() else ""
    bars = _fetch_bars(
        bare,
        adjust=adj,
        lookback_bars=n_bars,
        start=start_iso,
        end=end_iso or _today_iso(),
    )
    out = analyze_near_extrema_range_on_bars(
        bars,
        start_iso,
        end_iso,
        threshold=threshold,
        layers=layers,
        smooth=smooth,
        series=series,
        lookback_bars=n_bars,
        side=side,
        code=bare,
        name=name,
        use_gate=use_gate,
        min_prior_sessions=min_prior_sessions,
        gate_series=gate_series,
    )
    out["params"] = {
        **(out.get("params") or {}),
        "adjust": adj,
    }
    return out


__all__ = [
    "analyze_near_extrema",
    "analyze_near_extrema_on_bars",
    "analyze_near_extrema_range",
    "analyze_near_extrema_range_on_bars",
    "best_near_extrema",
    "normalize_adjust",
    "normalize_side",
    "normalize_threshold",
]
