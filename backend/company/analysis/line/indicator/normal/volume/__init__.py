"""成交量统计：累计成交量、占自由流通股比例、滚动均值/标准差/超限天数。

- ``compute_volume``  纯函数：日线序列 → 成交量统计
- ``analyze_volume``  主入口：拉日线 + 自由流通股后调用 ``compute_volume``

默认累计周期 3/5/10/20/60，统计周期 2/5/10/20/60。
"""

from __future__ import annotations

from company.analysis.line.indicator.normal.volume.core import (
    DEFAULT_CUM_PERIODS,
    DEFAULT_STAT_PERIODS,
    STD_LEVELS,
    compute_volume,
)
from company.analysis.line.indicator.normal.volume.service import analyze_volume

__all__ = [
    "DEFAULT_CUM_PERIODS",
    "DEFAULT_STAT_PERIODS",
    "STD_LEVELS",
    "analyze_volume",
    "compute_volume",
]
