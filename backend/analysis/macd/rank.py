"""命中行排序评分：旧 prior 因子 + 新结构因子合成为 0~100 分。

目标：同一信号日内，猜出**后期涨幅更大**的那几只。

旧因子（合计 30%，由金叉前 ``prior_below`` 派生，越大越好）：

1. ``deep_drop`` = ``(−down_chg) − up_chg``：超跌相对反弹更充分。
2. ``edge_over_up`` = ``up_edge − up_chg``：跑赢指数更充分。

新结构因子（合计 70%，规则分直接进 ``[-1, 1]``，不做截面分位）：

3. ``span_compact``：峰谷距 ``extrema_span_pct`` 越小越好，30% 分界。
4. ``quiet_board``：峰谷间涨停+炸板越少越好。
5. ``close_cheap``：金叉日收盘在近 N 日从高到低名次越偏后（更便宜）越好，中位分界。
6. ``near_trough_pref``：近谷优先；近峰仅在峰谷紧凑且少炒作时可抬到高分。

旧因子标准化：

``z = w_day * z_day + (1 - w_day) * z_pool``，``w_day = n_day / (n_day + K)``

总分：``score = 50 + 50 * Σ w_i * z_i``，``Σ|w_i| = 1``，50 = 中性。

权重拟合只动旧两因子，再与固定结构权重按 30/70 拼回。
标签口径：``max_close_gain``；``open_ended`` 默认不参与拟合。
"""

from __future__ import annotations

import math
import threading
from datetime import datetime
from typing import Any, Iterable, Mapping, Sequence

from analysis.macd.config import (
    RANK_BOARD_BAD,
    RANK_BOARD_NEUTRAL,
    RANK_DAY_K,
    RANK_MIN_IC,
    RANK_MIN_IC_DAYS,
    RANK_MIN_ICIR,
    RANK_NEW_BLOCK_WEIGHT,
    RANK_OLD_BLOCK_WEIGHT,
    RANK_SPAN_HARD,
    RANK_SPAN_SOFT,
)
from analysis.persist import load_disk, save_disk

# 旧因子：走 day/pool 混合标准化
MIXED_FEATURES: tuple[str, ...] = (
    "deep_drop",
    "edge_over_up",
)

# 新结构因子：规则分直接当 z，跳过截面
RULE_FEATURES: tuple[str, ...] = (
    "span_compact",
    "quiet_board",
    "close_cheap",
    "near_trough_pref",
)

FEATURE_KEYS: tuple[str, ...] = MIXED_FEATURES + RULE_FEATURES

FEATURE_LABELS: dict[str, str] = {
    "deep_drop": "下跌跌幅 − 上涨涨幅（超跌相对反弹更充分）",
    "edge_over_up": "相对指数超额 − 上涨涨幅（跑赢指数更充分）",
    "span_compact": "峰谷距越小越好（30% 分界）",
    "quiet_board": "峰谷间涨停/炸板越少越好",
    "close_cheap": "收盘排名越偏后（更便宜）越好（中位分界）",
    "near_trough_pref": "近谷优先；近峰需紧凑且少炒作",
}

# Σ|w| = 1：旧块 30% + 新块 70%
DEFAULT_WEIGHTS: dict[str, float] = {
    "deep_drop": 0.15,
    "edge_over_up": 0.15,
    "span_compact": 0.20,
    "quiet_board": 0.15,
    "close_cheap": 0.15,
    "near_trough_pref": 0.20,
}

LABEL_KEY = "max_close_gain"

MIN_IC_SAMPLES = 5
POOL_CLIP = 3.0
DIGITS = 4

WEIGHTS_KIND = "macd_rank_weights"
WEIGHTS_KEY = "default"

_lock = threading.Lock()
_cached: dict[str, Any] | None = None


def _num(value: Any) -> float | None:
    if value is None or value == "":
        return None
    try:
        n = float(value)
    except (TypeError, ValueError):
        return None
    return n if n == n and not math.isinf(n) else None


def _clip(value: float, lo: float, hi: float) -> float:
    return max(lo, min(hi, float(value)))


def _mean(values: Sequence[float]) -> float:
    return sum(values) / len(values) if values else 0.0


def _stdev(values: Sequence[float]) -> float:
    n = len(values)
    if n < 2:
        return 0.0
    m = _mean(values)
    return math.sqrt(sum((v - m) ** 2 for v in values) / (n - 1))


def _median(values: Sequence[float]) -> float:
    s = sorted(values)
    n = len(s)
    if n == 0:
        return 0.0
    mid = n // 2
    return s[mid] if n % 2 else 0.5 * (s[mid - 1] + s[mid])


def _int_or_none(value: Any) -> int | None:
    if value is None or value == "":
        return None
    try:
        return int(value)
    except (TypeError, ValueError):
        return None


def board_touch_count(row: Mapping[str, Any]) -> int | None:
    """涨停+炸板次数；任一侧缺失则无法统计。"""
    lu = _int_or_none(row.get("limit_up_count"))
    br = _int_or_none(row.get("broken_count"))
    if lu is None or br is None:
        return None
    return max(0, lu) + max(0, br)


def span_compact_z(span_pct: float | None) -> float | None:
    """峰谷距规则分：越小越好；软阈 RANK_SPAN_SOFT，硬阈 RANK_SPAN_HARD。"""
    if span_pct is None:
        return None
    s = float(span_pct)
    soft = float(RANK_SPAN_SOFT)
    hard = float(RANK_SPAN_HARD)
    if soft <= 0 or hard <= soft:
        return 0.0
    if s < soft:
        return round(1.0 - s / soft, DIGITS)
    # [soft, hard] → [0, -1]
    return round(_clip(-(s - soft) / (hard - soft), -1.0, 1.0), DIGITS)


def quiet_board_z(touch: int | None) -> float | None:
    """炒作规则分：0 次 +1，中性档 0，≥坏档 -1。"""
    if touch is None:
        return None
    n = int(touch)
    if n <= 0:
        return 1.0
    if n <= int(RANK_BOARD_NEUTRAL):
        return 0.0
    if n >= int(RANK_BOARD_BAD):
        return -1.0
    return 0.0


def close_cheap_z(close_rank: float | None, close_rank_n: float | None) -> float | None:
    """收盘排名规则分：名次越偏后越好；中位 pct=0.5 分界。"""
    if close_rank is None:
        return None
    rank = float(close_rank)
    n = float(close_rank_n) if close_rank_n is not None else 0.0
    if rank <= 0 or n <= 0:
        return None
    pct = (rank - 1.0) / max(n - 1.0, 1.0)
    # pct∈[0,1]；≥0.5 → [0,1]，<0.5 → [-1,0]
    if pct >= 0.5:
        z = (pct - 0.5) / 0.5
    else:
        z = (pct - 0.5) / 0.5
    return round(_clip(z, -1.0, 1.0), DIGITS)


def near_trough_pref_z(
    closer: Any,
    *,
    span_pct: float | None,
    touch: int | None,
) -> float | None:
    """近谷 +1；近峰从 -0.5 起，紧凑且少炒作可抬到 +1。"""
    kind = str(closer or "").strip().lower()
    if kind == "trough":
        return 1.0
    if kind != "peak":
        return None

    soft = float(RANK_SPAN_SOFT)
    span_ok = span_pct is not None and float(span_pct) < soft
    # 紧凑是近峰高分的硬前提：跨度大时不抬升，保持偏负
    boost = 0.0
    if span_ok:
        boost += 0.9
        if touch is not None:
            if int(touch) == 0:
                boost += 0.6
            elif int(touch) == 1:
                boost += 0.25
    return round(_clip(-0.5 + boost, -1.0, 1.0), DIGITS)


def derive_features(row: Mapping[str, Any]) -> dict[str, float | None]:
    """派生全部评分因子；结构因子已是 ``[-1,1]`` 规则分。"""
    down = _num(row.get("down_chg"))
    up = _num(row.get("up_chg"))
    edge = _num(row.get("up_edge"))
    deep_drop = None if down is None or up is None else round(-down - up, DIGITS)
    edge_over_up = None if edge is None or up is None else round(edge - up, DIGITS)

    span_pct = _num(row.get("extrema_span_pct"))
    touch = board_touch_count(row)
    return {
        "deep_drop": deep_drop,
        "edge_over_up": edge_over_up,
        "span_compact": span_compact_z(span_pct),
        "quiet_board": quiet_board_z(touch),
        "close_cheap": close_cheap_z(
            _num(row.get("close_rank")),
            _num(row.get("close_rank_n")),
        ),
        "near_trough_pref": near_trough_pref_z(
            row.get("extrema_closer"),
            span_pct=span_pct,
            touch=touch,
        ),
    }


def _ensure_features(rows: Sequence[dict[str, Any]]) -> None:
    """就地给命中行补齐全部派生因子。"""
    for row in rows:
        if not isinstance(row, dict):
            continue
        row.update(derive_features(row))


def average_ranks(values: Sequence[float]) -> list[float]:
    """0 起算的平均位次（并列取均值）。"""
    order = sorted(range(len(values)), key=lambda i: values[i])
    ranks = [0.0] * len(values)
    i = 0
    n = len(order)
    while i < n:
        j = i
        while j + 1 < n and values[order[j + 1]] == values[order[i]]:
            j += 1
        avg = 0.5 * (i + j)
        for k in range(i, j + 1):
            ranks[order[k]] = avg
        i = j + 1
    return ranks


def spearman(xs: Sequence[float], ys: Sequence[float]) -> float | None:
    """位次相关；任一侧无波动（全等）时返回 None。"""
    n = min(len(xs), len(ys))
    if n < 3:
        return None
    rx = average_ranks(list(xs[:n]))
    ry = average_ranks(list(ys[:n]))
    mx = _mean(rx)
    my = _mean(ry)
    sxy = sum((a - mx) * (b - my) for a, b in zip(rx, ry))
    sxx = sum((a - mx) ** 2 for a in rx)
    syy = sum((b - my) ** 2 for b in ry)
    if sxx <= 0 or syy <= 0:
        return None
    return sxy / math.sqrt(sxx * syy)


def robust_stats(values: Sequence[float]) -> dict[str, Any] | None:
    """中位数 + 稳健标准差（MAD×1.4826，退化时用 IQR/1.349）。"""
    vals = [float(v) for v in values if v is not None]
    n = len(vals)
    if n < 3:
        return None
    med = _median(vals)
    scale = 1.4826 * _median([abs(v - med) for v in vals])
    if scale <= 0:
        s = sorted(vals)
        q1 = s[int(0.25 * (n - 1))]
        q3 = s[int(0.75 * (n - 1))]
        scale = (q3 - q1) / 1.349
    if scale <= 0:
        return None
    return {"median": round(med, 6), "scale": round(scale, 6), "n": n}


def normalize_weights(weights: Mapping[str, Any] | None = None) -> dict[str, float]:
    """旧因子按输入归一到 ``RANK_OLD_BLOCK_WEIGHT``；结构因子固定为默认新块。"""
    src = weights or {}
    raw_mixed: dict[str, float] = {}
    for key in MIXED_FEATURES:
        v = _num(src.get(key))
        if v is None or v == 0:
            continue
        raw_mixed[key] = v
    if not raw_mixed:
        raw_mixed = {k: float(DEFAULT_WEIGHTS[k]) for k in MIXED_FEATURES}

    total_m = sum(abs(v) for v in raw_mixed.values())
    old_block = float(RANK_OLD_BLOCK_WEIGHT)
    mixed = {k: 0.0 for k in MIXED_FEATURES}
    for k, v in raw_mixed.items():
        mixed[k] = round(old_block * (v / total_m), DIGITS)

    rule = {k: round(float(DEFAULT_WEIGHTS[k]), DIGITS) for k in RULE_FEATURES}
    # 数值误差时微调，保证 Σ|w|≈1
    out = {**mixed, **rule}
    total = sum(abs(v) for v in out.values())
    if total > 0 and abs(total - 1.0) > 1e-6:
        out = {k: round(v / total, DIGITS) for k, v in out.items()}
    return out


def _pool_z(key: str, value: float, stats: Mapping[str, Any] | None) -> float:
    st = (stats or {}).get(key)
    if not isinstance(st, Mapping):
        return 0.0
    med = _num(st.get("median"))
    scale = _num(st.get("scale"))
    if med is None or not scale or scale <= 0:
        return 0.0
    return _clip((float(value) - med) / (scale * POOL_CLIP), -1.0, 1.0)


def _group_by_day(rows: Sequence[dict[str, Any]]) -> dict[str, list[int]]:
    groups: dict[str, list[int]] = {}
    for i, row in enumerate(rows):
        day = str(row.get("signal_day") or row.get("_signal_day") or "")[:10]
        groups.setdefault(day, []).append(i)
    return groups


def apply_rank_scores(
    rows: Sequence[dict[str, Any]],
    *,
    weights: Mapping[str, Any] | None = None,
    stats: Mapping[str, Any] | None = None,
    day_k: float = RANK_DAY_K,
) -> dict[str, Any]:
    """就地写入 ``rank_score`` / ``rank_parts``；返回权重与统计摘要。

    旧因子走当日截面 + 全样本混合 z；结构因子直接用规则分。
    缺因子按中性（z=0），不直接淘汰。
    """
    if not rows:
        return {"weights": {}, "source": "empty", "scored": 0, "days": 0}

    _ensure_features(rows)

    if weights is None:
        payload = current_weights()
        weights = payload.get("weights")
        stats = stats if stats is not None else payload.get("stats")
    w = normalize_weights(weights or {})
    k = max(0.0, float(day_k))

    groups = _group_by_day(rows)
    zs: list[dict[str, float]] = [{} for _ in rows]

    # 结构因子：直接写入规则 z
    for i, row in enumerate(rows):
        for key in RULE_FEATURES:
            if key not in w:
                continue
            v = _num(row.get(key))
            zs[i][key] = 0.0 if v is None else _clip(float(v), -1.0, 1.0)

    # 旧因子：day/pool 混合
    mixed_keys = [key for key in MIXED_FEATURES if key in w]
    for idxs in groups.values():
        n = len(idxs)
        w_day = n / (n + k) if n > 1 and k >= 0 else 0.0
        for key in mixed_keys:
            pairs = [(i, _num(rows[i].get(key))) for i in idxs]
            present = [(i, v) for i, v in pairs if v is not None]
            z_day: dict[int, float] = {}
            m = len(present)
            if m >= 2:
                ranks = average_ranks([v for _, v in present])
                span = float(m - 1)
                for (i, _), r in zip(present, ranks):
                    z_day[i] = 2.0 * (r / span) - 1.0
            for i, v in pairs:
                if v is None:
                    zs[i][key] = 0.0
                    continue
                zs[i][key] = w_day * z_day.get(i, 0.0) + (1.0 - w_day) * _pool_z(
                    key, float(v), stats
                )

    for i, row in enumerate(rows):
        parts = zs[i]
        total = sum(w[key] * parts.get(key, 0.0) for key in w)
        row["rank_score"] = round(_clip(50.0 + 50.0 * total, 0.0, 100.0), 2)
        row["rank_parts"] = {key: round(parts.get(key, 0.0), DIGITS) for key in w}

    return {
        "weights": w,
        "source": "pool" if stats else "day_only",
        "scored": len(rows),
        "days": len(groups),
    }


def feature_ic(
    rows: Sequence[dict[str, Any]],
    *,
    keys: Iterable[str] = MIXED_FEATURES,
    label_key: str = LABEL_KEY,
    min_samples: int = MIN_IC_SAMPLES,
    exclude_open_ended: bool = True,
) -> dict[str, dict[str, Any]]:
    """逐日 Rank IC 汇总：``ic_mean`` / ``ic_std`` / ``icir`` / ``days``。"""
    _ensure_features(rows)
    usable = _usable_rows(rows, label_key=label_key, exclude_open_ended=exclude_open_ended)
    groups = _group_by_day(usable)
    per_key: dict[str, list[float]] = {key: [] for key in keys}
    for idxs in groups.values():
        if len(idxs) < min_samples:
            continue
        labels = [_num(usable[i].get(label_key)) for i in idxs]
        for key in per_key:
            xs: list[float] = []
            ys: list[float] = []
            for i, y in zip(idxs, labels):
                x = _num(usable[i].get(key))
                if x is None or y is None:
                    continue
                xs.append(x)
                ys.append(y)
            if len(xs) < min_samples:
                continue
            ic = spearman(xs, ys)
            if ic is not None:
                per_key[key].append(ic)

    out: dict[str, dict[str, Any]] = {}
    for key, ics in per_key.items():
        n = len(ics)
        mean = _mean(ics) if n else 0.0
        std = _stdev(ics)
        icir = mean / std if std > 1e-9 else None
        hit = (
            sum(1 for v in ics if v * mean > 0) / n if n and mean != 0 else 0.0
        )
        out[key] = {
            "ic_mean": round(mean, DIGITS) if n else None,
            "ic_std": round(std, DIGITS) if n else None,
            "icir": None if icir is None else round(icir, DIGITS),
            "days": n,
            "hit_rate": round(hit, DIGITS) if n else None,
        }
    return out


def _usable_rows(
    rows: Sequence[dict[str, Any]],
    *,
    label_key: str,
    exclude_open_ended: bool,
) -> list[dict[str, Any]]:
    out: list[dict[str, Any]] = []
    for row in rows:
        if not isinstance(row, dict):
            continue
        if row.get("valid") is False:
            continue
        if exclude_open_ended and row.get("open_ended"):
            continue
        if _num(row.get(label_key)) is None:
            continue
        out.append(row)
    return out


def fit_weights(
    rows: Sequence[dict[str, Any]],
    *,
    label_key: str = LABEL_KEY,
    min_days: int = RANK_MIN_IC_DAYS,
    min_ic: float = RANK_MIN_IC,
    min_icir: float = RANK_MIN_ICIR,
    min_samples: int = MIN_IC_SAMPLES,
    exclude_open_ended: bool = True,
) -> dict[str, Any]:
    """用历史命中行的 Rank IC 拟合**旧**因子权重；结构权重固定。

    - 只用 ``valid is not False`` 且有标签的行；
    - ``open_ended`` 行标签被截断，默认剔除；
    - 保留条件：``days >= min_days`` 且 ``|ic_mean| >= min_ic``
      且（``icir`` 为空或 ``|icir| >= min_icir``）。
    """
    _ensure_features(rows)
    usable = _usable_rows(
        rows, label_key=label_key, exclude_open_ended=exclude_open_ended
    )
    ic = feature_ic(
        rows,
        keys=MIXED_FEATURES,
        label_key=label_key,
        min_samples=min_samples,
        exclude_open_ended=exclude_open_ended,
    )

    kept: dict[str, float] = {}
    for key in MIXED_FEATURES:
        stat = ic.get(key) or {}
        days = int(stat.get("days") or 0)
        mean = _num(stat.get("ic_mean"))
        icir = _num(stat.get("icir"))
        ok = days >= int(min_days) and mean is not None and abs(mean) >= float(min_ic)
        if ok and icir is not None and abs(icir) < float(min_icir):
            ok = False
        if ok and mean:
            kept[key] = mean

    stats: dict[str, Any] = {}
    for key in MIXED_FEATURES:
        st = robust_stats(
            [v for v in (_num(r.get(key)) for r in usable) if v is not None]
        )
        if st:
            stats[key] = st

    source = "fit" if kept else "default"
    weights = normalize_weights(kept if kept else DEFAULT_WEIGHTS)

    days_used = sum(
        1
        for idxs in _group_by_day(usable).values()
        if len(idxs) >= int(min_samples)
    )
    return {
        "weights": weights,
        "stats": stats,
        "ic": ic,
        "label": label_key,
        "source": source,
        "rows": len(usable),
        "days": days_used,
        "excluded_open_ended": exclude_open_ended,
        "fitted_at": datetime.now().astimezone().strftime("%Y-%m-%d %H:%M:%S"),
        "old_block": float(RANK_OLD_BLOCK_WEIGHT),
        "new_block": float(RANK_NEW_BLOCK_WEIGHT),
    }


def default_payload() -> dict[str, Any]:
    return {
        "weights": normalize_weights(DEFAULT_WEIGHTS),
        "stats": {},
        "source": "default",
        "fitted_at": None,
    }


def _sanitize_payload(data: Mapping[str, Any]) -> dict[str, Any]:
    weights = data.get("weights")
    if not isinstance(weights, Mapping) or not weights:
        raise ValueError("权重为空")
    stats = data.get("stats") if isinstance(data.get("stats"), Mapping) else {}
    return {
        "weights": normalize_weights(weights),
        "stats": dict(stats),
        "source": str(data.get("source") or "fit"),
        "fitted_at": data.get("fitted_at"),
        "ic": data.get("ic") if isinstance(data.get("ic"), Mapping) else None,
        "rows": data.get("rows"),
        "days": data.get("days"),
    }


def save_weights(payload: Mapping[str, Any], *, key: str = WEIGHTS_KEY) -> None:
    """落盘拟合结果，并清掉进程内缓存。"""
    global _cached
    clean = _sanitize_payload(payload)
    save_disk(WEIGHTS_KIND, key, clean)
    with _lock:
        _cached = None


def load_weights(*, key: str = WEIGHTS_KEY) -> dict[str, Any] | None:
    try:
        packed = load_disk(WEIGHTS_KIND, key)
    except Exception:  # noqa: BLE001
        return None
    if not packed:
        return None
    _cached_at, data = packed
    if not isinstance(data, dict):
        return None
    try:
        return _sanitize_payload(data)
    except ValueError:
        return None


def current_weights(*, refresh: bool = False) -> dict[str, Any]:
    """进程内缓存的当前权重；无落盘结果时用默认先验。"""
    global _cached
    with _lock:
        if _cached is not None and not refresh:
            return _cached
    loaded = load_weights() if refresh or _cached is None else None
    with _lock:
        if loaded is not None:
            _cached = loaded
        elif _cached is None:
            _cached = default_payload()
        return _cached


def reset_cache() -> None:
    """测试用：清掉进程内权重缓存。"""
    global _cached
    with _lock:
        _cached = None


__all__ = [
    "DEFAULT_WEIGHTS",
    "FEATURE_KEYS",
    "FEATURE_LABELS",
    "LABEL_KEY",
    "MIN_IC_SAMPLES",
    "MIXED_FEATURES",
    "RULE_FEATURES",
    "apply_rank_scores",
    "average_ranks",
    "board_touch_count",
    "close_cheap_z",
    "current_weights",
    "default_payload",
    "derive_features",
    "feature_ic",
    "fit_weights",
    "load_weights",
    "near_trough_pref_z",
    "normalize_weights",
    "quiet_board_z",
    "reset_cache",
    "robust_stats",
    "save_weights",
    "span_compact_z",
    "spearman",
]
