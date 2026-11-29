"""成交量均值/标准差 z 分数。"""

from __future__ import annotations

import math
from typing import Any


def _num(value: Any) -> float | None:
    if value is None or value == "":
        return None
    try:
        n = float(value)
    except (TypeError, ValueError):
        return None
    return n if n == n else None


def sample_mean_std(values: list[float]) -> tuple[float, float] | None:
    """样本均值与样本标准差；不足 2 个或 σ=0 时返回 None。"""
    n = len(values)
    if n < 2:
        return None
    mean = sum(values) / n
    var = sum((x - mean) ** 2 for x in values) / (n - 1)
    if var <= 0:
        return None
    return mean, math.sqrt(var)


def z_score(value: float, prior: list[float]) -> float | None:
    """相对 prior 的 z；(value - μ) / σ；σ=0 或样本不足则 None。"""
    stats = sample_mean_std(prior)
    if stats is None:
        return None
    mean, std = stats
    return (float(value) - mean) / std


def volume_z_series(
    volumes: list[float | None],
    *,
    window: int = 60,
) -> list[float | None]:
    """对每个下标 t，用 volumes[t-window:t]（不含当日）算 z_t。

    窗口内任一根量缺失或 ≤0、当日无效、或 σ=0 → 该日为 None。
    """
    w = int(window)
    if w < 2:
        raise ValueError(f"window 须 ≥ 2，收到 {window!r}")

    out: list[float | None] = [None] * len(volumes)
    for i, raw in enumerate(volumes):
        if i < w:
            continue
        today = _num(raw)
        if today is None or today <= 0:
            continue
        prior: list[float] = []
        ok = True
        for j in range(i - w, i):
            v = _num(volumes[j])
            if v is None or v <= 0:
                ok = False
                break
            prior.append(v)
        if not ok:
            continue
        out[i] = z_score(today, prior)
    return out


def score_from_z(z: float, *, k: float = 1.5) -> float:
    """可选：|z| → 0–100 分。"""
    return 100.0 * (1.0 - math.exp(-abs(float(z)) / float(k)))


__all__ = [
    "sample_mean_std",
    "score_from_z",
    "volume_z_series",
    "z_score",
]
