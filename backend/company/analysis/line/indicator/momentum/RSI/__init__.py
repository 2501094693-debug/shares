"""RSI：相对强弱指标。

- ``compute_rsi``  纯函数：在日线序列上算涨跌分解 / 平均涨跌 / RSI
- ``analyze_rsi``  主入口：拉日线后调用 ``compute_rsi``

默认周期：14（Wilder）。RSI = 平均涨幅 / (平均涨幅 + 平均跌幅) × 100。
"""

from __future__ import annotations

from company.analysis.line.indicator.momentum.RSI.core import DEFAULT_PERIOD, compute_rsi
from company.analysis.line.indicator.momentum.RSI.service import analyze_rsi

__all__ = [
    "DEFAULT_PERIOD",
    "analyze_rsi",
    "compute_rsi",
]
