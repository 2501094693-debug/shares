"""区间相对强弱服务：复用日级股指对比，只算 edge / mean_abs_dif。"""

from __future__ import annotations

from typing import Any

from company.analysis.line.indicator.compare.codes import FACTORS
from company.analysis.line.indicator.compare.relative import score_relative
from company.analysis.line.indicator.compare.service import (
    compare_from_bars,
    compare_stock_vs_index,
)


def relative_strength(
    stock: str,
    index: str,
    *,
    beg: str,
    end: str = "",
    factor: str = "close",
    stock_bars: list[dict[str, Any]] | None = None,
    index_bars: list[dict[str, Any]] | None = None,
    stock_name: str = "",
    stock_source: str = "",
    index_name: str = "",
    index_source: str = "",
) -> dict[str, Any]:
    """一只股票相对一只指数：``edge=Σdif``，``mean_abs_dif=mean(|dif|)``。"""
    key = str(factor or "close").strip().lower()
    if key not in FACTORS:
        raise ValueError(f"不支持的对比口径 {factor!r}，可选 {FACTORS}")

    if stock_bars is not None and index_bars is not None:
        pack = compare_from_bars(
            stock,
            index,
            beg=beg,
            end=end or beg,
            stock_bars=stock_bars,
            index_bars=index_bars,
            stock_name=stock_name,
            stock_source=stock_source,
            index_name=index_name,
            index_source=index_source,
        )
    else:
        pack = compare_stock_vs_index(stock, index, beg=beg, end=end)

    rows = list((pack.get("daily") or {}).get(key) or [])
    scored = score_relative(rows)
    return {
        "factor": key,
        "beg": (pack.get("meta") or {}).get("beg") or beg,
        "end": (pack.get("meta") or {}).get("end") or end,
        "stock": pack.get("stock") or {},
        "index": pack.get("index") or {},
        **scored,
    }


def relative_from_daily(
    rows: list[dict[str, Any]],
    *,
    factor: str = "close",
) -> dict[str, Any]:
    """已有 ``daily[factor]`` 行时的纯汇总入口。"""
    key = str(factor or "close").strip().lower()
    if key not in FACTORS:
        raise ValueError(f"不支持的对比口径 {factor!r}，可选 {FACTORS}")
    return {"factor": key, **score_relative(rows)}


__all__ = ["relative_from_daily", "relative_strength"]
