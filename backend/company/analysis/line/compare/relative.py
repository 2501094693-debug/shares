"""区间相对强弱两指标（纯函数）。

- ``edge`` = Σ dif = Σ(股票日涨跌 − 指数日涨跌)
- ``mean_abs_dif`` = mean(|dif|)，日均绝对偏离

输入为日级股−指对比行（须含 ``dif``，或可由 ``rs``/``rb`` 推出）。
"""

from __future__ import annotations

from typing import Any, Sequence

_DIGITS = 6


def _num(value: Any) -> float | None:
    if value is None or value == "":
        return None
    try:
        n = float(value)
    except (TypeError, ValueError):
        return None
    return n if n == n else None


def _row_dif(row: dict[str, Any]) -> float | None:
    dif = _num(row.get("dif"))
    if dif is not None:
        return dif
    rs = _num(row.get("rs"))
    rb = _num(row.get("rb"))
    if rs is None or rb is None:
        return None
    return float(rs) - float(rb)


def collect_difs(rows: Sequence[dict[str, Any]]) -> list[float]:
    """提取有效日 dif 序列。"""
    out: list[float] = []
    for row in rows:
        if not isinstance(row, dict):
            continue
        dif = _row_dif(row)
        if dif is not None:
            out.append(float(dif))
    return out


def score_relative(rows: Sequence[dict[str, Any]]) -> dict[str, Any]:
    """汇总 ``edge`` 与 ``mean_abs_dif``。"""
    difs = collect_difs(rows)
    if not difs:
        raise ValueError("有效对比日须至少 1 个")

    n = len(difs)
    edge = sum(difs)
    mean_abs = sum(abs(d) for d in difs) / n
    return {
        "edge": round(edge, _DIGITS),
        "mean_abs_dif": round(mean_abs, _DIGITS),
        "count": n,
    }


__all__ = ["collect_difs", "score_relative"]
