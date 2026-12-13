"""CCI：商品通道指数。

- ``compute_cci``  纯函数：在日线序列上算典型价 / MA / MD / CCI
- ``analyze_cci``  主入口：拉日线后调用 ``compute_cci``

默认周期：14。CCI = (TP − MA) / (0.015 × MD)。
"""

from __future__ import annotations

from company.analysis.line.indicator.momentum.CCI.core import DEFAULT_PERIOD, compute_cci
from company.analysis.line.indicator.momentum.CCI.service import analyze_cci

__all__ = [
    "DEFAULT_PERIOD",
    "analyze_cci",
    "compute_cci",
]
