"""DMI / ADX：趋向指标与平均趋向指数。

- ``compute_adx``  纯函数：在日线序列上算 +DM/−DM/TR、+DI/−DI、DX、ADX
- ``analyze_adx``  主入口：拉日线后调用 ``compute_adx``

默认周期：14（Wilder）。+DI / −DI 表示方向，ADX 是 DX 的 Wilder 平滑，表示趋势强度。
"""

from __future__ import annotations

from company.analysis.line.indicator.trend.ADX.core import DEFAULT_PERIOD, compute_adx
from company.analysis.line.indicator.trend.ADX.service import analyze_adx

__all__ = [
    "DEFAULT_PERIOD",
    "analyze_adx",
    "compute_adx",
]
