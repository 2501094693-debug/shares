"""均线三维分析：动能序列 / 结构 dir+spread / 价均差值序列。

- ``compute_ma_alignment``  纯函数：日线序列 → 三维结果（支持 close/open/high/low 口径）
- ``analyze_ma_alignment``  主入口：拉日线后调用 ``compute_ma_alignment``

默认均线 5/10/20/60、默认按收盘价。三维均无合成分：
动能 ``slope_p``/``accel_p``；结构 ``dir``/``spread``；站稳 ``diff_p = price − MA_p``。
"""

from __future__ import annotations

from company.analysis.line.indicator.normal.average_line.core import (
    DEFAULT_PERIODS,
    DEFAULT_PRICE_FIELD,
    PRICE_FIELDS,
    compute_ma_alignment,
    structure_components,
)
from company.analysis.line.indicator.normal.average_line.service import (
    analyze_ma_alignment,
)

__all__ = [
    "DEFAULT_PERIODS",
    "DEFAULT_PRICE_FIELD",
    "PRICE_FIELDS",
    "analyze_ma_alignment",
    "compute_ma_alignment",
    "structure_components",
]
