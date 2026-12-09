"""三级峰谷前置门控：仅前低/前高真实间隔。

贴谷：距最近更低价的 ``sessions``（与 ``prior_low`` 一致，完整回溯）≥ 阈值；
      或样本内从未更低且前方至少有阈值根。
贴峰对称：距最近更高价的 ``sessions`` ≥ 阈值。

过门才进入三级峰谷计算。
"""

from __future__ import annotations

from typing import Any

from analysis.bars import normalize_date
from analysis.lowest.config import (
    DEFAULT_GATE_SERIES,
    DEFAULT_MIN_PRIOR_SESSIONS,
    DEFAULT_USE_GATE,
    MAX_PRIOR_SESSIONS,
    MIN_PRIOR_SESSIONS,
    SIDE_ALL,
    SIDE_PEAK,
    SIDE_TROUGH,
)
from core.fmt import to_float


def normalize_min_prior_sessions(value: int | None = None) -> int:
    n = DEFAULT_MIN_PRIOR_SESSIONS if value is None else int(value)
    if n < MIN_PRIOR_SESSIONS or n > MAX_PRIOR_SESSIONS:
        raise ValueError(
            f"min_prior_sessions 须在 [{MIN_PRIOR_SESSIONS}, {MAX_PRIOR_SESSIONS}]，收到 {value!r}"
        )
    return n


def _bar_day(bar: dict[str, Any]) -> str:
    return normalize_date(bar.get("date") or bar.get("time"))


def _price_at(bar: dict[str, Any], series: str) -> float | None:
    return to_float(bar.get(series))


def prior_extreme_gap(
    ordered: list[dict[str, Any]],
    idx: int,
    *,
    series: str = DEFAULT_GATE_SERIES,
    kind: str = "lower",
) -> dict[str, Any]:
    """从 ``idx`` 完整往前找最近严格更低/更高价，返回真实间隔。

    ``sessions`` = ``idx - j``（与 ``prior_low`` 一致）；
    ``gap`` = ``idx - j - 1``（中间交易日，不含两端）。
    未找到时 ``no_prior=True``，``sessions=idx``（前方已有根数）。
    """
    series_key = str(series or DEFAULT_GATE_SERIES).strip().lower() or DEFAULT_GATE_SERIES
    want_lower = kind != "higher"
    target = _price_at(ordered[idx], series_key)
    empty = {
        "kind": "lower" if want_lower else "higher",
        "series": series_key,
        "target_price": target,
        "prior_date": None,
        "prior_price": None,
        "gap": None,
        "sessions": None,
        "no_prior": True,
        "insufficient": True,
    }
    if target is None or not (float(target) > 0):
        return empty
    if idx <= 0:
        return {
            **empty,
            "sessions": 0,
            "gap": 0,
            "insufficient": True,
        }

    for j in range(idx - 1, -1, -1):
        prev = _price_at(ordered[j], series_key)
        if prev is None:
            continue
        hit = prev < float(target) if want_lower else prev > float(target)
        if hit:
            return {
                "kind": "lower" if want_lower else "higher",
                "series": series_key,
                "target_price": float(target),
                "prior_date": _bar_day(ordered[j]),
                "prior_price": float(prev),
                "gap": idx - j - 1,
                "sessions": idx - j,
                "no_prior": False,
                "insufficient": False,
            }

    return {
        "kind": "lower" if want_lower else "higher",
        "series": series_key,
        "target_price": float(target),
        "prior_date": None,
        "prior_price": None,
        "gap": max(0, idx - 1),
        "sessions": idx,
        "no_prior": True,
        "insufficient": False,
    }


def _prior_passed(
    prior: dict[str, Any],
    *,
    min_sessions: int,
) -> bool:
    """真实 sessions ≥ 阈值；无前低/前高时要求前方至少 min_sessions 根。"""
    if prior.get("insufficient"):
        return False
    try:
        sessions = int(prior.get("sessions"))
    except (TypeError, ValueError):
        return False
    return sessions >= min_sessions


def evaluate_side_gate(
    ordered: list[dict[str, Any]],
    idx: int,
    *,
    side: str,
    min_prior_sessions: int = DEFAULT_MIN_PRIOR_SESSIONS,
    series: str = DEFAULT_GATE_SERIES,
) -> dict[str, Any]:
    """单侧门控：仅前低/前高间隔。``side`` 为 trough 或 peak。"""
    min_sess = normalize_min_prior_sessions(min_prior_sessions)
    series_key = str(series or DEFAULT_GATE_SERIES).strip().lower() or DEFAULT_GATE_SERIES
    is_peak = side == SIDE_PEAK

    prior = prior_extreme_gap(
        ordered,
        idx,
        series=series_key,
        kind="higher" if is_peak else "lower",
    )
    passed = _prior_passed(prior, min_sessions=min_sess)
    if idx < min_sess:
        passed = False

    return {
        "side": SIDE_PEAK if is_peak else SIDE_TROUGH,
        "passed": passed,
        "reason": (
            ("prior_higher" if is_peak else "prior_lower") if passed else None
        ),
        "a_prior": {
            **prior,
            "min_sessions": min_sess,
            "passed": passed,
        },
    }


def evaluate_gate(
    ordered: list[dict[str, Any]],
    *,
    side: str = SIDE_ALL,
    min_prior_sessions: int = DEFAULT_MIN_PRIOR_SESSIONS,
    series: str = DEFAULT_GATE_SERIES,
    use_gate: bool = DEFAULT_USE_GATE,
    **_ignored: Any,
) -> dict[str, Any]:
    """按筛选 side 评估门控；决定是否算三级峰谷、以及哪一侧可匹配。

    ``**_ignored`` 兼容旧调用里残留的 ``bottom_pct`` / ``lookback_bars``。
    """
    del _ignored
    if not ordered:
        return {
            "use_gate": bool(use_gate),
            "passed": False,
            "compute_extrema": False,
            "allow_trough": False,
            "allow_peak": False,
            "trough": None,
            "peak": None,
        }
    if not use_gate:
        allow_trough = side in (SIDE_ALL, SIDE_TROUGH)
        allow_peak = side in (SIDE_ALL, SIDE_PEAK)
        return {
            "use_gate": False,
            "passed": True,
            "compute_extrema": True,
            "allow_trough": allow_trough,
            "allow_peak": allow_peak,
            "trough": None,
            "peak": None,
        }

    idx = len(ordered) - 1
    trough = None
    peak = None
    if side in (SIDE_ALL, SIDE_TROUGH):
        trough = evaluate_side_gate(
            ordered,
            idx,
            side=SIDE_TROUGH,
            min_prior_sessions=min_prior_sessions,
            series=series,
        )
    if side in (SIDE_ALL, SIDE_PEAK):
        peak = evaluate_side_gate(
            ordered,
            idx,
            side=SIDE_PEAK,
            min_prior_sessions=min_prior_sessions,
            series=series,
        )

    allow_trough = bool(trough and trough.get("passed"))
    allow_peak = bool(peak and peak.get("passed"))
    passed = allow_trough or allow_peak
    return {
        "use_gate": True,
        "passed": passed,
        "compute_extrema": passed,
        "allow_trough": allow_trough,
        "allow_peak": allow_peak,
        "trough": trough,
        "peak": peak,
    }


__all__ = [
    "evaluate_gate",
    "evaluate_side_gate",
    "normalize_min_prior_sessions",
    "prior_extreme_gap",
]
