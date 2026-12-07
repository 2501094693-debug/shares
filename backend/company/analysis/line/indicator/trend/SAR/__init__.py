"""SAR：抛物线止损转向指标。

- ``compute_sar``  纯函数：在日线序列上算 SAR、趋势、加速因子与极点
- ``analyze_sar``  主入口：拉日线后调用 ``compute_sar``

默认加速因子 0.02，上限 0.20。趋势 1 为多头（SAR 在价格下方），-1 为空头。
"""

from __future__ import annotations

from company.analysis.line.indicator.trend.SAR.core import (
    DEFAULT_ACCELERATION,
    DEFAULT_MAXIMUM,
    compute_sar,
)
from company.analysis.line.indicator.trend.SAR.service import analyze_sar

__all__ = [
    "DEFAULT_ACCELERATION",
    "DEFAULT_MAXIMUM",
    "analyze_sar",
    "compute_sar",
]
