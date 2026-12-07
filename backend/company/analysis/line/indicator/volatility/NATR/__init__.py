"""NATR：归一化平均真实波幅（含 ATR）。

- ``compute_natr``  纯函数：在日线序列上算 TR / ATR / NATR
- ``analyze_natr``  主入口：拉日线后调用 ``compute_natr``

默认周期：14。NATR = ATR / 收盘价 × 100。
"""

from __future__ import annotations

from company.analysis.line.indicator.volatility.NATR.core import DEFAULT_PERIOD, compute_natr, true_range
from company.analysis.line.indicator.volatility.NATR.service import analyze_natr

__all__ = [
    "DEFAULT_PERIOD",
    "analyze_natr",
    "compute_natr",
    "true_range",
]
