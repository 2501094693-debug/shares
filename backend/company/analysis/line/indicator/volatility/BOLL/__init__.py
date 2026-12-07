"""BOLL：布林带（中轨、上下轨、带宽、%B）。

- ``compute_boll``  纯函数：在日线收盘价上算布林带
- ``analyze_boll``  主入口：拉日线后调用 ``compute_boll``

默认参数：20 日均线，上下各 2 倍总体标准差。
"""

from __future__ import annotations

from company.analysis.line.indicator.volatility.BOLL.core import DEFAULT_K, DEFAULT_PERIOD, compute_boll
from company.analysis.line.indicator.volatility.BOLL.service import analyze_boll

__all__ = [
    "DEFAULT_K",
    "DEFAULT_PERIOD",
    "analyze_boll",
    "compute_boll",
]
