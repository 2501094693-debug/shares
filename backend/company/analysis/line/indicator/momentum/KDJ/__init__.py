"""KDJ：随机指标（含 J 线）。

- ``compute_kdj``  纯函数：在日线序列上算 RSV / K / D / J
- ``analyze_kdj``  主入口：拉日线后调用 ``compute_kdj``

默认参数：9, 3, 3。K、D 无前值时以 50 起步。J = 3K − 2D。
"""

from __future__ import annotations

from company.analysis.line.indicator.momentum.KDJ.core import (
    DEFAULT_M1,
    DEFAULT_M2,
    DEFAULT_N,
    compute_kdj,
)
from company.analysis.line.indicator.momentum.KDJ.service import analyze_kdj

__all__ = [
    "DEFAULT_M1",
    "DEFAULT_M2",
    "DEFAULT_N",
    "analyze_kdj",
    "compute_kdj",
]
